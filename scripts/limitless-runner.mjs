import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertPublicSafe,
  autoSpawnAgents,
  checkSpecYugaSeparation,
  getFleetStats,
  routeTaskToAgent,
  slugify
} from "./agent-factory.mjs";
import {
  addCuriosityItem,
  addImplementationTicket,
  fetchWithRetry,
  listSrcFiles,
  readJsonArray,
  readSensoryDigest,
  writeJson
} from "./cloud-brain-lib.mjs";
import { verifyOwnerAccess } from "./owner-auth.mjs";
import { decideWithAuthority } from "./authority-router.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(__dirname, "..");
export const MISSIONS_SUBDIR = path.join("study", "missions");
const MAX_STAGNATION_REPEATS = 3;

function getMissionsDir(root = DEFAULT_ROOT) {
  return path.join(root, MISSIONS_SUBDIR);
}

function readJsonSafe(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function getMissionPath(root, missionId) {
  const safeId = slugify(missionId, "");
  if (!safeId) throw new Error("Invalid mission id");
  return path.join(getMissionsDir(root), `${safeId}.json`);
}

export function listMissions(root = DEFAULT_ROOT) {
  const dir = getMissionsDir(root);
  if (!fs.existsSync(dir)) return [];
  const missions = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
    const data = readJsonSafe(path.join(dir, entry.name), null);
    if (data && typeof data === "object" && data.id) {
      missions.push({
        id: data.id,
        goal: data.goal,
        status: data.status,
        wavesCompleted: data.wavesCompleted || 0,
        targetWaves: data.targetWaves,
        agentsSpawned: (data.spawnedAgents || []).length,
        tasksQueued: (data.queuedItems || []).length,
        updatedAt: data.updatedAt || data.createdAt
      });
    }
  }
  return missions.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
}

export function abortMission({ missionId, root = DEFAULT_ROOT, candidateCode = "", sessionToken = "", env = process.env, sourceKey = "http" } = {}) {
  const auth = verifyOwnerAccess({ candidateCode, sessionToken, root, env, sourceKey });
  if (!auth.ok) return { ok: false, authorized: false, status: auth.status || 403, error: auth.error };

  const missionPath = getMissionPath(root, missionId);
  if (!fs.existsSync(missionPath)) return { ok: false, authorized: true, status: 404, error: `Mission not found: ${missionId}` };
  const mission = readJsonSafe(missionPath, null);
  mission.status = "aborted";
  mission.abortRequested = true;
  mission.updatedAt = new Date().toISOString();
  writeJson(missionPath, mission);
  return { ok: true, authorized: true, mission };
}

function buildDeterministicWavePlan({ goal, waveIndex, srcFiles, root }) {
  const cleanGoal = String(goal || "").trim();
  const focusAngles = [
    { label: "Architecture & Decomposition", track: "threejs_low_vram", priority: 92 },
    { label: "Implementation & Verification", track: "game_design", priority: 89 },
    { label: "Edge Cases, QA & Mobile Ergonomics", track: "canvas2d_combat", priority: 86 },
    { label: "Performance, Low-VRAM & Offline Audit", track: "theory_and_psychology", priority: 84 }
  ];
  const angle = focusAngles[(waveIndex - 1) % focusAngles.length];

  const curiosityTopics = [
    `[Limitless Wave ${waveIndex} · ${angle.label}] ${cleanGoal.slice(0, 140)}`,
    `[Limitless Verification W${waveIndex}] Define concrete pass/fail checks and rollback guardrails for: ${cleanGoal.slice(0, 110)}`
  ];

  // Auto-detect valid target file references if mentioned in goal
  const codeTickets = [];
  const lowerGoal = cleanGoal.toLowerCase();
  for (const rel of srcFiles) {
    const base = path.basename(rel).toLowerCase();
    if (lowerGoal.includes(rel.toLowerCase()) || lowerGoal.includes(base)) {
      codeTickets.push({
        targetFile: rel,
        title: `Mission W${waveIndex}: ${cleanGoal.slice(0, 52)}`,
        description: `${cleanGoal} (Queued by Owner-Authorized Limitless Mission Wave ${waveIndex} — ${angle.label}).`,
        acceptanceCheck: "Verify public safety, Yuga separation, and npx tsc --noEmit && npm run build passes.",
        track: angle.track
      });
      break;
    }
  }

  const bodyTickets = [];
  const bodyDir = path.join(root, "uranium-body");
  if (fs.existsSync(bodyDir) && /uranium[- ]body|command deck|avatar|server\.mjs|cli\.mjs/i.test(cleanGoal)) {
    const candidateTarget = /cli\.mjs/i.test(cleanGoal)
      ? "uranium-body/src/cli.mjs"
      : /server\.mjs|api/i.test(cleanGoal)
        ? "uranium-body/src/server.mjs"
        : "uranium-body/public/index.html";
    if (fs.existsSync(path.join(root, candidateTarget))) {
      bodyTickets.push({
        targetFile: candidateTarget,
        title: `Limitless Body W${waveIndex}: ${cleanGoal.slice(0, 48)}`,
        description: `${cleanGoal} (Owner-Authorized Limitless Mission Wave ${waveIndex}).`,
        acceptanceCheck: "Zero external CDNs, clamped dt <= 0.05, and node --test scripts/uranium-body-builder.test.mjs passes."
      });
    }
  }

  return {
    summary: `Wave ${waveIndex} executed ${angle.label} for owner mission.`,
    curiosityTopics: curiosityTopics.map((topic) => ({ track: angle.track, topic, priority: angle.priority })),
    codeTickets,
    bodyTickets,
    done: waveIndex >= 1 && codeTickets.length === 0 && bodyTickets.length === 0 && waveIndex >= 2
  };
}

async function generateWavePlanWithGemini({ goal, waveIndex, mission, srcFiles, sensoryDigest, apiKey, model }) {
  const prompt = [
    "You are Uranium's Brain executing an OWNER-AUTHORIZED LIMITLESS MISSION.",
    "Decompose the current wave into concrete, public-safe engineering actions and follow-up research.",
    "Hard rules:",
    "- ZERO trading accounts, broker credentials, API secrets, or private repo references.",
    "- Strictly separate Treta Yuga (Ramayana) and Dvapara Yuga (Mahabharata).",
    "- Only target existing src/ files from the list below for codeTickets.",
    "- Set done=true ONLY when the mission has a complete, verified actionable backlog.",
    "",
    `Mission Goal: ${goal}`,
    `Wave: ${waveIndex}`,
    `Previously spawned specialists: ${(mission.spawnedAgents || []).slice(-12).join(", ") || "none"}`,
    `Available DharmaVerse src/ files: ${srcFiles.join(", ")}`,
    ...(sensoryDigest ? [`Live sensory digest:\n${sensoryDigest}`] : []),
    "",
    "Respond ONLY with valid JSON matching the schema."
  ].join("\n");

  const schema = {
    type: "OBJECT",
    required: ["summary", "curiosityTopics", "codeTickets", "bodyTickets", "done"],
    properties: {
      summary: { type: "STRING" },
      done: { type: "BOOLEAN" },
      curiosityTopics: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          required: ["track", "topic", "priority"],
          properties: { track: { type: "STRING" }, topic: { type: "STRING" }, priority: { type: "NUMBER" } }
        }
      },
      codeTickets: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          required: ["targetFile", "title", "description", "acceptanceCheck"],
          properties: {
            targetFile: { type: "STRING" },
            title: { type: "STRING" },
            description: { type: "STRING" },
            acceptanceCheck: { type: "STRING" },
            track: { type: "STRING" }
          }
        }
      },
      bodyTickets: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          required: ["targetFile", "title", "description", "acceptanceCheck"],
          properties: {
            targetFile: { type: "STRING" },
            title: { type: "STRING" },
            description: { type: "STRING" },
            acceptanceCheck: { type: "STRING" }
          }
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
      generationConfig: { temperature: 0.3, maxOutputTokens: 2048, responseMimeType: "application/json", responseSchema: schema }
    })
  });
  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
  return JSON.parse(raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim());
}

/**
 * Hardwired Owner-Only Limitless Mission Runner.
 * Removes artificial agent count and wave caps for the verified owner ONLY,
 * while strictly keeping public-safety, Yuga separation, path confinement,
 * stagnation stopping, and resumable runner wall-time checkpointing.
 */
export async function runLimitlessMission({
  goal = "",
  missionId = "",
  resume = false,
  waves = "unlimited",
  agentsPerWave = 3,
  maxWallMinutes = 25,
  dryRun = false,
  offline = false,
  candidateCode = "",
  sessionToken = "",
  root = DEFAULT_ROOT,
  env = process.env,
  sourceKey = "cli",
  apiKey = env.GEMINI_API_KEY || "",
  model = env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  nowFn = () => Date.now()
} = {}) {
  // HARDWIRED OWNER GATE — fail-closed for anyone without verified owner identity/code
  const auth = verifyOwnerAccess({ candidateCode, sessionToken, root, env, sourceKey });
  if (!auth.ok) {
    return { ok: false, authorized: false, status: auth.status || 403, error: auth.error };
  }

  let mission;
  let missionPath;
  if (resume && missionId) {
    missionPath = getMissionPath(root, missionId);
    if (!fs.existsSync(missionPath)) {
      return { ok: false, authorized: true, status: 404, error: `Mission '${missionId}' not found for resume.` };
    }
    mission = readJsonSafe(missionPath, null);
    if (waves !== undefined && waves !== null && String(waves).trim() !== "") {
      mission.targetWaves = String(waves).toLowerCase() === "unlimited" ? "unlimited" : Math.max(mission.wavesCompleted + 1, Math.floor(Number(waves) || 1));
    }
    if (agentsPerWave) {
      mission.agentsPerWave = Math.max(1, Math.floor(Number(agentsPerWave) || mission.agentsPerWave || 3));
    }
    mission.status = "running";
  } else {
    const cleanGoal = String(goal || "").trim();
    if (!cleanGoal || cleanGoal.length < 6) {
      return { ok: false, authorized: true, status: 400, error: "A clear mission goal (6+ chars) is required." };
    }
    const pub = assertPublicSafe(cleanGoal, "mission-goal");
    if (!pub.ok) return { ok: false, authorized: true, status: 400, error: pub.reason };
    const yuga = checkSpecYugaSeparation(cleanGoal);
    if (!yuga.ok) return { ok: false, authorized: true, status: 400, error: yuga.reason };

    const shortHash = crypto.createHash("sha256").update(`${cleanGoal}:${nowFn()}`).digest("hex").slice(0, 6);
    const id = slugify(missionId || `m-${cleanGoal.split(/\s+/).slice(0, 4).join("-")}-${shortHash}`, `m-${shortHash}`);
    missionPath = getMissionPath(root, id);
    const targetWaves = String(waves).toLowerCase() === "unlimited" ? "unlimited" : Math.max(1, Math.floor(Number(waves) || 1));
    mission = {
      id,
      goal: cleanGoal,
      status: "running",
      authorizedBy: auth.ownerGithubLogin,
      authMethod: auth.method,
      targetWaves,
      agentsPerWave: Math.max(1, Math.floor(Number(agentsPerWave) || 3)),
      wavesCompleted: 0,
      maxWallMinutes: Math.max(1, Number(maxWallMinutes) || 25),
      spawnedAgents: [],
      routedLead: null,
      queuedItems: [],
      history: [],
      stagnationCount: 0,
      lastError: null,
      abortRequested: false,
      createdAt: new Date(nowFn()).toISOString(),
      updatedAt: new Date(nowFn()).toISOString()
    };
  }

  // Never store any secret code/hash/token inside mission files
  const routed = routeTaskToAgent(mission.goal, { agentsDir: path.join(root, "agents") });
  mission.routedLead = routed.ok ? routed.composedId : null;

  if (dryRun) {
    const previewSpawn = await autoSpawnAgents({
      root,
      count: mission.agentsPerWave,
      goal: mission.goal,
      dryRun: true
    });
    return {
      ok: true,
      authorized: true,
      dryRun: true,
      mission: {
        id: mission.id,
        goal: mission.goal,
        targetWaves: mission.targetWaves,
        agentsPerWave: mission.agentsPerWave,
        routedLead: mission.routedLead
      },
      plannedWaveOneAgents: previewSpawn.proposals,
      fleetBefore: getFleetStats({ agentsDir: path.join(root, "agents") })
    };
  }

  const startMs = nowFn();
  const maxWallMs = mission.maxWallMinutes * 60_000;
  // Cap a single synchronous invocation only when targetWaves is literally "unlimited" AND no API wall-time hits first
  // (offline mode defaults to 4 waves per checkpoint batch and flags needsContinuation=true so caller/Actions chains endlessly)
  const safetyBatchWaves = mission.targetWaves === "unlimited" ? (offline || !apiKey ? 4 : 6) : mission.targetWaves;
  const srcFiles = listSrcFiles(root);
  const studyDir = path.join(root, "study");
  const curiosityFile = path.join(studyDir, "curiosity-queue.json");
  const implQueueFile = path.join(studyDir, "implementation-queue.json");
  const bodyQueueFile = path.join(root, "uranium-body", "body-queue.json");

  let needsContinuation = false;
  let executedThisRun = 0;

  while (true) {
    // Re-read abort signal from disk in case owner aborted asynchronously
    const latest = readJsonSafe(missionPath, null);
    if (latest?.abortRequested) {
      mission.status = "aborted";
      mission.abortRequested = true;
      break;
    }

    if (mission.targetWaves !== "unlimited" && mission.wavesCompleted >= mission.targetWaves) {
      mission.status = "completed";
      break;
    }
    if (mission.targetWaves === "unlimited" && executedThisRun >= safetyBatchWaves) {
      mission.status = "checkpointed";
      needsContinuation = true;
      break;
    }
    if (nowFn() - startMs >= maxWallMs) {
      mission.status = "checkpointed";
      needsContinuation = true;
      break;
    }

    const waveIndex = mission.wavesCompleted + 1;
    try {
      // 1. Dynamically spawn specialist cohort for this wave (zero global cap!)
      const waveGoal = waveIndex === 1 ? mission.goal : `${mission.goal} (wave ${waveIndex} deepening & verification)`;
      const spawnRes = await autoSpawnAgents({
        root,
        count: mission.agentsPerWave,
        goal: waveGoal,
        apiKey,
        model,
        offlineTemplate: offline || !apiKey,
        cooldownMs: offline ? 0 : 3000
      });
      for (const s of spawnRes.spawned || []) {
        if (!mission.spawnedAgents.includes(s.id)) mission.spawnedAgents.push(s.id);
      }

      // 2. Consult Sovereign Core / Authority Router (Core decides when promoted; Gemini strictly advises!)
      const waveAuthority = decideWithAuthority({
        task: waveGoal,
        geminiSuggestion: { action: "approve_execute", text: `Execute wave ${waveIndex} plan` },
        root
      });
      const sensoryDigest = readSensoryDigest(studyDir, 900);
      let plan;
      if (waveAuthority.vetoed) {
        mission.status = "halted_stagnation";
        mission.lastError = waveAuthority.vetoReason;
        break;
      }
      if (!offline && apiKey) {
        try {
          plan = await generateWavePlanWithGemini({ goal: mission.goal, waveIndex, mission, srcFiles, sensoryDigest, apiKey, model });
        } catch {
          plan = buildDeterministicWavePlan({ goal: mission.goal, waveIndex, srcFiles, root });
        }
      } else {
        plan = buildDeterministicWavePlan({ goal: mission.goal, waveIndex, srcFiles, root });
      }

      let curQ = readJsonArray(curiosityFile);
      let implQ = readJsonArray(implQueueFile);
      let bodyQ = readJsonArray(bodyQueueFile);
      let addedCur = 0;
      let addedImpl = 0;
      let addedBody = 0;

      for (const c of Array.isArray(plan.curiosityTopics) ? plan.curiosityTopics : []) {
        if (!assertPublicSafe(c?.topic || "", "curiosity").ok) continue;
        const r = addCuriosityItem(curQ, { track: c.track, topic: c.topic, priority: c.priority ?? 85, source: "limitless", createdAt: new Date(nowFn()).toISOString() });
        if (r.added) {
          curQ = r.queue;
          addedCur++;
          mission.queuedItems.push({ type: "curiosity", topic: c.topic });
        }
      }
      for (const t of Array.isArray(plan.codeTickets) ? plan.codeTickets : []) {
        if (!assertPublicSafe(`${t.title} ${t.description}`, "ticket").ok) continue;
        const r = addImplementationTicket(implQ, root, { ...t, source: "limitless", prepend: true, createdAt: new Date(nowFn()).toISOString() });
        if (r.added) {
          implQ = r.queue;
          addedImpl++;
          mission.queuedItems.push({ type: "code", targetFile: t.targetFile, title: t.title });
        }
      }
      for (const b of Array.isArray(plan.bodyTickets) ? plan.bodyTickets : []) {
        if (!assertPublicSafe(`${b.title} ${b.description}`, "body-ticket").ok) continue;
        const safePath = String(b.targetFile || "").replace(/\\/g, "/");
        if (!safePath.startsWith("uranium-body/") || safePath.includes("..") || !fs.existsSync(path.join(root, safePath))) continue;
        const dup = bodyQ.some((q) => String(q.title || "").toLowerCase() === String(b.title || "").toLowerCase());
        if (!dup) {
          const entry = {
            id: `body-lim-${crypto.createHash("sha256").update(`${waveIndex}:${b.title}`).digest("hex").slice(0, 6)}`,
            targetFile: safePath,
            title: String(b.title).trim(),
            description: String(b.description || b.title).trim(),
            acceptanceCheck: String(b.acceptanceCheck || "Verify tests pass.").trim(),
            source: "limitless",
            status: "pending",
            attempts: 0,
            createdAt: new Date(nowFn()).toISOString()
          };
          bodyQ.push(entry);
          addedBody++;
          mission.queuedItems.push({ type: "body", targetFile: safePath, title: entry.title });
        }
      }

      if (addedCur > 0) writeJson(curiosityFile, curQ);
      if (addedImpl > 0) writeJson(implQueueFile, implQ);
      if (addedBody > 0) writeJson(bodyQueueFile, bodyQ);

      mission.wavesCompleted = waveIndex;
      executedThisRun++;
      mission.stagnationCount = 0;
      mission.lastError = null;
      mission.history.push({
        wave: waveIndex,
        summary: String(plan.summary || `Wave ${waveIndex} completed`),
        decisionAuthority: waveAuthority.decisionAuthority,
        geminiRole: waveAuthority.geminiRole,
        mindsConsulted: waveAuthority.mindsConsulted,
        spawned: (spawnRes.spawned || []).length,
        addedCuriosity: addedCur,
        addedCodeTickets: addedImpl,
        addedBodyTickets: addedBody,
        at: new Date(nowFn()).toISOString()
      });
      mission.updatedAt = new Date(nowFn()).toISOString();
      writeJson(missionPath, mission);

      if (plan.done && mission.targetWaves === "unlimited") {
        mission.status = "completed";
        needsContinuation = false;
        break;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (mission.lastError === msg) mission.stagnationCount += 1;
      else mission.stagnationCount = 1;
      mission.lastError = msg.slice(0, 260);
      mission.updatedAt = new Date(nowFn()).toISOString();
      writeJson(missionPath, mission);
      if (mission.stagnationCount >= MAX_STAGNATION_REPEATS) {
        mission.status = "halted_stagnation";
        break;
      }
    }
  }

  mission.updatedAt = new Date(nowFn()).toISOString();
  writeJson(missionPath, mission);

  return {
    ok: mission.status !== "halted_stagnation",
    authorized: true,
    needsContinuation,
    mission,
    fleetAfter: getFleetStats({ agentsDir: path.join(root, "agents") })
  };
}

function setGithubOutput(entries) {
  const outPath = process.env.GITHUB_OUTPUT;
  if (!outPath) return;
  const lines = Object.entries(entries).map(([k, v]) => `${k}=${String(v).replace(/[\r\n]+/g, " ")}`);
  fs.appendFileSync(outPath, lines.join("\n") + "\n", "utf8");
}

function parseArg(args, flag, fallback = "") {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const [, , cmd = "list", ...args] = process.argv;
  if (cmd === "list") {
    console.log(JSON.stringify(listMissions(DEFAULT_ROOT), null, 2));
  } else if (cmd === "abort") {
    const res = abortMission({
      missionId: parseArg(args, "--id", args[0] || ""),
      candidateCode: process.env.URANIUM_OWNER_CODE_ATTEMPT || "",
      root: DEFAULT_ROOT
    });
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exit(1);
  } else if (cmd === "run") {
    const res = await runLimitlessMission({
      goal: parseArg(args, "--goal", ""),
      missionId: parseArg(args, "--id", ""),
      resume: args.includes("--resume"),
      waves: parseArg(args, "--waves", "unlimited"),
      agentsPerWave: Number(parseArg(args, "--agents-per-wave", "3")),
      maxWallMinutes: Number(parseArg(args, "--max-wall-minutes", "25")),
      dryRun: args.includes("--dry-run"),
      offline: args.includes("--offline"),
      candidateCode: process.env.URANIUM_OWNER_CODE_ATTEMPT || "",
      root: DEFAULT_ROOT
    });
    setGithubOutput({
      mission_id: res.mission?.id || "",
      status: res.mission?.status || "denied",
      needs_continuation: res.needsContinuation ? "true" : "false",
      waves_completed: String(res.mission?.wavesCompleted ?? 0)
    });
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exit(1);
  } else {
    console.error(`Unknown command: ${cmd}. Use list | run | abort`);
    process.exit(1);
  }
}
