import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  addCuriosityItem,
  applySurgicalEdits,
  checkYugaSeparation,
  extractBrainJson,
  fetchWithRetry,
  pickNextTicket,
  readJsonArray,
  readSensoryDigest,
  validateTargetFile,
  writeJson
} from "./cloud-brain-lib.mjs";
import { formatSpecialistDirective, routeSpecialist } from "./specialist-router.mjs";

const root = process.cwd();
const studyDir = path.join(root, "study");
const implQueueFile = path.join(studyDir, "implementation-queue.json");
const curiosityFile = path.join(studyDir, "curiosity-queue.json");
const implementedFile = path.join(studyDir, "IMPLEMENTED.md");
const isDryRun = process.argv.includes("--dry-run");

function setGithubOutput(entries) {
  const outPath = process.env.GITHUB_OUTPUT;
  if (!outPath) return;
  const lines = Object.entries(entries).map(([k, v]) => `${k}=${String(v).replace(/[\r\n]+/g, " ")}`);
  fs.appendFileSync(outPath, lines.join("\n") + "\n", "utf8");
}

function mdCell(text) {
  return String(text || "").replace(/\|/g, "\\|").replace(/[\r\n]+/g, " ").trim();
}

function recordFailure(implQueue, ticket, reason) {
  const now = new Date().toISOString();
  const shortReason = String(reason || "Unknown failure").replace(/\s+/g, " ").trim().slice(0, 260);
  const attempts = (Number(ticket.attempts) || 0) + 1;
  ticket.attempts = attempts;
  ticket.status = attempts >= 2 ? "skipped" : "failed_requeued";
  ticket.lastError = shortReason;
  ticket.updatedAt = now;
  writeJson(implQueueFile, implQueue);

  let curiosityQueue = readJsonArray(curiosityFile);
  const lessonTopic = `Why automated edit to ${ticket.targetFile} for "${ticket.title}" failed: ${shortReason.slice(0, 140)}`;
  const lessonCheck = checkYugaSeparation(lessonTopic);
  if (lessonCheck.ok) {
    const added = addCuriosityItem(curiosityQueue, {
      track: ticket.track || "threejs_low_vram",
      topic: lessonTopic,
      parentTopic: ticket.sourceTopic || ticket.title,
      depth: 2,
      priority: 85,
      createdAt: now
    });
    if (added.added) {
      curiosityQueue = added.queue;
      writeJson(curiosityFile, curiosityQueue);
    }
  }
  setGithubOutput({ implemented: "false", ticket_id: ticket.id });
  console.log(`Reverted ticket ${ticket.id} (${ticket.status}, attempt ${attempts}/2): ${shortReason}`);
}

function appendImplementedRow(row) {
  if (!fs.existsSync(implementedFile)) {
    const header = [
      "# DharmaVerse Automated Implementations",
      "",
      "Audit log of verified single-file `src/` tickets implemented by `scripts/cloud-brain-implement.mjs` via dedicated PR branches.",
      "",
      "| Date (UTC) | Ticket ID | Target File | Title | Branch | Status |",
      "| --- | --- | --- | --- | --- | --- |"
    ].join("\n") + "\n";
    fs.writeFileSync(implementedFile, header, "utf8");
  }
  const line = `| ${mdCell(row.date)} | \`${mdCell(row.id)}\` | \`${mdCell(row.targetFile)}\` | ${mdCell(row.title)} | \`${mdCell(row.branch)}\` | ${mdCell(row.status)} |\n`;
  fs.appendFileSync(implementedFile, line, "utf8");
}

function parsePatchPayload(rawText) {
  const { payload } = extractBrainJson(rawText);
  if (payload) return payload;
  try {
    const parsed = JSON.parse(String(rawText || "").trim());
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

const implQueue = readJsonArray(implQueueFile);
const ticket = pickNextTicket(implQueue);

if (!ticket) {
  console.log("No pending implementation tickets.");
  setGithubOutput({ implemented: "false" });
  process.exit(0);
}

const targetCheck = validateTargetFile(root, ticket.targetFile);
const yugaCheck = checkYugaSeparation(`${ticket.title || ""}\n${ticket.description || ""}\n${ticket.acceptanceCheck || ""}`);
const branch = `brain/auto-${String(ticket.id).replace(/[^a-zA-Z0-9_-]/g, "")}`;

if (isDryRun) {
  console.log("=== Cloud Brain Implement (DRY RUN) ===");
  console.log(`Ticket ID:        ${ticket.id}`);
  console.log(`Target File:      ${ticket.targetFile}`);
  console.log(`Path Guard:       ${targetCheck.ok ? `OK (${targetCheck.normalized})` : `BLOCKED (${targetCheck.reason})`}`);
  console.log(`Yuga Guard:       ${yugaCheck.ok ? `OK (${yugaCheck.yuga})` : `BLOCKED (${yugaCheck.reason})`}`);
  console.log(`Title:            ${ticket.title}`);
  console.log(`Acceptance Check: ${ticket.acceptanceCheck}`);
  console.log(`Planned Branch:   ${branch}`);
  console.log("No files modified.");
  setGithubOutput({ implemented: "false", ticket_id: ticket.id });
  process.exit(0);
}

if (!targetCheck.ok) {
  recordFailure(implQueue, ticket, `Target path guard rejected: ${targetCheck.reason}`);
  process.exit(0);
}

if (!yugaCheck.ok) {
  recordFailure(implQueue, ticket, `Yuga separation guard rejected: ${yugaCheck.reason}`);
  process.exit(0);
}

const apiKey = process.env.GEMINI_API_KEY || "";
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
if (!apiKey) {
  console.log("GEMINI_API_KEY missing; skipping automated implementation.");
  setGithubOutput({ implemented: "false", ticket_id: ticket.id });
  process.exit(0);
}

const originalContent = fs.readFileSync(targetCheck.resolved, "utf8");
const modelsDir = path.join(root, "public", "models");
const availableModels = fs.existsSync(modelsDir)
  ? fs.readdirSync(modelsDir).filter((f) => /\.(glb|gltf)$/i.test(f)).sort()
  : [];
const sensoryDigest = readSensoryDigest(studyDir, 900);
const specialist = routeSpecialist(`${ticket.track || ""} ${targetCheck.normalized} ${ticket.title || ""} ${ticket.description || ""} ${ticket.acceptanceCheck || ""}`);
console.log(`Specialist: ${specialist.id} (pool: ${specialist.poolSize})`);
const prompt = [
  "You are an automated surgical TypeScript/CSS patcher for DharmaVerse (Three.js + Vite, strict TypeScript).",
  formatSpecialistDirective(specialist),
  "Hard rules:",
  "- Modify ONLY the provided single file using minimal, exact search/replace edits.",
  "- Keep Treta Yuga (Ramayana) and Dvapara Yuga (Mahabharata) lore strictly separated.",
  "- Respect the auto-tiered graphics architecture in src/game/graphicsTiers.ts (keep LOW tier fast for 0.5 GB iGPUs, while supporting full shadows, HDR GLSL shaders, UnrealBloomPass, and RoomEnvironment IBL in BALANCED/ULTRA). Reuse src/game/divineShaders.ts, src/game/modelLoader.ts, and bump-mapped PBR textures in src/game/textures.ts. Prioritize grounded, weathered mythic art direction, multi-part architectural silhouettes, and crisp boss/combat feel over trivial helper utilities.",
  `- Never reference non-existent GLB files. Existing files under public/models/: ${availableModels.length > 0 ? availableModels.join(", ") : "(none — build procedural geometry instead)"}.`,
  "- Never introduce eval, secrets, .env reads, or external dependencies.",
  "- TypeScript runs with strict noUnusedLocals (TS6133): every new function, variable, type, or import MUST be exported or called inside this file.",
  ...(sensoryDigest ? ["", "Latest Cloud Brain Eyes/Ears sensory telemetry:", sensoryDigest] : []),
  "",
  `Ticket ID: ${ticket.id}`,
  `Target File: ${targetCheck.normalized}`,
  `Title: ${ticket.title}`,
  `Description: ${ticket.description || ticket.title}`,
  `Acceptance Check: ${ticket.acceptanceCheck}`,
  "",
  "Current file contents:",
  "```",
  originalContent,
  "```",
  "",
  "Respond ONLY with valid JSON matching the schema (no prose outside JSON)."
].join("\n");

const PATCH_RESPONSE_SCHEMA = {
  type: "OBJECT",
  required: ["summary", "edits"],
  properties: {
    summary: { type: "STRING" },
    edits: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        required: ["search", "replace"],
        properties: {
          search: { type: "STRING" },
          replace: { type: "STRING" }
        }
      }
    }
  }
};

let patchPayload;
try {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetchWithRetry(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 4096,
        responseMimeType: "application/json",
        responseSchema: PATCH_RESPONSE_SCHEMA
      }
    })
  });
  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  patchPayload = parsePatchPayload(rawText);
  if (!patchPayload || !Array.isArray(patchPayload.edits)) {
    throw new Error("Model did not return valid JSON edits payload.");
  }
} catch (err) {
  recordFailure(implQueue, ticket, err instanceof Error ? err.message : String(err));
  process.exit(0);
}

const editResult = applySurgicalEdits(originalContent, patchPayload.edits);
if (!editResult.ok) {
  recordFailure(implQueue, ticket, `Patch apply failed: ${editResult.reason}`);
  process.exit(0);
}

let verified = false;
try {
  fs.writeFileSync(targetCheck.resolved, editResult.content, "utf8");
  execSync("npx tsc --noEmit && npm run build", {
    cwd: root,
    encoding: "utf8",
    stdio: "pipe",
    timeout: 180000
  });
  verified = true;
} catch (err) {
  // Always restore original file immediately on check/build failure.
  fs.writeFileSync(targetCheck.resolved, originalContent, "utf8");
  const stderr = err?.stderr ? String(err.stderr) : "";
  const stdout = err?.stdout ? String(err.stdout) : "";
  const detail = (stderr || stdout || (err instanceof Error ? err.message : String(err))).trim();
  recordFailure(implQueue, ticket, `Typecheck/build failed: ${detail}`);
  process.exit(0);
}

if (verified) {
  const now = new Date();
  const stamp = now.toISOString().replace("T", " ").slice(0, 16) + " UTC";
  ticket.status = "pr_opened";
  ticket.branch = branch;
  ticket.summary = String(patchPayload.summary || ticket.title).trim();
  ticket.specialist = specialist.id;
  ticket.updatedAt = now.toISOString();
  writeJson(implQueueFile, implQueue);

  appendImplementedRow({
    date: stamp,
    id: ticket.id,
    targetFile: targetCheck.normalized,
    title: ticket.title,
    branch,
    status: "pr_opened"
  });

  setGithubOutput({
    implemented: "true",
    ticket_id: ticket.id,
    target_file: targetCheck.normalized,
    title: ticket.title,
    branch
  });
  console.log(`Implemented and verified ticket ${ticket.id} (${editResult.appliedCount} edit(s)) on ${targetCheck.normalized}.`);
}
