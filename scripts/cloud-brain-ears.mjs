import fs from 'node:fs';
import path from 'node:path';
import {
  fetchWithRetry,
  ingestSensoryFindings,
  listSrcFiles,
  normalizeScores,
  sanitizeCritiqueJson,
  updateSensorySnapshot,
  validateTargetFile,
} from './cloud-brain-lib.mjs';

const ROOT = process.cwd();
const APP_NAME = process.env.EARS_APP_NAME || 'DharmaVerse';
const OUT_DIR = path.resolve(ROOT, process.env.EARS_OUT_DIR || path.join('artifacts', 'ears'));
const LOG_PATH = path.resolve(ROOT, process.env.EARS_LOG_PATH || path.join('study', 'audio-critique-log.json'));
const INPUT_WAV = process.env.EARS_INPUT_WAV || '';
const INGEST_TO_BRAIN = process.env.EARS_INGEST_TO_BRAIN !== 'false';
const SR = 22050;
const SCORE_KEYS = [
  'warmth',
  'cinematicWeight',
  'clarity',
  'dynamics',
  'spatialWidth',
  'harshnessControl',
];

const CUE_SCHEDULE = [
  { name: 'shankha', startSec: 0.2, endSec: 1.75 },
  { name: 'agni_astra', startSec: 1.9, endSec: 2.4 },
  { name: 'vayu_astra', startSec: 2.6, endSec: 3.1 },
  { name: 'brahmastra', startSec: 3.3, endSec: 4.15 },
  { name: 'sudarshana', startSec: 4.3, endSec: 4.9 },
  { name: 'impact_light', startSec: 5.1, endSec: 5.4 },
  { name: 'impact_heavy', startSec: 5.5, endSec: 6.0 },
  { name: 'block_place_break', startSec: 6.2, endSec: 6.75 },
  { name: 'victory_bells', startSec: 7.3, endSec: 8.85 },
];
const TOTAL_SEC = 9.0;

fs.mkdirSync(OUT_DIR, { recursive: true });

function writeStereoWav(filePath, left, right, sampleRate = SR) {
  const numChannels = right ? 2 : 1;
  const numSamples = left.length;
  const bytesPerSample = 2;
  const dataSize = numSamples * numChannels * bytesPerSample;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * numChannels * bytesPerSample, 28);
  buf.writeUInt16LE(numChannels * bytesPerSample, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    buf.writeInt16LE(Math.round(l * 32767), offset);
    offset += 2;
    if (right) {
      const r = Math.max(-1, Math.min(1, right[i]));
      buf.writeInt16LE(Math.round(r * 32767), offset);
      offset += 2;
    }
  }
  fs.writeFileSync(filePath, buf);
}

function parseWavFile(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`Unsupported WAV header in ${filePath}`);
  }
  let pos = 12;
  let numChannels = 1;
  let sampleRate = SR;
  let bitsPerSample = 16;
  let dataStart = -1;
  let dataLen = 0;

  while (pos + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', pos, pos + 4);
    const chunkSize = buf.readUInt32LE(pos + 4);
    pos += 8;
    if (chunkId === 'fmt ') {
      numChannels = buf.readUInt16LE(pos + 2);
      sampleRate = buf.readUInt32LE(pos + 4);
      bitsPerSample = buf.readUInt16LE(pos + 14);
    } else if (chunkId === 'data') {
      dataStart = pos;
      dataLen = Math.min(chunkSize, buf.length - pos);
      break;
    }
    pos += chunkSize + (chunkSize % 2);
  }
  if (dataStart < 0 || bitsPerSample !== 16) {
    throw new Error('Only 16-bit PCM WAV files are supported for EARS_INPUT_WAV.');
  }
  const frames = Math.floor(dataLen / (numChannels * 2));
  const left = new Float32Array(frames);
  const right = numChannels >= 2 ? new Float32Array(frames) : new Float32Array(frames);
  let p = dataStart;
  for (let i = 0; i < frames; i++) {
    const l = buf.readInt16LE(p) / 32768;
    p += 2;
    const r = numChannels >= 2 ? buf.readInt16LE(p) / 32768 : l;
    if (numChannels >= 2) p += 2;
    left[i] = l;
    right[i] = r;
  }
  return { left, right, sampleRate, channels: numChannels };
}

function goertzelPower(samples, freq, sampleRate) {
  if (samples.length < 64 || freq >= sampleRate * 0.49) return 0;
  const winLen = Math.min(2048, samples.length);
  const numWindows = Math.min(8, Math.max(1, Math.floor(samples.length / winLen)));
  const stride = numWindows > 1 ? Math.floor((samples.length - winLen) / (numWindows - 1)) : 0;
  const omega = (2 * Math.PI * freq) / sampleRate;
  const coeff = 2 * Math.cos(omega);
  let totalPower = 0;

  for (let w = 0; w < numWindows; w++) {
    const start = w * stride;
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < winLen; i++) {
      const s = samples[start + i] + coeff * s1 - s2;
      s2 = s1;
      s1 = s;
    }
    const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
    totalPower += Math.max(0, power / (winLen * winLen));
  }
  return totalPower / numWindows;
}

function measureWindow(left, right, startIdx, endIdx) {
  const count = Math.max(1, endIdx - startIdx);
  let peak = 0;
  let sumSq = 0;
  let clipped = 0;
  let sumDc = 0;
  let silent = 0;
  let midSq = 0;
  let sideSq = 0;
  for (let i = startIdx; i < endIdx; i++) {
    const l = left[i];
    const r = right ? right[i] : l;
    const aL = Math.abs(l);
    const aR = Math.abs(r);
    const maxA = Math.max(aL, aR);
    if (maxA > peak) peak = maxA;
    if (aL >= 0.99 || aR >= 0.99) clipped++;
    if (maxA < 0.003) silent++;
    const mono = 0.5 * (l + r);
    const side = 0.5 * (l - r);
    sumDc += mono;
    sumSq += 0.5 * (l * l + r * r);
    midSq += mono * mono;
    sideSq += side * side;
  }
  const rms = Math.sqrt(sumSq / count);
  const peakDb = +(20 * Math.log10(Math.max(peak, 1e-6))).toFixed(2);
  const rmsDb = +(20 * Math.log10(Math.max(rms, 1e-6))).toFixed(2);
  return {
    peakDb,
    rmsDb,
    crestFactorDb: +(peakDb - rmsDb).toFixed(2),
    dcOffset: +(sumDc / count).toFixed(5),
    clippedSamples: clipped,
    silenceRatio: +(silent / count).toFixed(3),
    stereoWidth: midSq + sideSq > 1e-9 ? +(Math.sqrt(sideSq / (midSq + sideSq))).toFixed(3) : 0,
  };
}

function measureTelemetry(left, right, sampleRate, captureMode, includeCueWindows) {
  const overall = measureWindow(left, right, 0, left.length);
  const mono = new Float32Array(left.length);
  for (let i = 0; i < left.length; i++) {
    mono[i] = 0.5 * (left[i] + (right ? right[i] : left[i]));
  }

  const bandFreqs = {
    subBass: [35, 55, 72],
    lowMid: [110, 165, 240, 330],
    mid: [520, 880, 1300, 1800],
    presence: [2400, 3600, 4800],
    air: [6500, 8500],
  };
  const rawBands = {};
  let totalBandPower = 0;
  for (const [band, freqs] of Object.entries(bandFreqs)) {
    const p = freqs.reduce((acc, f) => acc + goertzelPower(mono, f, sampleRate), 0) / freqs.length;
    rawBands[band] = p;
    totalBandPower += p;
  }
  const spectralBalance = {};
  for (const [band, p] of Object.entries(rawBands)) {
    spectralBalance[band] = totalBandPower > 0 ? +((p / totalBandPower) * 100).toFixed(1) : 0;
  }

  const perCue = includeCueWindows
    ? CUE_SCHEDULE.map((cue) => {
        const sIdx = Math.min(left.length - 1, Math.floor(cue.startSec * sampleRate));
        const eIdx = Math.min(left.length, Math.max(sIdx + 1, Math.floor(cue.endSec * sampleRate)));
        const w = measureWindow(left, right, sIdx, eIdx);
        return {
          name: cue.name,
          startSec: cue.startSec,
          endSec: cue.endSec,
          peakDb: w.peakDb,
          rmsDb: w.rmsDb,
          crestFactorDb: w.crestFactorDb,
          clippedSamples: w.clippedSamples,
        };
      })
    : [];

  return {
    capturedAt: new Date().toISOString(),
    captureMode,
    sampleRate,
    channels: right ? 2 : 1,
    durationSec: +(left.length / sampleRate).toFixed(2),
    ...overall,
    spectralBalance,
    perCue,
  };
}

function synthFallbackStereo() {
  const total = Math.floor(SR * TOTAL_SEC);
  const left = new Float32Array(total);
  const right = new Float32Array(total);

  // Subtle tanpura-inspired root + fifth drone across the full reel
  for (let i = 0; i < total; i++) {
    const t = i / SR;
    const root = t < 6.9 ? 110 : 98;
    const drone = (0.04 * Math.sin(2 * Math.PI * root * t) + 0.025 * Math.sin(2 * Math.PI * root * 1.5 * t)) * 0.7;
    left[i] += drone * 0.96;
    right[i] += drone * 1.04;
  }

  // Shankha conch swell (0.2s - 1.65s)
  const sOff = Math.floor(SR * 0.2);
  for (let i = 0; i < Math.floor(SR * 1.45); i++) {
    const t = i / SR;
    const f = 192 + Math.min(1, t / 0.22) * 56;
    const env = Math.min(1, t / 0.18) * Math.exp(-Math.max(0, t - 0.35) * 2.0);
    const tone = (0.55 * Math.sin(2 * Math.PI * f * t) + 0.26 * Math.sin(2 * Math.PI * f * 2 * t)) * env * 0.36;
    left[sOff + i] += tone * 0.95;
    right[sOff + i] += tone * 1.05;
  }

  // Heavy impact (5.5s - 6.0s)
  const iOff = Math.floor(SR * 5.5);
  for (let i = 0; i < Math.floor(SR * 0.45); i++) {
    const t = i / SR;
    const f = 32 + 83 * Math.exp(-t * 14);
    const env = Math.exp(-t * 6.5);
    const crack = Math.exp(-t * 38) * (Math.random() * 2 - 1) * 0.28;
    const hit = (Math.sin(2 * Math.PI * f * t) * env * 0.6 + crack) * 0.72;
    left[iOff + i] += hit;
    right[iOff + i] += hit * 0.98;
  }

  // Victory bells (7.3s - 8.7s)
  const notes = [261.63, 329.63, 392.0, 523.25];
  notes.forEach((freq, idx) => {
    const off = Math.floor(SR * (7.3 + idx * 0.16));
    const len = Math.floor(SR * 0.9);
    for (let i = 0; i < len && off + i < total; i++) {
      const t = i / SR;
      const env = Math.min(1, t / 0.025) * Math.exp(-t * 3.8);
      const bell = (Math.sin(2 * Math.PI * freq * t) + 0.25 * Math.sin(2 * Math.PI * freq * 2.01 * t)) * env * 0.2;
      const pan = 0.7 + idx * 0.15;
      left[off + i] += bell * (1.2 - pan * 0.4);
      right[off + i] += bell * (0.6 + pan * 0.4);
    }
  });

  return { left, right, sampleRate: SR, captureMode: 'node-fallback' };
}

async function renderRealAudioWithPlaywright() {
  const audioEntry = path.join(ROOT, 'src', 'game', 'audio.ts');
  if (!fs.existsSync(audioEntry)) {
    throw new Error('src/game/audio.ts not found');
  }

  const [{ build }, { chromium }] = await Promise.all([
    import('vite'),
    import('playwright'),
  ]);

  const tmpDir = path.join(OUT_DIR, '.bundle-tmp');
  fs.mkdirSync(tmpDir, { recursive: true });
  const wrapperPath = path.join(tmpDir, 'entry.ts');
  fs.writeFileSync(
    wrapperPath,
    `import { SoundEngine } from ${JSON.stringify(audioEntry)};\n(window as unknown as { __DV_SoundEngine: typeof SoundEngine }).__DV_SoundEngine = SoundEngine;\n`,
    'utf8',
  );

  let bundleCode = '';
  try {
    await build({
      root: ROOT,
      logLevel: 'silent',
      build: {
        outDir: tmpDir,
        emptyOutDir: false,
        copyPublicDir: false,
        sourcemap: false,
        minify: false,
        lib: {
          entry: wrapperPath,
          name: 'DVAudioHarness',
          formats: ['iife'],
          fileName: () => 'audio-harness.js',
        },
      },
    });
    bundleCode = fs.readFileSync(path.join(tmpDir, 'audio-harness.js'), 'utf8');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox'],
  });

  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.setContent('<!doctype html><html><body></body></html>');
    await page.addScriptTag({ content: bundleCode });

    const rendered = await page.evaluate(async ({ sr, totalSec }) => {
      const SoundEngine = window.__DV_SoundEngine;
      if (!SoundEngine) throw new Error('SoundEngine missing from harness bundle');

      const length = Math.floor(sr * totalSec);
      const offline = new OfflineAudioContext(2, length, sr);
      let virtualTime = 0;

      const ctxProxy = new Proxy(offline, {
        get(target, prop) {
          if (prop === 'currentTime') return virtualTime;
          if (prop === 'state') return 'running';
          if (prop === 'resume' || prop === 'close') return () => Promise.resolve();
          const val = target[prop];
          return typeof val === 'function' ? val.bind(target) : val;
        },
      });

      window.AudioContext = function AudioContextShim() {
        return ctxProxy;
      };
      window.webkitAudioContext = window.AudioContext;

      const engine = new SoundEngine();
      virtualTime = 0.0;
      engine.unlock();
      engine.setRealm('ramayan');

      virtualTime = 0.2;
      engine.playShankha();

      virtualTime = 1.9;
      engine.playAstra('agni');
      virtualTime = 2.6;
      engine.playAstra('vayu');
      virtualTime = 3.3;
      engine.playAstra('brahmastra');
      virtualTime = 4.3;
      engine.playAstra('sudarshana');

      virtualTime = 5.1;
      engine.playImpact(false);
      virtualTime = 5.5;
      engine.playImpact(true);

      virtualTime = 6.2;
      engine.playBlock(true);
      virtualTime = 6.5;
      engine.playBlock(false);

      virtualTime = 6.9;
      engine.setRealm('mahabharat');

      virtualTime = 7.3;
      engine.playVictory();

      const buf = await offline.startRendering();
      const ch0 = buf.getChannelData(0);
      const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;

      // Return compact base64 int16 buffers to avoid slow JSON number arrays
      const toBase64Int16 = (f32) => {
        const bytes = new Uint8Array(f32.length * 2);
        const view = new DataView(bytes.buffer);
        for (let i = 0; i < f32.length; i++) {
          const s = Math.max(-1, Math.min(1, f32[i]));
          view.setInt16(i * 2, Math.round(s * 32767), true);
        }
        let bin = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
        }
        return btoa(bin);
      };

      return {
        sampleRate: buf.sampleRate,
        leftB64: toBase64Int16(ch0),
        rightB64: toBase64Int16(ch1),
      };
    }, { sr: SR, totalSec: TOTAL_SEC });

    const decode = (b64) => {
      const raw = Buffer.from(b64, 'base64');
      const out = new Float32Array(raw.length / 2);
      for (let i = 0; i < out.length; i++) {
        out[i] = raw.readInt16LE(i * 2) / 32768;
      }
      return out;
    };

    return {
      left: decode(rendered.leftB64),
      right: decode(rendered.rightB64),
      sampleRate: rendered.sampleRate,
      captureMode: 'offline-audio-context',
    };
  } finally {
    await browser.close();
  }
}

async function callGeminiAudio(wavPath, metrics, audioSrc) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is missing.');

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const srcFiles = listSrcFiles(ROOT);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = [
    `You are the Lead Sound Designer for ${APP_NAME}.`,
    'Listen carefully to the attached stereo cue-reel WAV and inspect its DSP telemetry and FULL Web Audio source code.',
    'Cue timeline (seconds): 0.2 Shankha conch, 1.9 Agni, 2.6 Vayu, 3.3 Brahmastra, 4.3 Sudarshana, 5.1 light impact, 5.5 heavy impact, 6.2/6.5 block place/break, 6.9 Dvapara drone shift, 7.3 victory bells.',
    '',
    'DSP Telemetry:',
    JSON.stringify(metrics),
    '',
    'Grounding Rules (STRICT):',
    `- Only cite real source files from this exact list in \`topFixes[].targetFile\`: ${srcFiles.join(', ') || 'src/game/audio.ts'}`,
    '- Do NOT suggest adding features that already exist in audio.ts — read the full file carefully first.',
    '- Keep Treta Yuga (Ramayana) and Dvapara Yuga (Mahabharata) strictly separated.',
    '',
    'Full src/game/audio.ts source:',
    audioSrc,
    '',
    'Respond ONLY with valid JSON matching this exact shape (no markdown fences, no trailing commas):',
    '{',
    '  "scores": { "warmth": 0, "cinematicWeight": 0, "clarity": 0, "dynamics": 0, "spatialWidth": 0, "harshnessControl": 0, "overall": 0 },',
    '  "harshSignals": ["specific sonic/mix flaw observed in audio or DSP telemetry..."],',
    '  "strengths": ["what already sounds strong..."],',
    '  "topFixes": [',
    '    { "targetFile": "src/game/audio.ts", "title": "concise Web Audio upgrade", "spec": "exact concrete DSP change" }',
    '  ]',
    '}',
  ].join('\n');

  const res = await fetchWithRetry(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: 'audio/wav', data: fs.readFileSync(wavPath).toString('base64') } },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.25,
        maxOutputTokens: 2048,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            scores: {
              type: 'OBJECT',
              properties: {
                warmth: { type: 'NUMBER' },
                cinematicWeight: { type: 'NUMBER' },
                clarity: { type: 'NUMBER' },
                dynamics: { type: 'NUMBER' },
                spatialWidth: { type: 'NUMBER' },
                harshnessControl: { type: 'NUMBER' },
                overall: { type: 'NUMBER' },
              },
              required: [...SCORE_KEYS, 'overall'],
            },
            harshSignals: { type: 'ARRAY', items: { type: 'STRING' } },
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
          required: ['scores', 'harshSignals', 'strengths', 'topFixes'],
        },
      },
    }),
  });

  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const parsed = sanitizeCritiqueJson(raw);
  if (!parsed.ok) {
    console.warn('JSON parse failed on Gemini Audio output, saving fallback:', parsed.error);
    return {
      scores: normalizeScores({}, SCORE_KEYS),
      harshSignals: [`Malformed JSON from Gemini Audio: ${parsed.error}`],
      strengths: [],
      topFixes: [],
      invalidFixes: [],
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
    harshSignals: Array.isArray(parsed.data.harshSignals) ? parsed.data.harshSignals.map(String) : [],
    strengths: Array.isArray(parsed.data.strengths) ? parsed.data.strengths.map(String) : [],
    topFixes: validFixes,
    invalidFixes,
    model,
  };
}

function appendAudioLog(critique, metrics) {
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
    metrics: {
      captureMode: metrics.captureMode,
      durationSec: metrics.durationSec,
      peakDb: metrics.peakDb,
      rmsDb: metrics.rmsDb,
      crestFactorDb: metrics.crestFactorDb,
      clippedSamples: metrics.clippedSamples,
      stereoWidth: metrics.stereoWidth,
      spectralBalance: metrics.spectralBalance,
    },
    harshSignals: (critique.harshSignals || []).slice(0, 5),
    topFixes: (critique.topFixes || []).slice(0, 3),
  });
  log = log.slice(-30);
  fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
  fs.writeFileSync(LOG_PATH, JSON.stringify(log, null, 2) + '\n', 'utf8');
  return overallDelta;
}

function writeReport(critique, metrics, ingestStats) {
  const s = critique.scores || {};
  const b = metrics.spectralBalance || {};
  const lines = [
    `# ${APP_NAME} Cloud Brain — Audio Critique`,
    '',
    `**Overall Score:** \`${s.overall ?? '?'}/10\` (Target: \`>= 8/10\`)`,
    `**Model:** \`${critique.model || 'n/a'}\` · **Capture Mode:** \`${metrics.captureMode}\``,
    '',
    '| Metric | Score |',
    '| --- | --- |',
    `| Warmth | ${s.warmth ?? '?'}/10 |`,
    `| Cinematic Weight | ${s.cinematicWeight ?? '?'}/10 |`,
    `| Clarity | ${s.clarity ?? '?'}/10 |`,
    `| Dynamics | ${s.dynamics ?? '?'}/10 |`,
    `| Spatial Width | ${s.spatialWidth ?? '?'}/10 |`,
    `| Harshness Control | ${s.harshnessControl ?? '?'}/10 |`,
    '',
    '## DSP Telemetry',
    `- **Peak / RMS / Crest Factor:** \`${metrics.peakDb} dB\` / \`${metrics.rmsDb} dB\` / \`${metrics.crestFactorDb} dB\``,
    `- **Clipped Samples / DC Offset / Silence Ratio:** \`${metrics.clippedSamples}\` / \`${metrics.dcOffset}\` / \`${metrics.silenceRatio}\``,
    `- **Stereo Width:** \`${metrics.stereoWidth}\` · **Duration:** \`${metrics.durationSec}s\` @ \`${metrics.sampleRate} Hz\``,
    `- **Spectral Balance:** subBass=\`${b.subBass}%\`, lowMid=\`${b.lowMid}%\`, mid=\`${b.mid}%\`, presence=\`${b.presence}%\`, air=\`${b.air}%\``,
    `- **Brain Queue Ingestion:** \`+${ingestStats.curiosityAdded} curiosity\`, \`+${ingestStats.ticketsAdded} ticket(s)\`, \`${critique.invalidFixes?.length || 0} invalid path(s) blocked\``,
    '',
    ...(metrics.perCue?.length
      ? [
          '## Per-Cue Levels',
          '| Cue | Window | Peak | RMS | Crest | Clipped |',
          '| --- | --- | --- | --- | --- | --- |',
          ...metrics.perCue.map(
            (c) => `| \`${c.name}\` | ${c.startSec}-${c.endSec}s | ${c.peakDb} dB | ${c.rmsDb} dB | ${c.crestFactorDb} dB | ${c.clippedSamples} |`,
          ),
          '',
        ]
      : []),
    '## Harsh / Weak Sonic Signals',
    ...(critique.harshSignals || []).map((t) => `- ${t}`),
    '',
    '## Strengths',
    ...(critique.strengths || []).map((t) => `- ${t}`),
    '',
    '## Grounded Web Audio Upgrades (Verified Paths Only)',
    ...(critique.topFixes || []).map(
      (f, i) => `${i + 1}. **${f.title}** (\`${f.targetFile}\`) — ${f.spec}`,
    ),
    '',
  ];
  const md = lines.join('\n');
  fs.writeFileSync(path.join(OUT_DIR, 'audio-critique.md'), md, 'utf8');
  return md;
}

async function main() {
  const wavPath = path.join(OUT_DIR, 'dharmaverse-cue-reel.wav');
  let audioData;

  if (INPUT_WAV && fs.existsSync(INPUT_WAV)) {
    audioData = { ...parseWavFile(INPUT_WAV), captureMode: 'external-wav' };
  } else {
    try {
      audioData = await renderRealAudioWithPlaywright();
      console.log('Rendered real stereo audio directly from src/game/audio.ts via OfflineAudioContext.');
    } catch (err) {
      console.warn(`OfflineAudioContext capture unavailable (${err instanceof Error ? err.message : err}); using stereo Node fallback synthesizer.`);
      audioData = synthFallbackStereo();
    }
  }

  writeStereoWav(wavPath, audioData.left, audioData.right, audioData.sampleRate);
  const metrics = measureTelemetry(
    audioData.left,
    audioData.right,
    audioData.sampleRate,
    audioData.captureMode,
    audioData.captureMode !== 'external-wav',
  );
  fs.writeFileSync(path.join(OUT_DIR, 'audio-telemetry.json'), JSON.stringify(metrics, null, 2) + '\n', 'utf8');
  console.log('EARS telemetry:', JSON.stringify(metrics));

  if (!process.env.GEMINI_API_KEY) {
    console.log('No GEMINI_API_KEY set; wrote stereo WAV & DSP telemetry only.');
    return;
  }

  const audioFile = path.join(ROOT, 'src', 'game', 'audio.ts');
  const audioSrc = fs.existsSync(audioFile) ? fs.readFileSync(audioFile, 'utf8') : '(external audio source)';
  const critique = await callGeminiAudio(wavPath, metrics, audioSrc);
  const overallDelta = appendAudioLog(critique, metrics);

  let ingestStats = { curiosityAdded: 0, ticketsAdded: 0, skippedFixes: [] };
  if (INGEST_TO_BRAIN && !INPUT_WAV) {
    ingestStats = ingestSensoryFindings(ROOT, {
      source: 'ears',
      signals: critique.harshSignals,
      topFixes: critique.topFixes,
      defaultTrack: 'game_design',
    });
  }

  updateSensorySnapshot(path.join(ROOT, 'study'), {
    ears: {
      updatedAt: new Date().toISOString(),
      overall: critique.scores.overall,
      overallDelta,
      metrics: {
        captureMode: metrics.captureMode,
        peakDb: metrics.peakDb,
        rmsDb: metrics.rmsDb,
        crestFactorDb: metrics.crestFactorDb,
        clippedSamples: metrics.clippedSamples,
        stereoWidth: metrics.stereoWidth,
      },
      curiosityAdded: ingestStats.curiosityAdded,
      ticketsAdded: ingestStats.ticketsAdded,
    },
  });

  const md = writeReport(critique, metrics, ingestStats);
  console.log(md);

  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n', 'utf8');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});