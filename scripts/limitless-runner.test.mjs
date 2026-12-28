import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createUraniumBodyServer } from "../uranium-body/src/server.mjs";
import { abortMission, listMissions, runLimitlessMission } from "./limitless-runner.mjs";
import { saveLocalOwnerConfig } from "./owner-auth.mjs";

function makeTempBrainRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "uranium-limitless-"));
  fs.mkdirSync(path.join(root, "agents"), { recursive: true });
  fs.mkdirSync(path.join(root, "src", "game"), { recursive: true });
  fs.mkdirSync(path.join(root, "study"), { recursive: true });
  fs.mkdirSync(path.join(root, "uranium-body", "public"), { recursive: true });
  fs.writeFileSync(path.join(root, "src", "game", "audio.ts"), "export const ok = true;\n");
  fs.writeFileSync(path.join(root, "agents", "divisions.json"), JSON.stringify({ divisions: [] }, null, 2));
  fs.writeFileSync(path.join(root, "agents", "profiles.json"), JSON.stringify({ version: 1, profiles: [] }, null, 2));
  fs.writeFileSync(path.join(root, "uranium-body", "body-manifest.json"), JSON.stringify({ name: "Uranium Body", organs: [], gamesConnected: [] }, null, 2));
  fs.writeFileSync(path.join(root, "uranium-body", "body-queue.json"), "[]\n");
  fs.writeFileSync(path.join(root, "uranium-body", "public", "index.html"), "<html></html>\n");
  return root;
}

test("limitless-runner strictly denies unauthorized callers and executes multi-wave owner jobs", async () => {
  const root = makeTempBrainRoot();
  const ownerCode = "Uranium-Owner-Key#42";
  saveLocalOwnerConfig({ code: ownerCode, root });
  try {
    // 1. Unauthorized call rejected
    const denied = await runLimitlessMission({
      goal: "Build stereo widening for audio.ts",
      waves: 2,
      agentsPerWave: 3,
      offline: true,
      candidateCode: "wrong-code",
      root,
      env: {}
    });
    assert.equal(denied.ok, false);
    assert.equal(denied.authorized, false);
    assert.equal(listMissions(root).length, 0);

    // 2. Owner-verified call runs unlimited waves with checkpointing and spawns dynamic specialists
    const res = await runLimitlessMission({
      goal: "Upgrade uranium body audio.ts stereo field and command deck",
      waves: "unlimited",
      agentsPerWave: 3,
      offline: true,
      candidateCode: ownerCode,
      root,
      env: {}
    });
    assert.equal(res.ok, true);
    assert.equal(res.authorized, true);
    assert.equal(res.needsContinuation, true);
    assert.equal(res.mission.status, "checkpointed");
    assert.equal(res.mission.wavesCompleted, 4);
    assert.equal(res.mission.spawnedAgents.length, 12);
    assert.ok(res.fleetAfter.baseCount >= 12);

    // Mission JSON must NEVER contain the plaintext owner code
    const missionFile = path.join(root, "study", "missions", `${res.mission.id}.json`);
    assert.equal(fs.readFileSync(missionFile, "utf8").includes(ownerCode), false);

    // 3. Resume runs additional waves without resetting progress
    const resumed = await runLimitlessMission({
      missionId: res.mission.id,
      resume: true,
      waves: 6,
      agentsPerWave: 2,
      offline: true,
      candidateCode: ownerCode,
      root,
      env: {}
    });
    assert.equal(resumed.ok, true);
    assert.equal(resumed.mission.wavesCompleted, 6);
    assert.equal(resumed.mission.status, "completed");

    // 4. Privacy & Yuga separation remain enforced even for the owner
    const leak = await runLimitlessMission({
      goal: "Connect BrightFunded MT5 prop-firm login credentials",
      offline: true,
      candidateCode: ownerCode,
      root,
      env: {}
    });
    assert.equal(leak.ok, false);
    assert.equal(leak.status, 400);

    const mixedYuga = await runLimitlessMission({
      goal: "Combine Rama and Arjuna inside Kurukshetra battle",
      offline: true,
      candidateCode: ownerCode,
      root,
      env: {}
    });
    assert.equal(mixedYuga.ok, false);
    assert.equal(mixedYuga.status, 400);

    // 5. Abort requires owner auth
    assert.equal(abortMission({ missionId: res.mission.id, candidateCode: "wrong", root, env: {} }).ok, false);
    assert.equal(abortMission({ missionId: res.mission.id, candidateCode: ownerCode, root, env: {} }).ok, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("uranium-body HTTP API enforces Owner Gate on /api/limitless/* and supports session unlock/lock", async () => {
  const root = makeTempBrainRoot();
  const ownerCode = "Body-Master-Pass!91";
  saveLocalOwnerConfig({ code: ownerCode, root });
  const server = createUraniumBodyServer({ root, env: {} });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // Locked by default
    const blocked = await fetch(`${base}/api/limitless/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goal: "Spawn shader optimizers", offline: true })
    });
    assert.equal(blocked.status, 401);

    // Wrong code denied
    const badUnlock = await fetch(`${base}/api/owner/unlock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ownerCode: "0000" })
    });
    assert.equal(badUnlock.status, 403);

    // Valid code unlocks ephemeral session
    const unlockRes = await fetch(`${base}/api/owner/unlock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ownerCode })
    });
    assert.equal(unlockRes.status, 200);
    const unlocked = await unlockRes.json();
    assert.equal(unlocked.unlocked, true);
    assert.ok(unlocked.sessionToken.startsWith("uown_"));

    // Owner can spawn arbitrary specialists with session token
    const spawnRes = await fetch(`${base}/api/limitless/spawn`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-uranium-owner-session": unlocked.sessionToken
      },
      body: JSON.stringify({ goal: "Improve audio stereo width", count: 5, offline: true })
    });
    assert.equal(spawnRes.status, 200);
    const spawned = await spawnRes.json();
    assert.equal(spawned.spawned.length, 5);

    // Locking revokes session immediately
    await fetch(`${base}/api/owner/lock`, {
      method: "POST",
      headers: { "x-uranium-owner-session": unlocked.sessionToken }
    });
    const afterLock = await fetch(`${base}/api/limitless/spawn`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-uranium-owner-session": unlocked.sessionToken
      },
      body: JSON.stringify({ goal: "Should fail", count: 2, offline: true })
    });
    assert.equal(afterLock.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  }
});
