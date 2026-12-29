import crypto from "node:crypto";

export class MakerCheckerGuard {
  constructor(signingKey = crypto.randomBytes(32).toString("hex")) {
    this.signingKey = signingKey;
    this.roles = new Map();
    this.auditLog = [];
    this.lastHash = "GENESIS";
  }

  sign(payload) {
    return crypto.createHmac("sha256", this.signingKey).update(payload).digest("hex");
  }

  assignRole(userId, role) {
    const allowed = new Set(["MAKER", "CHECKER", "AUDITOR"]);
    if (!allowed.has(role)) throw new Error(`Invalid role: ${role}`);
    const entry = { userId, role, prev: this.lastHash, ts: new Date().toISOString() };
    const serialized = JSON.stringify(entry);
    entry.sig = this.sign(serialized);
    this.lastHash = entry.sig;
    this.auditLog.push(entry);
    this.roles.set(userId, role);
    return entry;
  }

  verifyAuditChain() {
    let prev = "GENESIS";
    for (const entry of this.auditLog) {
      if (entry.prev !== prev) return { ok: false, reason: "Broken audit chain link" };
      const { sig, ...rest } = entry;
      if (this.sign(JSON.stringify(rest)) !== sig) {
        return { ok: false, reason: "Tampered role/approval record detected" };
      }
      prev = sig;
    }
    return { ok: true, count: this.auditLog.length };
  }

  authorizeTransfer({ makerId, checkerId, amount, otpVerified }) {
    const chain = this.verifyAuditChain();
    if (!chain.ok) return { allowed: false, severity: "CRITICAL", code: "AUDIT_TAMPER", reason: chain.reason };
    if (!otpVerified) return { allowed: false, severity: "HIGH", code: "OTP_REQUIRED", reason: "Valid out-of-band OTP verification missing" };
    if (makerId === checkerId) return { allowed: false, severity: "CRITICAL", code: "DUAL_CONTROL_VIOLATION", reason: "Maker and checker must be distinct identities" };
    if (this.roles.get(makerId) !== "MAKER") return { allowed: false, severity: "HIGH", code: "INVALID_MAKER_ROLE", reason: "Initiator lacks MAKER role" };
    if (this.roles.get(checkerId) !== "CHECKER") return { allowed: false, severity: "HIGH", code: "INVALID_CHECKER_ROLE", reason: "Approver lacks CHECKER role" };
    if (amount <= 0) return { allowed: false, severity: "MEDIUM", code: "INVALID_AMOUNT", reason: "Amount must be positive" };
    return { allowed: true, severity: "INFO", code: "APPROVED" };
  }
}