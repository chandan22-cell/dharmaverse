import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MakerCheckerGuard, createBaseline, verifyBaseline, VelocityGate, evaluatePayment } from "../src/shield.js";

test("blocks self-approval, missing OTP, and tampered audit records", () => {
  const mc = new MakerCheckerGuard("test-secret-key");
  mc.assignRole("alice", "MAKER");
  mc.assignRole("bob", "CHECKER");

  assert.equal(mc.authorizeTransfer({ makerId: "alice", checkerId: "alice", amount: 1000, otpVerified: true }).code, "DUAL_CONTROL_VIOLATION");
  assert.equal(mc.authorizeTransfer({ makerId: "alice", checkerId: "bob", amount: 1000, otpVerified: false }).code, "OTP_REQUIRED");
  assert.equal(mc.authorizeTransfer({ makerId: "alice", checkerId: "bob", amount: 1000, otpVerified: true }).allowed, true);

  // Simulate insider tampering with role log
  mc.auditLog[0].role = "CHECKER";
  assert.equal(mc.authorizeTransfer({ makerId: "alice", checkerId: "bob", amount: 1000, otpVerified: true }).code, "AUDIT_TAMPER");
});

test("detects unknown dropped file and modified config on simulated production server", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uranium-shield-"));
  try {
    fs.writeFileSync(path.join(dir, "config.json"), '{"mode":"prod"}', "utf8");
    const baseline = createBaseline(dir);
    assert.equal(verifyBaseline(dir, baseline).ok, true);

    fs.writeFileSync(path.join(dir, "rogue.js"), "// unexpected file", "utf8");
    fs.writeFileSync(path.join(dir, "config.json"), '{"mode":"tampered"}', "utf8");
    const check = verifyBaseline(dir, baseline);
    assert.equal(check.ok, false);
    assert.ok(check.alerts.some((a) => a.code === "UNKNOWN_FILE" && a.file === "rogue.js"));
    assert.ok(check.alerts.some((a) => a.code === "FILE_MODIFIED" && a.file === "config.json"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("holds flagged threat-intel IPs, high-value new payees, and payout bursts", () => {
  const mc = new MakerCheckerGuard("test-secret-key-2");
  mc.assignRole("maker1", "MAKER");
  mc.assignRole("checker1", "CHECKER");
  const vg = new VelocityGate({ flaggedIps: ["203.0.113.44"], maxTransfersPerWindow: 2, maxSingleNewPayee: 100000 });

  const flagged = evaluatePayment({
    makerChecker: mc,
    velocityGate: vg,
    transfer: { makerId: "maker1", checkerId: "checker1", otpVerified: true, ip: "203.0.113.44", beneficiaryId: "acct-9", amount: 5000, now: 1000 }
  });
  assert.equal(flagged.code, "FLAGGED_IP");

  const newPayee = evaluatePayment({
    makerChecker: mc,
    velocityGate: vg,
    transfer: { makerId: "maker1", checkerId: "checker1", otpVerified: true, ip: "198.51.100.7", beneficiaryId: "acct-new", amount: 500000, now: 1100 }
  });
  assert.equal(newPayee.code, "NEW_PAYEE_LIMIT");

  assert.equal(evaluatePayment({ makerChecker: mc, velocityGate: vg, transfer: { makerId: "maker1", checkerId: "checker1", otpVerified: true, ip: "198.51.100.7", beneficiaryId: "b1", amount: 5000, now: 1200 } }).action, "ALLOW");
  assert.equal(evaluatePayment({ makerChecker: mc, velocityGate: vg, transfer: { makerId: "maker1", checkerId: "checker1", otpVerified: true, ip: "198.51.100.7", beneficiaryId: "b2", amount: 5000, now: 1300 } }).action, "ALLOW");
  assert.equal(evaluatePayment({ makerChecker: mc, velocityGate: vg, transfer: { makerId: "maker1", checkerId: "checker1", otpVerified: true, ip: "198.51.100.7", beneficiaryId: "b3", amount: 5000, now: 1400 } }).code, "VELOCITY_BURST");
});