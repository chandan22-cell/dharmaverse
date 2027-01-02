import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  autoSpawnAgents,
  getFleetStats,
  listDivisions,
  loadProfiles,
  planMissingAgentsFromBrain,
  routeTaskToAgent,
  searchAgents
} from "../../scripts/agent-factory.mjs";
import { abortMission, listMissions, runLimitlessMission } from "../../scripts/limitless-runner.mjs";
import { decideWithAuthority, getAuthorityStatus, getCoreMindSummary } from "../../scripts/authority-router.mjs";
import {
  createOwnerSession,
  getOwnerAuthStatus,
  revokeOwnerSession,
  verifyOwnerAccess
} from "../../scripts/owner-auth.mjs";
import { getFreeAiStatus } from "./free-ai-catalog.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const BODY_DIR = path.resolve(__dirname, "..");
export const REPO_ROOT = path.resolve(BODY_DIR, "..");
export const PUBLIC_DIR = path.join(BODY_DIR, "public");
const MAX_BODY_BYTES = 64 * 1024;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png"
};

function readJsonSafe(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (total === 0) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        resolve(parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function isAuthorized(req, token) {
  if (!token) return true;
  const authHeader = String(req.headers.authorization || "");
  if (authHeader === `Bearer ${token}`) return true;
  const xToken = String(req.headers["x-uranium-token"] || "");
  return xToken === token;
}

function getOwnerCredentials(req, body = {}) {
  const candidateCode = String(req.headers["x-uranium-owner-code"] || body.ownerCode || "");
  const sessionToken = String(req.headers["x-uranium-owner-session"] || body.ownerSession || "");
  const sourceKey = `http:${req.socket?.remoteAddress || "local"}`;
  return { candidateCode, sessionToken, sourceKey };
}

export function buildBodySnapshot(root = REPO_ROOT, { env = process.env } = {}) {
  const agentsDir = path.join(root, "agents");
  const bodyDir = path.join(root, "uranium-body");
  const studyDir = path.join(root, "study");
  const manifest = readJsonSafe(path.join(bodyDir, "body-manifest.json"), { name: "Uranium Body", organs: [], gamesConnected: [] });
  const bodyQueue = readJsonSafe(path.join(bodyDir, "body-queue.json"), []);
  const brainState = readJsonSafe(path.join(studyDir, "brain-state.json"), {});
  const sensory = readJsonSafe(path.join(studyDir, "sensory-snapshot.json"), {});
  const implQueue = readJsonSafe(path.join(studyDir, "implementation-queue.json"), []);
  const fleet = getFleetStats({ agentsDir });
  const divisions = listDivisions({ agentsDir }).divisions;
  const profiles = loadProfiles({ agentsDir }).profiles;
  const providers = getFreeAiStatus(env);
  const ownerAuth = getOwnerAuthStatus({ root, env });
  const missions = listMissions(root);
  const authority = getAuthorityStatus(root);
  const coreMinds = getCoreMindSummary(root);

  return {
    ok: true,
    name: manifest.name || "Uranium Body",
    version: manifest.version || "1.0.0",
    ownerBrain: manifest.ownerBrain || "Uranium's Brain",
    privacyBoundary: manifest.privacyBoundary || "public-safe-no-trading-secrets",
    ownerAuth,
    sovereignCore: {
      ...authority,
      minds: coreMinds
    },
    organs: manifest.organs || [],
    gamesConnected: manifest.gamesConnected || [],
    missions: {
      total: missions.length,
      recent: missions.slice(0, 8)
    },
    bodyQueue: {
      total: Array.isArray(bodyQueue) ? bodyQueue.length : 0,
      pending: Array.isArray(bodyQueue) ? bodyQueue.filter((i) => i.status === "pending").length : 0,
      items: Array.isArray(bodyQueue) ? bodyQueue.slice(0, 12) : []
    },
    brain: {
      totalCycles: brainState.totalCycles || 0,
      lastRun: brainState.lastRun || null,
      queueStats: brainState.queueStats || {},
      pendingTickets: Array.isArray(implQueue) ? implQueue.filter((t) => t.status === "pending").length : 0,
      eyes: sensory.eyes || null,
      ears: sensory.ears || null
    },
    fleet: {
      ...fleet,
      divisions: divisions.map((d) => ({ id: d.id, label: d.label, loadedCount: d.loadedCount, dynamic: d.dynamic })),
      profileIds: profiles.map((p) => p.id)
    },
    providers: {
      total: providers.length,
      configured: providers.filter((p) => p.configured).length,
      items: providers
    },
    timestamp: new Date().toISOString()
  };
}

export function createUraniumBodyServer({ root = REPO_ROOT, apiToken = process.env.URANIUM_API_TOKEN || "", env = process.env } = {}) {
  const publicDir = path.join(root, "uranium-body", "public");

  return http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
    const pathname = decodeURIComponent(reqUrl.pathname);
    const method = (req.method || "GET").toUpperCase();

    if (pathname === "/api/health") {
      return sendJson(res, 200, { ok: true, service: "uranium-body", brain: "Uranium's Brain", timestamp: new Date().toISOString() });
    }

    if (pathname.startsWith("/api/")) {
      if (!isAuthorized(req, apiToken)) {
        return sendJson(res, 401, { ok: false, error: "Unauthorized — provide URANIUM_API_TOKEN" });
      }
      if (pathname === "/api/owner/status" && method === "GET") {
        const creds = getOwnerCredentials(req);
        const sess = creds.sessionToken ? verifyOwnerAccess({ sessionToken: creds.sessionToken, root, env, sourceKey: creds.sourceKey }) : { ok: false };
        return sendJson(res, 200, {
          ok: true,
          ...getOwnerAuthStatus({ root, env }),
          unlocked: Boolean(sess.ok),
          expiresAt: sess.expiresAt || null
        });
      }
      if (pathname === "/api/owner/unlock" && method === "POST") {
        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : "Bad request" });
        }
        const creds = getOwnerCredentials(req, body);
        const check = verifyOwnerAccess({ candidateCode: creds.candidateCode, root, env, sourceKey: creds.sourceKey, requireGithubOwnerInActions: false });
        if (!check.ok) {
          return sendJson(res, check.status || 403, { ok: false, unlocked: false, error: check.error, retryAfterSec: check.retryAfterSec || 0 });
        }
        const session = createOwnerSession({ ownerGithubLogin: check.ownerGithubLogin });
        return sendJson(res, 200, {
          ok: true,
          unlocked: true,
          ownerGithubLogin: session.ownerGithubLogin,
          sessionToken: session.token,
          expiresAt: session.expiresAt,
          mode: "limitless-owner-authorized"
        });
      }
      if (pathname === "/api/owner/lock" && method === "POST") {
        const body = await readJsonBody(req).catch(() => ({}));
        const creds = getOwnerCredentials(req, body);
        revokeOwnerSession(creds.sessionToken);
        return sendJson(res, 200, { ok: true, unlocked: false });
      }

      if (pathname === "/api/core/status" && method === "GET") {
        return sendJson(res, 200, {
          ...getAuthorityStatus(root),
          minds: getCoreMindSummary(root)
        });
      }
      if (pathname === "/api/core/deliberate" && method === "POST") {
        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : "Bad request" });
        }
        const task = String(body.task || "").trim();
        if (!task) return sendJson(res, 400, { ok: false, error: "Task text is required." });
        const geminiSuggestion = body.geminiSuggestion ? { action: body.geminiSuggestion.action || null, text: String(body.geminiSuggestion.text || "") } : null;
        return sendJson(res, 200, decideWithAuthority({ task, geminiSuggestion, root }));
      }
      if (pathname === "/api/limitless/missions" && method === "GET") {
        return sendJson(res, 200, { ok: true, missions: listMissions(root) });
      }
      if (pathname === "/api/limitless/run" && method === "POST") {
        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : "Bad request" });
        }
        const creds = getOwnerCredentials(req, body);
        const result = await runLimitlessMission({
          goal: body.goal || "",
          missionId: body.missionId || "",
          resume: Boolean(body.resume),
          waves: body.waves ?? "unlimited",
          agentsPerWave: Number(body.agentsPerWave || 3),
          maxWallMinutes: Number(body.maxWallMinutes || 10),
          dryRun: Boolean(body.dryRun),
          offline: Boolean(body.offline),
          candidateCode: creds.candidateCode,
          sessionToken: creds.sessionToken,
          sourceKey: creds.sourceKey,
          root,
          env
        });
        return sendJson(res, result.ok ? 200 : (result.status || 403), result);
      }
      if (pathname === "/api/limitless/spawn" && method === "POST") {
        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : "Bad request" });
        }
        const creds = getOwnerCredentials(req, body);
        const auth = verifyOwnerAccess({ candidateCode: creds.candidateCode, sessionToken: creds.sessionToken, root, env, sourceKey: creds.sourceKey, requireGithubOwnerInActions: false });
        if (!auth.ok) {
          return sendJson(res, auth.status || 403, { ok: false, authorized: false, error: auth.error });
        }
        const count = Math.max(1, Math.floor(Number(body.count) || 2));
        const spawned = await autoSpawnAgents({
          root,
          count,
          goal: String(body.goal || ""),
          dryRun: Boolean(body.dryRun),
          offlineTemplate: Boolean(body.offline),
          apiKey: env.GEMINI_API_KEY || "",
          model: env.GEMINI_MODEL || "gemini-3.5-flash-lite",
          cooldownMs: body.offline ? 0 : 2500
        });
        return sendJson(res, 200, { ok: true, authorized: true, ...spawned });
      }
      if (pathname === "/api/limitless/abort" && method === "POST") {
        let body;
        try {
          body = await readJsonBody(req);
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : "Bad request" });
        }
        const creds = getOwnerCredentials(req, body);
        const result = abortMission({
          missionId: body.missionId || "",
          candidateCode: creds.candidateCode,
          sessionToken: creds.sessionToken,
          sourceKey: creds.sourceKey,
          root,
          env
        });
        return sendJson(res, result.ok ? 200 : (result.status || 403), result);
      }

      if (pathname === "/api/body/status" || pathname === "/api/brain/status") {
        return sendJson(res, 200, buildBodySnapshot(root, { env }));
      }
      if (pathname === "/api/body/evolution" && method === "GET") {
        const evolutionPath = path.join(root, "uranium-body", "EVOLUTION.md");
        const bodyQueuePath = path.join(root, "uranium-body", "body-queue.json");
        let content = "";
        try {
          if (fs.existsSync(evolutionPath)) {
            content = fs.readFileSync(evolutionPath, "utf8");
          }
        } catch {}
        const bodyQueue = readJsonSafe(bodyQueuePath, []);
        const pendingCount = Array.isArray(bodyQueue) ? bodyQueue.filter((i) => i && i.status === "pending").length : 0;
        const lines = content ? content.split(/\r?\n/) : [];
        const entries = lines
          .filter((ln) => ln.startsWith("|") && !ln.startsWith("| Date") && !ln.startsWith("| ---"))
          .map((ln) => ln.split("|").slice(1, -1).map((cell) => cell.trim().replace(/^`|`$/g, "")))
          .filter((cols) => cols.length >= 6)
          .map(([date, id, targetFile, title, branch, status]) => ({ date, id, targetFile, title, branch, status }));
        return sendJson(res, 200, {
          ok: true,
          evolutionFileExists: Boolean(content),
          pendingQueueCount: pendingCount,
          totalLines: lines.length,
          entries,
          summarySnippet: lines.slice(0, 30).join("\n"),
          timestamp: new Date().toISOString()
        });
      }
      if (pathname === "/api/agents") {
        const q = reqUrl.searchParams.get("q") || "";
        const division = reqUrl.searchParams.get("division") || "";
        const stats = getFleetStats({ agentsDir: path.join(root, "agents") });
        const found = searchAgents(q, { agentsDir: path.join(root, "agents"), division });
        return sendJson(res, 200, { ...found, stats });
      }
      if (pathname === "/api/agents/route") {
        const task = reqUrl.searchParams.get("task") || "";
        const routed = routeTaskToAgent(task, { agentsDir: path.join(root, "agents") });
        return sendJson(res, routed.ok ? 200 : 400, routed);
      }
      if (pathname === "/api/agents/spawn-plan") {
        const count = Math.max(1, Math.min(50, Number(reqUrl.searchParams.get("count") || 3)));
        const goal = reqUrl.searchParams.get("goal") || "";
        const proposals = planMissingAgentsFromBrain(root, count, goal);
        return sendJson(res, 200, { ok: true, unlimited: true, previewOnly: true, plannedCount: proposals.length, proposals });
      }
      if (pathname === "/api/providers") {
        return sendJson(res, 200, { ok: true, providers: getFreeAiStatus(env) });
      }
      if (pathname === "/api/games/status") {
        const snap = buildBodySnapshot(root, { env });
        return sendJson(res, 200, { ok: true, games: snap.gamesConnected, brain: snap.brain });
      }
      return sendJson(res, 404, { ok: false, error: "Unknown API route" });
    }

    // Strict static serving inside uranium-body/public/
    const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    if (rel.includes("\0") || rel.split("/").includes("..")) {
      return sendJson(res, 400, { ok: false, error: "Invalid path" });
    }
    const target = path.resolve(publicDir, rel);
    const relCheck = path.relative(publicDir, target);
    if (!relCheck || relCheck.startsWith("..") || path.isAbsolute(relCheck) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
      return sendJson(res, 404, { ok: false, error: "Not found" });
    }
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache"
    });
    fs.createReadStream(target).pipe(res);
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const host = process.env.URANIUM_HOST || "127.0.0.1";
  const port = Number(process.env.URANIUM_PORT || 4040);
  const server = createUraniumBodyServer();
  server.listen(port, host, () => {
    console.log(`Uranium Body Command Deck running at http://${host}:${port} (Owner Gate fail-closed; Limitless Mode ready)`);
  });
}
