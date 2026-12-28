import fs from "node:fs";
import path from "node:path";
import { checkYugaSeparation, fetchWithRetry, readSensoryDigest } from "./cloud-brain-lib.mjs";
import { syncRegistry } from "./agent-factory.mjs";

const root = process.cwd();
const agentsDir = path.join(root, "agents");
const studyDir = path.join(root, "study");
const divisionsFile = path.join(agentsDir, "divisions.json");
const stateFile = path.join(agentsDir, "state.json");

const { divisions } = JSON.parse(fs.readFileSync(divisionsFile, "utf8"));
const catalog = [];
for (const div of divisions) {
  for (const slug of div.agents) {
    catalog.push({ divisionId: div.id, divisionLabel: div.label, slug });
  }
}

const state = fs.existsSync(stateFile)
  ? JSON.parse(fs.readFileSync(stateFile, "utf8"))
  : { totalTarget: catalog.length, builtCount: 0, nextIndex: 0, generation: 1, lastRun: null, lastAgent: null };

const idx = (Number(state.nextIndex) || 0) % catalog.length;
const target = catalog[idx];
const gen = Number(state.generation) || 1;
const apiKey = process.env.GEMINI_API_KEY || "";
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

if (!apiKey) {
  console.log("GEMINI_API_KEY not configured; skipping agent forge cycle.");
  process.exit(0);
}

const sensoryDigest = readSensoryDigest(studyDir, 1200);
const prompt = [
  "You are Uranium's Brain Specialist Forge building elite, practical, non-generic AI specialist specs for DharmaVerse (3D Three.js + TS), Yuga Chronicles (2D HTML5 Canvas), Uranium Body, and Cloud Brain engineering.",
  "Hard rules:",
  "- Strictly separate Treta Yuga (Ramayana) and Dvapara Yuga (Mahabharata) whenever mythology is involved. Never mix characters, places, or weapons across Yugas.",
  "- Keep all specs public-safe: no trading accounts, broker credentials, personal business/lead-gen data, or private URLs.",
  "- Target hardware context: AMD Radeon integrated GPU (0.5 GB VRAM), 7.4 GB RAM.",
  "- Return ONLY raw valid JSON (no markdown fences, no commentary outside JSON).",
  ...(sensoryDigest ? ["", "Live Cloud Brain Eyes & Ears sensory digest (address real visual/audio gaps where applicable):", sensoryDigest] : []),
  "",
  `Build Generation ${gen} spec for agent #${idx + 1}/${catalog.length}:`,
  `- id: "${target.slug}"`,
  `- division: "${target.divisionLabel}"`,
  "",
  "Required JSON keys:",
  "{",
  `  "id": "${target.slug}",`,
  '  "name": "Human-readable sharp title",',
  `  "division": "${target.divisionLabel}",`,
  `  "generation": ${gen},`,
  '  "mission": "1-sentence concrete outcome this agent delivers",',
  '  "systemPrompt": "Crisp, high-signal 4-6 sentence specialist system prompt with specific methods and constraints",',
  '  "inputSchema": { "required": ["..."], "optional": ["..."] },',
  '  "outputSchema": { "format": "markdown_or_json", "fields": ["..."] },',
  '  "guardrails": ["3-4 hard non-negotiable rules"],',
  '  "evalRubric": ["3 measurable pass/fail criteria"],',
  '  "smokeTest": { "sampleInput": "realistic task input", "expectedChecks": ["2 concrete assertions"] }',
  "}"
].join("\n");

const AGENT_SPEC_SCHEMA = {
  type: "OBJECT",
  required: ["id", "name", "division", "mission", "systemPrompt", "inputSchema", "outputSchema", "guardrails", "evalRubric", "smokeTest"],
  properties: {
    id: { type: "STRING" },
    name: { type: "STRING" },
    division: { type: "STRING" },
    generation: { type: "NUMBER" },
    mission: { type: "STRING" },
    systemPrompt: { type: "STRING" },
    inputSchema: { type: "OBJECT" },
    outputSchema: { type: "OBJECT" },
    guardrails: { type: "ARRAY", items: { type: "STRING" } },
    evalRubric: { type: "ARRAY", items: { type: "STRING" } },
    smokeTest: {
      type: "OBJECT",
      required: ["sampleInput", "expectedChecks"],
      properties: {
        sampleInput: { type: "STRING" },
        expectedChecks: { type: "ARRAY", items: { type: "STRING" } }
      }
    }
  }
};

const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
const res = await fetchWithRetry(url, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.35,
      maxOutputTokens: 2048,
      responseMimeType: "application/json",
      responseSchema: AGENT_SPEC_SCHEMA
    }
  })
});

const data = await res.json();
const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
const spec = JSON.parse(cleaned);

const required = ["id", "name", "division", "mission", "systemPrompt", "inputSchema", "outputSchema", "guardrails", "evalRubric", "smokeTest"];
for (const key of required) {
  if (!spec[key]) throw new Error(`Validation failed: missing key '${key}'`);
}
if (typeof spec.systemPrompt !== "string" || spec.systemPrompt.length < 80) {
  throw new Error("Validation failed: systemPrompt too short/generic.");
}
if (!Array.isArray(spec.guardrails) || spec.guardrails.length < 2) {
  throw new Error("Validation failed: need at least 2 guardrails.");
}
if (!Array.isArray(spec.evalRubric) || spec.evalRubric.length < 2) {
  throw new Error("Validation failed: need at least 2 evalRubric items.");
}
if (
  typeof spec.smokeTest !== "object" ||
  !spec.smokeTest.sampleInput ||
  !Array.isArray(spec.smokeTest.expectedChecks) ||
  spec.smokeTest.expectedChecks.length < 1
) {
  throw new Error("Validation failed: smokeTest must contain non-empty sampleInput and expectedChecks.");
}

// Reuse Cloud Brain's strict Yuga separation guard (only check per-sentence when both appear in one sentence)
const fullText = [spec.mission, spec.systemPrompt, ...spec.guardrails, ...spec.evalRubric].join("\n");
for (const sentence of fullText.split(/(?<=[.!?])\s+|\n+/)) {
  const yuga = checkYugaSeparation(sentence);
  if (!yuga.ok) {
    throw new Error(`Validation failed: ${yuga.reason} in "${sentence.slice(0, 120)}"`);
  }
}

spec.id = target.slug;
spec.divisionId = target.divisionId;
spec.generation = gen;
spec.status = "verified";
spec.updatedAt = new Date().toISOString();

const outDir = path.join(agentsDir, target.divisionId);
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, `${target.slug}.json`), JSON.stringify(spec, null, 2) + "\n", "utf8");

const nextIndex = (idx + 1) % catalog.length;
const nextGeneration = nextIndex === 0 ? gen + 1 : gen;
const { registry } = syncRegistry(agentsDir, {
  nextIndex,
  generation: nextGeneration,
  lastRun: spec.updatedAt,
  lastAgent: `${target.divisionId}/${target.slug}`
});
console.log(`Forged & verified [${registry.stats.baseAgents} base / ${registry.stats.totalAddressable} addressable]: ${target.divisionId}/${target.slug}`);
