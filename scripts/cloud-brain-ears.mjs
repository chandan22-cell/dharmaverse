import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.join(process.cwd(), 'artifacts', 'ears');
fs.mkdirSync(OUT_DIR, { recursive: true });
const SR = 22050;

function writeWav(filePath, samples) {
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

function measure(samples) {
  let peak = 0;
  let sumSq = 0;
  let clipped = 0;
  for (const s of samples) {
    const a = Math.abs(s);
    if (a > peak) peak = a;
    if (a >= 0.99) clipped++;
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  return {
    peakDb: +(20 * Math.log10(Math.max(peak, 1e-6))).toFixed(2),
    rmsDb: +(20 * Math.log10(Math.max(rms, 1e-6))).toFixed(2),
    clippedSamples: clipped,
    durationSec: +(samples.length / SR).toFixed(2),
  };
}

function synthCueSequence() {
  const total = Math.floor(SR * 2.6);
  const out = new Float32Array(total);
  // 0.0-1.2s Shankha conch swell
  for (let i = 0; i < Math.floor(SR * 1.3); i++) {
    const t = i / SR;
    const f = 196 + Math.min(1, t / 0.22) * 52;
    const env = Math.min(1, t / 0.18) * Math.exp(-Math.max(0, t - 0.3) * 2.1);
    const tone = 0.55 * Math.sin(2 * Math.PI * f * t) + 0.28 * Math.sin(2 * Math.PI * f * 2 * t) + 0.08 * (Math.random() * 2 - 1);
    out[i] += tone * env * 0.45;
  }
  // 1.5-2.3s Heavy impact + sub thump
  const offset = Math.floor(SR * 1.5);
  for (let i = 0; i < Math.floor(SR * 0.8); i++) {
    const t = i / SR;
    const f = 32 + 85 * Math.exp(-t * 14);
    const env = Math.exp(-t * 6.5);
    const crack = Math.exp(-t * 36) * (Math.random() * 2 - 1) * 0.4;
    out[offset + i] += (Math.sin(2 * Math.PI * f * t) * env * 0.72 + crack) * 0.85;
  }
  return out;
}

async function main() {
  const samples = synthCueSequence();
  const metrics = measure(samples);
  const wavPath = path.join(OUT_DIR, 'dharmaverse-cue-reel.wav');
  writeWav(wavPath, samples);
  console.log('EARS telemetry:', JSON.stringify(metrics));

  if (!process.env.GEMINI_API_KEY) {
    console.log('No GEMINI_API_KEY set; wrote WAV & telemetry only.');
    return;
  }

  const audioSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'game', 'audio.ts'), 'utf8');
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: [
                'You are the Lead Sound Designer for DharmaVerse. Review this cue reel WAV and telemetry:',
                JSON.stringify(metrics),
                'Evaluate warmth, cinematic weight, harshness, and clipping. Suggest 3 concise Web Audio upgrades for src/game/audio.ts.',
                'Current audio.ts snippet:',
                audioSrc.slice(0, 2000),
              ].join('\n\n'),
            },
            { inline_data: { mime_type: 'audio/wav', data: fs.readFileSync(wavPath).toString('base64') } },
          ],
        },
      ],
      generationConfig: { temperature: 0.35, maxOutputTokens: 1024 },
    }),
  });
  if (!res.ok) {
    throw new Error(`Gemini Audio HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const data = await res.json();
  const report = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No feedback returned.';
  fs.writeFileSync(path.join(OUT_DIR, 'audio-critique.md'), report + '\n', 'utf8');
  console.log(report);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});