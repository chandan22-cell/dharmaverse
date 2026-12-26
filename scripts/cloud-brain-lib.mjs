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
    status: "pending",
    attempts: 0,
    createdAt: candidate.createdAt || new Date().toISOString()
  };

  if (queue.some((t) => t.id === entry.id)) {
    return { queue, added: false, reason: "duplicate ticket id" };
  }

  const next = pruneQueue([...queue, entry], maxSize, (it) => it.status === "pr_opened");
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
