import fs from "node:fs";
import path from "node:path";
import {
  addCuriosityItem,
  addImplementationTicket,
  buildBrainBatchPlan,
  checkYugaSeparation,
  collectRecentHeadings,
  extractBrainJson,
  fetchWithRetry,
  listSrcFiles,
  pickNextCuriosity,
  readJsonArray,
  readRelevantKnowledgeDigest,
  readSensoryDigest,
  readSensorySnapshot,
  writeJson
} from "./cloud-brain-lib.mjs";
import { decideWithAuthority, getAuthorityStatus } from "./authority-router.mjs";

const root = process.cwd();
const studyDir = path.join(root, "study");
const queueFile = path.join(studyDir, "game-study-queue.txt");
const topicsFile = path.join(studyDir, "brain-topics.json");
const stateFile = path.join(studyDir, "brain-state.json");
const indexFile = path.join(studyDir, "INDEX.md");
const curiosityFile = path.join(studyDir, "curiosity-queue.json");
const implQueueFile = path.join(studyDir, "implementation-queue.json");
const knowledgeDir = path.join(studyDir, "knowledge");

fs.mkdirSync(knowledgeDir, { recursive: true });

const TRACKS = [
  { id: "game_design", label: "Game Design Queue", outFile: path.join(studyDir, "daily-learnings.md") },
  { id: "threejs_low_vram", label: "Three.js & Low-VRAM 3D", outFile: path.join(knowledgeDir, "threejs-low-vram.md") },
  { id: "canvas2d_combat", label: "2D Canvas Combat & Juice", outFile: path.join(knowledgeDir, "canvas2d-combat.md") },
  { id: "mythic_lore", label: "Mythic Lore (Separated Yugas)", outFile: path.join(knowledgeDir, "mythic-lore.md") },
  { id: "cinema_direction", label: "Cinema Direction & Framing", outFile: path.join(knowledgeDir, "cinema-direction.md") },
  { id: "series_pacing", label: "Series Pacing & Arcs", outFile: path.join(knowledgeDir, "series-pacing.md") },
  { id: "novels_worldbuilding", label: "Novels, Epics & Worldbuilding", outFile: path.join(knowledgeDir, "novels-worldbuilding.md") },
  { id: "theory_and_psychology", label: "Theory, Psychology & Rasa", outFile: path.join(knowledgeDir, "theory-and-psychology.md") }
];

const gameQueue = fs.existsSync(queueFile)
  ? fs
      .readFileSync(queueFile, "utf8")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"))
  : [];

const topics = fs.existsSync(topicsFile) ? JSON.parse(fs.readFileSync(topicsFile, "utf8")) : {};
const state = fs.existsSync(stateFile)
  ? JSON.parse(fs.readFileSync(stateFile, "utf8"))
  : {
      totalCycles: 0,
      nextTrackIndex: 0,
      trackPointers: Object.fromEntries(TRACKS.map((t) => [t.id, 0])),
      lastRun: null,
      lastSummary: {}
    };

let curiosityQueue = readJsonArray(curiosityFile);
let implQueue = readJsonArray(implQueueFile);

const apiKey = process.env.GEMINI_API_KEY || "";
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const rawBatch = Number(process.env.BRAIN_BATCH_SIZE || 1);
const batchSize = Number.isFinite(rawBatch) ? Math.max(1, Math.min(8, Math.floor(rawBatch))) : 1;
const cooldownMs = Math.max(0, Number(process.env.BRAIN_COOLDOWN_MS ?? 6000));

if (!apiKey) {
  console.log("GEMINI_API_KEY missing; skipping AI generation.");
  process.exit(0);
}

// Reject any pending curiosity items that violate Yuga separation before planning.
let rejectedBeforePlan = 0;
for (const item of curiosityQueue) {
  if (item && item.status === "pending") {
    const guard = checkYugaSeparation(item.topic);
    if (!guard.ok) {
      item.status = "rejected";
      item.rejectedReason = guard.reason;
      rejectedBeforePlan++;
    }
  }
}
if (rejectedBeforePlan > 0) {
  writeJson(curiosityFile, curiosityQueue);
}

const batchPlan = buildBrainBatchPlan(state, curiosityQueue, TRACKS, batchSize);
if (batchPlan.length === 0) {
  console.log("No eligible study tracks found.");
  process.exit(0);
}

const srcFiles = listSrcFiles(root);
const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

function writeIndex(stamp) {
  const nextPending = pickNextCuriosity(curiosityQueue);
  const nextLabel = nextPending
    ? `Curiosity: ${nextPending.topic} (p${nextPending.priority})`
    : TRACKS[(Number(state.nextTrackIndex) || 0) % TRACKS.length].label;

  const snapshot = readSensorySnapshot(studyDir);
  const eyesSummary = snapshot?.eyes
    ? `${snapshot.eyes.overall ?? "?"}/10 (fps=${snapshot.eyes.fpsEstimate ?? "?"}, video=${snapshot.eyes.videoRecorded ? "yes" : "no"}, errors=${snapshot.eyes.consoleErrorCount ?? 0})`
    : "Pending";
  const earsSummary = snapshot?.ears
    ? `${snapshot.ears.overall ?? "?"}/10 (rms=${snapshot.ears.metrics?.rmsDb ?? "?"}dB, clipped=${snapshot.ears.metrics?.clippedSamples ?? 0}, mode=${snapshot.ears.metrics?.captureMode || "?"})`
    : "Pending";
  const authorityInfo = getAuthorityStatus(root);

  const indexLines = [
    "# Uranium's Brain (DharmaVerse 24/7 Cloud Brain) — Index",
    "",
    `- **Total Cloud Learning Cycles:** ${state.totalCycles}`,
    `- **Primary Decision Authority:** \`${authorityInfo.primaryAuthority}\` (Gemini role: \`${authorityInfo.geminiRole}\`, Sovereign Core: ${authorityInfo.readinessPct || 0}% ready / ${authorityInfo.core?.mindsTrained || 0}/100 minds)`,
    `- **Schedule:** Every 2 hours (\`17 */2 * * *\`, batch of 4) + reactive cycles after Eyes/Ears runs`,
    `- **Last Cycle:** ${stamp}`,
    `- **Next Up:** ${nextLabel}`,
    `- **Curiosity Queue:** ${state.queueStats.curiosityPending} pending / ${state.queueStats.curiosityTotal} tracked`,
    `- **Implementation Queue:** ${state.queueStats.ticketsPending} pending / ${state.queueStats.ticketsTotal} tracked`,
    `- **Live Eyes (Vision + Recording):** ${eyesSummary}`,
    `- **Live Ears (Web Audio + DSP):** ${earsSummary}`,
    "",
    "| Track | Latest Topic | Updated | Log |",
    "| --- | --- | --- | --- |"
  ];

  for (const t of TRACKS) {
    const rel = path.relative(studyDir, t.outFile).replace(/\\/g, "/");
    const info = state.lastSummary?.[t.id];
    indexLines.push(`| ${t.label} | ${info ? info.topic : "Pending"} | ${info ? info.updated : "-"} | [${rel}](./${rel}) |`);
  }

  fs.writeFileSync(indexFile, indexLines.join("\n") + "\n", "utf8");
}

let completed = 0;
console.log(`Cloud Brain v2 planning ${batchPlan.length} distinct track cycle(s) using ${model}...`);

for (let stepIdx = 0; stepIdx < batchPlan.length; stepIdx++) {
  const slot = batchPlan[stepIdx];
  const track = TRACKS[slot.trackIdx];
  let topic;
  let depth;
  let progressLabel;
  let usedFallback = false;
  let fallbackPtr = 0;
  let fallbackListLen = 0;
  let activeCuriosity = null;

  if (slot.mode === "curiosity" && slot.curiosityId) {
    activeCuriosity = curiosityQueue.find((c) => c.id === slot.curiosityId && c.status === "pending") || null;
  }

  if (activeCuriosity) {
    topic = activeCuriosity.topic;
    depth = Number(activeCuriosity.depth) || 1;
    progressLabel = `curiosity d${depth} p${activeCuriosity.priority}`;
  } else {
    usedFallback = true;
    const list = track.id === "game_design" ? gameQueue : (topics[track.id] || []);
    if (list.length === 0) {
      console.log(`No topics for track ${track.id}; skipping.`);
      continue;
    }
    fallbackPtr = (Number(state.trackPointers?.[track.id]) || 0) % list.length;
    fallbackListLen = list.length;
    topic = list[fallbackPtr];
    depth = 1;
    progressLabel = `${fallbackPtr + 1}/${list.length}`;
  }

  const topicGuard = checkYugaSeparation(topic);
  if (!topicGuard.ok) {
    console.log(`Skipped topic violating Yuga separation: ${topicGuard.reason}`);
    continue;
  }

  const recentHeadings = collectRecentHeadings(track.outFile, 6);
  const knowledgeDigest = readRelevantKnowledgeDigest(studyDir, 850);
  const sensoryDigest = readSensoryDigest(studyDir, 1400);
  const now = new Date();
  const stamp = now.toISOString().replace("T", " ").slice(0, 16) + " UTC";

  const brainAuthority = getAuthorityStatus(root);
  const prompt = [
    `You are ${brainAuthority.primaryAuthority === "uranium-sovereign-core" ? "Gemini acting strictly as ADVISOR/SUGGESTER to Uranium Sovereign Core (100-mind primary authority)" : "Uranium's Brain teacher/R&D assistant (Gemini) helping train Uranium Sovereign Core"} for DharmaVerse (3D Three.js + TS), Yuga Chronicles (2D HTML5 Canvas), and Uranium's self-evolving Body.`,
    `You study games alongside great cinema, web series, novels/epics, and foundational theory/psychology — translating craft, structure, and technique (never copyrighted dialogue dumps) directly into concrete game feel, camera framing, audio pacing, storytelling, and low-VRAM engineering.`,
    `Hard rule: Keep Treta Yuga (Ramayana) and Dvapara Yuga (Mahabharata) strictly separated. Never mix characters, weapons, or storylines across the two Yugas.`,
    `Target PC constraint: integrated AMD Radeon GPU (0.5 GB VRAM), 7.4 GB RAM — prefer lightweight, practical techniques.`,
    `Current track: ${track.label} (${track.id})`,
    `Current topic: ${topic}`,
    `Depth: ${depth}`,
    `Available single-file DharmaVerse src/ targets: ${srcFiles.join(", ")}`,
    recentHeadings.length > 0
      ? `Recent lessons ALREADY covered in this track (build forward, do NOT repeat):\n- ${recentHeadings.join("\n- ")}`
      : "",
    knowledgeDigest ? `Cross-track INDEX digest:\n${knowledgeDigest}` : "",
    sensoryDigest
      ? `Live Eyes & Ears sensory digest (use these real observations from screenshots, video recording, runtime telemetry, and Web Audio DSP to ground your lesson and fix real flaws):\n${sensoryDigest}`
      : "",
    "",
    "Write a crisp, high-signal Markdown study note with exactly these 4 sections:",
    "1. **Core Insight** (2-3 sentences capturing the craft/engineering/psychology principle and why it works — advancing beyond prior listed lessons)",
    "2. **Concrete Implementation Pattern** (short actionable game-design hypothesis translated into camera framing, audio pacing, HUD, storytelling, or lightweight pseudo-code)",
    "3. **Immediate Task for DharmaVerse (3D)** (1 concrete ticket)",
    "4. **Immediate Task for Yuga Chronicles (2D)** (1 concrete ticket)",
    "",
    "Then append ONE fenced block tagged ```brain-json containing valid JSON with:",
    `- \`followUps\`: 2 to 3 deeper follow-up questions to explore next (each \`{ "track": one of ${TRACKS.map((t) => t.id).join("|")}, "topic": string, "priority": integer 1-100 }\`). For mythic_lore topics, explicitly stay in ONE Yuga only.`,
    "- `ticket`: at most 1 small, safe, single-file DharmaVerse src/ engineering ticket (or `null` if none fits this topic). Shape: `{ \"targetFile\": exact path from the available src/ list, \"title\": short imperative title, \"description\": concrete low-VRAM-safe edit translating this lesson into game feel/camera/audio/UI, \"acceptanceCheck\": verifiable check + npx tsc --noEmit && npm run build }`.",
    "Example:",
    "```brain-json",
    JSON.stringify({
      followUps: [
        { track: track.id, topic: "Specific deeper follow-up question here", priority: 70 }
      ],
      ticket: null
    }),
    "```"
  ]
    .filter(Boolean)
    .join("\n");

  let rawBody;
  try {
    const res = await fetchWithRetry(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 2560 }
      })
    });
    const data = await res.json();
    rawBody = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  } catch (err) {
    console.error(`Cycle ${stepIdx + 1}/${batchPlan.length} failed; preserving ${completed} completed cycle(s): ${err.message}`);
    if (completed === 0) throw err;
    break;
  }

  if (!rawBody) {
    console.error(`Empty Gemini response on cycle ${stepIdx + 1}/${batchPlan.length}; preserving ${completed} completed cycle(s).`);
    if (completed === 0) throw new Error("Empty response from Gemini API.");
    break;
  }

  const { markdown, payload } = extractBrainJson(rawBody);

  if (!fs.existsSync(track.outFile)) {
    fs.writeFileSync(
      track.outFile,
      `# ${track.label}\n\nAuto-updated by the 24/7 GitHub Cloud Brain (\`cloud-brain-247.yml\`).\n`,
      "utf8"
    );
  }

  const entry = `\n## ${stamp} — ${topic} (${progressLabel})\n\n${markdown}\n`;
  fs.appendFileSync(track.outFile, entry, "utf8");

  if (activeCuriosity) {
    activeCuriosity.status = "done";
    activeCuriosity.completedAt = now.toISOString();
  }

  let addedFollowUps = 0;
  let rejectedFollowUps = 0;
  if (payload && Array.isArray(payload.followUps)) {
    for (const fu of payload.followUps.slice(0, 3)) {
      const result = addCuriosityItem(curiosityQueue, {
        track: fu?.track || track.id,
        topic: fu?.topic,
        parentTopic: topic,
        depth: depth + 1,
        priority: fu?.priority ?? 60,
        createdAt: now.toISOString()
      });
      if (result.added) {
        curiosityQueue = result.queue;
        addedFollowUps++;
      } else {
        rejectedFollowUps++;
      }
    }
  }

  let addedTicket = false;
  let ticketReason = null;
  if (payload && payload.ticket && typeof payload.ticket === "object") {
    const authDecision = decideWithAuthority({
      task: `${payload.ticket.title || ""} ${payload.ticket.description || ""}`,
      geminiSuggestion: { action: "approve_execute", text: payload.ticket.title || "" },
      root
    });
    if (authDecision.vetoed) {
      ticketReason = `sovereign veto: ${authDecision.vetoReason}`;
    } else {
      const result = addImplementationTicket(implQueue, root, {
        ...payload.ticket,
        track: track.id,
        sourceTopic: topic,
        authorityDecision: authDecision.decisionAuthority,
        geminiRole: authDecision.geminiRole,
        createdAt: now.toISOString()
      });
      if (result.added) {
        implQueue = result.queue;
        addedTicket = true;
      } else {
        ticketReason = result.reason;
      }
    }
  }

  writeJson(curiosityFile, curiosityQueue);
  writeJson(implQueueFile, implQueue);

  state.totalCycles = (Number(state.totalCycles) || 0) + 1;
  state.trackPointers = state.trackPointers || {};
  if (usedFallback) {
    state.nextTrackIndex = (slot.trackIdx + 1) % TRACKS.length;
    state.trackPointers[track.id] = (fallbackPtr + 1) % fallbackListLen;
  }
  state.lastRun = now.toISOString();
  state.lastSummary = state.lastSummary || {};
  state.lastSummary[track.id] = { topic, updated: stamp };
  state.queueStats = {
    curiosityPending: curiosityQueue.filter((c) => c.status === "pending").length,
    curiosityTotal: curiosityQueue.length,
    ticketsPending: implQueue.filter((t) => t.status === "pending").length,
    ticketsTotal: implQueue.length
  };

  writeJson(stateFile, state);
  writeIndex(stamp);
  completed++;

  console.log(
    `Cloud brain cycle #${state.totalCycles} (${stepIdx + 1}/${batchPlan.length}): [${track.id}] ${topic} | followUps +${addedFollowUps} (skipped ${rejectedFollowUps}) | ticket ${addedTicket ? "queued" : ticketReason || "none"}`
  );

  if (stepIdx < batchPlan.length - 1 && cooldownMs > 0) {
    await new Promise((r) => setTimeout(r, cooldownMs));
  }
}

console.log(`Cloud Brain v2 batch complete: ${completed}/${batchPlan.length} cycle(s) committed.`);
