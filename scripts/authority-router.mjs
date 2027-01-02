import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deliberate, loadModel } from "../uranium-core/src/neural-engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(__dirname, "..");

export function getAuthorityStatePath(root = DEFAULT_ROOT) {
  return path.join(root, "uranium-core", "authority-state.json");
}

export function getCoreModelPath(root = DEFAULT_ROOT) {
  return path.join(root, "uranium-core", "models", "sovereign-core-v1.json");
}

export function getCoreStatePath(root = DEFAULT_ROOT) {
  return path.join(root, "uranium-core", "state.json");
}

function readJsonSafe(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

const modelCache = new Map();

function loadModelCached(filePath) {
  const key = path.resolve(filePath);
  let stat;
  try {
    stat = fs.statSync(key);
  } catch {
    modelCache.delete(key);
    return null;
  }
  const hit = modelCache.get(key);
  if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) {
    return hit.model;
  }
  const model = loadModel(key);
  if (model) {
    modelCache.set(key, { mtimeMs: stat.mtimeMs, size: stat.size, model });
  } else {
    modelCache.delete(key);
  }
  return model;
}

export function clearModelCache() {
  modelCache.clear();
}

export function getAuthorityStatus(root = DEFAULT_ROOT) {
  const authority = readJsonSafe(getAuthorityStatePath(root), {
    phase: "training",
    primaryAuthority: "gemini-teacher",
    geminiRole: "teacher",
    promotedAt: null,
    readinessPct: 0,
    criteria: {},
    reason: "Sovereign Core model not trained yet."
  });
  const coreState = readJsonSafe(getCoreStatePath(root), {
    cycles: 0,
    datasetSize: 0,
    holdoutSize: 0,
    mindsTrained: 0,
    totalMinds: 100,
    lastMetrics: null
  });
  const modelLoaded = Boolean(loadModelCached(getCoreModelPath(root)));
  return {
    ok: true,
    modelLoaded,
    ...authority,
    core: coreState
  };
}

/**
 * Single decision-authority router for Uranium's Brain & Body:
 * - While training: Sovereign Core shadow-deliberates across all 100 minds; Gemini serves as Teacher.
 * - Once promoted:  Uranium Sovereign Core holds PRIMARY decision authority; Gemini is strictly ADVISOR/SUGGESTER.
 * - Supreme override always remains with the authenticated owner (scripts/owner-auth.mjs).
 */
export function decideWithAuthority({ task, geminiSuggestion = null, root = DEFAULT_ROOT } = {}) {
  const authority = getAuthorityStatus(root);
  const model = loadModelCached(getCoreModelPath(root));
  const sovereignVerdict = model ? deliberate(model, String(task || "")) : null;

  const isSovereignPrimary = authority.primaryAuthority === "uranium-sovereign-core" && sovereignVerdict !== null;
  const geminiRole = isSovereignPrimary ? "advisor" : "teacher";

  const advisorNote = geminiSuggestion
    ? {
        role: geminiRole,
        suggestedAction: geminiSuggestion.action || null,
        suggestion: String(geminiSuggestion.text || geminiSuggestion.summary || "").slice(0, 400),
        binding: !isSovereignPrimary
      }
    : null;

  // When Sovereign Core holds primary decision authority, it ALWAYS owns the final decision.
  // Gemini may only advise/suggest and can NEVER override a Sovereign Core decision or symbolic veto.
  if (isSovereignPrimary) {
    const agreedWithAdvisor = advisorNote?.suggestedAction
      ? advisorNote.suggestedAction === sovereignVerdict.decision
      : null;
    return {
      ok: true,
      phase: "sovereign_primary",
      decisionAuthority: "uranium-sovereign-core",
      geminiRole: "advisor",
      finalDecision: sovereignVerdict.decision,
      authorityOverrodeAdvisor: agreedWithAdvisor === false,
      agreedWithAdvisor,
      confidence: sovereignVerdict.confidence,
      agreement: sovereignVerdict.agreement,
      uncertainty: sovereignVerdict.uncertainty,
      domain: sovereignVerdict.domain,
      mindsConsulted: sovereignVerdict.mindsConsulted,
      vetoed: sovereignVerdict.vetoed,
      vetoReason: sovereignVerdict.vetoReason,
      sovereignVerdict,
      advisorNote,
      rationale: sovereignVerdict.vetoed
        ? `Sovereign Core symbolic veto enforced (${sovereignVerdict.vetoReason}). Gemini advisor cannot override.`
        : `Decision made by Uranium Sovereign Core (${sovereignVerdict.mindsConsulted} minds, ${Math.round(sovereignVerdict.confidence * 100)}% conf). Gemini acted strictly as advisor.`
    };
  }

  // Training / shadow mode: Sovereign Core votes in shadow alongside Gemini teacher until ALL benchmark gates pass
  const fallbackDecision = sovereignVerdict?.vetoed
    ? "veto"
    : (advisorNote?.suggestedAction || sovereignVerdict?.decision || "defer_to_advisor");

  return {
    ok: true,
    phase: "training",
    decisionAuthority: sovereignVerdict?.vetoed ? "uranium-sovereign-core-veto" : "gemini-teacher",
    geminiRole: "teacher",
    readinessPct: authority.readinessPct || 0,
    finalDecision: fallbackDecision,
    authorityOverrodeAdvisor: false,
    agreedWithAdvisor: advisorNote?.suggestedAction && sovereignVerdict
      ? advisorNote.suggestedAction === sovereignVerdict.decision
      : null,
    confidence: sovereignVerdict?.confidence ?? 0,
    agreement: sovereignVerdict?.agreement ?? 0,
    uncertainty: sovereignVerdict?.uncertainty ?? 1,
    domain: sovereignVerdict?.domain || "meta-orchestration",
    mindsConsulted: sovereignVerdict?.mindsConsulted || 0,
    vetoed: Boolean(sovereignVerdict?.vetoed),
    vetoReason: sovereignVerdict?.vetoReason || null,
    sovereignVerdict,
    advisorNote,
    rationale: sovereignVerdict?.vetoed
      ? `Symbolic safety veto blocked unsafe input immediately (${sovereignVerdict.vetoReason}).`
      : `Sovereign Core is still training (${authority.readinessPct || 0}% ready). Core cast a 100-mind shadow vote while Gemini remains teacher.`
  };
}

export function getCoreMindSummary(root = DEFAULT_ROOT) {
  const model = loadModelCached(getCoreModelPath(root));
  if (!model) return [];
  return model.minds.map((m) => ({
    id: m.id,
    name: m.name,
    domainId: m.domainId,
    specialty: m.specialty,
    calibration: m.calibration,
    seenExamples: m.seenExamples || 0,
    evalAcc: m.totalEval > 0 ? Math.round((m.correctEval / m.totalEval) * 1000) / 1000 : null
  }));
}
