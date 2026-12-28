import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getFleetStats,
  listDivisions,
  loadProfiles,
  planMissingAgentsFromBrain,
  routeTaskToAgent,
  searchAgents
} from "../../scripts/agent-factory.mjs";
import { getFreeAiStatus } from "./free-ai-catalog.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const BODY_DIR = path.resolve(__dirname, "..");
export const REPO_ROOT = path.resolve(BODY_DIR, "..");
export const PUBLIC_DIR = path.join(BODY_DIR, "public");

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

function isAuthorized(req, token) {
  if (!token) return true;
  const authHeader = String(req.headers.authorization || "");
  if (authHeader === `Bearer ${token}`) return true;
  const xToken = String(req.headers["x-uranium-token"] || "");
  return xToken === token;
}

export function buildBodySnapshot(root = REPO_ROOT) {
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
  const providers = getFreeAiStatus();

  return {
    ok: true,
    name: manifest.name || "Uranium Body",
    version: manifest.version || "1.0.0",
    ownerBrain: manifest.ownerBrain || "Uranium's Brain",
    privacyBoundary: manifest.privacyBoundary || "public-safe-no-trading-secrets",
    organs: manifest.organs || [],
    gamesConnected: manifest.gamesConnected || [],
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

export function createUraniumBodyServer({ root = REPO_ROOT, apiToken = process.env.URANIUM_API_TOKEN || "" } = {}) {
  const publicDir = path.join(root, "uranium-body", "public");

  return http.createServer((req, res) => {
    const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
    const pathname = decodeURIComponent(reqUrl.pathname);

    if (pathname === "/api/health") {
      return sendJson(res, 200, { ok: true, service: "uranium-body", brain: "Uranium's Brain", timestamp: new Date().toISOString() });
    }

    if (pathname.startsWith("/api/")) {
      if (!isAuthorized(req, apiToken)) {
        return sendJson(res, 401, { ok: false, error: "Unauthorized — provide URANIUM_API_TOKEN" });
      }
      if (pathname === "/api/body/status" || pathname === "/api/brain/status") {
        return sendJson(res, 200, buildBodySnapshot(root));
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
        return sendJson(res, 200, { ok: true, unlimited: true, plannedCount: proposals.length, proposals });
      }
      if (pathname === "/api/providers") {
        return sendJson(res, 200, { ok: true, providers: getFreeAiStatus() });
      }
      if (pathname === "/api/games/status") {
        const snap = buildBodySnapshot(root);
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
    console.log(`Uranium Body Command Deck running at http://${host}:${port} (Uranium's Brain connected)`);
  });
}
