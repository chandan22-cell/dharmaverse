# Uranium Shield (Defensive Bank-Defense Sandbox MVP)

Local, zero-dependency Node.js sandbox simulating three core defensive controls:
1. **Maker-Checker Guard** (`src/guards/makerChecker.js`): HMAC-SHA256 chained audit log + dual-control + OTP check.
2. **File-Integrity Watcher** (`src/guards/fileIntegrity.js`): SHA-256 baseline drift detector for production server folders.
3. **Velocity & Flagged-IP Gate** (`src/guards/velocityGate.js`): Holds threat-intel IPs, high-value new beneficiaries, and transfer bursts.

Run tests:
    npm test

Disclaimer: Defensive monitoring & risk-reduction prototype only — not a 100% guarantee against all attacks. Never scan external systems without explicit written authorization.