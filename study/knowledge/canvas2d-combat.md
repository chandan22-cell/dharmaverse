# 2D Canvas Combat & Juice

Auto-updated by the 24/7 GitHub Cloud Brain (`cloud-brain-247.yml`).

## 2026-12-20 19:42 UTC — Hitstop (impact freeze-frames) and micro camera shake curves for heavy strikes (1/6)

### 1. Core Insight
Hitstop pauses game-tick updates while rendering a frozen frame to sell massive impact, while micro camera shakes manipulate the 2D canvas transformation matrix using fast, pre-computed trigonometric or random offset curves. On memory-constrained AMD integrated graphics, both techniques must execute synchronously within the main execution thread without allocating garbage-collected objects or triggering heavy DOM layout reflows.

### 2. Concrete Implementation Pattern
Implement a unified frame-time manager that intercepts the game loop delta (`dt`). When a heavy strike lands, set a global `hitstopTimer` to the impact duration (e.g., 60–100ms) while continuing to draw the static scene. For camera shake, maintain a single reusable `Vector2` offset evaluated via a decaying sine-wave or clamped white-noise lookup table, applied directly to the canvas context translation before drawing world entities and reset immediately after.

```typescript
class JuiceManager {
  private hitstopRemaining = 0;
  private shakeTimer = 0;
  private shakeDuration = 0;
  private shakeIntensity = 0;
  public offset = { x: 0, y: 0 };

  public triggerHitstop(durationMs: number) {
    this.hitstopRemaining = Math.max(this.hitstopRemaining, durationMs);
  }

  public triggerShake(durationMs: number, intensity: number) {
    this.shakeDuration = durationMs;
    this.shakeTimer = durationMs;
    this.shakeIntensity = intensity;
  }

  public update(dt: number) {
    if (this.hitstopRemaining > 0) {
      this.hitstopRemaining -= dt;
      return true; // Signal game loop to skip entity updates
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      const progress = this.shakeTimer / this.shakeDuration;
      const currentIntensity = this.shakeIntensity * progress;
      // Zero allocations: mutate pre-allocated offset object
      this.offset.x = (Math.random() * 2 - 1) * currentIntensity;
      this.offset.y = (Math.random() * 2 - 1) * currentIntensity;
    } else {
      this.offset.x = 0;
      this.offset.y = 0;
    }
    return false;
  }
}
```

### 3. Immediate Task for DharmaVerse (3D)
*   **Ticket DV-3D-HS1:** Implement a Three.js animation freeze-frame system for Dvapara Yuga melee combat. Hook into the custom tick loop to suspend skeletal updates on `THREE.SkinnedMesh` instances and halt `AnimationMixer` time scales for 80ms whenever Bhima's mace connects with a heavy overhead strike, ensuring zero extra VRAM allocations.

### 4. Immediate Task for Yuga Chronicles (2D)
*   **Ticket YC-2D-SK1:** Integrate canvas transform-matrix shaking into the Treta Yuga combat pipeline. Apply the `JuiceManager` offset via `ctx.translate()` immediately before rendering the main tilemap and sprite layers during Rama's divine arrow impacts, and restore the identity matrix with `ctx.setTransform()` to prevent cumulative floating-point rendering drift.
