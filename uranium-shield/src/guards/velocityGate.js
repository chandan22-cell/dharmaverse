export class VelocityGate {
  constructor({ flaggedIps = [], maxTransfersPerWindow = 5, maxSingleNewPayee = 200000, windowMs = 60000 } = {}) {
    this.flaggedIps = new Set(flaggedIps);
    this.maxTransfersPerWindow = maxTransfersPerWindow;
    this.maxSingleNewPayee = maxSingleNewPayee;
    this.windowMs = windowMs;
    this.knownPayees = new Set();
    this.recentTimestamps = [];
  }

  evaluate({ ip, beneficiaryId, amount, now = Date.now() }) {
    if (this.flaggedIps.has(ip)) {
      return { allowed: false, severity: "CRITICAL", code: "FLAGGED_IP", reason: `Source IP ${ip} matches threat-intel watchlist` };
    }
    this.recentTimestamps = this.recentTimestamps.filter((t) => now - t <= this.windowMs);
    if (this.recentTimestamps.length >= this.maxTransfersPerWindow) {
      return { allowed: false, severity: "HIGH", code: "VELOCITY_BURST", reason: "Unusual transfer burst; held for human review" };
    }
    if (!this.knownPayees.has(beneficiaryId) && amount > this.maxSingleNewPayee) {
      return { allowed: false, severity: "HIGH", code: "NEW_PAYEE_LIMIT", reason: "High-value transfer to new beneficiary requires cooling-off" };
    }
    this.recentTimestamps.push(now);
    this.knownPayees.add(beneficiaryId);
    return { allowed: true, severity: "INFO", code: "PASSED" };
  }
}