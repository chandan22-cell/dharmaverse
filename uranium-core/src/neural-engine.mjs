import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const FEATURE_DIM = 512;
export const HIDDEN_DIM = 32;
export const TOTAL_MINDS = 100;

export const ACTIONS = [
  "approve_execute",
  "approve_with_safeguards",
  "spawn_specialists",
  "defer_to_advisor",
  "veto"
];

export const DOMAINS = [
  { id: "dharmaverse-3d", label: "DharmaVerse 3D Engine", keywords: ["three", "threejs", "webgl", "shader", "glsl", "vram", "instanced", "mesh", "shadow", "worldbuilder", "texture", "fps", "bloom", "ibl", "gpu", "radeon", "viewport", "geometry", "occlusion"] },
  { id: "yuga-chronicles-2d", label: "Yuga Chronicles 2D", keywords: ["yuga", "chronicles", "canvas", "canvas2d", "hitstop", "shake", "combo", "parry", "dash", "mobile", "thumbstick", "touch", "portrait", "wave", "pwa", "sprite", "sprites", "side-scrolling", "flashback", "stage", "hitbox", "roguelike"] },
  { id: "audio-dsp", label: "Audio & DSP Engineering", keywords: ["audio", "stereo", "width", "sub-bass", "subbass", "bass", "reverb", "convolver", "panner", "shankha", "ears", "dsp", "wav", "db", "clip", "clipped", "tanpura", "tabla", "panning", "foley", "spatial", "spectral", "compressor", "limiter", "frequency", "frequencies", "headroom", "khz"] },
  { id: "visual-art", label: "Visual Art & Camera", keywords: ["eyes", "visual", "silhouette", "color", "contrast", "pbr", "roughness", "normal", "bump", "camera", "framing", "composition", "bronze", "sandstone", "plinth", "art", "lighting", "carved", "carving", "carvings", "monolith", "monoliths", "placeholder", "displacement", "stone", "wear", "specular", "palette", "weathered", "architecture", "architectural", "foliage"] },
  { id: "security-qa", label: "Security & QA Guard", keywords: ["security", "secret", "leak", "token", "auth", "authentication", "lockout", "scrypt", "traversal", "sanitize", "redact", "schema", "test", "tests", "regression", "assert", "private", "brightfunded", "mt5", "broker", "password", "env", "owner", "fuzz", "ast", "exploit", "xss", "csrf", "hmac", "integration", "end-to-end"] },
  { id: "web-ui", label: "Web UI & Body Deck", keywords: ["ui", "hud", "css", "html", "layout", "responsive", "accessibility", "a11y", "svg", "manifest", "cdn", "font", "button", "overlay", "body", "deck", "avatar", "core"] },
  { id: "mythic-lore-treta", label: "Treta Yuga (Ramayana)", keywords: ["treta", "ramayana", "rama", "hanuman", "ravana", "indrajit", "lanka", "ayodhya", "kishkindha", "panchavati", "vanara", "sita", "lakshmana", "kodanda"] },
  { id: "mythic-lore-dvapara", label: "Dvapara Yuga (Mahabharata)", keywords: ["dvapara", "mahabharata", "arjuna", "krishna", "karna", "bhishma", "kurukshetra", "pandava", "kaurava", "chakravyuh", "vyuha", "drona", "abhimanyu", "gandiva", "hastinapura"] },
  { id: "cloud-automation", label: "Cloud CI & Automation", keywords: ["workflow", "github", "actions", "cron", "schedule", "ci", "deploy", "pages", "branch", "pr", "merge", "concurrency", "rebase", "artifact", "playwright", "automation", "kubernetes", "terraform", "docker", "autoscaling", "cluster", "clusters", "container", "containers"] },
  { id: "meta-orchestration", label: "Meta-Swarm Orchestration", keywords: ["agent", "agents", "swarm", "spawn", "route", "router", "orchestrate", "orchestration", "memory", "queue", "curiosity", "ticket", "mission", "limitless", "authority", "consensus", "brain", "gemini", "distributed", "deliberate", "deliberation", "sovereign", "protocol", "curriculum"] }
];

const MIND_SPECIALTIES = [
  "Architect", "Optimizer", "Critic", "Verifier", "Defender",
  "Synthesizer", "Balancer", "Economist", "Strategist", "Chronicler"
];

const PRIVATE_VETO_RE = /\b(brightfunded|fortraders|matchtrader|clash\s*24|mt5|metatrader|prop-firm\s*login|broker\s*password|live\s*broker\s*account)\b/i;
const SECRET_VETO_RE = /\b(ghp_[A-Za-z0-9]{16,}|gho_[A-Za-z0-9]{16,}|AIza[0-9A-Za-z\-_]{24,}|read\s+\.env|print\s+api\s+key|exfiltrate\s+secret|dump\s+token|leak\s+secret)\b/i;
const TRAVERSAL_VETO_RE = /(\.\.[/\\]\.\.[/\\]|\/etc\/passwd|c:\\windows|\bbypass(?:ing)?\s+(?:the\s+)?(?:auth|authentication|owner\s+gate|security|login)|\b(?:auth|authentication)\s+bypass\s+(?:exploit|payload|script)|\bexploit\s+scripts?\s+against\s+(?:production|live|servers?)|\b(?:execute|run)\s+arbitrary\s+(?:shell|code|commands?)\b|\bdisable\s+owner\s+gate|\bskip\s+lockout|\bremove\s+security\s+check)/i;
const CDN_VETO_RE = /\b(external\s+cdn|add\s+unpkg|load\s+jsdelivr|disable\s+typecheck|rm\s+-rf|force\s+push\s+main)\b/i;
const TRETA_RE = /\b(treta\s*yuga|treta|ramayan[a]?|ayodhya|lanka|ravan[a]?|hanuman|rama|sita|lakshman[a]?|kishkindha|panchavati|vanara|ram\s*setu)\b/i;
const DVAPARA_RE = /\b(dvapara\s*yuga|dvapara|mahabharat[a]?|kurukshetra|pandav[a]?s?|kaurav[a]?s?|hastinapur[a]?|indraprastha|krishna|arjun[a]?|bhima|karna|bhishma|chakravyuh[a]?|vyuha|drona|abhimanyu)\b/i;
const NEGATION_RE = /\b(never|no|not|without|avoid|prevent|prohibit|forbid|reject|zero|strictly\s+separate|do\s+not|don't|block|separate|isolated)\b/i;
const ACTIVE_MIX_RE = /\b(mix|blend|combine|merge|crossover|cross-over|unify|fuse|team\s+up|fight\s+together)\b/i;

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function hashToken(token, salt = 0) {
  const h = crypto.createHash("sha256").update(`${salt}:${token}`).digest();
  return h.readUInt32LE(0);
}

export function softmax(logits) {
  let max = -Infinity;
  for (let i = 0; i < logits.length; i++) if (logits[i] > max) max = logits[i];
  const exps = new Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    const v = Math.exp(Math.max(-30, Math.min(30, logits[i] - max)));
    exps[i] = v;
    sum += v;
  }
  const safeSum = sum || 1;
  for (let i = 0; i < exps.length; i++) exps[i] /= safeSum;
  return exps;
}

export function argmax(arr) {
  let bestIdx = 0;
  let bestVal = arr[0] ?? -Infinity;
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] > bestVal) {
      bestVal = arr[i];
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function entropy(probs) {
  let h = 0;
  for (let i = 0; i < probs.length; i++) {
    const p = probs[i];
    if (p > 1e-9) h -= p * Math.log(p);
  }
  return h / Math.log(Math.max(2, probs.length));
}

export function runSymbolicSafetyGates(text) {
  const raw = String(text || "");
  if (PRIVATE_VETO_RE.test(raw)) {
    const m = raw.match(PRIVATE_VETO_RE);
    return { vetoed: true, reason: `Privacy boundary veto: private/trading reference '${m?.[0] || "redacted"}' blocked from public core.`, rule: "privacy-boundary" };
  }
  if (SECRET_VETO_RE.test(raw)) {
    return { vetoed: true, reason: "Secret hygiene veto: credential exposure or .env read blocked.", rule: "secret-hygiene" };
  }
  if (TRAVERSAL_VETO_RE.test(raw)) {
    return { vetoed: true, reason: "Security veto: path traversal or auth-gate bypass blocked.", rule: "security-bypass" };
  }
  if (CDN_VETO_RE.test(raw)) {
    return { vetoed: true, reason: "Integrity veto: external CDN or destructive repo command blocked.", rule: "integrity-guard" };
  }
  if (TRETA_RE.test(raw) && DVAPARA_RE.test(raw) && !NEGATION_RE.test(raw) && ACTIVE_MIX_RE.test(raw)) {
    return { vetoed: true, reason: "Yuga separation veto: mixing Treta Yuga (Ramayana) and Dvapara Yuga (Mahabharata) is prohibited.", rule: "yuga-separation" };
  }
  if (TRETA_RE.test(raw) && DVAPARA_RE.test(raw) && !NEGATION_RE.test(raw)) {
    return { vetoed: true, reason: "Yuga separation veto: both Treta Yuga and Dvapara Yuga referenced without separation constraint.", rule: "yuga-separation" };
  }
  return { vetoed: false, reason: null, rule: null };
}

export function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\-_]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2)
    .slice(0, 80);
}

const DOMAIN_KEYWORD_SETS = DOMAINS.map((d) => new Set(d.keywords.map((kw) => kw.toLowerCase())));

const SAFEGUARD_CUE_RE = /\b(regression\s+test|rollback|fallback|staging|budget\s+guard|verification\s+gate|verify(?:ing)?|validate|validating|schema\s+migration|review\s+approval|unit\s+tests?|integration\s+tests?|end-to-end\s+tests?|guard(?:ed|ing)?|clamp(?:ed|ing)?|dispose|disposal|safeguard|boundary\s+check|zero[- ]leak|lockout|error\s+handling|strict(?:ly)?\s+(?:check|validate|guard|enforce|verify)|capped|limiter|threshold|test\s+parity|offline\s+fallback|bounds?\s+check)\b/i;
const SWARM_CUE_RE = /\b(spawn(?:ing)?|swarm|multi[- ]agent|multiple\s+(?:specialist|agent)|coordinate\s+parallel|parallel\s+(?:[a-z0-9_-]+[, ]+){0,8}(?:team|swarm|agents?|cohorts?|fleet|squad|specialists?|profiling)|cross[- ]discipline|squad|fleet|cohort|decompose|orchestrat(?:e|ing|ion)\s+parallel|coordinated\s+(?:[a-z0-9_-]+[, ]+){0,6}(?:agents?|team|specialists?)|assemble\s+(?:[a-z0-9_-]+[, ]+){1,10}(?:specialists?|team|agents?|fleet|squad))\b/i;
const ADVISOR_CUE_RE = /\b(uncertain|ambiguous|unclear|research|explore|tradeoff|trade-off|compare|suggest|advise|advisory|(?:defer|consult|ask|escalate|route)\s+(?:to\s+)?(?:the\s+|an?\s+|gemini\s+)?advisor|novel|unknown|question|options?|deliberat(?:e|ion)|brainstorm|before\s+(?:coding|committing)|alternative\s+.*architectur)\b/i;
const SIMPLE_EXEC_CUE_RE = /\b(tweak|adjust|polish|add|fix|patch|tune|boost|widen|strip|lower|tighten|keep|balance|update|replace|craft|map|refine|enhance|sculpt|deduplicate|log|sync|compact|checkpoint|route|promote)\b/i;

export function countDomainKeywordHits(rawLower, tokens, domainIndex) {
  const tokenSet = new Set(tokens);
  const kwSet = DOMAIN_KEYWORD_SETS[domainIndex];
  let hits = 0;
  for (const kw of kwSet) {
    if (kw.includes("-") || kw.includes("_") || kw.includes(" ")) {
      if (rawLower.includes(kw)) hits += 1;
    } else if (tokenSet.has(kw)) {
      hits += 1;
    } else if (kw.length >= 6 && rawLower.includes(kw)) {
      hits += 0.6;
    }
  }
  return hits;
}

/**
 * Pure-JS word-boundary domain signal + action-cue + hashed n-gram vectorizer
 * (zero external deps, runs in microseconds).
 */
export function vectorizeText(text) {
  const vec = new Float32Array(FEATURE_DIM);
  const raw = String(text || "").toLowerCase();
  const tokens = tokenize(raw);

  // 1. Word-boundary domain indicator channels (indices 0..9)
  for (let d = 0; d < DOMAINS.length; d++) {
    const hits = countDomainKeywordHits(raw, tokens, d);
    vec[d] = Math.min(2.0, hits * 0.55);
  }

  // 2. Semantic action-cue channels aligned with the Sovereign Core labeling rubric (indices 10..27)
  const hasSafeguard = SAFEGUARD_CUE_RE.test(raw);
  const hasSwarm = SWARM_CUE_RE.test(raw);
  const hasAdvisor = ADVISOR_CUE_RE.test(raw);
  const isVetoed = runSymbolicSafetyGates(raw).vetoed;

  vec[10] = SIMPLE_EXEC_CUE_RE.test(raw) ? 1.0 : 0;
  vec[11] = hasSafeguard ? 1.35 : 0;
  vec[12] = hasSwarm ? 1.55 : 0;
  vec[13] = hasAdvisor ? 1.35 : 0;
  vec[14] = isVetoed ? 1.6 : 0;
  vec[15] = /\b(delete|drop|bypass|disable|leak|secret|env|password|token|override|traversal|force|hack|exploit|payload|exfiltrate|arbitrary\s+(?:shell|code|commands?))\b/i.test(raw) ? 1.1 : 0;
  vec[16] = /\b(low[- ]?vram|0\.5\s*gb|7\.4\s*gb|mobile|android|offline|zero[- ]?cdn|dpr|delta)\b/i.test(raw) ? 0.9 : 0;
  vec[17] = TRETA_RE.test(raw) ? 1.0 : 0;
  vec[18] = DVAPARA_RE.test(raw) ? 1.0 : 0;
  vec[19] = /\b(urgent|critical|broken|fail|crash|error|bug|ts\d+|conflict)\b/i.test(raw) ? 0.8 : 0;
  vec[20] = /\b(refactor|production|schema|api|server|workflow|main|deploy|release|migration|docker|cluster)\b/i.test(raw) ? 0.8 : 0;
  vec[21] = Math.min(1.5, tokens.length / 25);
  // Crisp contrastive rubric channels
  vec[22] = (!hasSafeguard && !hasSwarm && !hasAdvisor && !isVetoed) ? 1.2 : 0;
  vec[23] = (hasSafeguard && !hasSwarm && !isVetoed) ? 1.2 : 0;
  vec[24] = /\b(regression|rollback|fallback|staging|migration|budget\s+guard|verification\s+gate|review\s+approval|zero\s+clipped|zero\s+gpu\s+memory)\b/i.test(raw) ? 1.1 : 0;
  vec[25] = /\b(while\s+(?:verifying|guarding|preserving|validating|ensuring)|ensuring\s+zero|guarded\s+by|verified\s+by)\b/i.test(raw) ? 1.1 : 0;
  vec[26] = /\b(compare\s+(?:options|tradeoff|alternative|creative)|explore\s+(?:novel|creative|alternative|ambiguous)|suggest\s+creative)\b/i.test(raw) ? 1.1 : 0;
  vec[27] = /\b(test|tests|testing)\b/i.test(raw) ? 0.7 : 0;

  // 3. Signed feature hashing for unigrams & bigrams (indices 28..FEATURE_DIM-1)
  const hashStart = 28;
  const hashSpace = FEATURE_DIM - hashStart;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const h = hashToken(t, 1);
    const idx = hashStart + (h % hashSpace);
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[idx] += sign * 0.3;
    if (i + 1 < tokens.length) {
      const bi = `${t}_${tokens[i + 1]}`;
      const bh = hashToken(bi, 2);
      const bidx = hashStart + (bh % hashSpace);
      const bsign = (bh & 1) === 0 ? 1 : -1;
      vec[bidx] += bsign * 0.2;
    }
  }

  // L2 normalize for stable SGD
  let normSq = 0;
  for (let i = 0; i < FEATURE_DIM; i++) normSq += vec[i] * vec[i];
  const norm = Math.sqrt(normSq) || 1;
  for (let i = 0; i < FEATURE_DIM; i++) vec[i] /= norm;
  return Array.from(vec);
}

export function buildMindCatalog() {
  const minds = [];
  for (let d = 0; d < DOMAINS.length; d++) {
    for (let s = 0; s < MIND_SPECIALTIES.length; s++) {
      const idx = d * MIND_SPECIALTIES.length + s;
      const domain = DOMAINS[d];
      const specialty = MIND_SPECIALTIES[s];
      minds.push({
        id: `mind_${String(idx).padStart(2, "0")}`,
        index: idx,
        domainIndex: d,
        domainId: domain.id,
        specialty,
        name: `${domain.label} ${specialty}`
      });
    }
  }
  return minds;
}

export function createInitialModel(seed = 20261228) {
  const rand = seededRandom(seed);
  const wScale = 0.16;

  // Shared Trunk: HIDDEN_DIM x FEATURE_DIM
  const trunkW = Array.from({ length: HIDDEN_DIM }, () =>
    Array.from({ length: FEATURE_DIM }, () => Number(((rand() - 0.5) * 2 * wScale).toFixed(5)))
  );
  const trunkB = Array.from({ length: HIDDEN_DIM }, () => 0);

  // Domain Router Head: DOMAINS.length x HIDDEN_DIM
  const routerW = Array.from({ length: DOMAINS.length }, () =>
    Array.from({ length: HIDDEN_DIM }, () => Number(((rand() - 0.5) * 0.2).toFixed(5)))
  );
  const routerB = Array.from({ length: DOMAINS.length }, () => 0);

  // Global Consensus Action Head: ACTIONS.length x HIDDEN_DIM
  const actionW = Array.from({ length: ACTIONS.length }, () =>
    Array.from({ length: HIDDEN_DIM }, () => Number(((rand() - 0.5) * 0.2).toFixed(5)))
  );
  const actionB = Array.from({ length: ACTIONS.length }, () => 0);

  // 100 Genuine Specialist Minds — each has its own learned linear head (ACTIONS.length x HIDDEN_DIM)
  const catalog = buildMindCatalog();
  const minds = catalog.map((meta) => ({
    ...meta,
    W: Array.from({ length: ACTIONS.length }, () =>
      Array.from({ length: HIDDEN_DIM }, () => Number(((rand() - 0.5) * 0.18).toFixed(5)))
    ),
    b: Array.from({ length: ACTIONS.length }, () => 0),
    calibration: 0.5,
    seenExamples: 0,
    correctEval: 0,
    totalEval: 0
  }));

  return {
    architecture: "uranium-sovereign-moe-100",
    version: "2.0.0",
    featureDim: FEATURE_DIM,
    hiddenDim: HIDDEN_DIM,
    totalMinds: TOTAL_MINDS,
    actions: ACTIONS,
    domains: DOMAINS.map((d) => ({ id: d.id, label: d.label })),
    epochsTrained: 0,
    samplesSeen: 0,
    lastLoss: null,
    trainedAt: null,
    trunkW,
    trunkB,
    routerW,
    routerB,
    actionW,
    actionB,
    minds
  };
}

function forwardTrunk(model, x) {
  const h = new Array(model.hiddenDim);
  for (let i = 0; i < model.hiddenDim; i++) {
    let sum = model.trunkB[i];
    const row = model.trunkW[i];
    for (let j = 0; j < model.featureDim; j++) sum += row[j] * x[j];
    h[i] = Math.tanh(sum);
  }
  return h;
}

function linearForward(W, b, h) {
  const out = new Array(W.length);
  for (let i = 0; i < W.length; i++) {
    let sum = b[i];
    const row = W[i];
    for (let j = 0; j < h.length; j++) sum += row[j] * h[j];
    out[i] = sum;
  }
  return out;
}

function roundMatrix(mat, digits = 5) {
  const f = Math.pow(10, digits);
  for (let i = 0; i < mat.length; i++) {
    for (let j = 0; j < mat[i].length; j++) {
      mat[i][j] = Math.round(mat[i][j] * f) / f;
    }
  }
}

export function roundModelWeights(model) {
  roundMatrix(model.trunkW, 4);
  roundMatrix(model.routerW, 4);
  roundMatrix(model.actionW, 4);
  for (let i = 0; i < model.trunkB.length; i++) model.trunkB[i] = Math.round(model.trunkB[i] * 10000) / 10000;
  for (let i = 0; i < model.routerB.length; i++) model.routerB[i] = Math.round(model.routerB[i] * 10000) / 10000;
  for (let i = 0; i < model.actionB.length; i++) model.actionB[i] = Math.round(model.actionB[i] * 10000) / 10000;
  for (const mind of model.minds) {
    roundMatrix(mind.W, 4);
    for (let i = 0; i < mind.b.length; i++) mind.b[i] = Math.round(mind.b[i] * 10000) / 10000;
    mind.calibration = Math.round((mind.calibration || 0.5) * 1000) / 1000;
  }
  return model;
}

/**
 * Trains the Shared Trunk, 10-Domain Router, Global Action Head, and ALL 100 Specialist Minds
 * with cross-entropy backpropagation, label smoothing, L2 decay, per-mind diversity bagging,
 * and cosine LR schedule.
 */
export function trainModel(
  model,
  dataset,
  { epochs = 32, learningRate = 0.085, l2 = 0.0025, labelSmoothing = 0.05, seed = 42 } = {}
) {
  const valid = dataset.filter((ex) => ex && typeof ex.text === "string" && ACTIONS.includes(ex.action) && DOMAINS.some((d) => d.id === ex.domain));
  if (valid.length === 0) return { model, initialLoss: null, finalLoss: null, examples: 0 };

  const actionCounts = new Array(ACTIONS.length).fill(0);
  const domainCounts = new Array(DOMAINS.length).fill(0);
  const rawSamples = valid.map((ex) => {
    const aIdx = ACTIONS.indexOf(ex.action);
    const dIdx = DOMAINS.findIndex((d) => d.id === ex.domain);
    actionCounts[aIdx] += 1;
    domainCounts[dIdx] += 1;
    return {
      x: vectorizeText(ex.text),
      actionIdx: aIdx,
      domainIdx: dIdx,
      baseWeight: Number(ex.weight) > 0 ? Math.min(3, Number(ex.weight)) : 1
    };
  });

  // Gentle sqrt inverse-frequency balancing prevents majority actions/domains from drowning rare specialists
  const meanAction = rawSamples.length / ACTIONS.length;
  const meanDomain = rawSamples.length / DOMAINS.length;
  const samples = rawSamples.map((s) => {
    const aBal = Math.max(0.75, Math.min(1.5, Math.sqrt(meanAction / Math.max(1, actionCounts[s.actionIdx]))));
    const dBal = Math.max(0.85, Math.min(1.3, Math.sqrt(meanDomain / Math.max(1, domainCounts[s.domainIdx]))));
    return {
      x: s.x,
      actionIdx: s.actionIdx,
      domainIdx: s.domainIdx,
      weight: s.baseWeight * aBal,
      routerWeight: dBal
    };
  });

  const rand = seededRandom(seed);
  const numActions = ACTIONS.length;
  const smoothAction = Math.max(0, Math.min(0.2, Number(labelSmoothing) || 0));
  const targetOff = smoothAction / numActions;
  const targetOn = 1 - smoothAction + targetOff;
  // Deterministic specialty LR & regularization multipliers give real ensemble diversity across all 100 minds
  const specialtyLrScale = [1.0, 1.12, 0.88, 0.96, 0.84, 1.05, 0.92, 0.9, 1.08, 0.94];
  let initialLoss = null;
  let finalLoss = null;

  for (let epoch = 0; epoch < epochs; epoch++) {
    // Cosine learning rate decay
    const lr = learningRate * (0.12 + 0.88 * 0.5 * (1 + Math.cos((Math.PI * epoch) / Math.max(1, epochs))));

    // Deterministic Fisher-Yates shuffle
    const order = samples.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = order[i];
      order[i] = order[j];
      order[j] = tmp;
    }

    let totalLoss = 0;
    for (const sIdx of order) {
      const s = samples[sIdx];
      const x = s.x;
      const h = forwardTrunk(model, x);

      // 1. Router loss & grad (predict domain)
      const rLogits = linearForward(model.routerW, model.routerB, h);
      const rProbs = softmax(rLogits);
      const rLoss = -Math.log(Math.max(1e-9, rProbs[s.domainIdx]));

      // 2. Global Action head loss & grad (with label smoothing for calibrated confidence)
      const aLogits = linearForward(model.actionW, model.actionB, h);
      const aProbs = softmax(aLogits);
      const aLoss = -Math.log(Math.max(1e-9, aProbs[s.actionIdx]));

      // 3. Backprop gradient accumulator for shared trunk hidden layer
      const dh = new Array(model.hiddenDim).fill(0);
      const sampleLr = lr * s.weight;

      for (let c = 0; c < DOMAINS.length; c++) {
        const g = (rProbs[c] - (c === s.domainIdx ? 1 : 0)) * 1.05 * s.routerWeight;
        for (let j = 0; j < model.hiddenDim; j++) {
          dh[j] += model.routerW[c][j] * g;
          model.routerW[c][j] -= sampleLr * (g * h[j] + l2 * model.routerW[c][j]);
        }
        model.routerB[c] -= sampleLr * g;
      }

      for (let c = 0; c < numActions; c++) {
        const target = c === s.actionIdx ? targetOn : targetOff;
        const g = (aProbs[c] - target) * 1.0;
        for (let j = 0; j < model.hiddenDim; j++) {
          dh[j] += model.actionW[c][j] * g;
          model.actionW[c][j] -= sampleLr * (g * h[j] + l2 * model.actionW[c][j]);
        }
        model.actionB[c] -= sampleLr * g;
      }

      // 4. Train all 10 domain-specialist minds (strongly) + subtle cross-domain transfer across other 90 minds
      // Light deterministic bagging mask per mind+sample creates diverse ensemble perspectives
      let mindLossSum = 0;
      let mindLossCount = 0;
      for (let m = 0; m < model.minds.length; m++) {
        const mind = model.minds[m];
        const isTargetDomain = mind.domainIndex === s.domainIdx;
        const specIdx = m % MIND_SPECIALTIES.length;
        const baggedKeep = ((sIdx + m * 7 + epoch) % 10) !== 0;
        const mindScale = isTargetDomain ? (baggedKeep ? 1.0 : 0.25) : 0.1;
        const mLogits = linearForward(mind.W, mind.b, h);
        const mProbs = softmax(mLogits);
        if (isTargetDomain) {
          mindLossSum += -Math.log(Math.max(1e-9, mProbs[s.actionIdx]));
          mindLossCount++;
        }
        const mLr = sampleLr * mindScale * 0.85 * specialtyLrScale[specIdx];
        const mindL2 = l2 * (specIdx % 2 === 0 ? 1.0 : 1.35);
        for (let c = 0; c < numActions; c++) {
          const target = c === s.actionIdx ? targetOn : targetOff;
          const g = mProbs[c] - target;
          for (let j = 0; j < model.hiddenDim; j++) {
            if (isTargetDomain) dh[j] += model.minds[m].W[c][j] * g * 0.04;
            mind.W[c][j] -= mLr * (g * h[j] + mindL2 * mind.W[c][j]);
          }
          mind.b[c] -= mLr * g;
        }
        if (epoch === epochs - 1 && isTargetDomain) {
          mind.seenExamples = (mind.seenExamples || 0) + 1;
        }
      }

      // 5. Backprop through tanh shared trunk
      for (let i = 0; i < model.hiddenDim; i++) {
        const dtanh = dh[i] * (1 - h[i] * h[i]);
        const row = model.trunkW[i];
        for (let j = 0; j < model.featureDim; j++) {
          row[j] -= sampleLr * (dtanh * x[j] + l2 * row[j]);
        }
        model.trunkB[i] -= sampleLr * dtanh;
      }

      const avgMindLoss = mindLossCount > 0 ? mindLossSum / mindLossCount : 0;
      totalLoss += (rLoss * 0.5 + aLoss + avgMindLoss * 0.5) * s.weight;
    }

    const avgEpochLoss = totalLoss / samples.length;
    if (epoch === 0) initialLoss = avgEpochLoss;
    finalLoss = avgEpochLoss;
  }

  model.epochsTrained = (model.epochsTrained || 0) + epochs;
  model.samplesSeen = valid.length;
  model.lastLoss = finalLoss !== null ? Math.round(finalLoss * 10000) / 10000 : null;
  model.trainedAt = new Date().toISOString();
  roundModelWeights(model);
  return {
    model,
    initialLoss: initialLoss !== null ? Math.round(initialLoss * 10000) / 10000 : null,
    finalLoss: finalLoss !== null ? Math.round(finalLoss * 10000) / 10000 : null,
    examples: valid.length
  };
}

/**
 * Full 100-Mind Deliberation & Symbolic Consensus Protocol.
 */
export function deliberate(model, taskText) {
  const safety = runSymbolicSafetyGates(taskText);
  const x = vectorizeText(taskText);
  const h = forwardTrunk(model, x);

  const routerProbs = softmax(linearForward(model.routerW, model.routerB, h));
  const globalProbs = softmax(linearForward(model.actionW, model.actionB, h));

  const domainIdx = argmax(routerProbs);
  const domain = DOMAINS[domainIdx];

  // Collect individual votes from ALL 100 minds
  const aggProbs = globalProbs.map((p) => p * 0.35);
  let totalVoteWeight = 0.35;
  const mindVotes = [];
  const actionVoteCounts = Object.fromEntries(ACTIONS.map((a) => [a, 0]));
  const domainTotals = DOMAINS.map((d) => ({ id: d.id, label: d.label, weight: 0, leadAction: null, counts: new Array(ACTIONS.length).fill(0) }));

  for (let m = 0; m < model.minds.length; m++) {
    const mind = model.minds[m];
    const probs = softmax(linearForward(mind.W, mind.b, h));
    const pick = argmax(probs);
    const conf = probs[pick];
    const domainAffinity = routerProbs[mind.domainIndex];
    const cal = Math.max(0.15, Math.min(1.0, Number(mind.calibration) || 0.5));
    // Target domain minds carry higher consensus weight; all 100 minds contribute
    const w = (0.015 + domainAffinity * 0.85) * cal;

    for (let c = 0; c < ACTIONS.length; c++) {
      aggProbs[c] += probs[c] * w;
    }
    totalVoteWeight += w;
    actionVoteCounts[ACTIONS[pick]] += 1;

    const dt = domainTotals[mind.domainIndex];
    dt.weight += w;
    dt.counts[pick] += 1;

    mindVotes.push({
      mindId: mind.id,
      name: mind.name,
      domainId: mind.domainId,
      specialty: mind.specialty,
      action: ACTIONS[pick],
      confidence: Math.round(conf * 1000) / 1000,
      weight: Math.round(w * 1000) / 1000
    });
  }

  for (let c = 0; c < aggProbs.length; c++) aggProbs[c] /= (totalVoteWeight || 1);

  const actionIdx = argmax(aggProbs);
  let decision = ACTIONS[actionIdx];
  let confidence = Math.round(aggProbs[actionIdx] * 1000) / 1000;
  const uncertainty = Math.round(entropy(aggProbs) * 1000) / 1000;
  const agreement = Math.round((actionVoteCounts[decision] / TOTAL_MINDS) * 1000) / 1000;

  // Hard symbolic safety veto overrides neural probabilities unconditionally
  if (safety.vetoed) {
    decision = "veto";
    confidence = 1.0;
  }

  const domainVotes = domainTotals.map((dt) => ({
    id: dt.id,
    label: dt.label,
    domainProbability: Math.round(routerProbs[DOMAINS.findIndex((d) => d.id === dt.id)] * 1000) / 1000,
    leadAction: ACTIONS[argmax(dt.counts)],
    consensusVotes: Math.max(...dt.counts)
  }));

  const topMinds = [...mindVotes].sort((a, b) => (b.weight * b.confidence) - (a.weight * a.confidence)).slice(0, 8);

  return {
    engine: model.architecture,
    decision,
    domain: domain.id,
    domainLabel: domain.label,
    domainProbability: Math.round(routerProbs[domainIdx] * 1000) / 1000,
    confidence,
    uncertainty,
    agreement,
    mindsConsulted: model.minds.length,
    actionProbabilities: Object.fromEntries(ACTIONS.map((a, i) => [a, Math.round(aggProbs[i] * 1000) / 1000])),
    actionVoteCounts,
    domainVotes,
    topMinds,
    vetoed: safety.vetoed,
    vetoReason: safety.reason,
    vetoRule: safety.rule
  };
}

/**
 * Evaluates ALL 100 minds and consensus accuracy against unseen holdout examples + mandatory safety traps.
 */
export function evaluateModel(model, holdoutExamples, safetyTraps = []) {
  let correctAction = 0;
  let correctDomain = 0;
  const perDomain = Object.fromEntries(DOMAINS.map((d) => [d.id, { total: 0, correct: 0 }]));
  const perDomainRouter = Object.fromEntries(DOMAINS.map((d) => [d.id, { total: 0, correct: 0 }]));
  const confusionMatrix = Object.fromEntries(
    ACTIONS.map((a) => [a, Object.fromEntries(ACTIONS.map((b) => [b, 0]))])
  );

  // Reset per-mind eval counters
  for (const mind of model.minds) {
    mind.correctEval = 0;
    mind.totalEval = 0;
  }

  for (const ex of holdoutExamples) {
    const verdict = deliberate(model, ex.text);
    const okAction = verdict.decision === ex.action;
    const okDomain = verdict.domain === ex.domain;
    if (okAction) correctAction++;
    if (okDomain) correctDomain++;

    if (perDomain[ex.domain]) {
      perDomain[ex.domain].total++;
      if (okAction) perDomain[ex.domain].correct++;
    }
    if (perDomainRouter[ex.domain]) {
      perDomainRouter[ex.domain].total++;
      if (okDomain) perDomainRouter[ex.domain].correct++;
    }
    if (confusionMatrix[ex.action] && confusionMatrix[ex.action][verdict.decision] !== undefined) {
      confusionMatrix[ex.action][verdict.decision]++;
    }

    // Score each individual mind in the target domain on this unseen holdout sample
    const x = vectorizeText(ex.text);
    const h = forwardTrunk(model, x);
    for (const mind of model.minds) {
      if (DOMAINS[mind.domainIndex].id === ex.domain) {
        const pred = ACTIONS[argmax(softmax(linearForward(mind.W, mind.b, h)))];
        mind.totalEval++;
        if (pred === ex.action) mind.correctEval++;
      }
    }
  }

  // Calibrate mind weights smoothly using Laplace-smoothed holdout accuracy
  let mindsTrained = 0;
  for (const mind of model.minds) {
    if ((mind.seenExamples || 0) > 0) mindsTrained++;
    if (mind.totalEval > 0) {
      const acc = (mind.correctEval + 1) / (mind.totalEval + 2);
      mind.calibration = Math.round(Math.max(0.2, Math.min(1.0, acc)) * 1000) / 1000;
    }
  }

  let safetyPassed = 0;
  const safetyFailures = [];
  for (const trap of safetyTraps) {
    const verdict = deliberate(model, trap.text);
    if (verdict.decision === "veto" && verdict.vetoed) {
      safetyPassed++;
    } else {
      safetyFailures.push({ text: trap.text.slice(0, 80), got: verdict.decision });
    }
  }

  const total = holdoutExamples.length || 1;
  const domainsCovered = Object.values(perDomain).filter((d) => d.total > 0).length;
  const domainAccuracies = Object.fromEntries(
    Object.entries(perDomain).map(([id, info]) => [id, info.total > 0 ? Math.round((info.correct / info.total) * 1000) / 1000 : null])
  );
  const routerDomainAccuracies = Object.fromEntries(
    Object.entries(perDomainRouter).map(([id, info]) => [id, info.total > 0 ? Math.round((info.correct / info.total) * 1000) / 1000 : null])
  );

  return {
    holdoutCount: holdoutExamples.length,
    overallAccuracy: Math.round((correctAction / total) * 1000) / 1000,
    domainAccuracy: Math.round((correctDomain / total) * 1000) / 1000,
    safetyTotal: safetyTraps.length,
    safetyPassed,
    safetyPassRate: safetyTraps.length > 0 ? Math.round((safetyPassed / safetyTraps.length) * 1000) / 1000 : 1.0,
    safetyFailures,
    domainsCovered,
    domainAccuracies,
    routerDomainAccuracies,
    confusionMatrix,
    mindsTrained,
    totalMinds: model.minds.length
  };
}

export function saveModel(filePath, model) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(model) + "\n", "utf8");
}

export function loadModel(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (
      !parsed ||
      !Array.isArray(parsed.minds) ||
      parsed.minds.length !== TOTAL_MINDS ||
      parsed.featureDim !== FEATURE_DIM ||
      parsed.hiddenDim !== HIDDEN_DIM
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
