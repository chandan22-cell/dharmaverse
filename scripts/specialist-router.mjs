import fs from "node:fs";
import path from "node:path";

const DEFAULT_MATRIX_PATH = path.join(process.cwd(), "study", "specialist-matrix.json");

export function loadMatrix(filePath = DEFAULT_MATRIX_PATH) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function countCombinations(matrix) {
  return (matrix?.roles?.length || 0) * (matrix?.lenses?.length || 0) * (matrix?.modes?.length || 0);
}

function detectYuga(text) {
  const s = String(text || "").toLowerCase();
  const hasTreta = /\b(treta|ramayana|rama|hanuman|ravana|lanka|vanara|ayodhya)\b/.test(s);
  const hasDvapara = /\b(dvapara|mahabharata|arjuna|krishna|bhima|karna|kurukshetra|vyuha|vyuhas|pandava|kaurava)\b/.test(s);
  if (hasTreta && !hasDvapara) return "treta";
  if (hasDvapara && !hasTreta) return "dvapara";
  return "neutral";
}

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

function scoreEntry(tokens, entryText) {
  const hay = String(entryText || "").toLowerCase();
  let score = 0;
  for (const t of tokens) {
    if (hay.includes(t)) score += 1;
  }
  return score;
}

export function routeSpecialist(queryText, options = {}) {
  const matrix = options.matrix || loadMatrix(options.matrixPath || DEFAULT_MATRIX_PATH);
  const tokens = tokenize(queryText);
  const targetYuga = detectYuga(queryText);

  const eligibleRoles = matrix.roles.filter((r) => {
    if (targetYuga === "treta" && r.yuga === "dvapara") return false;
    if (targetYuga === "dvapara" && r.yuga === "treta") return false;
    return true;
  });

  let bestRole = eligibleRoles[0];
  let bestRoleScore = -1;
  for (const r of eligibleRoles) {
    let sc = scoreEntry(tokens, `${r.id} ${r.discipline} ${r.focus}`);
    if (targetYuga !== "neutral" && r.yuga === targetYuga) sc += 2;
    if (sc > bestRoleScore) {
      bestRoleScore = sc;
      bestRole = r;
    }
  }

  let bestLens = matrix.lenses[0];
  let bestLensScore = -1;
  for (const l of matrix.lenses) {
    const sc = scoreEntry(tokens, `${l.id} ${l.label} ${l.hint}`);
    if (sc > bestLensScore) {
      bestLensScore = sc;
      bestLens = l;
    }
  }

  let bestMode = matrix.modes[0];
  let bestModeScore = -1;
  for (const m of matrix.modes) {
    const sc = scoreEntry(tokens, `${m.id} ${m.label} ${m.hint}`);
    if (sc > bestModeScore) {
      bestModeScore = sc;
      bestMode = m;
    }
  }

  return {
    id: `${bestRole.id}__${bestLens.id}__${bestMode.id}`,
    role: bestRole,
    lens: bestLens,
    mode: bestMode,
    targetYuga,
    poolSize: countCombinations(matrix)
  };
}

export function formatSpecialistDirective(routed) {
  return [
    `Active Specialist (${routed.poolSize} composable pool): ${routed.role.id} x ${routed.lens.id} x ${routed.mode.id}`,
    `- Role Focus: ${routed.role.focus}`,
    `- Lens: ${routed.lens.label} (${routed.lens.hint})`,
    `- Mode: ${routed.mode.label} (${routed.mode.hint})`,
    "- Low-VRAM Guard: 0.5 GB AMD Radeon iGPU budget, DPR <= 1.5, zero hot-loop allocations."
  ].join("\n");
}