import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  assessCodeStrength,
  createOwnerSession,
  getOwnerAuthStatus,
  hashOwnerCode,
  MAX_FAILED_ATTEMPTS,
  revokeOwnerSession,
  saveLocalOwnerConfig,
  verifyAgainstPlainEnv,
  verifyAgainstScryptHash,
  verifyGithubOwnerIdentity,
  verifyOwnerAccess,
  verifyOwnerSession
} from "./owner-auth.mjs";

function makeTempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "uranium-owner-auth-"));
}

test("owner-auth hashes with salted scrypt, verifies timing-safely, and fails closed when unconfigured", () => {
  const root = makeTempRoot();
  try {
    // Unconfigured MUST fail closed
    const denied = verifyOwnerAccess({ candidateCode: "anything", root, env: {} });
    assert.equal(denied.ok, false);
    assert.equal(denied.authorized, false);
    assert.equal(denied.status, 403);

    const status = getOwnerAuthStatus({ root, env: {} });
    assert.equal(status.configured, false);
    assert.equal(status.failClosed, true);

    // Salted scrypt produces unique hashes for identical input
    const h1 = hashOwnerCode("Dharma-Owner-Pass!99");
    const h2 = hashOwnerCode("Dharma-Owner-Pass!99");
    assert.notEqual(h1, h2);
    assert.equal(verifyAgainstScryptHash("Dharma-Owner-Pass!99", h1), true);
    assert.equal(verifyAgainstScryptHash("wrong-passphrase", h1), false);
    assert.equal(verifyAgainstPlainEnv("env-secret-value", "env-secret-value"), true);
    assert.equal(verifyAgainstPlainEnv("env-secret-wrong", "env-secret-value"), false);

    // Weak PIN warning helper catches short/digits-only codes
    assert.equal(assessCodeStrength("9999").strong, false);
    assert.equal(assessCodeStrength("Solar-Uranium#88").strong, true);

    // Save local owner config and verify
    const rejectedWeak = saveLocalOwnerConfig({ code: "9999", root });
    assert.equal(rejectedWeak.ok, false);

    const saved = saveLocalOwnerConfig({ code: "Solar-Uranium#88", root });
    assert.equal(saved.ok, true);
    const ok = verifyOwnerAccess({ candidateCode: "Solar-Uranium#88", root, env: {} });
    assert.equal(ok.ok, true);
    assert.equal(ok.authorized, true);
    assert.equal(ok.method, "local-scrypt");

    const bad = verifyOwnerAccess({ candidateCode: "WrongCode!", root, env: {} });
    assert.equal(bad.ok, false);
    assert.equal(bad.authorized, false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("owner-auth enforces exponential brute-force lockout after repeated failures", () => {
  const root = makeTempRoot();
  try {
    saveLocalOwnerConfig({ code: "Uranium-Vault-Pass-77", root });
    const baseTime = 1_700_000_000_000;
    for (let i = 1; i < MAX_FAILED_ATTEMPTS; i++) {
      const r = verifyOwnerAccess({ candidateCode: "bad", root, env: {}, sourceKey: "ip:1", nowMs: baseTime });
      assert.equal(r.status, 403);
    }
    const locked = verifyOwnerAccess({ candidateCode: "bad", root, env: {}, sourceKey: "ip:1", nowMs: baseTime });
    assert.equal(locked.status, 429);
    assert.ok(locked.retryAfterSec >= 60);

    // Even the right code is blocked while locked
    const blockedGood = verifyOwnerAccess({ candidateCode: "Uranium-Vault-Pass-77", root, env: {}, sourceKey: "ip:1", nowMs: baseTime + 5_000 });
    assert.equal(blockedGood.status, 429);

    // After lockout expires, right code succeeds and clears failed counter
    const recovered = verifyOwnerAccess({ candidateCode: "Uranium-Vault-Pass-77", root, env: {}, sourceKey: "ip:1", nowMs: baseTime + 120_000 });
    assert.equal(recovered.ok, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("owner-auth validates ephemeral sessions and GitHub Actions actor binding", () => {
  const session = createOwnerSession({ ownerGithubLogin: "chandan22-cell", ttlMs: 120_000, nowMs: 1000 });
  assert.equal(verifyOwnerSession(session.token, 2000).ok, true);
  assert.equal(verifyOwnerSession(session.token + "x", 2000).ok, false);
  assert.equal(revokeOwnerSession(session.token), true);
  assert.equal(verifyOwnerSession(session.token, 2000).ok, false);

  const expiringSession = createOwnerSession({ ownerGithubLogin: "chandan22-cell", ttlMs: 120_000, nowMs: 1000 });
  assert.equal(verifyOwnerSession(expiringSession.token, 200_000).ok, false);

  assert.equal(verifyGithubOwnerIdentity({ GITHUB_ACTOR: "chandan22-cell", GITHUB_TRIGGERING_ACTOR: "chandan22-cell" }).ok, true);
  assert.equal(verifyGithubOwnerIdentity({ GITHUB_ACTOR: "random-stranger" }).ok, false);
  assert.equal(verifyGithubOwnerIdentity({ GITHUB_ACTOR: "chandan22-cell", GITHUB_TRIGGERING_ACTOR: "other-user" }).ok, false);

  // Actions mode requires BOTH owner actor AND configured secret/hash
  const root = makeTempRoot();
  try {
    const missingSecret = verifyOwnerAccess({ root, env: { GITHUB_ACTIONS: "true", GITHUB_ACTOR: "chandan22-cell", GITHUB_TRIGGERING_ACTOR: "chandan22-cell" } });
    assert.equal(missingSecret.ok, false);

    const hash = hashOwnerCode("Cloud-Secret-Pass!12");
    const allowed = verifyOwnerAccess({
      root,
      env: { GITHUB_ACTIONS: "true", GITHUB_ACTOR: "chandan22-cell", GITHUB_TRIGGERING_ACTOR: "chandan22-cell", URANIUM_OWNER_CODE_HASH: hash }
    });
    assert.equal(allowed.ok, true);
    assert.equal(allowed.authorized, true);

    const stranger = verifyOwnerAccess({
      root,
      env: { GITHUB_ACTIONS: "true", GITHUB_ACTOR: "stranger-user", URANIUM_OWNER_CODE_HASH: hash }
    });
    assert.equal(stranger.ok, false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
