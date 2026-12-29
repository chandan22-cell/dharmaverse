import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function listFiles(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, base));
    else out.push({ rel: path.relative(base, full), full });
  }
  return out;
}

export function createBaseline(dir) {
  const map = {};
  for (const f of listFiles(dir)) map[f.rel] = sha256File(f.full);
  return map;
}

export function verifyBaseline(dir, baseline) {
  const current = createBaseline(dir);
  const alerts = [];
  for (const [rel, hash] of Object.entries(current)) {
    if (!(rel in baseline)) alerts.push({ severity: "CRITICAL", code: "UNKNOWN_FILE", file: rel });
    else if (baseline[rel] !== hash) alerts.push({ severity: "HIGH", code: "FILE_MODIFIED", file: rel });
  }
  for (const rel of Object.keys(baseline)) {
    if (!(rel in current)) alerts.push({ severity: "HIGH", code: "FILE_DELETED", file: rel });
  }
  return { ok: alerts.length === 0, alerts };
}