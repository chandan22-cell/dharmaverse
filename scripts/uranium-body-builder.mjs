import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertPublicSafe, getFleetStats, syncRegistry } from "./agent-factory.mjs";
import { applySurgicalEdits, extractBrainJson, fetchWithRetry, readJsonArray, readSensorySnapshot, writeJson } from "./cloud-brain-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(__dirname, "..");

function setGithubOutput(entries) {
  const outPath = process.env.GITHUB_OUTPUT;
  if (!outPath) return;
  const lines = Object.entries(entries).map(([k, v]) => `${k}=${String(v).replace(/[\r\n]+/g, " ")}`);
  fs.appendFileSync(outPath, lines.join("\n") + "\n", "utf8");
}

export function validateBodyTargetFile(root, targetFile) {
  if (typeof targetFile !== "string") {
    return { ok: false, resolved: null, normalized: null, reason: "targetFile must be a string" };
  }
  const raw = targetFile.trim();
  if (!raw || raw.includes("\0")) {
    return { ok: false, resolved: null, normalized: null, reason: "empty or null byte" };
  }
  if (/^[a-zA-Z]:/.test(raw) || raw.startsWith("/") || raw.startsWith("\\")) {
    return { ok: false, resolved: null, normalized: null, reason: "must be relative under uranium-body/" };
  }
  const posix = raw.replace(/\\/g, "/").replace(/^\.\//, "");
  if (!posix.startsWith("uranium-body/") || posix.split("/").includes("..")) {
    return { ok: false, resolved: null, normalized: null, reason: "targetFile must stay strictly under uranium-body/" };
  }
  if (/(^|\/)\.env/i.test(posix) || posix.endsWith(".bak")) {
    return { ok: false, resolved: null, normalized: null, reason: "forbidden filename" };
  }

  const bodyRoot = path.resolve(root, "uranium-body");
  const resolved = path.resolve(root, posix);
  const rel = path.relative(bodyRoot, resolved);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
    return { ok: false, resolved: null, normalized: null, reason: "targetFile escapes uranium-body/" };
  }
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    return { ok: false, resolved: null, normalized: null, reason: `targetFile missing: ${posix}` };
  }
  const normalized = path.relative(root, resolved).replace(/\\/g, "/");
  return { ok: true, resolved, normalized, reason: null };
}

export function syncBodyManifestTelemetry(root = DEFAULT_ROOT) {
  const manifestPath = path.join(root, "uranium-body", "body-manifest.json");
  const queuePath = path.join(root, "uranium-body", "body-queue.json");
  const brainStatePath = path.join(root, "study", "brain-state.json");
  if (!fs.existsSync(manifestPath)) return null;

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const queue = readJsonArray(queuePath);
  const brainState = fs.existsSync(brainStatePath) ? JSON.parse(fs.readFileSync(brainStatePath, "utf8")) : {};
  const sensory = readSensorySnapshot(path.join(root, "study"));
  const agentsDir = path.join(root, "agents");
  const fleet = fs.existsSync(agentsDir) ? getFleetStats({ agentsDir }) : { baseCount: 0, dynamicCount: 0, totalAddressable: 0 };

  manifest.telemetry = {
    brainCycles: brainState.totalCycles || 0,
    baseAgents: fleet.baseCount,
    dynamicAgents: fleet.dynamicCount,
    totalAddressable: fleet.totalAddressable,
    eyesReady: Boolean(sensory.eyes),
    earsScore: sensory.ears?.overall ?? null,
    pendingBodyUpgrades: queue.filter((i) => i && i.status === "pending").length,
    syncedAt: new Date().toISOString()
  };
  writeJson(manifestPath, manifest);
  return manifest;
}

function appendEvolutionRow(root, row) {
  const logPath = path.join(root, "uranium-body", "EVOLUTION.md");
  if (!fs.existsSync(logPath)) {
    fs.writeFileSync(
      logPath,
      "# Uranium Body — Autonomous Evolution Log\n\n| Date (UTC) | Upgrade ID | Target File | Title | Branch | Status |\n| --- | --- | --- | --- | --- | --- |\n",
      "utf8"
    );
  }
  const safe = (s) => String(s || "").replace(/\|/g, "\\|").replace(/[\r\n]+/g, " ").trim();
  fs.appendFileSync(logPath, `| ${safe(row.date)} | \`${safe(row.id)}\` | \`${safe(row.targetFile)}\` | ${safe(row.title)} | \`${safe(row.branch)}\` | ${safe(row.status)} |\n`, "utf8");
}

function parsePatchPayload(rawText) {
  const { payload } = extractBrainJson(rawText);
  if (payload) return payload;
  try {
    const parsed = JSON.parse(String(rawText || "").trim());
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export async function runBodyEvolution({
  root = DEFAULT_ROOT,
  dryRun = false,
  syncOnly = false,
  apiKey = process.env.GEMINI_API_KEY || "",
  model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"
} = {}) {
  if (!dryRun) {
    if (fs.existsSync(path.join(root, "agents"))) {
      syncRegistry(path.join(root, "agents"));
    }
    syncBodyManifestTelemetry(root);
  }
  if (syncOnly) {
    return { ok: true, upgraded: false, mode: "sync-only" };
  }

  const queuePath = path.join(root, "uranium-body", "body-queue.json");
  const queue = readJsonArray(queuePath);
  const item = queue.find((q) => q && q.status === "pending");
  if (!item) {
    setGithubOutput({ upgraded: "false" });
    return { ok: true, dryRun, upgraded: false, queueExhausted: true, reason: "No pending body upgrades" };
  }

  const targetCheck = validateBodyTargetFile(root, item.targetFile);
  const pubCheck = assertPublicSafe(`${item.title} ${item.description}`, item.id);
  const branch = `brain/body-${String(item.id).replace(/[^a-zA-Z0-9_-]/g, "")}`;

  if (dryRun) {
    setGithubOutput({ upgraded: "false", item_id: item.id });
    return {
      ok: true,
      dryRun: true,
      upgraded: false,
      item: { id: item.id, targetFile: item.targetFile, title: item.title, branch },
      pathGuard: targetCheck,
      publicSafe: pubCheck
    };
  }

  if (!targetCheck.ok || !pubCheck.ok) {
    item.attempts = (Number(item.attempts) || 0) + 1;
    item.status = "skipped";
    item.lastError = !targetCheck.ok ? targetCheck.reason : pubCheck.reason;
    writeJson(queuePath, queue);
    setGithubOutput({ upgraded: "false", item_id: item.id });
    return { ok: false, upgraded: false, reason: item.lastError };
  }

  if (!apiKey) {
    setGithubOutput({ upgraded: "false", item_id: item.id });
    return { ok: true, upgraded: false, reason: "GEMINI_API_KEY missing; manifest telemetry synced only." };
  }

  const original = fs.readFileSync(targetCheck.resolved, "utf8");
  const prompt = [
    "You are Uranium's Brain Body Builder autonomously upgrading Uranium's own public software body under uranium-body/.",
    "Hard rules:",
    "- Edit ONLY the provided single file using minimal, exact search/replace edits.",
    "- Zero external CDN URLs, zero npm package additions, zero secrets/.env reads, zero trading bot references.",
    "- Keep code runnable offline on Node.js 22 and Android/low-VRAM browsers (DPR <= 1.5, clamped dt <= 0.05).",
    "",
    `Upgrade ID: ${item.id}`,
    `Target File: ${targetCheck.normalized}`,
    `Title: ${item.title}`,
    `Description: ${item.description}`,
    `Acceptance Check: ${item.acceptanceCheck}`,
    "",
    "Current file contents:",
    "```",
    original,
    "```",
    "",
    "Respond ONLY with valid JSON: { \"summary\": string, \"edits\": [{ \"search\": string, \"replace\": string }] }."
  ].join("\n");

  const schema = {
    type: "OBJECT",
    required: ["summary", "edits"],
    properties: {
      summary: { type: "STRING" },
      edits: {
        type: "ARRAY",
        items: {
          type: "OBJECT",
          required: ["search", "replace"],
          properties: { search: { type: "STRING" }, replace: { type: "STRING" } }
        }
      }
    }
  };

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetchWithRetry(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 4096, responseMimeType: "application/json", responseSchema: schema }
      })
    });
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
    const payload = parsePatchPayload(raw);
    if (!payload || !Array.isArray(payload.edits)) throw new Error("Invalid edits payload");

    const applied = applySurgicalEdits(original, payload.edits);
    if (!applied.ok) throw new Error(applied.reason);
    const leaked = assertPublicSafe(applied.content, targetCheck.normalized);
    if (!leaked.ok) throw new Error(leaked.reason);

    fs.writeFileSync(targetCheck.resolved, applied.content, "utf8");
    if (/\.(m?js)$/.test(targetCheck.normalized)) {
      execSync(`node --check "${targetCheck.resolved}"`, { cwd: root, stdio: "pipe", timeout: 30000 });
    }
    execSync("node --test scripts/uranium-body-builder.test.mjs", { cwd: root, stdio: "pipe", timeout: 60000 });

    const now = new Date();
    item.status = "pr_opened";
    item.branch = branch;
    item.summary = String(payload.summary || item.title).trim();
    item.updatedAt = now.toISOString();
    writeJson(queuePath, queue);
    appendEvolutionRow(root, {
      date: now.toISOString().replace("T", " ").slice(0, 16) + " UTC",
      id: item.id,
      targetFile: targetCheck.normalized,
      title: item.title,
      branch,
      status: "pr_opened"
    });
    syncBodyManifestTelemetry(root);
    setGithubOutput({ upgraded: "true", item_id: item.id, target_file: targetCheck.normalized, title: item.title, branch });
    return { ok: true, upgraded: true, branch, targetFile: targetCheck.normalized, item };
  } catch (err) {
    fs.writeFileSync(targetCheck.resolved, original, "utf8");
    const reason = err instanceof Error ? err.message : String(err);
    item.attempts = (Number(item.attempts) || 0) + 1;
    item.status = item.attempts >= 2 ? "skipped" : "failed_requeued";
    item.lastError = reason.slice(0, 260);
    writeJson(queuePath, queue);
    setGithubOutput({ upgraded: "false", item_id: item.id });
    return { ok: false, upgraded: false, reason };
  }
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const dryRun = process.argv.includes("--dry-run");
  const syncOnly = process.argv.includes("--sync-only");
  const result = await runBodyEvolution({ root: DEFAULT_ROOT, dryRun, syncOnly });
  console.log(JSON.stringify(result, null, 2));
}
