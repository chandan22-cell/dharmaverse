import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  addCuriosityItem,
  addImplementationTicket,
  applySurgicalEdits,
  buildBrainBatchPlan,
  checkYugaSeparation,
  clampScore,
  collectRecentHeadings,
  extractBrainJson,
  ingestSensoryFindings,
  listPublicModels,
  normalizeScores,
  pickNextCuriosity,
  readRelevantKnowledgeDigest,
  readSensoryDigest,
  sanitizeCritiqueJson,
  updateSensorySnapshot,
  VALID_TRACKS,
  validateTargetFile
} from "./cloud-brain-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const implementScript = path.join(__dirname, "cloud-brain-implement.mjs");

function makeTempProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dharmaverse-brain-test-"));
  fs.mkdirSync(path.join(dir, "src", "game"), { recursive: true });
  fs.mkdirSync(path.join(dir, "study"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src", "game", "sample.ts"), "export const budget = 512;\n", "utf8");
  fs.writeFileSync(path.join(dir, "src", "game", "sample.ts.bak"), "old\n", "utf8");
  fs.writeFileSync(path.join(dir, "package.json"), "{}\n", "utf8");
  return dir;
}

test("curiosity queue deduplicates across case/punctuation and respects cap", () => {
  let queue = [];
  let r1 = addCuriosityItem(queue, {
    track: "threejs_low_vram",
    topic: "InstancedMesh batching for temple courtyards!",
    priority: 60,
    depth: 1
  }, 3);
  assert.equal(r1.added, true);
  queue = r1.queue;

  // Same topic with different casing & punctuation must be rejected
  const dup = addCuriosityItem(queue, {
    track: "threejs_low_vram",
    topic: "  instancedmesh batching for temple courtyards  ",
    priority: 90,
    depth: 2
  }, 3);
  assert.equal(dup.added, false);
  assert.equal(dup.reason, "duplicate topic");

  // Add more items and verify highest-priority selection + cap
  queue[0].status = "done";
  queue = addCuriosityItem(queue, { track: "game_design", topic: "Boss telegraph silhouette contrast", priority: 70 }, 3).queue;
  queue = addCuriosityItem(queue, { track: "canvas2d_combat", topic: "Hitstop micro-shake decay curves", priority: 85 }, 3).queue;
  queue = addCuriosityItem(queue, { track: "game_design", topic: "Low-VRAM fog depth layering", priority: 50 }, 3).queue;

  assert.equal(queue.length, 3);
  const picked = pickNextCuriosity(queue);
  assert.equal(picked?.topic, "Hitstop micro-shake decay curves");
});

test("implementation queue deduplicates and enforces path + Yuga guards", () => {
  const tmp = makeTempProject();
  try {
    let queue = [];
    const ok = addImplementationTicket(queue, tmp, {
      targetFile: "src/game/sample.ts",
      title: "Expose VRAM budget constant",
      description: "Add typed export comment",
      acceptanceCheck: "npx tsc --noEmit && npm run build"
    });
    assert.equal(ok.added, true);
    queue = ok.queue;

    const dup = addImplementationTicket(queue, tmp, {
      targetFile: "src/game/sample.ts",
      title: "expose vram budget constant!",
      acceptanceCheck: "npx tsc --noEmit && npm run build"
    });
    assert.equal(dup.added, false);

    const traversal = addImplementationTicket(queue, tmp, {
      targetFile: "src/../package.json",
      title: "Touch package json",
      acceptanceCheck: "build"
    });
    assert.equal(traversal.added, false);

    const mixedYuga = addImplementationTicket(queue, tmp, {
      targetFile: "src/game/sample.ts",
      title: "Team up Hanuman and Arjuna in Kurukshetra",
      acceptanceCheck: "build"
    });
    assert.equal(mixedYuga.added, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("Yuga separation guard keeps Treta and Dvapara strictly separated without false positives", () => {
  assert.equal(checkYugaSeparation("Treta Yuga (Ramayana) ONLY: Kishkindha forest fog and Shri Rama bow").ok, true);
  assert.equal(checkYugaSeparation("Treta Yuga (Ramayana) ONLY: Kishkindha forest fog and Shri Rama bow").yuga, "treta");

  assert.equal(checkYugaSeparation("Dvapara Yuga (Mahabharata) ONLY: Kurukshetra dawn chariot lighting and Arjuna").ok, true);
  assert.equal(checkYugaSeparation("Dvapara Yuga (Mahabharata) ONLY: Kurukshetra dawn chariot lighting and Arjuna").yuga, "dvapara");

  // Technical words containing substrings like "ram", "vali", "rama" must remain neutral
  const neutral = checkYugaSeparation("Keep 0.5 GB RAM valid across dramatic panorama frame updates");
  assert.equal(neutral.ok, true);
  assert.equal(neutral.yuga, "neutral");

  const mixed = checkYugaSeparation("Indrajit illusion duel against Bhishma at Kurukshetra");
  assert.equal(mixed.ok, false);
  assert.equal(mixed.yuga, "mixed");
});

test("validateTargetFile blocks traversal, workflows, secrets, .bak, absolute, and missing paths", () => {
  const tmp = makeTempProject();
  try {
    assert.equal(validateTargetFile(tmp, "src/game/sample.ts").ok, true);
    assert.equal(validateTargetFile(tmp, "src\\game\\sample.ts").ok, true);
    assert.equal(validateTargetFile(tmp, "../package.json").ok, false);
    assert.equal(validateTargetFile(tmp, "src/../package.json").ok, false);
    assert.equal(validateTargetFile(tmp, ".github/workflows/ci.yml").ok, false);
    assert.equal(validateTargetFile(tmp, ".env").ok, false);
    assert.equal(validateTargetFile(tmp, "src/.env.local").ok, false);
    assert.equal(validateTargetFile(tmp, "src/game/sample.ts.bak").ok, false);
    assert.equal(validateTargetFile(tmp, "src/game/does-not-exist.ts").ok, false);
    assert.equal(validateTargetFile(tmp, path.join(tmp, "src", "game", "sample.ts")).ok, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // Sanity check against real repo src file
  assert.equal(validateTargetFile(repoRoot, "src/game/lowVramShader.ts").ok, true);
});

test("extractBrainJson strips fenced JSON and handles malformed input gracefully", () => {
  const raw = "1. **Core Insight**\nKeep draw calls low.\n\n```brain-json\n{\"followUps\":[],\"ticket\":null}\n```";
  const parsed = extractBrainJson(raw);
  assert.equal(parsed.markdown.includes("brain-json"), false);
  assert.deepEqual(parsed.payload, { followUps: [], ticket: null });

  const broken = "1. **Core Insight**\nKeep it simple.\n\n```brain-json\n{not json}\n```";
  const bad = extractBrainJson(broken);
  assert.equal(bad.payload, null);
  assert.equal(bad.markdown.includes("Keep it simple."), true);
});

test("applySurgicalEdits applies unique edits and blocks Yuga mixing", () => {
  const src = "export const mode = 'treta';\nexport const label = 'Rama';\n";
  const ok = applySurgicalEdits(src, [
    { search: "export const label = 'Rama';", replace: "export const label = 'Shri Rama';" }
  ]);
  assert.equal(ok.ok, true);
  assert.equal(ok.appliedCount, 1);
  assert.equal(ok.content.includes("Shri Rama"), true);

  const mixed = applySurgicalEdits(src, [
    { search: "export const label = 'Rama';", replace: "export const label = 'Rama & Krishna';" }
  ]);
  assert.equal(mixed.ok, false);
  assert.equal(mixed.reason.includes("Yuga separation"), true);
});

test("cloud-brain-implement.mjs --dry-run prints plan without modifying src/ or study/", () => {
  const tmp = makeTempProject();
  try {
    const srcPath = path.join(tmp, "src", "game", "sample.ts");
    const queuePath = path.join(tmp, "study", "implementation-queue.json");
    const implementedPath = path.join(tmp, "study", "IMPLEMENTED.md");

    const initialQueue = JSON.stringify([
      {
        id: "tkt-dryrun01",
        track: "threejs_low_vram",
        targetFile: "src/game/sample.ts",
        title: "Document 512 MB VRAM budget",
        description: "Add concise inline note",
        acceptanceCheck: "npx tsc --noEmit && npm run build",
        status: "pending",
        attempts: 0
      }
    ], null, 2) + "\n";

    fs.writeFileSync(queuePath, initialQueue, "utf8");
    const beforeSrc = fs.readFileSync(srcPath, "utf8");

    const env = { ...process.env };
    delete env.GEMINI_API_KEY;

    const stdout = execFileSync(process.execPath, [implementScript, "--dry-run"], {
      cwd: tmp,
      env,
      encoding: "utf8"
    });

    assert.match(stdout, /DRY RUN/);
    assert.match(stdout, /tkt-dryrun01/);
    assert.match(stdout, /Path Guard:\s+OK/);
    assert.match(stdout, /Yuga Guard:\s+OK/);
    assert.match(stdout, /No files modified\./);
    assert.equal(fs.readFileSync(srcPath, "utf8"), beforeSrc);
    assert.equal(fs.readFileSync(queuePath, "utf8"), initialQueue);
    assert.equal(fs.existsSync(implementedPath), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("cross-disciplinary tracks are registered, pass Yuga separation, and deduplicate cleanly", () => {
  const newTracks = [
    "cinema_direction",
    "series_pacing",
    "novels_worldbuilding",
    "theory_and_psychology"
  ];
  const topics = JSON.parse(fs.readFileSync(path.join(repoRoot, "study", "brain-topics.json"), "utf8"));

  let queue = [];
  for (const track of newTracks) {
    assert.equal(VALID_TRACKS.has(track), true, `Expected ${track} in VALID_TRACKS`);
    const list = topics[track];
    assert.ok(Array.isArray(list) && list.length >= 6 && list.length <= 8, `${track} should have 6-8 seed topics`);
    for (const topic of list) {
      const check = checkYugaSeparation(topic);
      assert.equal(check.ok, true, `Topic failed Yuga separation in ${track}: ${topic} (${check.reason})`);
      const res = addCuriosityItem(queue, { track, topic, priority: 60 }, 60);
      assert.equal(res.added, true, `Expected unique seed topic to be added: ${topic}`);
      queue = res.queue;
      const dup = addCuriosityItem(queue, { track, topic: topic.toUpperCase(), priority: 90 }, 60);
      assert.equal(dup.added, false, `Expected duplicate topic to be rejected: ${topic}`);
      assert.equal(dup.reason, "duplicate topic");
    }
  }
  assert.equal(queue.every((item) => newTracks.includes(item.track)), true);
});

test("Cloud Brain v2 helpers ground recent headings, digest, and distinct-track batches", () => {
  const tmp = makeTempProject();
  try {
    const logPath = path.join(tmp, "study", "sample.md");
    fs.writeFileSync(
      logPath,
      "# Track\n\n## 2026-12-24 — Topic A\nBody\n\n## 2026-12-25 — Topic B\nBody\n\n## 2026-12-26 — Topic C\nBody\n",
      "utf8"
    );
    const headings = collectRecentHeadings(logPath, 2);
    assert.deepEqual(headings, ["2026-12-26 — Topic C", "2026-12-25 — Topic B"]);

    fs.writeFileSync(
      path.join(tmp, "study", "INDEX.md"),
      "# Index\n\n| Track | Latest Topic | Updated | Log |\n| --- | --- | --- | --- |\n| Game Design | Boss telegraph | 2026-12-26 | [a](./a.md) |\n",
      "utf8"
    );
    const digest = readRelevantKnowledgeDigest(path.join(tmp, "study"), 400);
    assert.match(digest, /Game Design/);
    assert.match(digest, /Boss telegraph/);
    assert.equal(digest.includes("./a.md"), false);

    const tracks = [
      { id: "game_design" },
      { id: "threejs_low_vram" },
      { id: "canvas2d_combat" },
      { id: "mythic_lore" }
    ];
    const curiosity = [
      { id: "c1", track: "mythic_lore", topic: "Treta Yuga (Ramayana) ONLY: Kishkindha arch", priority: 90, status: "pending" },
      { id: "c2", track: "mythic_lore", topic: "Dvapara Yuga (Mahabharata) ONLY: Kurukshetra fog", priority: 85, status: "pending" },
      { id: "c3", track: "mythic_lore", topic: "Mix Rama and Krishna", priority: 99, status: "pending" },
      { id: "c4", track: "threejs_low_vram", topic: "Instanced banner sway", priority: 70, status: "pending" }
    ];
    const plan = buildBrainBatchPlan({ nextTrackIndex: 0 }, curiosity, tracks, 4);
    assert.equal(plan.length, 4);
    assert.equal(new Set(plan.map((p) => p.trackIdx)).size, 4);
    assert.equal(plan[0].curiosityId, "c1");
    assert.equal(plan[1].curiosityId, "c4");
    assert.equal(plan.some((p) => p.curiosityId === "c3"), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("sanitizeCritiqueJson and normalizeScores handle malformed LLM JSON and clamp ranges", () => {
  const repaired = sanitizeCritiqueJson("```json\n{\"scores\":{\"silhouette\":12,\"lightingContrast\":-,\"overall\":NaN,},\"toySignals\":[\"flat box\"],}\n```");
  assert.equal(repaired.ok, true);
  const scores = normalizeScores(repaired.data.scores, ["silhouette", "lightingContrast", "pbrDepth"]);
  assert.equal(scores.silhouette, 10);
  assert.equal(scores.lightingContrast, 0);
  assert.equal(scores.pbrDepth, 0);
  assert.equal(scores.overall, 10);
  assert.equal(clampScore(-3), 0);
  assert.equal(clampScore("7.46"), 7.5);
  assert.equal(sanitizeCritiqueJson("[1, 2, 3]").ok, false);
});

test("listPublicModels ignores README and returns only glb/gltf assets", () => {
  const tmp = makeTempProject();
  try {
    fs.mkdirSync(path.join(tmp, "public", "models"), { recursive: true });
    fs.writeFileSync(path.join(tmp, "public", "models", "README.md"), "# docs\n", "utf8");
    fs.writeFileSync(path.join(tmp, "public", "models", "lanka-keep.glb"), "glb", "utf8");
    fs.writeFileSync(path.join(tmp, "public", "models", "chariot.gltf"), "gltf", "utf8");
    assert.deepEqual(listPublicModels(tmp), ["public/models/chariot.gltf", "public/models/lanka-keep.glb"]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("ingestSensoryFindings validates src paths, blocks mixed Yuga, deduplicates, and feeds readSensoryDigest", () => {
  const tmp = makeTempProject();
  try {
    const first = ingestSensoryFindings(tmp, {
      source: "eyes",
      runtimeErrors: ["WebGL context lost during realm transition"],
      signals: [
        "HUD badge clips on narrow viewport width",
        "Camera motion feels stiff during jump pan"
      ],
      topFixes: [
        { targetFile: "src/game/uiManager.ts", title: "Hallucinated file", spec: "Should be blocked" },
        { targetFile: "src/game/sample.ts", title: "Fix shadow contrast bias", spec: "Adjust shadow bias for cleaner ground shadows" },
        { targetFile: "src/game/sample.ts", title: "Blend Rama and Arjuna", spec: "Mixed Yuga should be blocked" }
      ]
    });
    assert.equal(first.curiosityAdded, 3);
    assert.equal(first.ticketsAdded, 1);
    assert.equal(first.skippedFixes.length, 2);

    // Re-running with identical data must deduplicate cleanly
    const second = ingestSensoryFindings(tmp, {
      source: "eyes",
      runtimeErrors: ["WebGL context lost during realm transition"],
      signals: ["HUD badge clips on narrow viewport width"],
      topFixes: [{ targetFile: "src/game/sample.ts", title: "Fix shadow contrast bias", spec: "Adjust shadow bias for cleaner ground shadows" }]
    });
    assert.equal(second.curiosityAdded, 0);
    assert.equal(second.ticketsAdded, 0);

    // Verify readSensoryDigest surfaces Eyes delta, Ears DSP metrics, and external Uranium feed
    const studyDir = path.join(tmp, "study");
    fs.writeFileSync(
      path.join(studyDir, "visual-critique-log.json"),
      JSON.stringify([
        { date: "2026-12-26T00:00:00Z", scores: { overall: 4.0 }, toySignals: ["old flaw"] },
        { date: "2026-12-27T00:00:00Z", scores: { overall: 5.5 }, toySignals: ["flat lighting"], motionSignals: ["camera pop"] }
      ]),
      "utf8"
    );
    fs.writeFileSync(
      path.join(studyDir, "audio-critique-log.json"),
      JSON.stringify([
        {
          date: "2026-12-27T01:00:00Z",
          scores: { overall: 6.2 },
          metrics: { peakDb: -1.1, rmsDb: -15.4, crestFactorDb: 14.3, clippedSamples: 0, captureMode: "offline-audio-context" },
          harshSignals: ["brittle noise transient"]
        }
      ]),
      "utf8"
    );
    updateSensorySnapshot(studyDir, {
      eyes: { fpsEstimate: 38.4, videoRecorded: true, consoleErrorCount: 0 },
      externalSources: { uranium: { summary: "Screen capture active", updatedAt: "2026-12-27" } }
    });

    const digest = readSensoryDigest(studyDir, 1400);
    assert.match(digest, /overall 5\.5\/10 \(delta \+1\.5\)/);
    assert.match(digest, /video=yes/);
    assert.match(digest, /offline-audio-context/);
    assert.match(digest, /External\[uranium\]/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("ingestSensoryFindings caps pending visual tickets, prepends urgent fixes, and stays Yuga-safe", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "brain-sensory-cap-"));
  fs.mkdirSync(path.join(tmp, "src", "game"), { recursive: true });
  fs.mkdirSync(path.join(tmp, "study"), { recursive: true });
  fs.writeFileSync(path.join(tmp, "src", "game", "worldBuilder.ts"), "export const x = 1;\n", "utf8");
  fs.writeFileSync(
    path.join(tmp, "study", "implementation-queue.json"),
    JSON.stringify([
      { id: "old-1", track: "threejs_low_vram", targetFile: "src/game/worldBuilder.ts", title: "Old task", status: "pending" },
      { id: "vis-1", track: "visual_art_direction", targetFile: "src/game/worldBuilder.ts", title: "Existing visual 1", status: "pending" },
      { id: "vis-2", track: "visual_art_direction", targetFile: "src/game/worldBuilder.ts", title: "Existing visual 2", status: "pending" }
    ]),
    "utf8"
  );
  try {
    const res = ingestSensoryFindings(tmp, {
      source: "eyes",
      topFixes: [
        { targetFile: "src/game/worldBuilder.ts", title: "Fix shadow contrast", spec: "Adjust directional light fill" },
        { targetFile: "src/game/worldBuilder.ts", title: "Should hit cap", spec: "Blocked by cap of 3" }
      ],
      maxPendingPerSource: 3,
      prepend: true
    });
    assert.equal(res.ticketsAdded, 1);
    assert.equal(res.skippedFixes.length, 1);
    assert.match(res.skippedFixes[0].reason, /queue cap reached/);

    const queue = JSON.parse(fs.readFileSync(path.join(tmp, "study", "implementation-queue.json"), "utf8"));
    assert.equal(queue[0].title, "Fix shadow contrast");
    const yuga = checkYugaSeparation(`${queue[0].title}\n${queue[0].description}\n${queue[0].acceptanceCheck}`);
    assert.equal(yuga.ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

