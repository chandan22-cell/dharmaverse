import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import {
  fetchWithRetry,
  ingestSensoryFindings,
  listPublicModels,
  listSrcFiles,
  normalizeScores,
  sanitizeCritiqueJson,
  updateSensorySnapshot,
  validateTargetFile,
} from './cloud-brain-lib.mjs';

const ROOT = process.cwd();
const APP_NAME = process.env.EYES_APP_NAME || 'DharmaVerse';
const OUT_DIR = path.resolve(ROOT, process.env.EYES_OUT_DIR || path.join('artifacts', 'eyes'));
const BIBLE_PATH = path.resolve(ROOT, process.env.EYES_BIBLE_PATH || path.join('study', 'art-direction-bible.md'));
const LOG_PATH = path.resolve(ROOT, process.env.EYES_LOG_PATH || path.join('study', 'visual-critique-log.json'));
const EXTERNAL_URL = process.env.EYES_TARGET_URL || '';
const RECORD_VIDEO = process.env.EYES_RECORD_VIDEO !== 'false';
const SEND_VIDEO_TO_GEMINI = process.env.GEMINI_SEND_VIDEO !== 'false';
const INGEST_TO_BRAIN = process.env.EYES_INGEST_TO_BRAIN !== 'false';
const MAX_VIDEO_BYTES_FOR_GEMINI = 6 * 1024 * 1024;
const PORT = Number(process.env.EYES_PORT || 4173);
const TARGET_URL = EXTERNAL_URL || `http://127.0.0.1:${PORT}/`;
const SCORE_KEYS = [
  'silhouette',
  'lightingContrast',
  'colorHarmony',
  'pbrDepth',
  'vfxPolish',
  'motionAndCamera',
  'uiReadability',
];

fs.mkdirSync(OUT_DIR, { recursive: true });

function waitForServer(url, timeoutMs = 25000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = async () => {
      try {
        const res = await fetch(url);
        if (res.ok) return resolve();
      } catch {
        // retry
      }
      if (Date.now() - start > timeoutMs) {
        return reject(new Error(`Preview server did not start within ${timeoutMs}ms`));
      }
      setTimeout(check, 400);
    };
    check();
  });
}

function startPreviewServer() {
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const args = [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'];
  const useDirectNode = fs.existsSync(viteBin);
  const child = useDirectNode
    ? spawn(process.execPath, args, {
        cwd: ROOT,
        stdio: 'ignore',
        detached: process.platform !== 'win32',
      })
    : spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
        cwd: ROOT,
        stdio: 'ignore',
        shell: process.platform === 'win32',
        detached: process.platform !== 'win32',
      });
  return child;
}

function stopPreviewServer(child) {
  if (!child || child.killed) return;
  try {
    if (process.platform !== 'win32' && child.pid) {
      process.kill(-child.pid, 'SIGTERM');
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    try {
      child.kill('SIGTERM');
    } catch {
      // already exited
    }
  }
}

function hashBuffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
}

function attachPageMonitors(page, bucket) {
  const targetOrigin = new URL(TARGET_URL).origin;
  page.on('pageerror', (err) => {
    bucket.pageErrors.push(String(err?.message || err).slice(0, 220));
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text().slice(0, 220);
      if (!/favicon\.ico/i.test(text)) {
        bucket.consoleErrors.push(text);
      }
    }
  });
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (!/favicon\.ico/i.test(url)) {
      bucket.failedRequests.push(`${req.failure()?.errorText || 'failed'} ${url.slice(0, 140)}`);
    }
  });
  page.on('request', (req) => {
    const url = req.url();
    if (/^https?:\/\//i.test(url)) {
      try {
        const origin = new URL(url).origin;
        if (origin !== targetOrigin && !bucket.externalRequests.includes(origin)) {
          bucket.externalRequests.push(origin);
        }
      } catch {
        // ignore malformed URL
      }
    }
  });
}

async function enterRealm(page, realm = 'ramayan') {
  const selectors = [
    `.realm-card.${realm}`,
    `[data-realm="${realm}"]`,
    realm === 'ramayan' ? 'text=/Ramayan|Treta/i' : 'text=/Mahabharat|Dvapara/i',
    'button:has-text("Play")',
    'button:has-text("Enter")',
    'button:has-text("Start")',
    'button:has-text("Begin")',
    '.start-btn',
    '#start-btn',
  ];
  for (const sel of selectors) {
    const el = page.locator(sel).first();
    if ((await el.count()) > 0 && (await el.isVisible().catch(() => false))) {
      await el.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(1600);
      console.log(`Entered realm (${realm}) via selector: ${sel}`);
      return true;
    }
  }
  console.warn(`Could not find realm selector for ${realm}`);
  return false;
}

async function collectRuntimeProbe(page) {
  return page.evaluate(async () => {
    const badgeBtn = document.querySelector('button[title*="F8"]');
    const titleEl = document.getElementById('title-overlay');
    const hudEl = document.getElementById('hud-layer');
    const canvas = document.querySelector('canvas');

    let webglRenderer = 'unknown';
    try {
      if (canvas) {
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        if (gl) {
          const dbg = gl.getExtension('WEBGL_debug_renderer_info');
          webglRenderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : String(gl.getParameter(gl.RENDERER) || '');
        }
      }
    } catch {
      // ignore WebGL query issues
    }

    const sampleMs = [];
    const start = performance.now();
    await new Promise((resolve) => {
      let prev = performance.now();
      function tick(now) {
        sampleMs.push(now - prev);
        prev = now;
        if (now - start >= 950 || sampleMs.length >= 60) {
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
    const sorted = sampleMs.slice(1).sort((a, b) => a - b);
    const avgMs = sorted.length > 0 ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 0;
    const p95Ms = sorted.length > 0 ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;

    const overlapWarnings = [];
    const panelSelectors = [
      '.hud-top-left',
      '.hud-top-right',
      '.hud-bottom-left',
      '.hud-bottom-center',
      '.hud-bottom-right',
    ];
    const rects = [];
    for (const sel of panelSelectors) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      rects.push({ sel, r });
      if (r.right > window.innerWidth + 2 || r.bottom > window.innerHeight + 2 || r.left < -2 || r.top < -2) {
        overlapWarnings.push(`${sel} clips outside viewport`);
      }
    }
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i].r;
        const b = rects[j].r;
        const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        if (ix > 10 && iy > 10) {
          overlapWarnings.push(`${rects[i].sel} overlaps ${rects[j].sel} (${Math.round(ix)}x${Math.round(iy)}px)`);
        }
      }
    }

    const titleHidden = !titleEl || titleEl.classList.contains('hidden') || window.getComputedStyle(titleEl).display === 'none';
    const hudVisible = Boolean(hudEl && !hudEl.classList.contains('hidden') && window.getComputedStyle(hudEl).display !== 'none');

    return {
      activeGfxBadge: badgeBtn ? badgeBtn.textContent?.trim() || '' : '',
      titleOverlayHidden: titleHidden,
      hudVisible,
      canvasSize: canvas ? { width: canvas.width, height: canvas.height } : null,
      webglRenderer,
      fpsEstimate: avgMs > 0 ? +(1000 / avgMs).toFixed(1) : 0,
      frameTimeP95Ms: +p95Ms.toFixed(1),
      sampledFrames: sorted.length,
      overlapWarnings,
    };
  });
}

async function performMotionSequence(page) {
  await page.mouse.move(640, 360);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(700);
  await page.mouse.move(760, 340, { steps: 10 });
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(550);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(250);
}

async function captureMedia() {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--no-sandbox',
    ],
  });

  const shots = [];
  const videoTmpDir = path.join(OUT_DIR, '.video-tmp');
  if (RECORD_VIDEO) fs.mkdirSync(videoTmpDir, { recursive: true });

  const telemetry = {
    capturedAt: new Date().toISOString(),
    targetUrl: TARGET_URL,
    videoRecorded: false,
    videoFile: null,
    videoBytes: 0,
    activeGfxBadges: {},
    consoleErrors: [],
    pageErrors: [],
    failedRequests: [],
    externalRequests: [],
    hudOverlapWarnings: [],
    fpsEstimate: 0,
    frameTimeP95Ms: 0,
    webglRenderer: 'unknown',
    titleOverlayHidden: false,
    hudVisible: false,
    motionFrameChanged: false,
    frameHashes: {},
  };

  let videoPath = null;

  try {
    // 1. LOW tier baseline (isolated context)
    const lowCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const lowPage = await lowCtx.newPage();
    lowPage.setDefaultTimeout(20000);
    attachPageMonitors(lowPage, telemetry);
    await lowPage.addInitScript(() => {
      window.localStorage.setItem('dv_graphics_tier', 'low');
    });
    await lowPage.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });
    await lowPage.waitForTimeout(2200);
    await enterRealm(lowPage, 'ramayan');
    await lowPage.waitForTimeout(1400);
    const lowProbe = await collectRuntimeProbe(lowPage);
    telemetry.activeGfxBadges.low = lowProbe.activeGfxBadge;
    const lowFile = path.join(OUT_DIR, 'treta-low.png');
    const lowBuf = await lowPage.screenshot({ path: lowFile });
    telemetry.frameHashes['treta-low.png'] = hashBuffer(lowBuf);
    shots.push({ name: 'treta-low.png', label: `LOW tier baseline (Treta) [${lowProbe.activeGfxBadge || 'no badge'}]`, path: lowFile });
    await lowCtx.close();

    // 2. ULTRA tier + continuous screen recording (movement, combat VFX, realm switch)
    const ultraCtx = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: RECORD_VIDEO ? { dir: videoTmpDir, size: { width: 1280, height: 720 } } : undefined,
    });
    const ultraPage = await ultraCtx.newPage();
    ultraPage.setDefaultTimeout(20000);
    attachPageMonitors(ultraPage, telemetry);
    await ultraPage.addInitScript(() => {
      window.localStorage.setItem('dv_graphics_tier', 'ultra');
    });
    await ultraPage.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });
    await ultraPage.waitForTimeout(2200);
    await enterRealm(ultraPage, 'ramayan');
    await ultraPage.waitForTimeout(2000);

    const ultraProbe = await collectRuntimeProbe(ultraPage);
    telemetry.activeGfxBadges.ultra = ultraProbe.activeGfxBadge;
    telemetry.fpsEstimate = ultraProbe.fpsEstimate;
    telemetry.frameTimeP95Ms = ultraProbe.frameTimeP95Ms;
    telemetry.webglRenderer = ultraProbe.webglRenderer;
    telemetry.titleOverlayHidden = ultraProbe.titleOverlayHidden;
    telemetry.hudVisible = ultraProbe.hudVisible;
    telemetry.hudOverlapWarnings = ultraProbe.overlapWarnings;

    const ultraFile = path.join(OUT_DIR, 'treta-ultra.png');
    const ultraBuf = await ultraPage.screenshot({ path: ultraFile });
    telemetry.frameHashes['treta-ultra.png'] = hashBuffer(ultraBuf);
    shots.push({ name: 'treta-ultra.png', label: `ULTRA tier (Treta) [${ultraProbe.activeGfxBadge || 'no badge'}]`, path: ultraFile });

    // Movement + camera pan frame for temporal verification
    await performMotionSequence(ultraPage);
    const motionFile = path.join(OUT_DIR, 'treta-motion.png');
    const motionBuf = await ultraPage.screenshot({ path: motionFile });
    telemetry.frameHashes['treta-motion.png'] = hashBuffer(motionBuf);
    telemetry.motionFrameChanged = telemetry.frameHashes['treta-motion.png'] !== telemetry.frameHashes['treta-ultra.png'];
    shots.push({ name: 'treta-motion.png', label: 'ULTRA motion & camera pan (Treta)', path: motionFile });

    // Combat VFX burst capture
    await ultraPage.mouse.move(640, 360);
    await ultraPage.keyboard.press('q').catch(() => {});
    await ultraPage.keyboard.press('Space').catch(() => {});
    await ultraPage.mouse.click(640, 360).catch(() => {});
    await ultraPage.waitForTimeout(380);
    const vfxFile = path.join(OUT_DIR, 'combat-ultra.png');
    const vfxBuf = await ultraPage.screenshot({ path: vfxFile });
    telemetry.frameHashes['combat-ultra.png'] = hashBuffer(vfxBuf);
    shots.push({ name: 'combat-ultra.png', label: 'ULTRA combat/VFX burst', path: vfxFile });

    // Switch to Dvapara Yuga (Kurukshetra) inside the same recording reel
    const switchBtn = ultraPage.locator('#btn-switch-realm');
    if ((await switchBtn.count()) > 0 && (await switchBtn.isVisible().catch(() => false))) {
      await switchBtn.click({ timeout: 3000 }).catch(() => {});
      await ultraPage.waitForTimeout(2200);
    } else {
      await ultraPage.keyboard.press('Tab').catch(() => {});
      await ultraPage.waitForTimeout(2200);
    }
    const dvapProbe = await collectRuntimeProbe(ultraPage);
    telemetry.activeGfxBadges.dvapara = dvapProbe.activeGfxBadge;
    const dvapFile = path.join(OUT_DIR, 'dvapara-ultra.png');
    const dvapBuf = await ultraPage.screenshot({ path: dvapFile });
    telemetry.frameHashes['dvapara-ultra.png'] = hashBuffer(dvapBuf);
    shots.push({ name: 'dvapara-ultra.png', label: `ULTRA tier (Dvapara / Kurukshetra) [${dvapProbe.activeGfxBadge || 'no badge'}]`, path: dvapFile });

    const videoHandle = RECORD_VIDEO ? ultraPage.video() : null;
    await ultraCtx.close();

    if (videoHandle) {
      const targetVideo = path.join(OUT_DIR, 'eyes-recording.webm');
      await videoHandle.saveAs(targetVideo);
      if (fs.existsSync(targetVideo)) {
        const stat = fs.statSync(targetVideo);
        videoPath = targetVideo;
        telemetry.videoRecorded = stat.size > 0;
        telemetry.videoFile = 'eyes-recording.webm';
        telemetry.videoBytes = stat.size;
      }
    }
  } finally {
    await browser.close();
    if (fs.existsSync(videoTmpDir)) {
      fs.rmSync(videoTmpDir, { recursive: true, force: true });
    }
  }

  // Deduplicate noisy lists
  telemetry.consoleErrors = [...new Set(telemetry.consoleErrors)].slice(0, 10);
  telemetry.pageErrors = [...new Set(telemetry.pageErrors)].slice(0, 10);
  telemetry.failedRequests = [...new Set(telemetry.failedRequests)].slice(0, 10);
  telemetry.externalRequests = [...new Set(telemetry.externalRequests)].slice(0, 10);

  return { shots, videoPath, telemetry };
}

function buildVisionPrompt(bibleText, telemetry, srcFiles, publicModels, includeVideo) {
  return [
    `You are the Senior 3D Art Director and QA Director for ${APP_NAME}.`,
    includeVideo
      ? 'Inspect the attached live WebGL screenshots AND the continuous WebM screen recording (movement, camera pan, combat VFX, and realm switch) against this Art Direction Bible:'
      : 'Inspect the attached live WebGL screenshots (including before/after motion capture) against this Art Direction Bible:',
    '',
    bibleText,
    '',
    'Live Runtime Telemetry:',
    JSON.stringify({
      fpsEstimate: telemetry.fpsEstimate,
      frameTimeP95Ms: telemetry.frameTimeP95Ms,
      activeGfxBadges: telemetry.activeGfxBadges,
      titleOverlayHidden: telemetry.titleOverlayHidden,
      hudVisible: telemetry.hudVisible,
      motionFrameChanged: telemetry.motionFrameChanged,
      videoRecorded: telemetry.videoRecorded,
      videoBytes: telemetry.videoBytes,
      hudOverlapWarnings: telemetry.hudOverlapWarnings,
      consoleErrors: telemetry.consoleErrors,
      pageErrors: telemetry.pageErrors,
      externalRequests: telemetry.externalRequests,
    }),
    '',
    'Repository Grounding Rules (STRICT):',
    `- Only cite real source files from this exact list in \`topFixes[].targetFile\`: ${srcFiles.join(', ') || '(none)'}`,
    `- Existing .glb/.gltf files in public/models/: ${publicModels.length > 0 ? publicModels.join(', ') : 'NONE (do NOT tell the engine to load nonexistent .glb files; suggest concrete procedural/shader/geometry/CSS improvements instead!)'}`,
    '- Keep Treta Yuga (Ramayana) and Dvapara Yuga (Mahabharata) strictly separated in every fix.',
    '- Be brutally honest. Call out toy silhouettes, flat ambient lighting, UI/HUD overlaps, frozen frames, stuttering motion, or VFX blowouts.',
    '',
    'Respond ONLY with valid JSON matching this exact shape (no markdown fences, no trailing commas):',
    '{',
    '  "scores": { "silhouette": 0, "lightingContrast": 0, "colorHarmony": 0, "pbrDepth": 0, "vfxPolish": 0, "motionAndCamera": 0, "uiReadability": 0, "overall": 0 },',
    '  "toySignals": ["specific visual flaw..."],',
    '  "motionSignals": ["specific animation, camera, frame-pacing, or transition observation..."],',
    '  "strengths": ["what genuinely looks strong..."],',
    '  "topFixes": [',
    '    { "targetFile": "exact/path/from/list.ts", "title": "concise upgrade title", "spec": "exact concrete visual/motion/UI change" }',
    '  ]',
    '}',
  ].join('\n');
}

async function requestGeminiVision(parts, model, apiKey) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  return fetchWithRetry(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 2560,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            scores: {
              type: 'OBJECT',
              properties: {
                silhouette: { type: 'NUMBER' },
                lightingContrast: { type: 'NUMBER' },
                colorHarmony: { type: 'NUMBER' },
                pbrDepth: { type: 'NUMBER' },
                vfxPolish: { type: 'NUMBER' },
                motionAndCamera: { type: 'NUMBER' },
                uiReadability: { type: 'NUMBER' },
                overall: { type: 'NUMBER' },
              },
              required: [...SCORE_KEYS, 'overall'],
            },
            toySignals: { type: 'ARRAY', items: { type: 'STRING' } },
            motionSignals: { type: 'ARRAY', items: { type: 'STRING' } },
            strengths: { type: 'ARRAY', items: { type: 'STRING' } },
            topFixes: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  targetFile: { type: 'STRING' },
                  title: { type: 'STRING' },
                  spec: { type: 'STRING' },
                },
                required: ['targetFile', 'title', 'spec'],
              },
            },
          },
          required: ['scores', 'toySignals', 'motionSignals', 'strengths', 'topFixes'],
        },
      },
    }),
  });
}

async function callGeminiVision(shots, videoPath, telemetry, bibleText) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing.');
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const srcFiles = listSrcFiles(ROOT);
  const publicModels = listPublicModels(ROOT);
  const canAttachVideo = Boolean(
    SEND_VIDEO_TO_GEMINI &&
      videoPath &&
      fs.existsSync(videoPath) &&
      telemetry.videoBytes > 0 &&
      telemetry.videoBytes <= MAX_VIDEO_BYTES_FOR_GEMINI,
  );

  const buildParts = (includeVideo) => {
    const parts = [{ text: buildVisionPrompt(bibleText, telemetry, srcFiles, publicModels, includeVideo) }];
    for (const s of shots) {
      const b64 = fs.readFileSync(s.path).toString('base64');
      parts.push({ text: `Screenshot: ${s.label}` });
      parts.push({ inline_data: { mime_type: 'image/png', data: b64 } });
    }
    if (includeVideo && videoPath) {
      parts.push({ text: 'Screen recording (WebM): entering Treta Yuga, camera/movement pan, combat VFX pulse, switching to Dvapara Yuga.' });
      parts.push({ inline_data: { mime_type: 'video/webm', data: fs.readFileSync(videoPath).toString('base64') } });
    }
    return parts;
  };

  let res;
  let videoAttachedToGemini = canAttachVideo;
  if (canAttachVideo) {
    try {
      res = await requestGeminiVision(buildParts(true), model, apiKey);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/400|413|415|unsupported|video|mime/i.test(msg)) {
        console.warn(`Video attachment rejected by Gemini (${msg.slice(0, 140)}); falling back to screenshots + telemetry.`);
        videoAttachedToGemini = false;
        res = await requestGeminiVision(buildParts(false), model, apiKey);
      } else {
        throw err;
      }
    }
  } else {
    res = await requestGeminiVision(buildParts(false), model, apiKey);
  }

  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const parsed = sanitizeCritiqueJson(raw);
  if (!parsed.ok) {
    console.warn('JSON parse failed on Gemini Vision output, saving fallback:', parsed.error);
    return {
      scores: normalizeScores({}, SCORE_KEYS),
      toySignals: [`Malformed JSON from Gemini Vision: ${parsed.error}`],
      motionSignals: [],
      strengths: [],
      topFixes: [],
      invalidFixes: [],
      videoAttachedToGemini,
      model,
    };
  }

  const rawFixes = Array.isArray(parsed.data.topFixes) ? parsed.data.topFixes : [];
  const validFixes = [];
  const invalidFixes = [];
  for (const fix of rawFixes) {
    const check = validateTargetFile(ROOT, fix?.targetFile);
    if (check.ok) {
      validFixes.push({
        targetFile: check.normalized,
        title: String(fix.title || '').trim(),
        spec: String(fix.spec || '').trim(),
      });
    } else {
      invalidFixes.push({
        targetFile: String(fix?.targetFile || ''),
        title: String(fix?.title || ''),
        reason: check.reason,
      });
    }
  }

  return {
    scores: normalizeScores(parsed.data.scores, SCORE_KEYS),
    toySignals: Array.isArray(parsed.data.toySignals) ? parsed.data.toySignals.map(String) : [],
    motionSignals: Array.isArray(parsed.data.motionSignals) ? parsed.data.motionSignals.map(String) : [],
    strengths: Array.isArray(parsed.data.strengths) ? parsed.data.strengths.map(String) : [],
    topFixes: validFixes,
    invalidFixes,
    videoAttachedToGemini,
    model,
  };
}

function writeReport(critique, shots, telemetry, ingestStats) {
  const s = critique.scores || {};
  const lines = [
    `# ${APP_NAME} Cloud Brain — Visual & Motion Critique`,
    '',
    `**Overall Score:** \`${s.overall ?? '?'}/10\` (Target: \`>= 8/10\`)`,
    `**Model:** \`${critique.model || 'n/a'}\` · **Video Recorded:** \`${telemetry.videoRecorded ? `yes (${(telemetry.videoBytes / 1024).toFixed(0)} KB)` : 'no'}\` · **Video Sent to Gemini:** \`${critique.videoAttachedToGemini ? 'yes' : 'no'}\``,
    '',
    '| Metric | Score |',
    '| --- | --- |',
    `| Silhouette | ${s.silhouette ?? '?'}/10 |`,
    `| Lighting Contrast | ${s.lightingContrast ?? '?'}/10 |`,
    `| Color Harmony | ${s.colorHarmony ?? '?'}/10 |`,
    `| PBR Depth | ${s.pbrDepth ?? '?'}/10 |`,
    `| VFX Polish | ${s.vfxPolish ?? '?'}/10 |`,
    `| Motion & Camera | ${s.motionAndCamera ?? '?'}/10 |`,
    `| UI Readability | ${s.uiReadability ?? '?'}/10 |`,
    '',
    '## Runtime Telemetry',
    `- **FPS Estimate:** \`${telemetry.fpsEstimate}\` (p95 frame time: \`${telemetry.frameTimeP95Ms} ms\`)`,
    `- **WebGL Renderer:** \`${telemetry.webglRenderer}\``,
    `- **Active GFX Badges:** \`${JSON.stringify(telemetry.activeGfxBadges)}\``,
    `- **Title Hidden / HUD Visible:** \`${telemetry.titleOverlayHidden}\` / \`${telemetry.hudVisible}\``,
    `- **Motion Frame Changed:** \`${telemetry.motionFrameChanged}\``,
    `- **Console / Page Errors:** \`${telemetry.consoleErrors.length}\` / \`${telemetry.pageErrors.length}\``,
    `- **External Requests:** \`${telemetry.externalRequests.length > 0 ? telemetry.externalRequests.join(', ') : 'none (offline clean)'}\``,
    `- **HUD Overlap Warnings:** \`${telemetry.hudOverlapWarnings.length > 0 ? telemetry.hudOverlapWarnings.join(' | ') : 'none'}\``,
    `- **Brain Queue Ingestion:** \`+${ingestStats.curiosityAdded} curiosity\`, \`+${ingestStats.ticketsAdded} ticket(s)\`, \`${critique.invalidFixes?.length || 0} invalid path(s) blocked\``,
    '',
    '## Captured Media',
    ...shots.map((sh) => `- \`${sh.name}\` — ${sh.label}`),
    ...(telemetry.videoFile ? [`- \`${telemetry.videoFile}\` — Continuous WebM screen recording`] : []),
    '',
    '## Toy / Weak Visual Signals to Eliminate',
    ...(critique.toySignals || []).map((t) => `- ${t}`),
    '',
    '## Motion, Camera & Recording Observations',
    ...(critique.motionSignals || []).map((t) => `- ${t}`),
    '',
    '## What Already Works',
    ...(critique.strengths || []).map((t) => `- ${t}`),
    '',
    '## Grounded High-Impact Fixes (Verified Paths Only)',
    ...(critique.topFixes || []).map(
      (f, i) => `${i + 1}. **${f.title}** (\`${f.targetFile}\`) — ${f.spec}`,
    ),
    '',
  ];
  const md = lines.join('\n');
  fs.writeFileSync(path.join(OUT_DIR, 'critique.md'), md, 'utf8');
  return md;
}

function appendLog(critique, telemetry) {
  let log = [];
  if (fs.existsSync(LOG_PATH)) {
    try {
      log = JSON.parse(fs.readFileSync(LOG_PATH, 'utf8'));
      if (!Array.isArray(log)) log = [];
    } catch {
      log = [];
    }
  }
  const prev = log.length > 0 ? log[log.length - 1] : null;
  const prevOverall = Number(prev?.scores?.overall);
  const overallDelta = Number.isFinite(prevOverall) && critique.scores.overall > 0
    ? +(critique.scores.overall - prevOverall).toFixed(1)
    : null;

  log.push({
    date: new Date().toISOString(),
    sha: (process.env.GITHUB_SHA || 'local').slice(0, 7),
    scores: critique.scores,
    overallDelta,
    videoRecorded: telemetry.videoRecorded,
    videoAttachedToGemini: critique.videoAttachedToGemini,
    fpsEstimate: telemetry.fpsEstimate,
    motionFrameChanged: telemetry.motionFrameChanged,
    consoleErrorCount: telemetry.consoleErrors.length + telemetry.pageErrors.length,
    toySignals: (critique.toySignals || []).slice(0, 5),
    motionSignals: (critique.motionSignals || []).slice(0, 4),
    topFixes: (critique.topFixes || []).slice(0, 3),
  });
  log = log.slice(-30);
  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.writeFileSync(LOG_PATH, JSON.stringify(log, null, 2) + '\n', 'utf8');
  return overallDelta;
}

async function main() {
  const preview = EXTERNAL_URL ? null : startPreviewServer();

  try {
    await waitForServer(TARGET_URL);
    console.log(`Target ready (${TARGET_URL}). Capturing screenshots${RECORD_VIDEO ? ' + WebM screen recording' : ''} + runtime telemetry...`);
    const { shots, videoPath, telemetry } = await captureMedia();
    fs.writeFileSync(path.join(OUT_DIR, 'telemetry.json'), JSON.stringify(telemetry, null, 2) + '\n', 'utf8');
    console.log(
      `Captured ${shots.length} screenshot(s), video=${telemetry.videoRecorded ? `${telemetry.videoFile} (${(telemetry.videoBytes / 1024).toFixed(0)} KB)` : 'none'}, fps=${telemetry.fpsEstimate}, errors=${telemetry.consoleErrors.length + telemetry.pageErrors.length}.`,
    );

    if (!process.env.GEMINI_API_KEY) {
      console.log('No GEMINI_API_KEY set; saved screenshots, screen recording, and telemetry without Vision call.');
      if (INGEST_TO_BRAIN && (telemetry.consoleErrors.length > 0 || telemetry.pageErrors.length > 0 || telemetry.hudOverlapWarnings.length > 0)) {
        ingestSensoryFindings(ROOT, {
          source: 'eyes',
          runtimeErrors: [...telemetry.pageErrors, ...telemetry.consoleErrors],
          signals: telemetry.hudOverlapWarnings,
        });
      }
      return;
    }

    const bibleText = fs.existsSync(BIBLE_PATH) ? fs.readFileSync(BIBLE_PATH, 'utf8') : '';
    const critique = await callGeminiVision(shots, videoPath, telemetry, bibleText);
    const overallDelta = appendLog(critique, telemetry);

    let ingestStats = { curiosityAdded: 0, ticketsAdded: 0, skippedFixes: [] };
    if (INGEST_TO_BRAIN && !EXTERNAL_URL) {
      ingestStats = ingestSensoryFindings(ROOT, {
        source: 'eyes',
        runtimeErrors: [...telemetry.pageErrors, ...telemetry.consoleErrors],
        signals: [...critique.toySignals, ...critique.motionSignals],
        topFixes: critique.topFixes,
        defaultTrack: 'threejs_low_vram',
        maxPendingPerSource: 3,
        prepend: true,
      });
    }

    updateSensorySnapshot(path.join(ROOT, 'study'), {
      eyes: {
        updatedAt: new Date().toISOString(),
        overall: critique.scores.overall,
        overallDelta,
        videoRecorded: telemetry.videoRecorded,
        videoAttachedToGemini: critique.videoAttachedToGemini,
        fpsEstimate: telemetry.fpsEstimate,
        motionFrameChanged: telemetry.motionFrameChanged,
        consoleErrorCount: telemetry.consoleErrors.length + telemetry.pageErrors.length,
        hudOverlapCount: telemetry.hudOverlapWarnings.length,
        curiosityAdded: ingestStats.curiosityAdded,
        ticketsAdded: ingestStats.ticketsAdded,
      },
    });

    const md = writeReport(critique, shots, telemetry, ingestStats);
    console.log(md);

    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n', 'utf8');
    }
  } finally {
    stopPreviewServer(preview);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});