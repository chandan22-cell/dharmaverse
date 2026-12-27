import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'artifacts', 'eyes');
const BIBLE_PATH = path.join(ROOT, 'study', 'art-direction-bible.md');
const LOG_PATH = path.join(ROOT, 'study', 'visual-critique-log.json');
const PORT = 4173;
const URL = `http://127.0.0.1:${PORT}/`;

fs.mkdirSync(OUT_DIR, { recursive: true });

function waitForServer(url, timeoutMs = 20000) {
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

async function captureShots() {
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
  try {
    // 1. LOW tier baseline (isolated context)
    const lowCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const lowPage = await lowCtx.newPage();
    lowPage.setDefaultTimeout(20000);
    await lowPage.addInitScript(() => {
      window.localStorage.setItem('dv_graphics_tier', 'low');
    });
    await lowPage.goto(URL, { waitUntil: 'domcontentloaded' });
    await lowPage.waitForTimeout(2500);
    await enterRealm(lowPage, 'ramayan');
    await lowPage.waitForTimeout(1500);
    const lowFile = path.join(OUT_DIR, 'treta-low.png');
    await lowPage.screenshot({ path: lowFile });
    shots.push({ name: 'treta-low.png', label: 'LOW tier baseline (Treta)', path: lowFile });
    await lowCtx.close();

    // 2. ULTRA tier (fresh isolated context so addInitScript never reverts to low)
    const ultraCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const ultraPage = await ultraCtx.newPage();
    ultraPage.setDefaultTimeout(20000);
    await ultraPage.addInitScript(() => {
      window.localStorage.setItem('dv_graphics_tier', 'ultra');
    });
    await ultraPage.goto(URL, { waitUntil: 'domcontentloaded' });
    await ultraPage.waitForTimeout(2500);
    await enterRealm(ultraPage, 'ramayan');
    await ultraPage.waitForTimeout(2400);
    const ultraFile = path.join(OUT_DIR, 'treta-ultra.png');
    await ultraPage.screenshot({ path: ultraFile });
    shots.push({ name: 'treta-ultra.png', label: 'ULTRA tier (Treta)', path: ultraFile });

    // 3. Trigger combat/pulse for VFX capture
    await ultraPage.mouse.move(640, 360);
    await ultraPage.keyboard.press('q').catch(() => {});
    await ultraPage.keyboard.press('Space').catch(() => {});
    await ultraPage.mouse.click(640, 360).catch(() => {});
    await ultraPage.waitForTimeout(350);
    const vfxFile = path.join(OUT_DIR, 'combat-ultra.png');
    await ultraPage.screenshot({ path: vfxFile });
    shots.push({ name: 'combat-ultra.png', label: 'ULTRA combat/VFX shot', path: vfxFile });
    await ultraCtx.close();

    // 4. Separate Dvapara Yuga (Kurukshetra) ULTRA capture
    const dvapCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const dvapPage = await dvapCtx.newPage();
    dvapPage.setDefaultTimeout(20000);
    await dvapPage.addInitScript(() => {
      window.localStorage.setItem('dv_graphics_tier', 'ultra');
    });
    await dvapPage.goto(URL, { waitUntil: 'domcontentloaded' });
    await dvapPage.waitForTimeout(2500);
    await enterRealm(dvapPage, 'mahabharat');
    await dvapPage.waitForTimeout(2400);
    const dvapFile = path.join(OUT_DIR, 'dvapara-ultra.png');
    await dvapPage.screenshot({ path: dvapFile });
    shots.push({ name: 'dvapara-ultra.png', label: 'ULTRA tier (Dvapara / Kurukshetra)', path: dvapFile });
    await dvapCtx.close();
  } finally {
    await browser.close();
  }
  return shots;
}

async function callGeminiVision(shots, bibleText) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing.');
  }

  const parts = [
    {
      text: [
        'You are the Senior 3D Art Director for DharmaVerse.',
        'Inspect the attached live WebGL screenshots against this Art Direction Bible:',
        '',
        bibleText,
        '',
        'Be brutally honest. Do NOT flatter. If anything still looks like a toy, children\'s game, primitive box, washed-out flat scene, or broken UI overlay, call it out clearly.',
        'Respond ONLY with valid JSON matching this exact shape (no markdown fences):',
        '{',
        '  "scores": { "silhouette": 0, "lightingContrast": 0, "colorHarmony": 0, "pbrDepth": 0, "vfxPolish": 0, "overall": 0 },',
        '  "toySignals": ["specific visual flaw..."],',
        '  "strengths": ["what genuinely looks strong..."],',
        '  "topFixes": [',
        '    { "targetFile": "src/game/worldBuilder.ts", "title": "concise upgrade title", "spec": "exact concrete visual change" }',
        '  ]',
        '}',
      ].join('\n'),
    },
  ];

  for (const s of shots) {
    const b64 = fs.readFileSync(s.path).toString('base64');
    parts.push({ text: `Screenshot: ${s.label}` });
    parts.push({ inline_data: { mime_type: 'image/png', data: b64 } });
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 2048,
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
                overall: { type: 'NUMBER' },
              },
              required: ['silhouette', 'lightingContrast', 'colorHarmony', 'pbrDepth', 'vfxPolish', 'overall'],
            },
            toySignals: { type: 'ARRAY', items: { type: 'STRING' } },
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
          required: ['scores', 'toySignals', 'strengths', 'topFixes'],
        },
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Gemini Vision HTTP ${res.status}: ${body.slice(0, 400)}`);
  }

  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  let cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  const sIdx = cleaned.indexOf('{');
  const eIdx = cleaned.lastIndexOf('}');
  if (sIdx !== -1 && eIdx > sIdx) cleaned = cleaned.slice(sIdx, eIdx + 1);
  // Strip trailing commas before } or ] that occasionally trip JSON.parse
  cleaned = cleaned.replace(/,\s*([}\]])/g, '$1');
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    console.warn('JSON.parse failed on Gemini Vision output, saving fallback:', err.message);
    return {
      scores: { silhouette: 0, lightingContrast: 0, colorHarmony: 0, pbrDepth: 0, vfxPolish: 0, overall: 0 },
      toySignals: [`Malformed JSON from Gemini Vision: ${err.message}`],
      topFixes: [],
      rawSnippet: cleaned.slice(0, 600),
    };
  }
}

function enqueueVisualFixes(critique, sha) {
  const queuePath = path.join(ROOT, 'study', 'implementation-queue.json');
  if (!fs.existsSync(queuePath) || !Array.isArray(critique.topFixes)) return 0;

  let queue = [];
  try {
    queue = JSON.parse(fs.readFileSync(queuePath, 'utf8'));
    if (!Array.isArray(queue)) return 0;
  } catch {
    return 0;
  }

  const activeVisual = queue.filter(
    (t) => t.track === 'visual_art_direction' && (t.status === 'pending' || !t.status),
  ).length;
  if (activeVisual >= 3) {
    console.log(`Visual queue already has ${activeVisual} pending tickets; skipping enqueue.`);
    return 0;
  }

  let added = 0;
  for (const fix of critique.topFixes) {
    if (activeVisual + added >= 3) break;
    const targetFile = String(fix?.targetFile || '').trim();
    const title = String(fix?.title || '').trim();
    const spec = String(fix?.spec || '').trim();
    if (!targetFile || !title || !spec) continue;
    // Only enqueue files that actually exist in the repo (blocks hallucinated paths)
    if (!targetFile.startsWith('src/') || !fs.existsSync(path.join(ROOT, targetFile))) {
      console.log(`Skipping visual fix with missing/invalid targetFile: ${targetFile}`);
      continue;
    }
    const dup = queue.some(
      (t) =>
        t.targetFile === targetFile &&
        String(t.title || '').toLowerCase() === title.toLowerCase() &&
        (t.status === 'pending' || t.status === 'pr_opened'),
    );
    if (dup) continue;

    const id = `tkt-vis-${Date.now().toString(36).slice(-5)}${added}`;
    queue.unshift({
      id,
      track: 'visual_art_direction',
      targetFile,
      title,
      description: `${spec} (Auto-queued by Cloud Brain Eyes from sha ${sha}, overall ${critique.scores?.overall ?? '?'}/10).`,
      acceptanceCheck: 'Respect graphicsTiers.ts (keep LOW smooth for 0.5 GB iGPU, push craft in BALANCED/ULTRA), keep each Yuga realm strictly isolated, and pass npx tsc --noEmit && npm run build.',
      sourceTopic: `Cloud Brain Eyes critique (${sha})`,
      status: 'pending',
      attempts: 0,
      createdAt: new Date().toISOString(),
    });
    added++;
  }

  if (added > 0) {
    fs.writeFileSync(queuePath, JSON.stringify(queue, null, 2) + '\n', 'utf8');
    console.log(`Enqueued ${added} visual art-direction ticket(s) into implementation-queue.json.`);
  }
  return added;
}
function writeReport(critique, shots) {
  const s = critique.scores || {};
  const lines = [
    '# DharmaVerse Cloud Brain — Visual Critique',
    '',
    `**Overall Score:** \`${s.overall ?? '?'}/10\` (Target: \`>= 8/10\`)`,
    '',
    '| Metric | Score |',
    '| --- | --- |',
    `| Silhouette | ${s.silhouette ?? '?'}/10 |`,
    `| Lighting Contrast | ${s.lightingContrast ?? '?'}/10 |`,
    `| Color Harmony | ${s.colorHarmony ?? '?'}/10 |`,
    `| PBR Depth | ${s.pbrDepth ?? '?'}/10 |`,
    `| VFX Polish | ${s.vfxPolish ?? '?'}/10 |`,
    '',
    '## Captured Views',
    ...shots.map((sh) => `- \`${sh.name}\` — ${sh.label}`),
    '',
    '## Toy / Weak Signals to Eliminate',
    ...(critique.toySignals || []).map((t) => `- ${t}`),
    '',
    '## What Already Works',
    ...(critique.strengths || []).map((t) => `- ${t}`),
    '',
    '## Top High-Impact Fixes',
    ...(critique.topFixes || []).map(
      (f, i) => `${i + 1}. **${f.title}** (\`${f.targetFile}\`) — ${f.spec}`,
    ),
    '',
  ];
  const md = lines.join('\n');
  fs.writeFileSync(path.join(OUT_DIR, 'critique.md'), md, 'utf8');
  return md;
}

function appendLog(critique) {
  let log = [];
  if (fs.existsSync(LOG_PATH)) {
    try {
      log = JSON.parse(fs.readFileSync(LOG_PATH, 'utf8'));
      if (!Array.isArray(log)) log = [];
    } catch {
      log = [];
    }
  }
  log.push({
    date: new Date().toISOString(),
    sha: (process.env.GITHUB_SHA || 'local').slice(0, 7),
    scores: critique.scores || {},
    toySignals: (critique.toySignals || []).slice(0, 5),
    topFixes: (critique.topFixes || []).slice(0, 3),
  });
  log = log.slice(-30);
  fs.writeFileSync(LOG_PATH, JSON.stringify(log, null, 2) + '\n', 'utf8');
}

async function main() {
  const preview = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    stdio: 'ignore',
    shell: process.platform === 'win32',
  });

  try {
    await waitForServer(URL);
    console.log('Preview server ready. Capturing WebGL screenshots...');
    const shots = await captureShots();
    console.log(`Captured ${shots.length} screenshots.`);

    if (!process.env.GEMINI_API_KEY) {
      console.log('No GEMINI_API_KEY set; saved screenshots without Vision call.');
      return;
    }

    const bibleText = fs.existsSync(BIBLE_PATH) ? fs.readFileSync(BIBLE_PATH, 'utf8') : '';
    const critique = await callGeminiVision(shots, bibleText);
    const md = writeReport(critique, shots);
  enqueueVisualFixes(critique, process.env.GITHUB_SHA?.slice(0, 7) || 'local');
    appendLog(critique);
    console.log(md);

    if (process.env.GITHUB_STEP_SUMMARY) {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n', 'utf8');
    }
  } finally {
    preview.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});