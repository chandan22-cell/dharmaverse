import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const queueFile = path.join(root, "study", "game-study-queue.txt");
const stateFile = path.join(root, "study", "state.json");
const logFile = path.join(root, "study", "daily-learnings.md");

const queue = fs
  .readFileSync(queueFile, "utf8")
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#"));

if (queue.length === 0) {
  console.log("Study queue is empty. Nothing to do.");
  process.exit(0);
}

const state = fs.existsSync(stateFile)
  ? JSON.parse(fs.readFileSync(stateFile, "utf8"))
  : { nextIndex: 0, lastRun: null };

const idx = (Number(state.nextIndex) || 0) % queue.length;
const gameTitle = queue[idx];
const today = new Date().toISOString().slice(0, 10);
const apiKey = process.env.GEMINI_API_KEY || "";
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

let entryBody = "";

if (apiKey) {
  const prompt = [
    `Analyze the core public game-design mechanics of "${gameTitle}" (no copyrighted text, no piracy, pure design analysis).`,
    "Return concise Markdown with exactly these 4 short bullet sections:",
    "1. **Signature Mechanic & Feel** (combat loop, pacing, readability, audio/camera juice).",
    "2. **Low-VRAM / Web Performance Lesson** (how to capture the feel cleanly in Three.js / HTML5 Canvas).",
    "3. **DharmaVerse (3D) Idea** (one concrete prototype task, keeping Treta Yuga / Ramayana and Dvapara Yuga / Mahabharata strictly separated).",
    "4. **Yuga Chronicles (2D) Idea** (one concrete boss/parry/UI polish task, keeping Treta Yuga and Dvapara Yuga strictly separated)."
  ].join("\n");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4, maxOutputTokens: 2048 }
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error ${res.status}: ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  entryBody = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
}

if (!entryBody) {
  entryBody = [
    `- **Status:** Queue checkpoint logged for **${gameTitle}** (no \`GEMINI_API_KEY\` secret configured yet).`,
    "- **Next step:** Add `GEMINI_API_KEY` under *Settings -> Secrets and variables -> Actions* to generate full AI design breakdowns automatically in the cloud."
  ].join("\n");
}

const section = `\n## ${today} — ${gameTitle} (Queue ${idx + 1}/${queue.length})\n\n${entryBody}\n`;
fs.appendFileSync(logFile, section, "utf8");

const nextState = {
  nextIndex: (idx + 1) % queue.length,
  lastRun: new Date().toISOString(),
  lastGame: gameTitle
};
fs.writeFileSync(stateFile, JSON.stringify(nextState, null, 2) + "\n", "utf8");

console.log(`Logged study entry for: ${gameTitle} (nextIndex=${nextState.nextIndex})`);
