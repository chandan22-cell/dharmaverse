import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchWithRetry, readSensoryDigest, readSensorySnapshot } from "./cloud-brain-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(__dirname, "..");
export const DEFAULT_AGENTS_DIR = path.join(DEFAULT_ROOT, "agents");

export const NON_AGENT_FILES = new Set(["divisions.json", "state.json", "profiles.json", "registry.json"]);

export const PRIVATE_LEAK_RE =
  /\b(brightfunded|fortraders|matchtrader|clash\s*24|mt5|metatrader|prop-firm\s*login|broker\s*password|live\s*broker\s*account)\b/i;

const TRETA_RE =
  /\b(treta\s*yuga|treta|ramayan[a]?|ayodhya|lanka|ravan[a]?|hanuman|rama|sita|lakshman[a]?|vibhishan[a]?|sugriva|dandaka|panchavati|kishkindha|pushpaka|ram\s*setu|ramsetu|ashoka\s*vatika|dasharath[a]?)\b/i;
const DVAPARA_RE =
  /\b(dvapara\s*yuga|dvapara|mahabharat[a]?|kurukshetra|pandav[a]?s?|kaurav[a]?s?|hastinapur[a]?|indraprastha|dwarka|dwaraka|mathura|krishna|arjun[a]?|bhima|yudhishthir[a]?|nakula|sahadeva|draupadi|karna|bhishma|drona|duryodhana|shakuni|abhimanyu|chakravyuh[a]?|padmavyuh[a]?|bhagavad|gita)\b/i;
const ACTIVE_MIX_RE = /\b(mix|blend|combine|merge|crossover|cross-over|unify|fuse)\b/i;
const NEGATION_RE = /\b(never|no|not|without|avoid|prevent|prohibit|forbid|reject|zero|strictly\s+separate|do\s+not|don't)\b/i;

export const MYTHIC_DIVISIONS = new Set([
  "01-dharmaverse-3d",
  "02-yuga-chronicles-2d",
  "07-mythic-lore"
]);

export function slugify(input, fallback = "specialist") {
  const cleaned = String(input || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned || fallback;
}

export function isSafeChild(parentDir, targetPath) {
  const rel = path.relative(parentDir, targetPath);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

export function assertPublicSafe(text, label = "spec") {
  if (PRIVATE_LEAK_RE.test(String(text || ""))) {
    const m = String(text || "").match(PRIVATE_LEAK_RE);
    return { ok: false, reason: `${label} contains private/trading reference '${m?.[0] || "redacted"}'` };
  }
  return { ok: true, reason: null };
}

export function checkSpecYugaSeparation(text) {
  for (const sentence of String(text || "").split(/(?<=[.!?])\s+|\n+/)) {
    if (TRETA_RE.test(sentence) && DVAPARA_RE.test(sentence) && ACTIVE_MIX_RE.test(sentence) && !NEGATION_RE.test(sentence)) {
      return { ok: false, reason: `Unguarded Treta/Dvapara mixing: "${sentence.slice(0, 120)}"` };
    }
  }
  return { ok: true, reason: null };
}

export function validateAgentSpec(spec) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    return { ok: false, reason: "Spec must be a JSON object" };
  }
  const required = ["id", "name", "division", "mission", "systemPrompt", "inputSchema", "outputSchema", "guardrails", "evalRubric", "smokeTest"];
  for (const key of required) {
    if (spec[key] === undefined || spec[key] === null || spec[key] === "") {
      return { ok: false, reason: `Missing required field '${key}'` };
    }
  }
  if (typeof spec.systemPrompt !== "string" || spec.systemPrompt.trim().length < 80) {
    return { ok: false, reason: "systemPrompt must be at least 80 characters" };
  }
  if (!Array.isArray(spec.guardrails) || spec.guardrails.length < 2) {
    return { ok: false, reason: "Need at least 2 guardrails" };
  }
  if (!Array.isArray(spec.evalRubric) || spec.evalRubric.length < 2) {
    return { ok: false, reason: "Need at least 2 evalRubric items" };
  }
  const st = spec.smokeTest;
  const hasInput =
    (typeof st?.sampleInput === "string" && st.sampleInput.trim().length > 0) ||
    (typeof st?.sampleInput === "object" && st.sampleInput !== null && Object.keys(st.sampleInput).length > 0);
  if (!st || typeof st !== "object" || !hasInput || !Array.isArray(st.expectedChecks) || st.expectedChecks.length < 1) {
    return { ok: false, reason: "smokeTest must contain non-empty sampleInput and expectedChecks" };
  }

  const serialized = JSON.stringify(spec);
  const pubCheck = assertPublicSafe(serialized, spec.id);
  if (!pubCheck.ok) return pubCheck;

  const text = [spec.mission, spec.systemPrompt, ...spec.guardrails, ...spec.evalRubric].join("\n");
  const yuga = checkSpecYugaSeparation(text);
  if (!yuga.ok) return yuga;

  return { ok: true, reason: null };
}

function readJsonSafe(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

function detectAgentYugaScope(agent) {
  const hay = `${agent?.id || ""} ${agent?.slug || ""} ${agent?.name || ""}`.toLowerCase();
  const hasTreta = hay.includes("treta");
  const hasDvapara = hay.includes("dvapara");
  if (hasTreta && !hasDvapara) return "treta";
  if (hasDvapara && !hasTreta) return "dvapara";
  return "general";
}

function toSummary(agent) {
  return {
    id: agent.id,
    slug: agent.slug || agent.id,
    name: agent.name,
    divisionId: agent.divisionId,
    division: agent.division,
    generation: agent.generation ?? 1,
    mission: agent.mission || "",
    createdBy: agent.createdBy || "forge",
    status: agent.status,
    updatedAt: agent.updatedAt || null
  };
}

export function loadVerifiedAgents(options = {}) {
  const agentsDir = path.resolve(options?.agentsDir || DEFAULT_AGENTS_DIR);
  const agents = [];
  const errors = [];
  if (!fs.existsSync(agentsDir)) {
    return { ok: true, agents, errors: [{ path: agentsDir, error: "Agents directory not found" }], count: 0 };
  }

  const divEntries = fs.readdirSync(agentsDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const divEntry of divEntries) {
    if (!divEntry.isDirectory()) continue;
    const divisionDir = path.join(agentsDir, divEntry.name);
    if (!isSafeChild(agentsDir, divisionDir)) continue;

    const files = fs.readdirSync(divisionDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const fileEntry of files) {
      if (!fileEntry.isFile() || !fileEntry.name.endsWith(".json") || NON_AGENT_FILES.has(fileEntry.name)) continue;
      const relPath = `${divEntry.name}/${fileEntry.name}`;
      const fullPath = path.join(divisionDir, fileEntry.name);
      if (!isSafeChild(divisionDir, fullPath)) continue;

      let parsed;
      try {
        parsed = JSON.parse(fs.readFileSync(fullPath, "utf8"));
      } catch (err) {
        errors.push({ path: relPath, error: err instanceof Error ? err.message : String(err) });
        continue;
      }
      if (!parsed || typeof parsed !== "object" || parsed.status !== "verified") continue;
      if (typeof parsed.systemPrompt !== "string" || !parsed.systemPrompt.trim()) {
        errors.push({ path: relPath, error: "Missing systemPrompt" });
        continue;
      }
      const slug = path.basename(fileEntry.name, ".json");
      agents.push({
        ...parsed,
        id: typeof parsed.id === "string" && parsed.id.trim() ? parsed.id.trim() : slug,
        slug,
        name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : slug,
        divisionId: typeof parsed.divisionId === "string" && parsed.divisionId.trim() ? parsed.divisionId.trim() : divEntry.name,
        division: typeof parsed.division === "string" && parsed.division.trim() ? parsed.division.trim() : divEntry.name,
        guardrails: Array.isArray(parsed.guardrails) ? parsed.guardrails.filter((g) => typeof g === "string") : [],
        evalRubric: Array.isArray(parsed.evalRubric) ? parsed.evalRubric.filter((r) => typeof r === "string") : [],
        sourceFile: relPath
      });
    }
  }
  return { ok: true, agents, errors, count: agents.length };
}

export function loadProfiles(options = {}) {
  const agentsDir = path.resolve(options?.agentsDir || DEFAULT_AGENTS_DIR);
  const parsed = readJsonSafe(path.join(agentsDir, "profiles.json"), { profiles: [] });
  const list = Array.isArray(parsed?.profiles) ? parsed.profiles : [];
  const valid = list.filter(
    (p) => p && typeof p === "object" && typeof p.id === "string" && p.id.trim() && typeof p.promptAddendum === "string" && p.promptAddendum.trim()
  );
  return { ok: true, profiles: valid, count: valid.length };
}

export function registerProfile(agentsDir, profile) {
  const targetDir = path.resolve(agentsDir || DEFAULT_AGENTS_DIR);
  const id = slugify(profile?.id, "");
  if (!id) return { ok: false, reason: "Profile id is required" };
  if (typeof profile?.promptAddendum !== "string" || profile.promptAddendum.trim().length < 20) {
    return { ok: false, reason: "Profile promptAddendum must be at least 20 chars" };
  }
  const pubCheck = assertPublicSafe(JSON.stringify(profile), `profile:${id}`);
  if (!pubCheck.ok) return pubCheck;

  const profilesPath = path.join(targetDir, "profiles.json");
  const current = readJsonSafe(profilesPath, {
    version: 1,
    description: "Unlimited composable specialist modifier profiles for Uranium's Brain.",
    profiles: []
  });
  const list = Array.isArray(current.profiles) ? current.profiles : [];
  const yugaLock = profile.yugaLock === "treta" || profile.yugaLock === "dvapara" ? profile.yugaLock : null;
  const entry = {
    id,
    name: String(profile.name || id).trim(),
    yugaLock,
    summary: String(profile.summary || profile.promptAddendum).trim().slice(0, 220),
    promptAddendum: profile.promptAddendum.trim(),
    extraGuardrails: Array.isArray(profile.extraGuardrails) ? profile.extraGuardrails.map(String) : [],
    extraChecks: Array.isArray(profile.extraChecks) ? profile.extraChecks.map(String) : []
  };

  const existingIdx = list.findIndex((p) => slugify(p.id, "") === id);
  if (existingIdx >= 0) list[existingIdx] = entry;
  else list.push(entry);

  current.profiles = list;
  current.description = `Composable specialist modifier profiles (${list.length} active, unlimited capacity) for Uranium's Brain.`;
  writeJson(profilesPath, current);
  syncRegistry(targetDir);
  return { ok: true, profile: entry, totalProfiles: list.length };
}

export function listDivisions(options = {}) {
  const agentsDir = path.resolve(options?.agentsDir || DEFAULT_AGENTS_DIR);
  const manifest = readJsonSafe(path.join(agentsDir, "divisions.json"), { divisions: [] });
  const loaded = loadVerifiedAgents({ agentsDir });
  const byDivision = new Map();
  for (const agent of loaded.agents) {
    if (!byDivision.has(agent.divisionId)) byDivision.set(agent.divisionId, []);
    byDivision.get(agent.divisionId).push(agent);
  }

  const divisions = [];
  const seen = new Set();
  for (const entry of Array.isArray(manifest?.divisions) ? manifest.divisions : []) {
    if (!entry?.id) continue;
    seen.add(entry.id);
    const items = byDivision.get(entry.id) || [];
    divisions.push({
      id: entry.id,
      label: entry.label || entry.id,
      mythic: MYTHIC_DIVISIONS.has(entry.id),
      dynamic: Boolean(entry.dynamic),
      plannedCount: Array.isArray(entry.agents) ? entry.agents.length : items.length,
      loadedCount: items.length,
      agents: items.map((a) => a.id)
    });
  }
  for (const [divisionId, items] of byDivision.entries()) {
    if (seen.has(divisionId)) continue;
    divisions.push({
      id: divisionId,
      label: items[0]?.division || divisionId,
      mythic: MYTHIC_DIVISIONS.has(divisionId),
      dynamic: true,
      plannedCount: items.length,
      loadedCount: items.length,
      agents: items.map((a) => a.id)
    });
  }
  return { ok: true, totalDivisions: divisions.length, totalLoaded: loaded.count, divisions };
}

export function searchAgents(query = "", options = {}) {
  const loaded = loadVerifiedAgents(options);
  const tokens = String(query || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const divFilter = String(options?.division || "").trim().toLowerCase();

  const matches = loaded.agents.filter((agent) => {
    if (divFilter) {
      const did = String(agent.divisionId || "").toLowerCase();
      const dlabel = String(agent.division || "").toLowerCase();
      if (did !== divFilter && !did.includes(divFilter) && !dlabel.includes(divFilter)) return false;
    }
    if (tokens.length === 0) return true;
    const hay = [agent.id, agent.slug, agent.name, agent.divisionId, agent.division, agent.mission, ...(agent.tags || []), agent.guardrails.join(" ")]
      .join(" ")
      .toLowerCase();
    return tokens.every((tok) => hay.includes(tok));
  });

  return { ok: true, count: matches.length, totalLoaded: loaded.count, agents: matches.map(toSummary) };
}

export function composeAgent(agent, profile) {
  if (!agent || !profile?.id) return { ok: false, reason: "Agent and profile are required" };
  const baseScope = detectAgentYugaScope(agent);
  const profileLock = profile.yugaLock === "treta" || profile.yugaLock === "dvapara" ? profile.yugaLock : null;
  if (baseScope !== "general" && profileLock && baseScope !== profileLock) {
    return { ok: false, reason: `Cannot compose '${agent.id}' (${baseScope}) with '@${profile.id}' (${profileLock})` };
  }
  return {
    ok: true,
    agent: {
      ...agent,
      baseId: agent.id,
      id: `${agent.id}@${profile.id}`,
      slug: `${agent.slug || agent.id}@${profile.id}`,
      name: `${agent.name} — ${profile.name || profile.id}`,
      profileId: profile.id,
      profileName: profile.name || profile.id,
      yugaLock: profileLock || (baseScope !== "general" ? baseScope : null),
      systemPrompt: `${agent.systemPrompt.trim()}\n\n[Profile: ${profile.name || profile.id}]\n${profile.promptAddendum.trim()}`,
      guardrails: [...new Set([...(agent.guardrails || []), ...(profile.extraGuardrails || [])])],
      evalRubric: [...new Set([...(agent.evalRubric || []), ...(profile.extraChecks || [])])]
    }
  };
}

export function getAgent(ref, options = {}) {
  const raw = String(ref || "").trim();
  if (!raw || raw.includes("..") || raw.includes("\\") || path.isAbsolute(raw)) return null;

  let baseRef = raw;
  let profileId = null;
  const atIdx = raw.indexOf("@");
  if (atIdx !== -1) {
    baseRef = raw.slice(0, atIdx).trim();
    profileId = raw.slice(atIdx + 1).trim().toLowerCase();
    if (!baseRef || !profileId || profileId.includes("@") || profileId.includes("/")) return null;
  }

  const normalized = baseRef.replace(/\.json$/i, "").toLowerCase();
  const loaded = loadVerifiedAgents(options);
  let baseAgent = null;
  if (normalized.includes("/")) {
    const parts = normalized.split("/").filter(Boolean);
    if (parts.length !== 2) return null;
    baseAgent = loaded.agents.find((a) => a.divisionId.toLowerCase() === parts[0] && (a.slug.toLowerCase() === parts[1] || a.id.toLowerCase() === parts[1])) || null;
  } else {
    baseAgent = loaded.agents.find((a) => a.id.toLowerCase() === normalized || a.slug.toLowerCase() === normalized) || null;
  }
  if (!baseAgent) return null;
  if (!profileId) return baseAgent;

  const { profiles } = loadProfiles(options);
  const profile = profiles.find((p) => String(p.id).toLowerCase() === profileId);
  if (!profile) return null;
  const composed = composeAgent(baseAgent, profile);
  return composed.ok ? composed.agent : null;
}

export function getFleetStats(options = {}) {
  const loaded = loadVerifiedAgents(options);
  const profilesInfo = loadProfiles(options);
  const divisionsInfo = listDivisions(options);
  const dynamicCount = loaded.agents.filter((a) => a.createdBy === "agent-factory" || a.dynamic === true).length;
  const virtualCount = loaded.count * profilesInfo.count;
  return {
    ok: true,
    unlimited: true,
    baseCount: loaded.count,
    dynamicCount,
    divisionCount: divisionsInfo.totalDivisions,
    profileCount: profilesInfo.count,
    virtualCount,
    totalAddressable: loaded.count + virtualCount,
    errorsCount: loaded.errors.length
  };
}

export function routeTaskToAgent(task, options = {}) {
  const cleanTask = String(task || "").trim();
  const loaded = loadVerifiedAgents(options);
  const { profiles } = loadProfiles(options);
  if (!loaded.agents.length) return { ok: false, reason: "No verified agents available" };

  const tokens = cleanTask.toLowerCase().replace(/[^a-z0-9]+/g, " ").split(/\s+/).filter((w) => w.length >= 3);
  const hasTreta = TRETA_RE.test(cleanTask);
  const hasDvapara = DVAPARA_RE.test(cleanTask);
  if (hasTreta && hasDvapara) {
    return { ok: false, reason: "Yuga separation violation: task mixes Treta Yuga and Dvapara Yuga" };
  }

  let best = loaded.agents[0];
  let bestScore = -1;
  for (const agent of loaded.agents) {
    const scope = detectAgentYugaScope(agent);
    if (hasTreta && scope === "dvapara") continue;
    if (hasDvapara && scope === "treta") continue;
    const hay = `${agent.id} ${agent.name} ${agent.divisionId} ${agent.mission} ${(agent.tags || []).join(" ")}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (hay.includes(tok)) score += 1;
      if (agent.id.toLowerCase().includes(tok)) score += 2;
    }
    if (hasTreta && scope === "treta") score += 3;
    if (hasDvapara && scope === "dvapara") score += 3;
    if (score > bestScore) {
      bestScore = score;
      best = agent;
    }
  }

  let chosenProfile = null;
  if (hasTreta) chosenProfile = profiles.find((p) => p.id === "treta-canon") || null;
  else if (hasDvapara) chosenProfile = profiles.find((p) => p.id === "dvapara-canon") || null;
  else if (/test|unit|assert|regression/i.test(cleanTask)) chosenProfile = profiles.find((p) => p.id === "test-gen") || null;
  else if (/security|secret|traversal|auth|leak/i.test(cleanTask)) chosenProfile = profiles.find((p) => p.id === "security-review") || null;
  else if (/vram|fps|lag|slow|memory|ram/i.test(cleanTask)) chosenProfile = profiles.find((p) => p.id === "low-vram-opt") || null;
  else if (/bug|fail|error|crash|broken|debug/i.test(cleanTask)) chosenProfile = profiles.find((p) => p.id === "debug-root-cause") || null;
  else if (/mobile|android|touch|pwa/i.test(cleanTask)) chosenProfile = profiles.find((p) => p.id === "mobile-first") || null;
  else if (/audit|review|check|inspect/i.test(cleanTask)) chosenProfile = profiles.find((p) => p.id === "audit") || null;

  const finalAgent = chosenProfile ? composeAgent(best, chosenProfile).agent || best : best;
  return {
    ok: true,
    agent: toSummary(finalAgent),
    composedId: finalAgent.id,
    profileId: chosenProfile?.id || null,
    score: bestScore,
    systemPrompt: finalAgent.systemPrompt
  };
}

export function syncRegistry(agentsDir = DEFAULT_AGENTS_DIR, meta = {}) {
  const targetDir = path.resolve(agentsDir);
  const loaded = loadVerifiedAgents({ agentsDir: targetDir });
  const profilesInfo = loadProfiles({ agentsDir: targetDir });
  const divisionsFile = path.join(targetDir, "divisions.json");
  const stateFile = path.join(targetDir, "state.json");
  const registryFile = path.join(targetDir, "registry.json");
  const indexFile = path.join(targetDir, "INDEX.md");

  const manifest = readJsonSafe(divisionsFile, { divisions: [] });
  const divList = Array.isArray(manifest?.divisions) ? manifest.divisions : [];
  const divMap = new Map(divList.map((d) => [d.id, d]));

  for (const agent of loaded.agents) {
    if (!divMap.has(agent.divisionId)) {
      const entry = { id: agent.divisionId, label: agent.division, dynamic: true, agents: [agent.slug] };
      divList.push(entry);
      divMap.set(agent.divisionId, entry);
    } else {
      const existing = divMap.get(agent.divisionId);
      existing.agents = Array.isArray(existing.agents) ? existing.agents : [];
      if (!existing.agents.includes(agent.slug)) existing.agents.push(agent.slug);
    }
  }
  writeJson(divisionsFile, { divisions: divList });

  const prevState = readJsonSafe(stateFile, { nextIndex: 0, generation: 1, lastRun: null, lastAgent: null });
  const dynamicAgents = loaded.agents.filter((a) => a.createdBy === "agent-factory" || a.dynamic === true);
  const totalBase = loaded.count;
  const virtualAgentCount = totalBase * profilesInfo.count;
  const totalAddressable = totalBase + virtualAgentCount;

  const state = {
    unlimited: true,
    totalTarget: totalBase,
    builtCount: totalBase,
    dynamicSpawnedCount: dynamicAgents.length,
    divisionCount: divList.length,
    profileCount: profilesInfo.count,
    virtualAgentCount,
    totalAddressable,
    nextIndex: Number(meta.nextIndex ?? prevState.nextIndex ?? 0) % Math.max(1, totalBase),
    generation: Number(meta.generation ?? prevState.generation ?? 1),
    lastRun: meta.lastRun || prevState.lastRun || new Date().toISOString(),
    lastAgent: meta.lastAgent || prevState.lastAgent || null,
    lastSpawned: meta.lastSpawned || prevState.lastSpawned || null
  };
  writeJson(stateFile, state);

  const prevRegistry = readJsonSafe(registryFile, { spawnHistory: [] });
  const spawnHistory = Array.isArray(meta.spawnHistory)
    ? meta.spawnHistory
    : Array.isArray(prevRegistry.spawnHistory)
      ? prevRegistry.spawnHistory
      : [];

  const registry = {
    name: "Uranium's Brain — Unlimited Specialist Agent Registry",
    capacity: "unlimited",
    updatedAt: state.lastRun,
    stats: {
      baseAgents: totalBase,
      dynamicAgents: dynamicAgents.length,
      divisions: divList.length,
      profiles: profilesInfo.count,
      virtualCompositions: virtualAgentCount,
      totalAddressable
    },
    agents: loaded.agents.map(toSummary),
    spawnHistory: spawnHistory.slice(-100)
  };
  writeJson(registryFile, registry);

  const divRows = divList.map((d) => {
    const count = loaded.agents.filter((a) => a.divisionId === d.id).length;
    const tag = d.dynamic ? " (dynamic)" : "";
    return `| ${d.label}${tag} | ${count} |`;
  });

  const indexLines = [
    "# Uranium's Brain — Unlimited Specialist Agent Fleet",
    "",
    `- **Capacity:** **UNLIMITED** (dynamic divisions, dynamic agents, composable profiles — zero hard cap)`,
    `- **Base Specialist Agents:** **${totalBase}** verified (${dynamicAgents.length} dynamically spawned)`,
    `- **Divisions:** **${divList.length}** (${divList.filter((d) => d.dynamic).length} dynamically created)`,
    `- **Composable Modifier Profiles:** **${profilesInfo.count}** (\`agents/profiles.json\`)`,
    `- **Instant Addressable Combinations:** **${totalAddressable.toLocaleString("en-US")}** (\`slug@profile\`)`,
    `- **Evolution Generation:** Gen ${state.generation}`,
    "- **Schedule:** Every 2 hours (`23 */2 * * *`) on unlimited free public GitHub Actions minutes",
    "- **Privacy Boundary:** Trading bots & private prop-firm ops stay strictly private in `chandan22-cell/uranium`.",
    `- **Last Evolved:** ${state.lastAgent ? `\`${state.lastAgent}\`` : "Pending"} (${String(state.lastRun || "").slice(0, 16).replace("T", " ")} UTC)`,
    ...(state.lastSpawned ? [`- **Last Dynamic Spawn:** \`${state.lastSpawned}\``] : []),
    "",
    "| Division | Verified Agents |",
    "| --- | --- |",
    ...divRows
  ];
  fs.writeFileSync(indexFile, indexLines.join("\n") + "\n", "utf8");
  return { state, registry };
}

export function registerAgentSpec(agentsDir, spec, options = {}) {
  const targetDir = path.resolve(agentsDir || DEFAULT_AGENTS_DIR);
  const slug = slugify(spec?.id || spec?.name, "");
  if (!slug) return { ok: false, reason: "Unable to derive valid agent slug" };
  const divisionId = slugify(spec?.divisionId || spec?.division || "99-dynamic-swarm", "99-dynamic-swarm");
  const divisionLabel = String(spec?.division || divisionId).trim();

  const normalized = {
    ...spec,
    id: slug,
    divisionId,
    division: divisionLabel,
    generation: Number(spec?.generation) || 1,
    createdBy: options.createdBy || spec?.createdBy || "agent-factory",
    dynamic: options.dynamic !== undefined ? Boolean(options.dynamic) : spec?.dynamic !== false,
    tags: Array.isArray(spec?.tags) ? [...new Set(spec.tags.map((t) => String(t).toLowerCase().trim()).filter(Boolean))] : [],
    status: "verified",
    updatedAt: spec?.updatedAt || new Date().toISOString()
  };

  const check = validateAgentSpec(normalized);
  if (!check.ok) return { ok: false, reason: check.reason };

  const divPath = path.join(targetDir, divisionId);
  if (!isSafeChild(targetDir, divPath)) return { ok: false, reason: "Unsafe division path" };
  fs.mkdirSync(divPath, { recursive: true });
  const outPath = path.join(divPath, `${slug}.json`);
  if (!isSafeChild(divPath, outPath)) return { ok: false, reason: "Unsafe agent file path" };

  if (options.skipExisting && fs.existsSync(outPath)) {
    return { ok: false, reason: "duplicate agent", slug, divisionId };
  }

  writeJson(outPath, normalized);
  const prevRegistry = readJsonSafe(path.join(targetDir, "registry.json"), { spawnHistory: [] });
  const nextHistory = [
    ...(Array.isArray(prevRegistry.spawnHistory) ? prevRegistry.spawnHistory : []),
    { id: `${divisionId}/${slug}`, goal: options.goal || normalized.mission.slice(0, 120), at: normalized.updatedAt, createdBy: normalized.createdBy }
  ];
  const synced = syncRegistry(targetDir, {
    lastRun: normalized.updatedAt,
    lastSpawned: `${divisionId}/${slug}`,
    spawnHistory: nextHistory
  });
  return { ok: true, agent: normalized, file: outPath, stats: synced.registry.stats };
}

function deriveDivisionForText(text) {
  const s = String(text || "").toLowerCase();
  if (/body|avatar|command deck|server\.mjs|pwa shell|cli\.mjs/.test(s)) return { id: "11-uranium-body", label: "Uranium Body & Embodiment" };
  if (/yuga chronicles|canvas|hitstop|thumbstick|mobile touch/.test(s)) return { id: "02-yuga-chronicles-2d", label: "Yuga Chronicles 2D Studio" };
  if (/audio|stereo|sub-bass|reverb|shankha|ears|dsp|foley/.test(s)) return { id: "01-dharmaverse-3d", label: "DharmaVerse 3D Engine" };
  if (/three\.?js|webgl|shader|vram|instanced|plinth|lighting|worldbuilder/.test(s)) return { id: "01-dharmaverse-3d", label: "DharmaVerse 3D Engine" };
  if (/workflow|github actions|cron|ci|deploy|release|automation/.test(s)) return { id: "08-cloud-automation", label: "Research & Cloud Automation" };
  if (/security|secret|traversal|auth|sanitize|redact/.test(s)) return { id: "05-security-qa", label: "Security & QA Engineering" };
  if (/ui|hud|css|layout|contrast|accessib/.test(s)) return { id: "06-fullstack-web-ui", label: "Full-Stack Web & UI Craft" };
  if (/lore|treta|dvapara|ramayana|mahabharata|dialogue|sanskrit/.test(s)) return { id: "07-mythic-lore", label: "Mythic Lore (Separated Yugas)" };
  if (/agent|orchestrat|router|memory|prompt|eval|rag/.test(s)) return { id: "10-meta-orchestration", label: "Meta-Agent & Orchestration" };
  return { id: "12-dynamic-specialists", label: "Dynamic Mission Specialists" };
}

export function planMissingAgentsFromBrain(root = DEFAULT_ROOT, requestedCount = 2, customGoal = "") {
  const count = Math.max(1, Math.floor(Number(requestedCount) || 1));
  const agentsDir = path.join(root, "agents");
  const existing = new Set(loadVerifiedAgents({ agentsDir }).agents.map((a) => a.slug));
  const proposals = [];

  function pushUnique(candidate) {
    if (proposals.length >= count) return;
    const slug = slugify(candidate.id || candidate.title, "");
    if (!slug || existing.has(slug) || proposals.some((p) => p.id === slug)) return;
    const textCheck = assertPublicSafe(`${candidate.title} ${candidate.mission}`, slug);
    const yugaCheck = checkSpecYugaSeparation(`${candidate.title} ${candidate.mission}`);
    if (!textCheck.ok || !yugaCheck.ok) return;
    proposals.push({
      id: slug,
      divisionId: candidate.divisionId,
      division: candidate.division,
      title: candidate.title,
      mission: candidate.mission,
      source: candidate.source,
      tags: candidate.tags || []
    });
  }

  if (customGoal && customGoal.trim()) {
    const goal = customGoal.trim();
    const div = deriveDivisionForText(goal);
    const baseSlug = slugify(goal.split(/\s+/).slice(0, 5).join(" "), "mission");
    const roleVariants = [
      { suffix: "architect", label: "Architect", role: "Design the minimal modular blueprint, invariants, and interfaces" },
      { suffix: "builder", label: "Builder", role: "Implement surgical, strictly verified changes with zero regressions" },
      { suffix: "verifier", label: "Verifier", role: "Author deterministic offline tests and edge-case validation checks" },
      { suffix: "optimizer", label: "Optimizer", role: "Trim RAM, VRAM, latency, and quota cost to stay free and fast" },
      { suffix: "auditor", label: "Auditor", role: "Review diffs for security leaks, Yuga separation, and correctness" },
      { suffix: "docs", label: "Chronicler", role: "Document exact commands, schemas, and architecture drift" }
    ];
    for (let i = 0; proposals.length < count; i++) {
      const v = roleVariants[i % roleVariants.length];
      const round = Math.floor(i / roleVariants.length) + 1;
      const suffix = round > 1 ? `${v.suffix}-${round}` : v.suffix;
      pushUnique({
        id: `${baseSlug}-${suffix}`,
        divisionId: div.id,
        division: div.label,
        title: `${goal.slice(0, 44)} — ${v.label}${round > 1 ? ` ${round}` : ""}`,
        mission: `${v.role} for goal: ${goal}`,
        source: "custom-goal",
        tags: [v.suffix, "mission"]
      });
    }
    return proposals;
  }

  // 1. Inspect Uranium Body queue for unaddressed organs
  const bodyQueue = readJsonSafe(path.join(root, "uranium-body", "body-queue.json"), []);
  if (Array.isArray(bodyQueue)) {
    for (const item of bodyQueue) {
      if (!item || item.status !== "pending") continue;
      pushUnique({
        id: `body-${slugify(item.title, "organ").slice(0, 36)}`,
        divisionId: "11-uranium-body",
        division: "Uranium Body & Embodiment",
        title: `Uranium Body: ${item.title}`.slice(0, 72),
        mission: `Design, build, and verify Uranium Body upgrade: ${item.description || item.title}`,
        source: "body-queue",
        tags: ["uranium-body", "embodiment"]
      });
    }
  }

  // 2. Inspect live Eyes/Ears snapshot gaps
  const snap = readSensorySnapshot(path.join(root, "study"));
  if (snap?.ears?.metrics?.stereoWidth !== undefined && Number(snap.ears.metrics.stereoWidth) < 0.45) {
    pushUnique({
      id: "ears-stereo-field-specialist",
      divisionId: "01-dharmaverse-3d",
      division: "DharmaVerse 3D Engine",
      title: "Stereo Field & Sub-Bass Audio Engineer",
      mission: `Lift DharmaVerse Web Audio stereo width from ${snap.ears.metrics.stereoWidth} toward >0.5 and balance sub-bass headroom without clipping.`,
      source: "sensory-ears",
      tags: ["audio", "stereo", "web-audio"]
    });
  }
  if (!snap?.eyes) {
    pushUnique({
      id: "eyes-visual-pipeline-guardian",
      divisionId: "08-cloud-automation",
      division: "Research & Cloud Automation",
      title: "Visual Critic Pipeline Guardian",
      mission: "Keep Uranium's Brain Eyes workflow parsing cleanly, capturing desktop/mobile WebGL frames, and feeding verified art-direction tickets.",
      source: "sensory-eyes",
      tags: ["eyes", "ci", "playwright"]
    });
  }

  // 3. Inspect DharmaVerse implementation queue tickets
  const implQueue = readJsonSafe(path.join(root, "study", "implementation-queue.json"), []);
  if (Array.isArray(implQueue)) {
    for (const t of implQueue) {
      if (!t || t.status !== "pending") continue;
      const div = deriveDivisionForText(`${t.track || ""} ${t.targetFile || ""} ${t.title || ""}`);
      pushUnique({
        id: `tkt-${slugify(t.title, "fix").slice(0, 38)}`,
        divisionId: div.id,
        division: div.label,
        title: `Ticket Specialist: ${t.title}`.slice(0, 72),
        mission: `Solve verified ticket (${t.id || "pending"}) on ${t.targetFile || "target module"}: ${t.description || t.title}`,
        source: "impl-queue",
        tags: [slugify(t.track || "game", "game"), "ticket"]
      });
    }
  }

  // 4. Fill remaining requested slots with Yuga Chronicles + cross-repo specialists
  const evergreen = [
    {
      id: "yuga-chronicles-cloud-bridge",
      divisionId: "02-yuga-chronicles-2d",
      division: "Yuga Chronicles 2D Studio",
      title: "Yuga Chronicles Cloud Bridge Architect",
      mission: "Connect Yuga Chronicles into Uranium's Brain automated PR verification loop with offline tests and zero external asset dependencies.",
      tags: ["yuga-chronicles", "automation"]
    },
    {
      id: "uranium-swarm-load-balancer",
      divisionId: "10-meta-orchestration",
      division: "Meta-Agent & Orchestration",
      title: "Dynamic Swarm Load Balancer",
      mission: "Partition large user goals into minimal parallel specialist cohorts while respecting free-tier LLM rate limits and deduplicating agent specs.",
      tags: ["swarm", "orchestration", "quota"]
    }
  ];
  for (let i = 0; proposals.length < count; i++) {
    const base = evergreen[i % evergreen.length];
    const suffix = i >= evergreen.length ? `-${i + 1}` : "";
    pushUnique({ ...base, id: `${base.id}${suffix}`, source: "evergreen" });
    if (i > count + 20) break;
  }

  return proposals;
}

function buildDeterministicSpec(proposal, gen = 1) {
  const isMythic = MYTHIC_DIVISIONS.has(proposal.divisionId);
  const yugaGuard = isMythic
    ? "Strictly separate Treta Yuga (Ramayana) and Dvapara Yuga (Mahabharata); never mix characters, locations, or weapons across eras."
    : "Keep all generated plans and assets public-safe with zero private credentials, accounts, or trading secrets.";
  return {
    id: proposal.id,
    name: proposal.title,
    division: proposal.division,
    divisionId: proposal.divisionId,
    generation: gen,
    mission: proposal.mission,
    systemPrompt: [
      `You are ${proposal.title}, a dynamically spawned specialist agent created by Uranium's Brain (${proposal.division}).`,
      `Your mission is to: ${proposal.mission}`,
      "Work strictly from verified repository files, tests, and sensory telemetry rather than guessing.",
      "Prefer minimal, deterministic, zero-CDN, low-VRAM solutions tuned for 0.5 GB AMD Radeon iGPUs and 7.4 GB RAM.",
      yugaGuard,
      "Report concrete pass/fail verification commands and exact file paths for every change."
    ].join(" "),
    inputSchema: {
      required: ["objective", "targetContext"],
      optional: ["constraints", "sensoryDigest"]
    },
    outputSchema: {
      format: "json",
      fields: ["plan", "patchSpec", "verificationCommands", "risks"]
    },
    guardrails: [
      "Keep all outputs public-safe with zero tokens, .env values, or private trading references.",
      yugaGuard,
      "Respect low-VRAM hardware budget (0.5 GB VRAM, 7.4 GB RAM) and zero external runtime CDN dependencies."
    ],
    evalRubric: [
      "Directly addresses the stated mission with verifiable repository file paths.",
      "Passes automated schema, privacy, and Yuga separation checks with zero errors."
    ],
    smokeTest: {
      sampleInput: `Execute specialist review for: ${proposal.mission}`,
      expectedChecks: [
        "Outputs structured plan referencing concrete files and verification commands",
        "Contains zero private leaks and honors Yuga era separation"
      ]
    },
    tags: proposal.tags || [],
    createdBy: "agent-factory",
    spawnSource: proposal.source || "brain",
    dynamic: true,
    status: "verified",
    updatedAt: new Date().toISOString()
  };
}

async function generateSpecWithGemini(proposal, { apiKey, model, sensoryDigest, gen = 1 }) {
  const prompt = [
    "You are Uranium's Brain Unlimited Agent Factory creating a brand-new verified specialist agent spec.",
    "Hard rules:",
    "- Strictly separate Treta Yuga (Ramayana) and Dvapara Yuga (Mahabharata) whenever mythology appears.",
    "- Keep everything 100% public-safe: ZERO trading accounts, broker credentials, API tokens, or personal lead-gen data.",
    "- Target PC constraint: AMD Radeon integrated GPU (0.5 GB VRAM), 7.4 GB RAM.",
    "- Return ONLY valid JSON matching the schema.",
    ...(sensoryDigest ? ["", "Live Eyes & Ears sensory digest:", sensoryDigest] : []),
    "",
    `Blueprint:`,
    `- id: "${proposal.id}"`,
    `- name: "${proposal.title}"`,
    `- division: "${proposal.division}"`,
    `- mission: "${proposal.mission}"`,
    `- source: "${proposal.source}"`
  ].join("\n");

  const schema = {
    type: "OBJECT",
    required: ["id", "name", "division", "mission", "systemPrompt", "inputSchema", "outputSchema", "guardrails", "evalRubric", "smokeTest"],
    properties: {
      id: { type: "STRING" },
      name: { type: "STRING" },
      division: { type: "STRING" },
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
        responseSchema: schema
      }
    })
  });
  const data = await res.json();
  const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
  const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const parsed = JSON.parse(cleaned);
  return {
    ...parsed,
    id: proposal.id,
    divisionId: proposal.divisionId,
    division: proposal.division,
    generation: gen,
    tags: proposal.tags || [],
    createdBy: "agent-factory",
    spawnSource: proposal.source || "brain",
    dynamic: true
  };
}

export async function autoSpawnAgents({
  root = DEFAULT_ROOT,
  count = 2,
  goal = "",
  apiKey = process.env.GEMINI_API_KEY || "",
  model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  dryRun = false,
  offlineTemplate = false,
  cooldownMs = 4000
} = {}) {
  const agentsDir = path.join(root, "agents");
  const proposals = planMissingAgentsFromBrain(root, count, goal);
  const sensoryDigest = readSensoryDigest(path.join(root, "study"), 1000);
  const spawned = [];
  const skipped = [];

  if (dryRun) {
    return { ok: true, dryRun: true, plannedCount: proposals.length, proposals, spawned: [], skipped: [] };
  }

  for (let i = 0; i < proposals.length; i++) {
    const p = proposals[i];
    let spec;
    try {
      if (apiKey && !offlineTemplate) {
        spec = await generateSpecWithGemini(p, { apiKey, model, sensoryDigest, gen: 1 });
      } else {
        spec = buildDeterministicSpec(p, 1);
      }
    } catch (err) {
      // Fallback to verified deterministic blueprint when transient API errors occur
      console.log(`Gemini spawn fallback for ${p.id}: ${err instanceof Error ? err.message : String(err)}`);
      spec = buildDeterministicSpec(p, 1);
    }

    const res = registerAgentSpec(agentsDir, spec, {
      createdBy: "agent-factory",
      dynamic: true,
      goal: goal || p.mission,
      skipExisting: true
    });
    if (res.ok) spawned.push({ id: `${res.agent.divisionId}/${res.agent.id}`, name: res.agent.name, source: p.source });
    else skipped.push({ id: p.id, reason: res.reason });

    if (apiKey && !offlineTemplate && i < proposals.length - 1 && cooldownMs > 0) {
      await new Promise((r) => setTimeout(r, cooldownMs));
    }
  }

  return { ok: true, dryRun: false, plannedCount: proposals.length, spawned, skipped };
}

function parseArgValue(args, flag, fallback = "") {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const [, , cmd = "status", ...rest] = process.argv;
  const dryRun = rest.includes("--dry-run");
  const offline = rest.includes("--offline");

  if (cmd === "status") {
    console.log(JSON.stringify(getFleetStats({ agentsDir: DEFAULT_AGENTS_DIR }), null, 2));
  } else if (cmd === "sync") {
    const synced = syncRegistry(DEFAULT_AGENTS_DIR);
    console.log(`Synced Uranium's Brain registry: ${synced.registry.stats.baseAgents} base / ${synced.registry.stats.divisions} divisions / ${synced.registry.stats.profiles} profiles / ${synced.registry.stats.totalAddressable} addressable (unlimited capacity).`);
  } else if (cmd === "search") {
    console.log(JSON.stringify(searchAgents(rest.join(" "), { agentsDir: DEFAULT_AGENTS_DIR }), null, 2));
  } else if (cmd === "route") {
    const task = parseArgValue(rest, "--task", rest.join(" "));
    console.log(JSON.stringify(routeTaskToAgent(task, { agentsDir: DEFAULT_AGENTS_DIR }), null, 2));
  } else if (cmd === "spawn" || cmd === "auto-spawn") {
    const goal = parseArgValue(rest, "--goal", "");
    const count = Math.max(1, Math.floor(Number(parseArgValue(rest, "--count", "2")) || 2));
    const result = await autoSpawnAgents({ root: DEFAULT_ROOT, count, goal, dryRun, offlineTemplate: offline });
    console.log(JSON.stringify(result, null, 2));
  } else if (cmd === "register-json") {
    const file = rest[0];
    if (!file || !fs.existsSync(file)) throw new Error("Provide a valid JSON file path to register.");
    const spec = JSON.parse(fs.readFileSync(file, "utf8"));
    const res = registerAgentSpec(DEFAULT_AGENTS_DIR, spec, { createdBy: "cli-register", dynamic: true });
    if (!res.ok) throw new Error(res.reason);
    console.log(JSON.stringify(res, null, 2));
  } else {
    console.error(`Unknown command: ${cmd}. Use status | sync | search | route | spawn | auto-spawn | register-json`);
    process.exit(1);
  }
}
