import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const agentsDir = path.resolve(__dirname, "..", "agents");

const REQUIRED_FIELDS = [
  "id",
  "name",
  "division",
  "divisionId",
  "mission",
  "systemPrompt",
  "inputSchema",
  "outputSchema",
  "guardrails",
  "evalRubric",
  "smokeTest",
  "status"
];

const PRIVATE_LEAK_RE = /\b(brightfunded|fortraders|matchtrader|clash\s*24|mt5|metatrader|prop-firm\s*login|broker\s*password)\b/i;

const TRETA_RE = /\b(treta\s*yuga|treta|ramayan[a]?|ayodhya|lanka|ravan[a]?|hanuman|rama|sita|lakshman[a]?|pushpaka|ram\s*setu|ramsetu)\b/i;
const DVAPARA_RE = /\b(dvapara\s*yuga|dvapara|mahabharat[a]?|kurukshetra|pandav[a]?s?|kaurav[a]?s?|hastinapur[a]?|indraprastha|dwarka|dwaraka|mathura|krishna|arjun[a]?|bhima|chakravyuh[a]?|padmavyuh[a]?)\b/i;
const ACTIVE_MIX_RE = /\b(mix|blend|combine|merge|crossover|cross-over|unify|fuse)\b/i;
const NEGATION_RE = /\b(never|no|not|without|avoid|prevent|prohibit|forbid|reject|zero|strictly\s+separate|do\s+not|don't)\b/i;

function collectAgents() {
  const files = [];
  for (const entry of fs.readdirSync(agentsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(agentsDir, entry.name);
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!f.isFile() || !f.name.endsWith(".json")) continue;
      files.push({
        divisionDir: entry.name,
        slug: path.basename(f.name, ".json"),
        relPath: `${entry.name}/${f.name}`,
        fullPath: path.join(dir, f.name)
      });
    }
  }
  return files.sort((a, b) => a.relPath.localeCompare(b.relPath));
}

test("all Uranium's Brain Forge agents have complete schema, smokeTest, and zero private trading leaks", () => {
  const files = collectAgents();
  assert.ok(files.length >= 80, `Expected >= 80 unified public agents, found ${files.length}`);

  for (const file of files) {
    const raw = fs.readFileSync(file.fullPath, "utf8");
    assert.equal(PRIVATE_LEAK_RE.test(raw), false, `${file.relPath} contains private trading reference`);

    const spec = JSON.parse(raw);
    for (const key of REQUIRED_FIELDS) {
      assert.ok(
        spec[key] !== undefined && spec[key] !== null && spec[key] !== "",
        `${file.relPath} missing required field '${key}'`
      );
    }
    assert.equal(spec.status, "verified", `${file.relPath} must have status=verified`);
    assert.equal(spec.id, file.slug, `${file.relPath} id mismatch`);
    assert.equal(spec.divisionId, file.divisionDir, `${file.relPath} divisionId mismatch`);
    assert.ok(
      typeof spec.smokeTest === "object" &&
        ((typeof spec.smokeTest.sampleInput === "string" && spec.smokeTest.sampleInput.trim().length > 0) ||
          (typeof spec.smokeTest.sampleInput === "object" && spec.smokeTest.sampleInput !== null)) &&
        Array.isArray(spec.smokeTest.expectedChecks) &&
        spec.smokeTest.expectedChecks.length > 0,
      `${file.relPath} smokeTest must contain non-empty sampleInput and expectedChecks`
    );

    const text = [spec.mission, spec.systemPrompt, ...(spec.guardrails || []), ...(spec.evalRubric || [])].join("\n");
    for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
      if (TRETA_RE.test(sentence) && DVAPARA_RE.test(sentence) && ACTIVE_MIX_RE.test(sentence) && !NEGATION_RE.test(sentence)) {
        assert.fail(`Unguarded Treta/Dvapara mixing in ${file.relPath}: ${sentence}`);
      }
    }
  }
  const profilesPath = path.join(agentsDir, "profiles.json");
  assert.equal(fs.existsSync(profilesPath), true, "profiles.json must exist for unlimited compositions");
  const profilesData = JSON.parse(fs.readFileSync(profilesPath, "utf8"));
  assert.ok(Array.isArray(profilesData.profiles) && profilesData.profiles.length >= 19, "Expected >= 19 composable profiles");
});
