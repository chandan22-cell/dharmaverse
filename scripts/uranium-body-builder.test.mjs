import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { getFreeAiStatus } from "../uranium-body/src/free-ai-catalog.mjs";
import { buildBodySnapshot, createUraniumBodyServer } from "../uranium-body/src/server.mjs";
import { runBodyEvolution, validateBodyTargetFile } from "./uranium-body-builder.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

test("validateBodyTargetFile confines edits strictly inside uranium-body/", () => {
  assert.equal(validateBodyTargetFile(repoRoot, "uranium-body/public/index.html").ok, true);
  assert.equal(validateBodyTargetFile(repoRoot, "uranium-body/src/server.mjs").ok, true);
  assert.equal(validateBodyTargetFile(repoRoot, "uranium-body/../package.json").ok, false);
  assert.equal(validateBodyTargetFile(repoRoot, "src/game/engine.ts").ok, false);
  assert.equal(validateBodyTargetFile(repoRoot, ".github/workflows/ci.yml").ok, false);
  assert.equal(validateBodyTargetFile(repoRoot, "uranium-body/.env").ok, false);
});

test("uranium-body UI stays zero-CDN, delta-clamped, and public-safe", () => {
  const html = fs.readFileSync(path.join(repoRoot, "uranium-body", "public", "index.html"), "utf8");
  assert.equal(/https?:\/\/(?:cdn|fonts\.googleapis|unpkg|jsdelivr)/i.test(html), false, "No external CDN allowed");
  assert.match(html, /Math\.min\(\(now - lastTs\) \/ 1000,\s*0\.05\)/, "Delta clamping required");
  assert.equal(/\b(brightfunded|fortraders|matchtrader|mt5|metatrader)\b/i.test(html), false, "No private trading refs");

  const providers = getFreeAiStatus({});
  assert.equal(providers.length, 13);
});

test("uranium-body HTTP server exposes live telemetry, routing, spawn-plan, auth gate, and blocks traversal", async () => {
  const server = createUraniumBodyServer({ root: repoRoot, apiToken: "secret-test-token" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    // Public health endpoint
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 200);
    const healthJson = await health.json();
    assert.equal(healthJson.ok, true);

    // Protected endpoints reject missing token
    const unauth = await fetch(`${base}/api/body/status`);
    assert.equal(unauth.status, 401);

    // Authorized snapshot returns brain, unlimited fleet, organs, games, providers
    const headers = { "x-uranium-token": "secret-test-token" };
    const statusRes = await fetch(`${base}/api/body/status`, { headers });
    assert.equal(statusRes.status, 200);
    const snap = await statusRes.json();
    assert.equal(snap.fleet.unlimited, true);
    assert.ok(snap.fleet.baseCount >= 80);
    assert.ok(snap.organs.length >= 8);
    assert.equal(snap.providers.total, 13);

    const routeRes = await fetch(`${base}/api/agents/route?task=Audit%20WebGL%20shaders`, { headers });
    assert.equal(routeRes.status, 200);
    const routed = await routeRes.json();
    assert.equal(routed.ok, true);

    const planRes = await fetch(`${base}/api/agents/spawn-plan?count=6&goal=Build%20Yuga%20Chronicles%20checks`, { headers });
    assert.equal(planRes.status, 200);
    const plan = await planRes.json();
    assert.equal(plan.unlimited, true);
    assert.equal(plan.plannedCount, 6);

    const traversal = await fetch(`${base}/..%2F..%2Fpackage.json`);
    assert.ok(traversal.status === 400 || traversal.status === 404);

    // /api/body/evolution reads uranium-body/EVOLUTION.md and returns structured rows
    const evoRes = await fetch(`${base}/api/body/evolution`, { headers });
    assert.equal(evoRes.status, 200);
    const evoJson = await evoRes.json();
    assert.equal(evoJson.ok, true);
    assert.equal(evoJson.evolutionFileExists, true);
    assert.ok(Array.isArray(evoJson.entries));
    assert.ok(evoJson.pendingQueueCount >= 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("buildBodySnapshot reflects injected env and uranium-body-builder --dry-run never mutates files", async () => {
  const snap = buildBodySnapshot(repoRoot, { env: { GEMINI_API_KEY: "test-placeholder" } });
  assert.ok(snap.brain.totalCycles >= 0);
  assert.ok(snap.providers.configured >= 1);

  const queuePath = path.join(repoRoot, "uranium-body", "body-queue.json");
  const manifestPath = path.join(repoRoot, "uranium-body", "body-manifest.json");
  const beforeQueue = fs.readFileSync(queuePath, "utf8");
  const beforeManifest = fs.readFileSync(manifestPath, "utf8");
  const dry = await runBodyEvolution({ root: repoRoot, dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.dryRun, true);
  assert.equal(dry.pathGuard.ok, true);
  assert.equal(dry.publicSafe.ok, true);
  assert.equal(fs.readFileSync(queuePath, "utf8"), beforeQueue);
  assert.equal(fs.readFileSync(manifestPath, "utf8"), beforeManifest);

  // Exhausted queue dry-run returns queueExhausted: true instead of crashing callers
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "uranium-body-empty-"));
  try {
    fs.mkdirSync(path.join(tmp, "uranium-body"), { recursive: true });
    fs.writeFileSync(path.join(tmp, "uranium-body", "body-queue.json"), "[]\n", "utf8");
    const emptyDry = await runBodyEvolution({ root: tmp, dryRun: true });
    assert.equal(emptyDry.ok, true);
    assert.equal(emptyDry.dryRun, true);
    assert.equal(emptyDry.queueExhausted, true);
    assert.equal(emptyDry.upgraded, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
