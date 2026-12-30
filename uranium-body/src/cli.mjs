import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { planMissingAgentsFromBrain, routeTaskToAgent, searchAgents } from "../../scripts/agent-factory.mjs";
import { abortMission, listMissions, runLimitlessMission } from "../../scripts/limitless-runner.mjs";
import { decideWithAuthority, getAuthorityStatus } from "../../scripts/authority-router.mjs";
import { runCoreTrainingCycle } from "../../scripts/sovereign-core-trainer.mjs";
import { getOwnerAuthStatus, saveLocalOwnerConfig } from "../../scripts/owner-auth.mjs";
import { getFreeAiStatus } from "./free-ai-catalog.mjs";
import { buildBodySnapshot, createUraniumBodyServer, REPO_ROOT } from "./server.mjs";

const __filename = fileURLToPath(import.meta.url);
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

async function readSecret(promptText) {
  if (!process.stdin.isTTY) {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    return Buffer.concat(chunks).toString("utf8").trim();
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await new Promise((resolve) => rl.question(promptText, (a) => resolve(String(a || "").trim())));
  } finally {
    rl.close();
  }
}

if (isMain) {
  const [, , cmd = "status", ...args] = process.argv;
  const agentsDir = path.join(REPO_ROOT, "agents");

  if (cmd === "status") {
    console.log(JSON.stringify(buildBodySnapshot(REPO_ROOT), null, 2));
  } else if (cmd === "owner-status") {
    console.log(JSON.stringify(getOwnerAuthStatus({ root: REPO_ROOT }), null, 2));
  } else if (cmd === "owner-init") {
    const allowWeak = args.includes("--allow-weak");
    const code = String(process.env.URANIUM_NEW_OWNER_CODE || "").trim() || await readSecret("Choose your private Uranium owner code (8+ chars recommended): ");
    const saved = saveLocalOwnerConfig({ code, root: REPO_ROOT, allowWeak });
    console.log(JSON.stringify(saved, null, 2));
    if (!saved.ok) process.exit(1);
  } else if (cmd === "limitless") {
    const offline = args.includes("--offline");
    const dryRun = args.includes("--dry-run");
    const goal = args.filter((a) => !a.startsWith("--")).join(" ").trim();
    const candidateCode = String(process.env.URANIUM_OWNER_CODE_ATTEMPT || "").trim() || await readSecret("Enter owner authorization code to unlock Limitless Mode: ");
    const res = await runLimitlessMission({
      goal,
      waves: "unlimited",
      agentsPerWave: 3,
      dryRun,
      offline,
      candidateCode,
      root: REPO_ROOT,
      sourceKey: "cli"
    });
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exit(1);
  } else if (cmd === "missions") {
    console.log(JSON.stringify(listMissions(REPO_ROOT), null, 2));
  } else if (cmd === "abort") {
    const missionId = args[0] || "";
    const candidateCode = String(process.env.URANIUM_OWNER_CODE_ATTEMPT || "").trim() || await readSecret("Enter owner authorization code to abort mission: ");
    const res = abortMission({ missionId, candidateCode, root: REPO_ROOT, sourceKey: "cli" });
    console.log(JSON.stringify(res, null, 2));
    if (!res.ok) process.exit(1);
  } else if (cmd === "core-status") {
    console.log(JSON.stringify(getAuthorityStatus(REPO_ROOT), null, 2));
  } else if (cmd === "core-deliberate") {
    console.log(JSON.stringify(decideWithAuthority({ task: args.join(" "), root: REPO_ROOT }), null, 2));
  } else if (cmd === "core-train") {
    const offline = args.includes("--offline");
    console.log(JSON.stringify(await runCoreTrainingCycle({ root: REPO_ROOT, offline }), null, 2));
  } else if (cmd === "agents") {
    console.log(JSON.stringify(searchAgents(args.join(" "), { agentsDir }), null, 2));
  } else if (cmd === "route") {
    console.log(JSON.stringify(routeTaskToAgent(args.join(" "), { agentsDir }), null, 2));
  } else if (cmd === "providers") {
    console.log(JSON.stringify(getFreeAiStatus(), null, 2));
  } else if (cmd === "spawn-preview") {
    const count = Math.max(1, Number(args[0]) || 3);
    const goal = args.slice(1).join(" ");
    console.log(JSON.stringify(planMissingAgentsFromBrain(REPO_ROOT, count, goal), null, 2));
  } else if (cmd === "body-plan") {
    const count = Math.max(1, Number(args[0]) || 3);
    const goal = args.slice(1).join(" ");
    console.log(JSON.stringify(planMissingAgentsFromBrain(REPO_ROOT, count, goal), null, 2));
  } else if (cmd === "serve") {
    const host = process.env.URANIUM_HOST || "127.0.0.1";
    const port = Number(process.env.URANIUM_PORT || args[0] || 4040);
    const server = createUraniumBodyServer({ root: REPO_ROOT });
    server.listen(port, host, () => {
      console.log(`Uranium Body Command Deck online at http://${host}:${port} (Owner Gate active)`);
    });
  } else {
    console.error(`Unknown command: ${cmd}. Use status | owner-status | owner-init | limitless | missions | abort | core-status | core-deliberate | core-train | agents | route | providers | spawn-preview | body-plan | serve`);
    process.exit(1);
  }
}
