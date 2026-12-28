import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(__dirname, "..");
export const OWNER_CONFIG_FILENAME = ".uranium-owner.json";
export const LOCKOUT_FILENAME = ".uranium-owner.lockout.json";
export const DEFAULT_OWNER_GITHUB = "chandan22-cell";

export const MAX_FAILED_ATTEMPTS = 5;
export const BASE_LOCKOUT_MS = 60_000;
export const MAX_LOCKOUT_MS = 15 * 60_000;
export const DEFAULT_SESSION_TTL_MS = 2 * 60 * 60_000;

const SCRYPT_PREFIX = "scrypt$";
const PROCESS_SESSION_KEY = crypto.randomBytes(32);
const activeSessions = new Map();

function readJsonSafe(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJsonPrivate(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
}

export function getOwnerGithubLogin(env = process.env) {
  const configured = String(env.URANIUM_OWNER_GITHUB || DEFAULT_OWNER_GITHUB).trim();
  return configured || DEFAULT_OWNER_GITHUB;
}

export function hashOwnerCode(code) {
  const plain = String(code ?? "");
  if (!plain) throw new Error("Owner code cannot be empty.");
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 32).toString("hex");
  return `${SCRYPT_PREFIX}${salt}$${derived}`;
}

export function verifyAgainstScryptHash(candidate, storedHash) {
  if (typeof candidate !== "string" || !candidate) return false;
  if (typeof storedHash !== "string" || !storedHash.startsWith(SCRYPT_PREFIX)) return false;
  const parts = storedHash.slice(SCRYPT_PREFIX.length).split("$");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex || !/^[0-9a-f]+$/i.test(keyHex)) return false;
  try {
    const expected = Buffer.from(keyHex, "hex");
    const actual = crypto.scryptSync(candidate, salt, expected.length);
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function verifyAgainstPlainEnv(candidate, expectedPlain) {
  if (typeof candidate !== "string" || !candidate) return false;
  if (typeof expectedPlain !== "string" || !expectedPlain) return false;
  const digestA = crypto.createHash("sha256").update(candidate).digest();
  const digestB = crypto.createHash("sha256").update(expectedPlain).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function assessCodeStrength(code) {
  const value = String(code ?? "");
  const warnings = [];
  if (value.length < 8) {
    warnings.push("Code is shorter than 8 characters; a short PIN (e.g. 4 digits) is easy to brute-force if exposed.");
  }
  if (/^\d+$/.test(value)) {
    warnings.push("Code contains only digits; prefer a passphrase mixing letters, digits, and symbols.");
  }
  if (/^(\d)\1+$/.test(value) || value === "1234" || value === "0000") {
    warnings.push("Code uses a common trivial pattern.");
  }
  return {
    strong: warnings.length === 0,
    warnings
  };
}

export function loadLocalOwnerConfig(root = DEFAULT_ROOT) {
  const cfgPath = path.join(root, OWNER_CONFIG_FILENAME);
  const cfg = readJsonSafe(cfgPath, null);
  if (!cfg || typeof cfg !== "object" || typeof cfg.codeHash !== "string") return null;
  return {
    ownerGithubLogin: String(cfg.ownerGithubLogin || DEFAULT_OWNER_GITHUB).trim(),
    codeHash: cfg.codeHash,
    updatedAt: cfg.updatedAt || null,
    path: cfgPath
  };
}

export function getOwnerAuthStatus({ root = DEFAULT_ROOT, env = process.env } = {}) {
  const envHash = String(env.URANIUM_OWNER_CODE_HASH || "").trim();
  const envPlain = String(env.URANIUM_OWNER_CODE || "").trim();
  const localCfg = loadLocalOwnerConfig(root);

  let source = "none";
  if (envHash.startsWith(SCRYPT_PREFIX)) source = "env:URANIUM_OWNER_CODE_HASH";
  else if (envPlain) source = "env:URANIUM_OWNER_CODE";
  else if (localCfg?.codeHash?.startsWith(SCRYPT_PREFIX)) source = `file:${OWNER_CONFIG_FILENAME}`;

  return {
    configured: source !== "none",
    source,
    ownerGithubLogin: getOwnerGithubLogin(env),
    failClosed: true,
    githubActionsRun: env.GITHUB_ACTIONS === "true",
    githubActor: env.GITHUB_ACTOR || null,
    githubActorMatchesOwner: env.GITHUB_ACTIONS === "true" ? verifyGithubOwnerIdentity(env).ok : null
  };
}

export function verifyGithubOwnerIdentity(env = process.env) {
  const ownerLogin = getOwnerGithubLogin(env).toLowerCase();
  const actor = String(env.GITHUB_ACTOR || "").trim().toLowerCase();
  const triggeringActor = String(env.GITHUB_TRIGGERING_ACTOR || actor).trim().toLowerCase();

  if (!actor) {
    return { ok: false, reason: "Missing GITHUB_ACTOR identity in GitHub Actions context." };
  }
  if (actor !== ownerLogin) {
    return { ok: false, reason: `Unauthorized GitHub actor '${env.GITHUB_ACTOR}' (expected '${getOwnerGithubLogin(env)}').` };
  }
  if (triggeringActor && triggeringActor !== ownerLogin) {
    return { ok: false, reason: `Unauthorized triggering actor '${env.GITHUB_TRIGGERING_ACTOR}'.` };
  }
  return { ok: true, actor: env.GITHUB_ACTOR, ownerGithubLogin: getOwnerGithubLogin(env) };
}

function getLockoutPath(root) {
  return path.join(root, LOCKOUT_FILENAME);
}

function readLockoutState(root) {
  const state = readJsonSafe(getLockoutPath(root), { buckets: {} });
  if (!state || typeof state !== "object" || !state.buckets || typeof state.buckets !== "object") {
    return { buckets: {} };
  }
  return state;
}

export function checkLockout(root = DEFAULT_ROOT, sourceKey = "default", nowMs = Date.now()) {
  const state = readLockoutState(root);
  const bucket = state.buckets[sourceKey];
  if (!bucket) return { locked: false, failedAttempts: 0, retryAfterSec: 0 };
  const lockedUntil = Number(bucket.lockedUntil || 0);
  if (lockedUntil > nowMs) {
    return {
      locked: true,
      failedAttempts: Number(bucket.failedAttempts || 0),
      retryAfterSec: Math.ceil((lockedUntil - nowMs) / 1000)
    };
  }
  return { locked: false, failedAttempts: Number(bucket.failedAttempts || 0), retryAfterSec: 0 };
}

function recordFailedAttempt(root, sourceKey, nowMs = Date.now()) {
  const state = readLockoutState(root);
  const prev = state.buckets[sourceKey] || { failedAttempts: 0, lockedUntil: 0 };
  const failedAttempts = Number(prev.failedAttempts || 0) + 1;
  let lockedUntil = 0;
  if (failedAttempts >= MAX_FAILED_ATTEMPTS) {
    const exponent = Math.min(8, failedAttempts - MAX_FAILED_ATTEMPTS);
    const duration = Math.min(MAX_LOCKOUT_MS, BASE_LOCKOUT_MS * Math.pow(2, exponent));
    lockedUntil = nowMs + duration;
  }
  state.buckets[sourceKey] = { failedAttempts, lockedUntil, lastFailedAt: new Date(nowMs).toISOString() };
  writeJsonPrivate(getLockoutPath(root), state);
  return { failedAttempts, lockedUntil, retryAfterSec: lockedUntil > nowMs ? Math.ceil((lockedUntil - nowMs) / 1000) : 0 };
}

function clearFailedAttempts(root, sourceKey) {
  const lockoutPath = getLockoutPath(root);
  if (!fs.existsSync(lockoutPath)) return;
  const state = readLockoutState(root);
  if (state.buckets[sourceKey]) {
    delete state.buckets[sourceKey];
    writeJsonPrivate(lockoutPath, state);
  }
}

export function createOwnerSession({ ownerGithubLogin = DEFAULT_OWNER_GITHUB, ttlMs = DEFAULT_SESSION_TTL_MS, nowMs = Date.now() } = {}) {
  const id = crypto.randomBytes(18).toString("base64url");
  const expiresAt = nowMs + Math.max(60_000, Number(ttlMs) || DEFAULT_SESSION_TTL_MS);
  const payload = `${id}.${expiresAt}.${ownerGithubLogin}`;
  const sig = crypto.createHmac("sha256", PROCESS_SESSION_KEY).update(payload).digest("base64url");
  const token = `uown_${id}.${sig}`;
  activeSessions.set(id, { id, expiresAt, ownerGithubLogin, createdAt: nowMs });
  return { token, expiresAt: new Date(expiresAt).toISOString(), ownerGithubLogin };
}

export function verifyOwnerSession(token, nowMs = Date.now()) {
  if (typeof token !== "string" || !token.startsWith("uown_")) {
    return { ok: false, reason: "Missing or malformed owner session token." };
  }
  const raw = token.slice("uown_".length);
  const dotIdx = raw.indexOf(".");
  if (dotIdx <= 0) return { ok: false, reason: "Malformed owner session token." };
  const id = raw.slice(0, dotIdx);
  const providedSig = raw.slice(dotIdx + 1);
  const record = activeSessions.get(id);
  if (!record) return { ok: false, reason: "Owner session not found or revoked." };
  if (record.expiresAt <= nowMs) {
    activeSessions.delete(id);
    return { ok: false, reason: "Owner session expired." };
  }
  const payload = `${record.id}.${record.expiresAt}.${record.ownerGithubLogin}`;
  const expectedSig = crypto.createHmac("sha256", PROCESS_SESSION_KEY).update(payload).digest("base64url");
  const bufA = Buffer.from(providedSig);
  const bufB = Buffer.from(expectedSig);
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return { ok: false, reason: "Invalid owner session signature." };
  }
  return { ok: true, ownerGithubLogin: record.ownerGithubLogin, expiresAt: new Date(record.expiresAt).toISOString(), authMethod: "session" };
}

export function revokeOwnerSession(token) {
  if (typeof token !== "string" || !token.startsWith("uown_")) return false;
  const raw = token.slice("uown_".length);
  const dotIdx = raw.indexOf(".");
  if (dotIdx <= 0) return false;
  return activeSessions.delete(raw.slice(0, dotIdx));
}

export function verifyOwnerAccess({
  candidateCode = "",
  sessionToken = "",
  root = DEFAULT_ROOT,
  env = process.env,
  sourceKey = "default",
  requireGithubOwnerInActions = true,
  nowMs = Date.now()
} = {}) {
  // 1. Check ephemeral owner session token first (local Command Deck UI)
  if (sessionToken) {
    const sess = verifyOwnerSession(sessionToken, nowMs);
    if (sess.ok) return { ok: true, authorized: true, method: "session", ownerGithubLogin: sess.ownerGithubLogin, expiresAt: sess.expiresAt };
  }

  // 2. Enforce authenticated GitHub owner identity when running in GitHub Actions
  if (env.GITHUB_ACTIONS === "true" && requireGithubOwnerInActions) {
    const ghCheck = verifyGithubOwnerIdentity(env);
    if (!ghCheck.ok) {
      return { ok: false, authorized: false, status: 403, error: ghCheck.reason };
    }
    // Owner-verified Actions workflows also require a configured owner secret/hash so the gate is never unconfigured
    const status = getOwnerAuthStatus({ root, env });
    if (!status.configured) {
      return {
        ok: false,
        authorized: false,
        status: 403,
        error: "Owner Gate is unconfigured (fail-closed). Add GitHub Secret URANIUM_OWNER_CODE_HASH (or URANIUM_OWNER_CODE)."
      };
    }
    // If candidateCode was supplied explicitly, still verify it strictly
    if (!candidateCode) {
      return {
        ok: true,
        authorized: true,
        method: `github-actor+${status.source}`,
        ownerGithubLogin: ghCheck.ownerGithubLogin
      };
    }
  }

  // 3. Enforce lockout before checking candidate code
  const lockout = checkLockout(root, sourceKey, nowMs);
  if (lockout.locked) {
    return {
      ok: false,
      authorized: false,
      status: 429,
      retryAfterSec: lockout.retryAfterSec,
      error: `Too many failed owner-code attempts. Locked for ${lockout.retryAfterSec}s.`
    };
  }

  // 4. Fail-closed if no owner code/hash is configured
  const envHash = String(env.URANIUM_OWNER_CODE_HASH || "").trim();
  const envPlain = String(env.URANIUM_OWNER_CODE || "").trim();
  const localCfg = loadLocalOwnerConfig(root);

  if (!envHash && !envPlain && !localCfg) {
    return {
      ok: false,
      authorized: false,
      status: 403,
      error: `Owner Gate is not configured yet (fail-closed). Run 'node scripts/owner-auth.mjs init' locally or set URANIUM_OWNER_CODE_HASH.`
    };
  }

  if (!candidateCode || typeof candidateCode !== "string") {
    return {
      ok: false,
      authorized: false,
      status: 401,
      error: "Owner authorization code required to unlock Limitless Mode."
    };
  }

  let matched = false;
  let method = "unknown";
  if (envHash.startsWith(SCRYPT_PREFIX)) {
    matched = verifyAgainstScryptHash(candidateCode, envHash);
    method = "env-scrypt";
  } else if (envPlain) {
    matched = verifyAgainstPlainEnv(candidateCode, envPlain);
    method = "env-secret";
  } else if (localCfg?.codeHash) {
    matched = verifyAgainstScryptHash(candidateCode, localCfg.codeHash);
    method = "local-scrypt";
  }

  if (!matched) {
    const rec = recordFailedAttempt(root, sourceKey, nowMs);
    return {
      ok: false,
      authorized: false,
      status: rec.retryAfterSec > 0 ? 429 : 403,
      failedAttempts: rec.failedAttempts,
      retryAfterSec: rec.retryAfterSec,
      error: rec.retryAfterSec > 0
        ? `Invalid owner code. Locked for ${rec.retryAfterSec}s after ${rec.failedAttempts} failed attempts.`
        : `Invalid owner code (${rec.failedAttempts}/${MAX_FAILED_ATTEMPTS} before lockout).`
    };
  }

  clearFailedAttempts(root, sourceKey);
  return {
    ok: true,
    authorized: true,
    method,
    ownerGithubLogin: localCfg?.ownerGithubLogin || getOwnerGithubLogin(env)
  };
}

export function saveLocalOwnerConfig({ code, root = DEFAULT_ROOT, ownerGithubLogin = DEFAULT_OWNER_GITHUB, allowWeak = false } = {}) {
  const plain = String(code ?? "").trim();
  if (!plain) return { ok: false, error: "Owner code cannot be empty." };
  const strength = assessCodeStrength(plain);
  if (!strength.strong && !allowWeak) {
    return { ok: false, error: "Owner code is weak.", warnings: strength.warnings };
  }
  const config = {
    version: 1,
    ownerGithubLogin: String(ownerGithubLogin || DEFAULT_OWNER_GITHUB).trim(),
    algorithm: "scrypt",
    codeHash: hashOwnerCode(plain),
    updatedAt: new Date().toISOString()
  };
  const outPath = path.join(root, OWNER_CONFIG_FILENAME);
  writeJsonPrivate(outPath, config);
  clearFailedAttempts(root, "cli");
  clearFailedAttempts(root, "http");
  return { ok: true, path: outPath, ownerGithubLogin: config.ownerGithubLogin, warnings: strength.warnings };
}

async function readSecretFromStdinOrPrompt(promptText) {
  if (!process.stdin.isTTY) {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    return Buffer.concat(chunks).toString("utf8").trim();
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await new Promise((resolve) => {
      rl.question(promptText, (answer) => resolve(String(answer || "").trim()));
    });
  } finally {
    rl.close();
  }
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const [, , cmd = "status", ...args] = process.argv;
  const allowWeak = args.includes("--allow-weak");
  const fromStdin = args.includes("--stdin");

  if (cmd === "status") {
    console.log(JSON.stringify(getOwnerAuthStatus({ root: DEFAULT_ROOT }), null, 2));
  } else if (cmd === "hash") {
    const code = fromStdin
      ? await readSecretFromStdinOrPrompt("")
      : String(process.env.URANIUM_NEW_OWNER_CODE || "").trim() || await readSecretFromStdinOrPrompt("Enter owner code to hash (for URANIUM_OWNER_CODE_HASH): ");
    if (!code) {
      console.error("No code provided.");
      process.exit(1);
    }
    const strength = assessCodeStrength(code);
    if (!strength.strong) {
      console.error("WARNING:", strength.warnings.join(" "));
    }
    console.log(hashOwnerCode(code));
  } else if (cmd === "init") {
    const code = fromStdin
      ? await readSecretFromStdinOrPrompt("")
      : String(process.env.URANIUM_NEW_OWNER_CODE || "").trim() || await readSecretFromStdinOrPrompt("Choose your private Uranium owner code (8+ chars recommended): ");
    const saved = saveLocalOwnerConfig({ code, root: DEFAULT_ROOT, allowWeak });
    if (!saved.ok) {
      console.error(saved.error);
      if (saved.warnings?.length) console.error(saved.warnings.join("\n"));
      console.error("Tip: use a strong 8+ char passphrase, or pass --allow-weak for offline local PIN use.");
      process.exit(1);
    }
    console.log(`Owner Gate initialized at ${saved.path} (gitignored, salted scrypt hash — plaintext NOT saved).`);
    if (saved.warnings?.length) console.log("Advisory:", saved.warnings.join(" "));
  } else if (cmd === "verify") {
    const code = fromStdin
      ? await readSecretFromStdinOrPrompt("")
      : String(process.env.URANIUM_OWNER_CODE_ATTEMPT || "").trim() || await readSecretFromStdinOrPrompt("Enter owner code: ");
    const check = verifyOwnerAccess({ candidateCode: code, root: DEFAULT_ROOT, sourceKey: "cli" });
    console.log(JSON.stringify(check, null, 2));
    if (!check.ok) process.exit(1);
  } else {
    console.error(`Unknown command: ${cmd}. Use status | hash | init | verify`);
    process.exit(1);
  }
}
