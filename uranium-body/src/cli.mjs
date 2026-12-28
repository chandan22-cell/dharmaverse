import path from "node:path";
import { fileURLToPath } from "node:url";
import { planMissingAgentsFromBrain, routeTaskToAgent, searchAgents } from "../../scripts/agent-factory.mjs";
import { getFreeAiStatus } from "./free-ai-catalog.mjs";
import { buildBodySnapshot, createUraniumBodyServer, REPO_ROOT } from "./server.mjs";

const __filename = fileURLToPath(import.meta.url);
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  const [, , cmd = "status", ...args] = process.argv;
  const agentsDir = path.join(REPO_ROOT, "agents");

  if (cmd === "status") {
    console.log(JSON.stringify(buildBodySnapshot(REPO_ROOT), null, 2));
  } else if (cmd === "agents") {
    console.log(JSON.stringify(searchAgents(args.join(" "), { agentsDir }), null, 2));
  } else if (cmd === "route") {
    console.log(JSON.stringify(routeTaskToAgent(args.join(" "), { agentsDir }), null, 2));
  } else if (cmd === "providers") {
    console.log(JSON.stringify(getFreeAiStatus(), null, 2));
  } else if (cmd === "body-plan") {
    const count = Math.max(1, Number(args[0]) || 3);
    const goal = args.slice(1).join(" ");
    console.log(JSON.stringify(planMissingAgentsFromBrain(REPO_ROOT, count, goal), null, 2));
  } else if (cmd === "serve") {
    const host = process.env.URANIUM_HOST || "127.0.0.1";
    const port = Number(process.env.URANIUM_PORT || args[0] || 4040);
    const server = createUraniumBodyServer({ root: REPO_ROOT });
    server.listen(port, host, () => {
      console.log(`Uranium Body Command Deck online at http://${host}:${port}`);
    });
  } else {
    console.error(`Unknown command: ${cmd}. Use status | agents | route | providers | body-plan | serve`);
    process.exit(1);
  }
}
