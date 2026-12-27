import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const MAX_CURIOSITY_QUEUE = 120;
export const MAX_IMPL_QUEUE = 60;

export const VALID_TRACKS = new Set([
  "game_design",
  "threejs_low_vram",
  "canvas2d_combat",
  "mythic_lore",
  "cinema_direction",
  "series_pacing",
  "novels_worldbuilding",
  "theory_and_psychology"
]);

const TRETA_PATTERNS = [
  /\btreta\b/i,
  /\bramayana\b/i,
  /\bshri\s+rama\b/i,
  /\brama\b/i,
  /\bsita\b/i,
  /\blakshmana\b/i,
  /\bhanuman\b/i,
  /\bravana\b/i,
  /\bindrajit\b/i,
  /\bkumbhakarna\b/i,
  /\bvibhishana\b/i,
  /\bsugriva\b/i,
  /\bsugreeva\b/i,
  /\bvali\b/i,
  /\bjatayu\b/i,
  /\bayodhya\b/i,
  /\bkishkindha\b/i,
  /\bdandakaranya\b/i,
  /\bpanchavati\b/i,
  /\blanka\b/i,
  /\bram\s+setu\b/i,
  /\bvanara\b/i,
  /\bashoka\s+vatika\b/i,
  /\bshurpanakha\b/i,
  /\bbharata\b/i,
  /\bshatrughna\b/i,
  /\bmaricha\b/i,
  /\bkodanda\b/i
];

const DVAPARA_PATTERNS = [
  /\bdvapara\b/i,
  /\bmahabharata\b/i,
  /\bshri\s+krishna\b/i,
  /\bkrishna\b/i,
  /\barjuna\b/i,
  /\bbhima\b/i,
  /\byudhishthira\b/i,
  /\bnakula\b/i,
  /\bsahadeva\b/i,
  /\bdraupadi\b/i,
  /\bkarna\b/i,
  /\bbhishma\b/i,
  /\bdronacharya\b/i,
  /\bdrona\b/i,
  /\bduryodhana\b/i,
  /\bdushasana\b/i,
  /\bshakuni\b/i,
  /\babhimanyu\b/i,
  /\bashwatthama\b/i,
  /\bkurukshetra\b/i,
  /\bhastinapura\b/i,
  /\bindraprastha\b/i,
  /\bpandavas?\b/i,
  /\bkauravas?\b/i,
  /\bchakravyuh\b/i,
  /\bgandiva\b/i,
  /\bpanchajanya\b/i,
  /\bkunti\b/i,
  /\bvidura\b/i,
  /\bghatotkacha\b/i,
  /\bsanjaya\b/i,
  /\bshikhandi\b/i,
  /\bkripacharya\b/i
];

export function normalizeKey(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function shortHash(text) {
  return crypto.createHash("sha256").update(String(text || "")).digest("hex").slice(0, 8);
}

export function makeId(prefix, seed) {
  return `${prefix}-${shortHash(normalizeKey(seed) || String(Date.now()))}`;
}

export function checkYugaSeparation(text) {
  const input = String(text || "");
  const tretaHits = [];
  const dvaparaHits = [];

  for (const re of TRETA_PATTERNS) {
    const m = input.match(re);
    if (m) tretaHits.push(m[0]);
  }
  for (const re of DVAPARA_PATTERNS) {
    const m = input.match(re);
    if (m) dvaparaHits.push(m[0]);
  }

  if (tretaHits.length > 0 && dvaparaHits.length > 0) {
    return {
      ok: false,
      yuga: "mixed",
      tretaHits,
      dvaparaHits,
      reason: `Mixed Treta Yuga (${tretaHits.join(", ")}) and Dvapara Yuga (${dvaparaHits.join(", ")})`
    };
  }
  if (tretaHits.length > 0) {
    return { ok: true, yuga: "treta", tretaHits, dvaparaHits, reason: null };
  }
  if (dvaparaHits.length > 0) {
    return { ok: true, yuga: "dvapara", tretaHits, dvaparaHits, reason: null };
  }
  return { ok: true, yuga: "neutral", tretaHits, dvaparaHits, reason: null };
}

export function readJsonArray(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  return Array.isArray(parsed) ? parsed : [];
}

export function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

export function listSrcFiles(root) {
  const srcRoot = path.resolve(root, "src");
  if (!fs.existsSync(srcRoot)) return [];
  const out = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && !entry.name.endsWith(".bak")) {
        out.push(path.relative(root, full).replace(/\\/g, "/"));
      }
    }
  }
  walk(srcRoot);
  return out.sort();
}

export function validateTargetFile(root, targetFile) {
  if (typeof targetFile !== "string") {
    return { ok: false, resolved: null, normalized: null, reason: "targetFile must be a string" };
  }
  const raw = targetFile.trim();
  if (!raw || raw.includes("\0")) {
    return { ok: false, resolved: null, normalized: null, reason: "targetFile is empty or contains null byte" };
  }
  if (/^[a-zA-Z]:/.test(raw) || raw.startsWith("/") || raw.startsWith("\\")) {
    return { ok: false, resolved: null, normalized: null, reason: "targetFile must be a relative path under src/" };
  }
  const posix = raw.replace(/\\/g, "/").replace(/^\.\//, "");
  if (!posix.startsWith("src/") || posix.split("/").includes("..")) {
    return { ok: false, resolved: null, normalized: null, reason: "targetFile must stay strictly under src/" };
  }
  if (posix.endsWith(".bak") || /(^|\/)\.env/i.test(posix)) {
    return { ok: false, resolved: null, normalized: null, reason: "targetFile extension or name is forbidden" };
  }

  const srcRoot = path.resolve(root, "src");
  const resolved = path.resolve(root, posix);
  const relFromSrc = path.relative(srcRoot, resolved);
  if (!relFromSrc || relFromSrc.startsWith("..") || path.isAbsolute(relFromSrc)) {
    return { ok: false, resolved: null, normalized: null, reason: "targetFile escapes src/" };
  }
  if (!fs.existsSync(resolved)) {
    return { ok: false, resolved: null, normalized: null, reason: `targetFile does not exist: ${posix}` };
  }

  let realSrc;
  let realTarget;
  try {
    realSrc = fs.realpathSync(srcRoot);
    realTarget = fs.realpathSync(resolved);
  } catch {
    return { ok: false, resolved: null, normalized: null, reason: `Unable to resolve targetFile: ${posix}` };
  }
  const realRel = path.relative(realSrc, realTarget);
  if (!realRel || realRel.startsWith("..") || path.isAbsolute(realRel)) {
    return { ok: false, resolved: null, normalized: null, reason: "targetFile symlink escapes src/" };
  }
  if (!fs.statSync(realTarget).isFile()) {
    return { ok: false, resolved: null, normalized: null, reason: "targetFile is not a regular file" };
  }

  const normalized = path.relative(root, resolved).replace(/\\/g, "/");
  return { ok: true, resolved: realTarget, normalized, reason: null };
}

export function extractBrainJson(rawText) {
  const text = String(rawText || "").trim();
  const fencedRegex = /```(?:brain-json|json)\s*\r?\n([\s\S]*?)\r?\n```\s*$/i;
  const match = text.match(fencedRegex);
  if (!match) {
    return { markdown: text, payload: null };
  }
  const markdown = text.slice(0, match.index).trim();
  try {
    const payload = JSON.parse(match[1]);
    return { markdown: markdown || text, payload: payload && typeof payload === "object" ? payload : null };
  } catch {
    return { markdown: markdown || text, payload: null };
  }
}

function pruneQueue(queue, maxSize, isRemovableDone) {
  if (queue.length <= maxSize) return queue;
  const out = [...queue];
  while (out.length > maxSize) {
    const doneIdx = out.findIndex(isRemovableDone);
    if (doneIdx !== -1) {
      out.splice(doneIdx, 1);
      continue;
    }
    let lowestIdx = 0;
    let lowestPrio = Number(out[0]?.priority ?? 0);
    for (let i = 1; i < out.length; i++) {
      const p = Number(out[i]?.priority ?? 0);
      if (p < lowestPrio) {
        lowestPrio = p;
        lowestIdx = i;
      }
    }
    out.splice(lowestIdx, 1);
  }
  return out;
}

export function addCuriosityItem(queue, candidate, maxSize = MAX_CURIOSITY_QUEUE) {
  const topic = String(candidate?.topic || "").trim();
  if (!topic || topic.length < 8) {
    return { queue, added: false, reason: "topic too short or empty" };
  }

  const yuga = checkYugaSeparation(topic);
  if (!yuga.ok) {
    return { queue, added: false, reason: yuga.reason };
  }

  const track = VALID_TRACKS.has(candidate?.track) ? candidate.track : "game_design";
  const key = normalizeKey(topic);
  if (queue.some((item) => normalizeKey(item.topic) === key)) {
    return { queue, added: false, reason: "duplicate topic" };
  }

  const rawPriority = Number(candidate?.priority);
  const priority = Number.isFinite(rawPriority) ? Math.max(1, Math.min(100, Math.round(rawPriority))) : 50;
  const rawDepth = Number(candidate?.depth);
  const depth = Number.isFinite(rawDepth) ? Math.max(1, Math.round(rawDepth)) : 1;

  const entry = {
    id: candidate?.id || makeId("cur", `${track}:${topic}`),
    track,
    topic,
    parentTopic: candidate?.parentTopic || null,
    depth,
    priority,
    status: "pending",
    ...(candidate?.source ? { source: String(candidate.source).slice(0, 32) } : {}),
    createdAt: candidate?.createdAt || new Date().toISOString()
  };

  if (queue.some((item) => item.id === entry.id)) {
    return { queue, added: false, reason: "duplicate id" };
  }

  const next = pruneQueue([...queue, entry], maxSize, (it) => it.status === "done" || it.status === "rejected");
  return { queue: next, added: true, item: entry, reason: null };
}

export function pickNextCuriosity(queue) {
  const pending = queue.filter((item) => item && item.status === "pending");
  if (pending.length === 0) return null;
  pending.sort((a, b) => {
    const pDiff = (Number(b.priority) || 0) - (Number(a.priority) || 0);
    if (pDiff !== 0) return pDiff;
    const dDiff = (Number(a.depth) || 0) - (Number(b.depth) || 0);
    if (dDiff !== 0) return dDiff;
    return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
  });
  return pending[0];
}

export function addImplementationTicket(queue, root, candidate, maxSize = MAX_IMPL_QUEUE) {
  if (!candidate || typeof candidate !== "object") {
    return { queue, added: false, reason: "empty ticket" };
  }
  const title = String(candidate.title || "").trim();
  const description = String(candidate.description || "").trim();
  const acceptanceCheck = String(candidate.acceptanceCheck || "").trim();
  if (!title || !acceptanceCheck) {
    return { queue, added: false, reason: "ticket missing title or acceptanceCheck" };
  }

  const targetCheck = validateTargetFile(root, candidate.targetFile);
  if (!targetCheck.ok) {
    return { queue, added: false, reason: targetCheck.reason };
  }

  const yuga = checkYugaSeparation(`${title}\n${description}\n${acceptanceCheck}`);
  if (!yuga.ok) {
    return { queue, added: false, reason: yuga.reason };
  }

  const dedupeKey = normalizeKey(`${targetCheck.normalized} ${title}`);
  if (queue.some((t) => normalizeKey(`${t.targetFile} ${t.title}`) === dedupeKey)) {
    return { queue, added: false, reason: "duplicate ticket" };
  }

  const track = VALID_TRACKS.has(candidate.track) ? candidate.track : "threejs_low_vram";
  const entry = {
    id: candidate.id || makeId("tkt", `${targetCheck.normalized}:${title}`),
    track,
    targetFile: targetCheck.normalized,
    title,
    description: description || title,
    acceptanceCheck,
    sourceTopic: candidate.sourceTopic || null,
    ...(candidate.source ? { source: String(candidate.source).slice(0, 32) } : {}),
    status: "pending",
    attempts: 0,
    createdAt: candidate.createdAt || new Date().toISOString()
  };

  if (queue.some((t) => t.id === entry.id)) {
    return { queue, added: false, reason: "duplicate ticket id" };
  }

  const ordered = candidate.prepend ? [entry, ...queue] : [...queue, entry];
  const next = pruneQueue(ordered, maxSize, (it) => it.status === "pr_opened");
  return { queue: next, added: true, item: entry, reason: null };
}

export function pickNextTicket(queue) {
  return queue.find((item) => item && item.status === "pending") || null;
}

export function applySurgicalEdits(source, edits) {
  if (!Array.isArray(edits) || edits.length === 0) {
    return { ok: false, content: source, appliedCount: 0, reason: "no edits provided" };
  }
  if (edits.length > 8) {
    return { ok: false, content: source, appliedCount: 0, reason: "too many edits (max 8 per surgical ticket)" };
  }

  let current = source;
  let appliedCount = 0;
  for (let i = 0; i < edits.length; i++) {
    const edit = edits[i];
    const search = typeof edit?.search === "string" ? edit.search : "";
    const replace = typeof edit?.replace === "string" ? edit.replace : null;
    if (!search || replace === null) {
      return { ok: false, content: source, appliedCount: 0, reason: `edit[${i}] missing search/replace strings` };
    }
    if (search === replace) {
      return { ok: false, content: source, appliedCount: 0, reason: `edit[${i}] is a no-op` };
    }

    const searchYuga = checkYugaSeparation(search);
    const replaceYuga = checkYugaSeparation(replace);
    if (!replaceYuga.ok && searchYuga.ok) {
      return { ok: false, content: source, appliedCount: 0, reason: `edit[${i}] violates Yuga separation: ${replaceYuga.reason}` };
    }

    const firstIdx = current.indexOf(search);
    if (firstIdx === -1) {
      return { ok: false, content: source, appliedCount: 0, reason: `edit[${i}] search snippet not found in target file` };
    }
    const secondIdx = current.indexOf(search, firstIdx + search.length);
    if (secondIdx !== -1) {
      return { ok: false, content: source, appliedCount: 0, reason: `edit[${i}] search snippet matched multiple locations` };
    }

    current = current.slice(0, firstIdx) + replace + current.slice(firstIdx + search.length);
    appliedCount++;
  }

  if (!current.trim()) {
    return { ok: false, content: source, appliedCount: 0, reason: "patch emptied the target file" };
  }
  return { ok: true, content: current, appliedCount, reason: null };
}

export async function fetchWithRetry(url, options, maxAttempts = 3) {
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

export function collectRecentHeadings(filePath, limit = 8) {
  if (!filePath || !fs.existsSync(filePath)) return [];
  const cap = Math.max(1, Math.min(25, Number(limit) || 8));
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  const headings = [];
  for (let i = lines.length - 1; i >= 0 && headings.length < cap; i--) {
    const m = lines[i].match(/^##\s+(.+)$/);
    if (m && m[1].trim()) {
      headings.push(m[1].trim());
    }
  }
  return headings;
}

export function readRelevantKnowledgeDigest(studyDir, maxChars = 900) {
  const indexPath = path.join(studyDir, "INDEX.md");
  if (!fs.existsSync(indexPath)) return "";
  const lines = fs
    .readFileSync(indexPath, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.startsWith("| ") && !l.startsWith("| Track |") && !l.startsWith("| ---"));
  const compact = lines.map((l) => l.replace(/\s*\|\s*\[[^\]]+\]\([^)]+\)\s*\|\s*$/, " |")).join("\n");
  return compact.slice(0, Math.max(120, Number(maxChars) || 900));
}

export function buildBrainBatchPlan(state, curiosityQueue, tracks, batchSize = 1) {
  const targetCount = Math.max(1, Math.min(tracks.length, Math.min(8, Number(batchSize) || 1)));
  const plan = [];
  const usedTrackIds = new Set();

  const sortedCuriosity = [...(Array.isArray(curiosityQueue) ? curiosityQueue : [])]
    .filter((c) => c && c.status === "pending")
    .sort((a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0));

  for (const item of sortedCuriosity) {
    if (plan.length >= targetCount) break;
    const trackIdx = tracks.findIndex((t) => t.id === item.track);
    const resolvedIdx = trackIdx >= 0 ? trackIdx : 0;
    const track = tracks[resolvedIdx];
    if (usedTrackIds.has(track.id)) continue;
    const guard = checkYugaSeparation(item.topic);
    if (!guard.ok) continue;
    usedTrackIds.add(track.id);
    plan.push({
      mode: "curiosity",
      trackIdx: resolvedIdx,
      curiosityId: item.id,
      topic: item.topic,
      depth: Number(item.depth) || 1,
      priority: Number(item.priority) || 60
    });
  }

  let nextIdx = (Number(state?.nextTrackIndex) || 0) % tracks.length;
  let attempts = 0;
  while (plan.length < targetCount && attempts < tracks.length) {
    const track = tracks[nextIdx];
    attempts++;
    if (!usedTrackIds.has(track.id)) {
      usedTrackIds.add(track.id);
      plan.push({
        mode: "round_robin",
        trackIdx: nextIdx,
        curiosityId: null
      });
    }
    nextIdx = (nextIdx + 1) % tracks.length;
  }

  return plan;
}

export function listPublicModels(root) {
  const modelsDir = path.resolve(root, "public", "models");
  if (!fs.existsSync(modelsDir)) return [];
  return fs
    .readdirSync(modelsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(glb|gltf)$/i.test(entry.name))
    .map((entry) => `public/models/${entry.name}`)
    .sort();
}

export function sanitizeCritiqueJson(rawText) {
  let cleaned = String(rawText || "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const sIdx = cleaned.indexOf("{");
  const eIdx = cleaned.lastIndexOf("}");
  if (sIdx !== -1 && eIdx > sIdx) {
    cleaned = cleaned.slice(sIdx, eIdx + 1);
  }
  cleaned = cleaned
    .replace(/,\s*([}\]])/g, "$1")
    .replace(/:\s*-\s*(?=[,}\]])/g, ": 0")
    .replace(/:\s*-\s*([^\d.\s])/g, ": 0$1")
    .replace(/:\s*NaN\b/g, ": 0")
    .replace(/:\s*Infinity\b/g, ": 10")
    .replace(/:\s*-Infinity\b/g, ": 0");
  try {
    const data = JSON.parse(cleaned);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, data: null, error: "Parsed JSON was not an object", cleaned };
    }
    return { ok: true, data, error: null, cleaned };
  } catch (err) {
    return { ok: false, data: null, error: err instanceof Error ? err.message : String(err), cleaned };
  }
}

export function clampScore(value, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.max(0, Math.min(10, n)) * 10) / 10;
}

export function normalizeScores(rawScores, metricKeys) {
  const src = rawScores && typeof rawScores === "object" ? rawScores : {};
  const out = {};
  const values = [];
  for (const key of metricKeys) {
    const v = clampScore(src[key], 0);
    out[key] = v;
    if (v > 0) values.push(v);
  }
  const explicitOverall = clampScore(src.overall, 0);
  if (explicitOverall > 0) {
    out.overall = explicitOverall;
  } else if (values.length > 0) {
    out.overall = Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
  } else {
    out.overall = 0;
  }
  return out;
}

export function readSensorySnapshot(studyDir) {
  const snapPath = path.join(studyDir, "sensory-snapshot.json");
  if (!fs.existsSync(snapPath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(snapPath, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function updateSensorySnapshot(studyDir, patch) {
  const current = readSensorySnapshot(studyDir);
  const next = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString()
  };
  writeJson(path.join(studyDir, "sensory-snapshot.json"), next);
  return next;
}

export function ingestSensoryFindings(root, options = {}) {
  const {
    source = "eyes",
    signals = [],
    topFixes = [],
    runtimeErrors = [],
    defaultTrack = source === "ears" ? "game_design" : "threejs_low_vram",
    maxSignals = 3,
    maxTickets = 2,
    maxPendingPerSource = source === "eyes" ? 3 : 2,
    prepend = true
  } = options;

  const studyDir = path.join(root, "study");
  const curiosityFile = path.join(studyDir, "curiosity-queue.json");
  const implQueueFile = path.join(studyDir, "implementation-queue.json");
  const now = new Date().toISOString();

  let curiosityQueue = readJsonArray(curiosityFile);
  let implQueue = readJsonArray(implQueueFile);

  let curiosityAdded = 0;
  let ticketsAdded = 0;
  const skippedFixes = [];

  const activePending = implQueue.filter(
    (t) =>
      t &&
      (t.status === "pending" || !t.status) &&
      (t.source === source || (source === "eyes" && t.track === "visual_art_direction"))
  ).length;

  for (const err of runtimeErrors.slice(0, 2)) {
    const clean = String(err || "").replace(/\s+/g, " ").trim().slice(0, 140);
    if (!clean) continue;
    const topic = `[${source.toUpperCase()} Runtime Error] Investigate and eliminate: ${clean}`;
    const res = addCuriosityItem(curiosityQueue, {
      track: source === "ears" ? "game_design" : "threejs_low_vram",
      topic,
      parentTopic: `${source} telemetry`,
      depth: 1,
      priority: 92,
      source,
      createdAt: now
    });
    if (res.added) {
      curiosityQueue = res.queue;
      curiosityAdded++;
    }
  }

  for (const sig of signals.slice(0, maxSignals)) {
    const clean = String(sig || "").replace(/\s+/g, " ").trim().slice(0, 180);
    if (!clean || clean.length < 12) continue;
    const isMotion = /camera|motion|anim|pacing|fps|frame|flicker|jitter|video|record/i.test(clean);
    const isUi = /ui|hud|badge|overlay|border|text|readability|button|contrast|overlap/i.test(clean);
    const track = source === "ears"
      ? (isMotion ? "canvas2d_combat" : "game_design")
      : (isUi ? "canvas2d_combat" : isMotion ? "cinema_direction" : defaultTrack);
    const topic = `[${source.toUpperCase()} Critique] Fix sensory issue: ${clean}`;
    const res = addCuriosityItem(curiosityQueue, {
      track,
      topic,
      parentTopic: `cloud-brain-${source}`,
      depth: 1,
      priority: source === "ears" ? 80 : 84,
      source,
      createdAt: now
    });
    if (res.added) {
      curiosityQueue = res.queue;
      curiosityAdded++;
    }
  }

  for (const fix of topFixes) {
    if (ticketsAdded >= maxTickets || activePending + ticketsAdded >= maxPendingPerSource) {
      if (activePending + ticketsAdded >= maxPendingPerSource) {
        skippedFixes.push({
          targetFile: fix?.targetFile || "",
          title: fix?.title || "",
          reason: `pending ${source} queue cap reached (${maxPendingPerSource})`
        });
      }
      continue;
    }
    if (!fix || typeof fix !== "object") continue;
    const targetCheck = validateTargetFile(root, fix.targetFile);
    if (!targetCheck.ok) {
      skippedFixes.push({ targetFile: fix.targetFile || "", title: fix.title || "", reason: targetCheck.reason });
      continue;
    }
    const spec = String(fix.spec || "").trim();
    const title = String(fix.title || "").trim();
    if (!title || !spec) continue;
    const acceptanceCheck = source === "eyes"
      ? "Respect graphicsTiers.ts (keep LOW smooth for 0.5 GB iGPU, push craft in BALANCED/ULTRA), keep each Yuga realm strictly isolated, and pass npx tsc --noEmit && npm run build."
      : `Addresses latest Cloud Brain ${source.toUpperCase()} finding cleanly while keeping each Yuga realm isolated; npx tsc --noEmit && npm run build passes.`;
    const res = addImplementationTicket(implQueue, root, {
      track: source === "ears" ? "game_design" : defaultTrack,
      targetFile: targetCheck.normalized,
      title,
      description: spec,
      acceptanceCheck,
      sourceTopic: `cloud-brain-${source}`,
      source,
      prepend,
      createdAt: now
    });
    if (res.added) {
      implQueue = res.queue;
      ticketsAdded++;
    } else {
      skippedFixes.push({ targetFile: targetCheck.normalized, title, reason: res.reason });
    }
  }

  if (curiosityAdded > 0) writeJson(curiosityFile, curiosityQueue);
  if (ticketsAdded > 0) writeJson(implQueueFile, implQueue);

  return { curiosityAdded, ticketsAdded, skippedFixes };
}

export function readSensoryDigest(studyDir, maxChars = 1400) {
  const sections = [];
  const eyesLog = readJsonArray(path.join(studyDir, "visual-critique-log.json"));
  const earsLog = readJsonArray(path.join(studyDir, "audio-critique-log.json"));
  const snapshot = readSensorySnapshot(studyDir);

  if (eyesLog.length > 0) {
    const latest = eyesLog[eyesLog.length - 1];
    const prev = eyesLog.length > 1 ? eyesLog[eyesLog.length - 2] : null;
    const overall = latest?.scores?.overall ?? "?";
    const delta =
      prev && Number.isFinite(Number(latest?.scores?.overall)) && Number.isFinite(Number(prev?.scores?.overall))
        ? ` (delta ${(Number(latest.scores.overall) - Number(prev.scores.overall) >= 0 ? "+" : "")}${(Number(latest.scores.overall) - Number(prev.scores.overall)).toFixed(1)})`
        : "";
    const topFlaws = [...(latest?.toySignals || []), ...(latest?.motionSignals || [])]
      .slice(0, 3)
      .map((s) => String(s).slice(0, 120));
    const eyesMeta = snapshot?.eyes
      ? ` | fps=${snapshot.eyes.fpsEstimate ?? "?"} | video=${snapshot.eyes.videoRecorded ? "yes" : "no"} | errors=${snapshot.eyes.consoleErrorCount ?? 0}`
      : "";
    sections.push(
      `Eyes (latest ${latest?.date?.slice(0, 16) || "?"}): overall ${overall}/10${delta}${eyesMeta}` +
      (topFlaws.length > 0 ? `\n  Flaws: ${topFlaws.join(" ; ")}` : "")
    );
  }

  if (earsLog.length > 0) {
    const latest = earsLog[earsLog.length - 1];
    const overall = latest?.scores?.overall ?? "?";
    const metrics = latest?.metrics || snapshot?.ears?.metrics || null;
    const mStr = metrics
      ? ` | peak=${metrics.peakDb ?? "?"}dB rms=${metrics.rmsDb ?? "?"}dB crest=${metrics.crestFactorDb ?? "?"}dB clipped=${metrics.clippedSamples ?? 0} mode=${metrics.captureMode || "?"}`
      : "";
    const topFlaws = (latest?.harshSignals || []).slice(0, 3).map((s) => String(s).slice(0, 120));
    sections.push(
      `Ears (latest ${latest?.date?.slice(0, 16) || "?"}): overall ${overall}/10${mStr}` +
      (topFlaws.length > 0 ? `\n  Flaws: ${topFlaws.join(" ; ")}` : "")
    );
  }

  if (snapshot?.externalSources && typeof snapshot.externalSources === "object") {
    for (const [name, info] of Object.entries(snapshot.externalSources)) {
      if (info && typeof info === "object") {
        sections.push(
          `External[${name}]: ${String(info.summary || "connected").slice(0, 140)} (${info.updatedAt || "?"})`
        );
      }
    }
  }

  return sections.join("\n").slice(0, Math.max(200, Number(maxChars) || 1400));
}

