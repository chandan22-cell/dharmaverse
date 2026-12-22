import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const queueFile = path.join(root, "study", "game-study-queue.txt");
const topicsFile = path.join(root, "study", "brain-topics.json");
const stateFile = path.join(root, "study", "brain-state.json");
const indexFile = path.join(root, "study", "INDEX.md");
const knowledgeDir = path.join(root, "study", "knowledge");

fs.mkdirSync(knowledgeDir, { recursive: true });

const TRACKS = [
  { id: "game_design", label: "Game Design Queue", outFile: path.join(root, "study", "daily-learnings.md") },
  { id: "threejs_low_vram", label: "Three.js & Low-VRAM 3D", outFile: path.join(knowledgeDir, "threejs-low-vram.md") },
  { id: "canvas2d_combat", label: "2D Canvas Combat & Juice", outFile: path.join(knowledgeDir, "canvas2d-combat.md") },
  { id: "mythic_lore", label: "Mythic Lore (Separated Yugas)", outFile: path.join(knowledgeDir, "mythic-lore.md") }
];

const gameQueue = fs
  .readFileSync(queueFile, "utf8")
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"));

const topics = JSON.parse(fs.readFileSync(topicsFile, "utf8"));
const state = fs.existsSync(stateFile)
  ? JSON.parse(fs.readFileSync(stateFile, "utf8"))
  : {
      totalCycles: 0,
      nextTrackIndex: 0,
      trackPointers: { game_design: 0, threejs_low_vram: 0, canvas2d_combat: 0, mythic_lore: 0 },
      lastRun: null,
      lastSummary: {}
    };

const trackIdx = (Number(state.nextTrackIndex) || 0) % TRACKS.length;
const track = TRACKS[trackIdx];
const list = track.id === "game_design" ? gameQueue : (topics[track.id] || []);
if (list.length === 0) {
  console.log(`No topics for track ${track.id}.`);
  process.exit(0);
}

const ptr = (Number(state.trackPointers?.[track.id]) || 0) % list.length;
const topic = list[ptr];
const now = new Date();
const stamp = now.toISOString().replace("T", " ").slice(0, 16) + " UTC";
const apiKey = process.env.GEMINI_API_KEY || "";
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

if (!apiKey) {
  console.log("GEMINI_API_KEY missing; skipping AI generation.");
  process.exit(0);
}

const prompt = [
  `You are the 24/7 cloud R&D brain for two indie web games: DharmaVerse (3D Three.js + TS) and Yuga Chronicles (2D HTML5 Canvas).`,
  `Hard rule: Keep Treta Yuga (Ramayana) and Dvapara Yuga (Mahabharata) strictly separated. Never mix characters, weapons, or storylines across the two Yugas.`,
  `Target PC constraint: integrated AMD Radeon GPU (0.5 GB VRAM), 7.4 GB RAM — prefer lightweight, practical techniques.`,
  `Current track: ${track.label}`,
  `Current topic: ${topic}`,
  "",
  "Write a crisp, high-signal Markdown study note with exactly these 4 sections:",
  "1. **Core Insight** (2-3 sentences, practical engineering or design principle)",
  "2. **Concrete Implementation Pattern** (short actionable technique or pseudo-code concept)",
  "3. **Immediate Task for DharmaVerse (3D)** (1 concrete ticket)",
  "4. **Immediate Task for Yuga Chronicles (2D)** (1 concrete ticket)"
].join("\n");

const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
async function fetchWithRetry(url, options, maxAttempts = 3) {
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const res = await fetch(url, options);
    if (res.ok) return res;
    const errText = await res.text();
    if ((res.status === 429 || res.status === 503 || res.status === 500) && attempt < maxAttempts) {
      const waitMs = attempt * 4000;
      console.log(`Transient ${res.status}; retrying in ${waitMs / 1000}s (attempt ${attempt}/${maxAttempts})...`);
      await new Promise((r) => setTimeout(r, waitMs));
      lastErr = new Error(`Gemini API error ${res.status}: ${errText.slice(0, 300)}`);
      continue;
    }
    throw new Error(`Gemini API error ${res.status}: ${errText.slice(0, 300)}`);
  }
  throw lastErr || new Error("Gemini API request failed after retries.");
}
const res = await fetchWithRetry(url, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.45, maxOutputTokens: 2048 }
  })
});

if (!res.ok) {
  const errText = await res.text();
  throw new Error(`Gemini API error ${res.status}: ${errText.slice(0, 300)}`);
}

const data = await res.json();
const body = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
if (!body) {
  throw new Error("Empty response from Gemini API.");
}

if (!fs.existsSync(track.outFile)) {
  fs.writeFileSync(track.outFile, `# ${track.label}\n\nAuto-updated by the 24/7 GitHub Cloud Brain (\`cloud-brain-247.yml\`).\n`, "utf8");
}

const entry = `\n## ${stamp} — ${topic} (${ptr + 1}/${list.length})\n\n${body}\n`;
fs.appendFileSync(track.outFile, entry, "utf8");

state.totalCycles = (Number(state.totalCycles) || 0) + 1;
state.nextTrackIndex = (trackIdx + 1) % TRACKS.length;
state.trackPointers = state.trackPointers || {};
state.trackPointers[track.id] = (ptr + 1) % list.length;
state.lastRun = now.toISOString();
state.lastSummary = state.lastSummary || {};
state.lastSummary[track.id] = { topic, updated: stamp };

fs.writeFileSync(stateFile, JSON.stringify(state, null, 2) + "\n", "utf8");

const indexLines = [
  "# DharmaVerse 24/7 Cloud Brain — Index",
  "",
  `- **Total Cloud Learning Cycles:** ${state.totalCycles}`,
  `- **Schedule:** Every 4 hours (\`0 */4 * * *\`, 6 cycles/day, 24/7 in GitHub Actions)`,
  `- **Last Cycle:** ${stamp}`,
  `- **Next Track:** ${TRACKS[state.nextTrackIndex].label}`,
  "",
  "| Track | Latest Topic | Updated | Log |",
  "| --- | --- | --- | --- |"
];

for (const t of TRACKS) {
  const rel = path.relative(path.join(root, "study"), t.outFile).replace(/\\/g, "/");
  const info = state.lastSummary[t.id];
  indexLines.push(`| ${t.label} | ${info ? info.topic : "Pending"} | ${info ? info.updated : "-"} | [${rel}](./${rel}) |`);
}

fs.writeFileSync(indexFile, indexLines.join("\n") + "\n", "utf8");
console.log(`Cloud brain cycle #${state.totalCycles} complete: [${track.id}] ${topic}`);
