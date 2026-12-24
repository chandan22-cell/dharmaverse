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

## 2026-12-23 04:02 UTC — Readable enemy attack telegraphing using silhouette, hue shift, and wind-up timing (3/6)

1. **Core Insight**  
To prevent visual clutter on integrated AMD Radeon GPUs (0.5 GB VRAM), enemy attack telegraphing must rely on high-contrast silhouette shifts and sharp timing rather than heavy particle effects. By splitting telegraphing into distinct phases—anticipation (wind-up), execution, and recovery—players can read and react to attacks at 60 FPS without straining memory or fill-rate.

2. **Concrete Implementation Pattern**  
Use a lightweight state machine combined with canvas composition operations to handle wind-up hue shifts and silhouette stroking with zero allocations during the render loop:
```typescript
class EnemyAttacker {
  private state: 'IDLE' | 'WINDUP' | 'ATTACK' = 'IDLE';
  private timer: number = 0;

  update(dt: number) {
    if (this.state === 'WINDUP') {
      this.timer -= dt;
      if (this.timer <= 0) this.state = 'ATTACK';
    }
  }

  draw(ctx: CanvasRenderingContext2D, sprite: HTMLImageElement) {
    if (this.state === 'WINDUP') {
      // Draw silhouette flash or hue shift via globalCompositeOperation
      ctx.save();
      ctx.filter = 'brightness(200%) hue-rotate(90deg)';
      ctx.drawImage(sprite, this.x, this.y);
      ctx.restore();
    } else {
      ctx.drawImage(sprite, this.x, this.y);
    }
  }
}
```

3. **Immediate Task for DharmaVerse (3D)**  
*Ticket DV-3D-88:* Implement a low-cost material flash for Dvapara Yuga bosses (e.g., Duryodhana) by swapping out the standard fragment shader uniform `uFlashIntensity` during the wind-up phase, avoiding runtime material instantiation to respect the 0.5 GB VRAM limit.

4. **Immediate Task for Yuga Chronicles (2D)**  
*Ticket YC-2D-41:* Add a 3-frame anticipation wind-up pose and an off-white silhouette outline to Treta Yuga spear-infantry sprites using cached `OffscreenCanvas` renders, ensuring zero per-frame canvas filter allocation.

## 2026-12-24 15:16 UTC — Web Audio API procedural foley: metallic clangs, bowstrings, and resonant dhol hits (4/6)

1. **Core Insight**
Procedural Web Audio eliminates disk I/O and asset bloat by synthesizing mechanical impacts, tensions, and resonant bodies directly in real-time. By chaining basic oscillators, noise nodes, and biquad filters, we achieve infinite acoustic variation with virtually zero memory footprint—ideal for low-spec integrated GPUs and constrained RAM.

2. **Concrete Implementation Pattern**
```javascript
// Metallic Clang (Sword/Armor impact) via dual detuned square waves + highpass filter
function playMetallicClang(ctx, dest, freq = 440) {
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator(); const osc2 = ctx.createOscillator();
    const gain = ctx.createGain(); const filter = ctx.createBiquadFilter();

    osc1.type = 'square'; osc1.frequency.setValueAtTime(freq, now);
    osc2.type = 'square'; osc2.frequency.setValueAtTime(freq * 1.005, now); // slight beat frequency

    filter.type = 'highpass'; filter.frequency.setValueAtTime(800, now);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    osc1.connect(filter); osc2.connect(filter); filter.connect(gain); gain.connect(dest);
    osc1.start(now); osc2.start(now); osc1.stop(now + 0.4); osc2.stop(now + 0.4);
}
```

3. **Immediate Task for DharmaVerse (3D)**
*   **Ticket DV-AUD-01:** Implement a procedural bowstring tension and release sound generator for Treta Yuga ranged combat, combining a filtered white noise burst (friction) with a rapidly ascending sine sweep (pitch drop upon release) tied to the player's draw duration.

4. **Immediate Task for Yuga Chronicles (2D)**
*   **Ticket YC-AUD-01:** Implement a resonant procedural dhol hit for Dvapara Yuga battlefield melee impacts, utilizing a low-frequency sine oscillator pitch-dropped sharply from 180Hz to 60Hz layered with a short bandpass-filtered noise transient.
