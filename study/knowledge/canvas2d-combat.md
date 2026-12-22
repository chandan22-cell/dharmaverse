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

## 2026-12-22 04:53 UTC — Coyote time, input buffering, and crisp parry windows in top-down/2D boss fights (2/6)

### 1. Core Insight
Tight, responsive action combat relies on decoupling input state from strict frame execution via temporal buffers and grace periods. By tracking input requests for a short window before and after game-state validity (input buffering and coyote time), we eliminate frustrating drop-inputs on low-end hardware.

### 2. Concrete Implementation Pattern
Track inputs with frame-decrementing timers rather than instantaneous checks, and enforce precise millisecond-based action windows:
```typescript
class CombatBuffer {
  private bufferWindow = 120; // ms (~7 frames at 60fps)
  private attackBufferedUntil = 0;
  private coyoteTimeUntil = 0;

  public pressAttack() { this.attackBufferedUntil = performance.now() + this.bufferWindow; }
  public setGrounded(isGrounded: boolean, lastGroundedTime: number) {
    if (isGrounded) this.coyoteTimeUntil = performance.now() + 100;
  }

  public consumeAttack(canExecute: boolean): boolean {
    if (canExecute && performance.now() < this.attackBufferedUntil) {
      this.attackBufferedUntil = 0; // consume
      return true;
    }
    return false;
  }
}
```

### 3. Immediate Task for DharmaVerse (3D)
* **Ticket DV-3D-401:** Implement a 100ms input buffer for Dvapara Yuga melee combos using Three.js animation mixers, ensuring heavy mace swings (Bheema style) register fluidly despite potential micro-stutters on 0.5GB VRAM integrated GPUs.

### 4. Immediate Task for Yuga Chronicles (2D)
* **Ticket YC-2D-208:** Build a precise 150ms parry-window state machine on the HTML5 Canvas for Treta Yuga boss encounters, pairing visual screen-flash juice with strict state validation to reward frame-accurate defense against Rama's adversaries.
