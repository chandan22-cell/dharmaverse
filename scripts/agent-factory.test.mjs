import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  autoSpawnAgents,
  composeAgent,
  getAgent,
  getFleetStats,
  registerAgentSpec,
  registerProfile,
  routeTaskToAgent,
  syncRegistry,
  validateAgentSpec
} from "./agent-factory.mjs";

function makeTempBrainRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "uranium-brain-factory-"));
  fs.mkdirSync(path.join(root, "agents"), { recursive: true });
  fs.mkdirSync(path.join(root, "study"), { recursive: true });
  fs.mkdirSync(path.join(root, "uranium-body"), { recursive: true });
  fs.writeFileSync(path.join(root, "agents", "divisions.json"), JSON.stringify({ divisions: [] }, null, 2));
  fs.writeFileSync(
    path.join(root, "agents", "profiles.json"),
    JSON.stringify({
      version: 1,
      profiles: [
        {
          id: "audit",
          name: "Deep Audit",
          yugaLock: null,
          summary: "Read-only audit.",
          promptAddendum: "Operate in strict read-only audit mode with evidence.",
          extraGuardrails: ["Do not modify files."],
          extraChecks: ["Cite exact evidence."]
        },
        {
          id: "treta-canon",
          name: "Treta Canon Lock",
          yugaLock: "treta",
          summary: "Ramayana only.",
          promptAddendum: "Enforce strict Treta Yuga (Ramayana) lore purity.",
          extraGuardrails: ["No Dvapara crossover."],
          extraChecks: ["Pure Treta Yuga."]
        },
        {
          id: "dvapara-canon",
          name: "Dvapara Canon Lock",
          yugaLock: "dvapara",
          summary: "Mahabharata only.",
          promptAddendum: "Enforce strict Dvapara Yuga (Mahabharata) lore purity.",
          extraGuardrails: ["No Treta crossover."],
          extraChecks: ["Pure Dvapara Yuga."]
        }
      ]
    }, null, 2)
  );
  return root;
}

test("agent-factory spawns arbitrary numbers of dynamic agents with no hard cap and creates new divisions", async () => {
  const root = makeTempBrainRoot();
  try {
    const res = await autoSpawnAgents({
      root,
      count: 15,
      goal: "Build autonomous WebGL shader and audio optimization swarm",
      offlineTemplate: true
    });
    assert.equal(res.ok, true);
    assert.equal(res.spawned.length, 15);

    const stats = getFleetStats({ agentsDir: path.join(root, "agents") });
    assert.equal(stats.unlimited, true);
    assert.equal(stats.baseCount, 15);
    assert.equal(stats.dynamicCount, 15);
    assert.equal(stats.profileCount, 3);
    assert.equal(stats.totalAddressable, 60);

    // Spawn 10 more for a totally new division/goal
    const res2 = await autoSpawnAgents({
      root,
      count: 10,
      goal: "Upgrade uranium body 3d neural reactor shell",
      offlineTemplate: true
    });
    assert.equal(res2.spawned.length, 10);

    const stats2 = getFleetStats({ agentsDir: path.join(root, "agents") });
    assert.equal(stats2.baseCount, 25);
    assert.equal(stats2.dynamicCount, 25);
    assert.ok(fs.existsSync(path.join(root, "agents", "registry.json")));
    assert.ok(fs.existsSync(path.join(root, "agents", "INDEX.md")));
    assert.match(fs.readFileSync(path.join(root, "agents", "INDEX.md"), "utf8"), /UNLIMITED/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("agent-factory blocks private trading leaks and unguarded Yuga mixing", () => {
  const badTrading = {
    id: "leaked-trader",
    name: "Leaked Trader",
    division: "Test",
    mission: "Connect BrightFunded MT5 prop-firm login credentials",
    systemPrompt: "A".repeat(100),
    inputSchema: { required: ["a"] },
    outputSchema: { format: "json" },
    guardrails: ["Rule 1", "Rule 2"],
    evalRubric: ["Check 1", "Check 2"],
    smokeTest: { sampleInput: "hi", expectedChecks: ["ok"] }
  };
  assert.equal(validateAgentSpec(badTrading).ok, false);

  const badYuga = {
    ...badTrading,
    id: "mixed-lore",
    mission: "Blend Rama and Arjuna into one battle inside Kurukshetra."
  };
  assert.equal(validateAgentSpec(badYuga).ok, false);
});

test("agent-factory supports dynamic profiles, composition, and Yuga-safe routing", () => {
  const root = makeTempBrainRoot();
  const agentsDir = path.join(root, "agents");
  try {
    const tretaSpec = {
      id: "treta-architect",
      name: "Treta Yuga Architect",
      division: "Mythic Lore",
      divisionId: "07-mythic-lore",
      mission: "Build Ramayana Lanka sandstone citadel silhouettes.",
      systemPrompt: "You design strictly Treta Yuga (Ramayana) temple landmarks using low-VRAM procedural geometry.",
      inputSchema: { required: ["landmark"] },
      outputSchema: { format: "json" },
      guardrails: ["Strictly separate Treta Yuga and Dvapara Yuga lore.", "Zero external CDN dependencies."],
      evalRubric: ["Pure Treta Yuga lore", "Under 32 MB VRAM"],
      smokeTest: { sampleInput: "Design Kishkindha arch", expectedChecks: ["Low VRAM", "Pure Treta"] }
    };
    const reg = registerAgentSpec(agentsDir, tretaSpec);
    assert.equal(reg.ok, true);

    const prof = registerProfile(agentsDir, {
      id: "ultra-concise",
      name: "Ultra Concise Mode",
      promptAddendum: "Respond strictly in terse bullet points under 120 words.",
      extraGuardrails: ["No fluff."],
      extraChecks: ["Under 120 words."]
    });
    assert.equal(prof.ok, true);
    assert.equal(prof.totalProfiles, 4);

    const composed = getAgent("treta-architect@ultra-concise", { agentsDir });
    assert.ok(composed);
    assert.equal(composed.profileId, "ultra-concise");

    const tretaAgent = getAgent("treta-architect", { agentsDir });
    const crossCheck = composeAgent(tretaAgent, { id: "dvapara-canon", name: "Dvapara", yugaLock: "dvapara", promptAddendum: "Dvapara only." });
    assert.equal(crossCheck.ok, false);

    const routed = routeTaskToAgent("Audit Ramayana Lanka citadel", { agentsDir });
    assert.equal(routed.ok, true);
    assert.equal(routed.profileId, "treta-canon");

    const mixedRoute = routeTaskToAgent("Mix Rama and Arjuna", { agentsDir });
    assert.equal(mixedRoute.ok, false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("real repo agents/ registry syncs cleanly with zero errors and >= 80 base agents", () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const repoAgents = path.resolve(__dirname, "..", "agents");
  const { registry } = syncRegistry(repoAgents);
  assert.ok(registry.stats.baseAgents >= 80, `Expected >= 80 base agents, found ${registry.stats.baseAgents}`);
  assert.ok(registry.stats.profiles >= 19, `Expected >= 19 profiles, found ${registry.stats.profiles}`);
  assert.equal(registry.capacity, "unlimited");
});
