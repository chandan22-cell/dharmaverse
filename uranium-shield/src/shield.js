import { MakerCheckerGuard } from "./guards/makerChecker.js";
import { createBaseline, verifyBaseline } from "./guards/fileIntegrity.js";
import { VelocityGate } from "./guards/velocityGate.js";

export { MakerCheckerGuard, createBaseline, verifyBaseline, VelocityGate };

export function evaluatePayment({ makerChecker, velocityGate, transfer }) {
  const mc = makerChecker.authorizeTransfer(transfer);
  if (!mc.allowed) return { action: "BLOCK", layer: "maker-checker", ...mc, detectedAt: new Date().toISOString() };
  const vg = velocityGate.evaluate(transfer);
  if (!vg.allowed) return { action: "HOLD_FOR_REVIEW", layer: "velocity-gate", ...vg, detectedAt: new Date().toISOString() };
  return { action: "ALLOW", layer: "all-checks-passed", severity: "INFO", code: "CLEARED", detectedAt: new Date().toISOString() };
}