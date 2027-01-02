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

## 2026-12-25 18:05 UTC — Dynamic Phase II boss transitions with escalating attack cadence and visual aura (5/6)

### 1. **Core Insight**
Dynamic boss transitions must synchronize state changes across rendering, game logic, and audio without dropping frames on low-VRAM hardware. By utilizing a lightweight pixel/particle threshold toggle combined with flat-array state pooling, we maintain a locked 60 FPS while radically shifting the boss's attack cadence and visual aura.

### 2. **Concrete Implementation Pattern**
Drive phase switches using a deterministic integer state machine checking health percentages inside the main update loop, avoiding heavy object allocations during transitions:

```typescript
class BossPhaseController {
  private phase: number = 1;
  private auraHue: number = 0;

  public update(hpRatio: number, dt: number) {
    if (hpRatio <= 0.5 && this.phase === 1) {
      this.phase = 2;
      this.triggerPhaseTwoTransition();
    }
    
    // Low-overhead continuous visual update
    if (this.phase === 2) {
      this.auraHue = (this.auraHue + dt * 120) % 360; // Fast color cycle
    }
  }

  private triggerPhaseTwoTransition() {
    // Modify attack cadence globally via multiplier
    globalAttackInterval *= 0.6; 
  }
}
```

### 3. **Immediate Task for DharmaVerse (3D)**
* **Ticket DV-3D-88:** Implement Phase II Ravana multi-arm glowing aura shader toggle in Three.js without adding new draw calls, using a uniform boolean switch on the existing body material to avoid VRAM allocation spikes on integrated AMD GPUs.

### 4. **Immediate Task for Yuga Chronicles (2D)**
* **Ticket YC-2D-88:** Build canvas-based screen-space particle burst and canvas global composite operation (`lighter`) flash for Duryodhana's Phase II Dvapara Yuga enrage transition, utilizing a pre-pooled array of 50 static particles to prevent garbage collection stutter.

## 2026-12-26 16:19 UTC — Mobile-friendly virtual thumbstick and action-button ergonomics for Android PWAs (6/6)

1. **Core Insight**
Mobile virtual controls on Android PWAs fail when they demand static thumb placement, fighting natural thumb arcs and inducing "glass-thumb fatigue" during intense boss encounters. By implementing a dynamic floating thumbstick (which snaps to the initial touch coordinate within a designated screen half) alongside a responsive chorded action layout, we reduce ergonomic strain and preserve input precision for coyote-time dodges and parry windows. Grounding this in cognitive psychology, minimal translucent UI footprints prevent visual occlusion on 0.5 GB VRAM hardware while maintaining high-frequency tactile feedback.

2. **Concrete Implementation Pattern**
Structure touch handling into a split-screen viewport division: the left quadrant registers dynamic touch-start events to spawn a floating base ring with a constrained thumb cap, while the right quadrant manages multi-touch action buttons (Attack, Dodge, Special) with slide-off cancellation support. To match our prior Web Audio procedural foley lesson, map every button touch-down to an immediate low-latency synthetic click or bowstring tension cue. 

```typescript
// Conceptual Touch Ergonomics State
interface VirtualStick {
  active: boolean;
  baseX: number; baseY: number;
  currentX: number; currentY: number;
  maxRadius: number;
}
function updateThumbstick(touchX: number, touchY: number, stick: VirtualStick) {
  const dx = touchX - stick.baseX;
  const dy = touchY - stick.baseY;
  const dist = Math.hypot(dx, dy);
  if (dist > stick.maxRadius) {
    stick.currentX = stick.baseX + (dx / dist) * stick.maxRadius;
    stick.currentY = stick.baseY + (dy / dist) * stick.maxRadius;
  } else {
    stick.currentX = touchX;
    stick.currentY = touchY;
  }
}
```

3. **Immediate Task for DharmaVerse (3D)**
Implement touch-driven orbit/look deadzones in `src/ui/hud.ts` to ensure touch inputs scale cleanly across low-end mobile viewports without triggering accidental full-screen gestures.

4. **Immediate Task for Yuga Chronicles (2D)**
Update `src/ui/hud.ts` to render a lightweight Canvas2D dynamic floating virtual joystick and touch action triggers that interface directly with the combat input buffer.

## 2026-12-26 21:45 UTC — Multi-touch chord buffering and slide-off cancellation for complex Dvapara Yuga weapon arts on mobile PWAs (curiosity d2 p85)

1. **Core Insight**
Complex Dvapara Yuga weapon arts on mobile touchscreens require multi-touch chord buffering and slide-off cancellation to prevent accidental input drops during high-speed combat. By establishing a temporal chord window (e.g., 60ms) and tracking continuous touch vector trajectories rather than discrete up/down events, the engine gracefully handles overlapping thumb gestures for heavy-medium combinations without violating low-VRAM constraints or frame budgets.

2. **Concrete Implementation Pattern**
Implement a spatial-temporal touch registry in `src/game/engine.ts` that tracks multi-touch down/move/up events with a sliding buffer array. When a player drags their thumb from a primary action button (e.g., a Mace strike) to an auxiliary modifier button (e.g., a divine wheel stance), the input system detects the vector slip angle, cancels the premature release event, and fires a unified chorded execution event once both indices are verified within tolerance.

3. **Immediate Task for DharmaVerse (3D)**
In `src/game/lowVramShader.ts`, optimize the fragment shader branch handling for Dvapara Yuga celestial chariot wheel emissions to minimize register pressure on integrated AMD Radeon GPUs (0.5 GB VRAM target).

4. **Immediate Task for Yuga Chronicles (2D)**
In `src/game/engine.ts`, add multi-touch chord buffering and slide-off cancellation logic for mobile touch event listeners to ensure reliable execution of complex Dvapara Yuga combat strings.

## 2026-12-27 01:29 UTC — Frame-rate independent touch input polling versus native touch event listeners on low-end Android browsers (curiosity d3 p85)

1. **Core Insight**
Relying solely on asynchronous native `touchstart`/`touchmove` DOM events for mobile combat introduces frame-rate jitter and micro-stutters on low-end Android browsers because event dispatches desynchronize from the fixed game loop. By migrating to a persistent boolean state array polled synchronously at the start of each update tick, we ensure deterministic weapon-art execution and eliminate garbage collection spikes from native event objects. This pairs with cognitive load theory: locking input polling to the render tick prevents input drop during high-density Dvapara Yuga melee skirmishes on 0.5 GB VRAM hardware.

2. **Concrete Implementation Pattern**
Implement an input manager that intercepts native touch coordinates via non-passive passive-preventing listeners, storing raw identifiers into a flat Uint8Array input map. During the engine's fixed update step (`src/game/engine.ts`), sample this map to resolve active chords, applying zero-allocation slide-off tolerance vectors to sustain fluid multi-touch combos without triggering layout thrashing. Audio and visual foley hooks read this polled state synchronously, guaranteeing that weapon release frames lock precisely with procedural audio triggers.

3. **Immediate Task for DharmaVerse (3D)**
Audit `src/game/engine.ts` to ensure input pooling and matrix transformations for 3D projections avoid heap allocations during high-frequency update loops on integrated AMD Radeon chips.

4. **Immediate Task for Yuga Chronicles (2D)**
Refactor the 2D touch controller polling loop in `src/game/engine.ts` to replace ad-hoc event listeners with a frame-synchronized state buffer for reliable Dvapara Yuga weapon art execution.

## 2026-12-27 08:46 UTC — Zero-allocation touch pooling buffer design for low-memory Android webviews (curiosity d4 p90)

1. **Core Insight**
Garbage collection pauses in JavaScript are the silent killer of mobile browser responsiveness, frequently causing input jitter during high-intensity Dvapara Yuga chariot formations where touch counts spike. By pre-allocating a static object pool for touch points and recycling event structures in-place, we eliminate runtime allocations entirely, maintaining a deterministic 60fps frame budget on constrained 0.5GB VRAM Android webviews.

2. **Concrete Implementation Pattern**
Implement a fixed-size ring buffer array of touch state objects (`{ id, x, y, type, active }`) initialized at boot. Instead of instantiating new objects on `touchstart`/`touchmove` events, look up an inactive slot, mutate its primitive fields, and reference it by index during the input polling loop, completely bypassing the V8 garbage collector's generational sweep.

3. **Immediate Task for DharmaVerse (3D)**
Refactor dynamic particle emission in `src/game/divineShaders.ts` to use pre-allocated Float32Array attribute buffers instead of per-frame vector allocations during divine projectile volleys.

4. **Immediate Task for Yuga Chronicles (2D)**
Implement the zero-allocation touch-pooling manager for mobile touch event coordinates in the 2D input handler to ensure frame-rate independent combat response without GC spikes.

## 2026-12-27 16:57 UTC — Optimizing mobile browser touch-action and CSS touch-pan manipulation styles to prevent layout thrashing during multi-touch weapon combos (curiosity d5 p88)

1. **Core Insight**
When high-frequency multi-touch weapon combos execute on low-end mobile webviews, default browser gesture handlers (`touch-action: auto`) trigger layout calculations and viewport panning that conflict with zero-allocation input loops. By applying precise CSS touch manipulation models (`touch-action: none` combined with strict overscroll containment) directly to the canvas container, we eliminate browser-level gesture anticipation delays. This guarantees that multi-touch chords for advanced Dvapara Yuga weapon arts execute within a single frame interval without layout thrashing.

2. **Concrete Implementation Pattern**
To enforce unhindered touch processing, inject CSS rules targeting the primary canvas viewport that strip default touch behaviors while preserving rendering performance on integrated AMD mobile GPUs. In `src/styles.css`, apply `touch-action: none; -webkit-user-select: none; user-select: none; overscroll-behavior: none;` to the canvas element container. In the touch input pooling manager, pair this with `e.preventDefault()` inside passive-disabled touch listeners to completely bypass browser gesture recognition pipelines and lock touch coordinates directly into the pre-allocated event ring buffer.

3. **Immediate Task for DharmaVerse (3D)**
- **Ticket**: Update `src/styles.css` to add explicit mobile viewport touch-action lockdowns (`touch-action: none`, `user-select: none`, `overscroll-behavior: none`) on canvas and HUD overlay containers to prevent layout thrashing during orbital camera drags.

4. **Immediate Task for Yuga Chronicles (2D)**
- **Ticket**: Refactor the canvas touch event handler registration in the 2D input engine to attach non-passive touch listeners with mandatory `e.preventDefault()` calls, ensuring zero layout reflows during rapid multi-touch Dvapara Yuga weapon combo inputs.

## 2026-12-27 22:12 UTC — Coordinating touch-action: none with virtual thumbstick deadzone calculation to prevent edge-of-screen swipe-out cancellation on Android browsers (curiosity d6 p90)

1. **Core Insight**
On Android mobile browsers, combining `touch-action: none` with a virtual thumbstick requires explicit deadzone math and coordinate clamping to prevent gestures from registering as edge-of-screen edge-swipes or back-navigation triggers. By isolating touch identifiers at the moment of `touchstart` and mapping them strictly within a localized coordinate radius, the engine eliminates drift-induced input cancellation without triggering layout thrashing or browser edge-gestures.

2. **Concrete Implementation Pattern**
Implement a touch-tracking gate in the input loop that ignores coordinates within a 12px outer bezel of the canvas viewport while enforcing an inner deadzone radius (e.g., 18% of thumbstick base radius) to stabilize micro-jitters. For the Dvapara Yuga combat loop, this ensures that rapid sweeping motions near the screen borders during close-quarters encounters maintain continuous weapon inputs instead of dropping events to OS-level swipe handlers.

3. **Immediate Task for DharmaVerse (3D)**
Refactor touch coordinate normalization in the 3D viewport wrapper to clamp pointer events away from mobile browser system-gesture margins.

4. **Immediate Task for Yuga Chronicles (2D)**
Update the 2D canvas virtual thumbstick event handlers to incorporate edge-margin rejection and deadzone vector calculations.

## 2026-12-28 09:45 UTC — Optimizing touch identifier tracking maps to prevent ghost inputs during rapid multi-finger weapon swaps (curiosity d7 p85)

1. **Core Insight**
Ghost inputs during rapid multi-finger weapon swaps on mobile canvases stem from browser touch ID reuse lag and stale coordinate maps colliding within dynamic bounding rect lookups. By replacing standard index-based arrays with a fixed-size, pre-allocated `Int32Array` state-tracking matrix keyed directly by native `touch.identifier`, touch tracking achieves zero garbage collection overhead and locks input ownership to specific

## 2027-01-02 13:36 UTC — Why automated edit to src/game/engine.ts for "Add edge-of-screen deadzone clamping to touch input handling" failed: Typecheck/build failed: src/game/engine.ts(177,11): error TS6133: 'touchStartX' is declared but its value is never read. src/game/engine.ts( (curiosity d2 p85)

1. **Core Insight**
TypeScript strict compiler rules (TS6133) enforce zero unused variables, turning variable declaration hygiene into an automatic guard against dead touch state variables left behind during deadzone clamping refinements. By actively removing or utilizing tracking variables like `touchStartX` when clamping coordinates inside engine touch handlers, we maintain low overhead while preserving strict type safety on integrated mobile GPUs.

2. **Concrete Implementation Pattern**
When applying edge-of-screen deadzone clamping to mobile touch inputs, ensure all captured coordinate anchors are either fed directly into delta calculations or omitted to prevent TypeScript build failures. In low-VRAM 2D canvas loops, keeping event-handling functions devoid of orphaned let/const declarations reduces garbage collection pressure during high-frequency touchmove events.

3. **Immediate Task for DharmaVerse (3D)**
Audit `src/game/engine.ts` around line 177 to clean up or utilize the unread `touchStartX` variable within the touch event listeners.

4. **Immediate Task for Yuga Chronicles (2D)**
Validate that mobile touch-start coordinate anchors are consumed by deadzone offset logic rather than left unreferenced in canvas event binders.
