# DharmaVerse Daily Game-Design Study Log

Automated cloud log running daily at **10:00 IST (04:30 UTC)** via GitHub Actions.
Each entry studies one title from `study/game-study-queue.txt` and extracts legal, public game-design takeaways mapped to **DharmaVerse** (3D) and **Yuga Chronicles** (2D) while keeping **Treta Yuga (Ramayana)** and **Dvapara Yuga (Mahabharata)** strictly separated.

## 2026-12-20 — Elden Ring (Boss Phase II telegraphing, dodge i-frames, poise) (Queue 1/10)

* **Signature Mechanic & Feel**
  * *Combat Loop:* Reactive spacing, stamina/resource management, and rhythmic punish windows following multi-hit boss combos.
  * *Pacing & Readability:* Extended wind-up animations (delayed tracking) paired with explosive Phase II velocity shifts to sub

## 2026-12-20 06:24 UTC — Hollow Knight: Silksong (Crisp 2D combat feel, knockback, hitstop) (2/10)

1. **Core Insight**
*Hollow Knight: Silksong* achieves its legendary combat weight and readability through micro-pauses (hitstop), rigorous momentum conservation during knockback, and immediate state-canceling. For low-spec hardware (AMD Radeon 0.5GB VRAM, 7.4GB RAM), these deterministic frame-based feedback loops eliminate the need for heavy particle systems or complex physics engines to make hits feel visceral.

2. **Concrete Implementation Pattern**
Implement a centralized frame-freeze manager and a velocity-override state machine for entities:
```typescript
class CombatSystem {
  private hitstopFrames: number = 0;

  public triggerHitstop(durationFrames: number) {
    this.hitstopFrames = Math.max(this.hitstopFrames, durationFrames);
  }

  public update(dt: number) {
    if (this.hitstopFrames > 0) {
      this.hitstopFrames--;
      return; // Skip physics/animation updates, render static frame
    }
    // Proceed with normal frame update...
  }
}
```
For knockback, apply a decaying impulse vector directly to entity velocity, bypassing standard input-movement loops for a set duration.

3. **Immediate Task for DharmaVerse (3D)**
* **Ticket DV-HY-01:** Implement a lightweight Three.js hitstop manager that pauses skeletal animation mixers (`mixer.timeScale = 0`) and camera bob scripts for 4 frames upon heavy melee impacts (e.g., Gada strikes in Dvapara Yuga), ensuring zero overhead on the integrated AMD GPU.

4. **Immediate Task for Yuga Chronicles (2D)**
* **Ticket YC-SK-01:** Code a crisp 2D hitstop and directional knockback function in the HTML5 Canvas game loop, applying a 6-frame freeze and a 120px/s retreating velocity decay to enemy sprites upon taking a bow-string hit (Treta Yuga strict).

## 2026-12-21 03:09 UTC — Metaphor: ReFantazio (Bold stylized HUD framing, typography, transitions) (3/10)

### 1. Core Insight
*Metaphor: ReFantazio* achieves its striking, high-impact aesthetic by treating UI as dimensional, paper-cutout architecture rather than flat overlays, utilizing jagged geometric framing and high-contrast typography. For low-VRAM AMD APU hardware (0.5 GB), we can replicate this dynamic, high-end stylized look entirely via CSS clip-paths, DOM layering, and lightweight canvas geometry, avoiding expensive post-processing shaders or heavy raster textures.

### 2. Concrete Implementation Pattern
Use CSS `clip-path: polygon(...)` combined with CSS custom properties to generate sharp, asymmetrical UI panels and frame corners without texture memory overhead. For smooth stylistic transitions, animate the polygon coordinates or apply a CSS step-function (`animation-timing-function: steps(4, end)`) to mimic the abrupt, stylish page-tear cuts of high-end JRPGs.

```css
.metaphor-panel {
  background: var(--ui-ink-black);
  color: var(--ui-parchment);
  clip-path: polygon(0 0, 100% 5%, 95% 100%, 5% 95%);
  transition: clip-path 0.15s steps(3, end);
}
.metaphor-panel:hover {
  clip-path: polygon(2% 2%, 98% 0%, 100% 98%, 0% 100%);
}
```

### 3. Immediate Task for DharmaVerse (3D)
*   **Ticket DV-UI-042:** Implement a 3D HUD framing script in TypeScript that generates jagged, asymmetrical SVG-based borders for Treta Yuga (Ramayana) inventory screens, projecting them onto a screen-space orthographic HTML overlay layer to preserve the 0.5 GB VRAM budget.

### 4. Immediate Task for Yuga Chronicles (2D)
*   **Ticket YC-HUD-019:** Build a canvas-based dynamic typography renderer for Dvapara Yuga (Mahabharata) dialogue boxes that draws high-contrast, angular text backing plates using native `CanvasRenderingContext2D.clip()` paths instead of pre-rendered PNG assets.

## 2026-12-22 15:26 UTC — BioShock (Environmental storytelling, warm lighting contrast, arena mood) (4/10)

### 1. Core Insight
BioShock’s atmospheric mastery relies on the psychological tension between warm, inviting light sources (neon signs, glowing hearths) and decayed, oppressive architecture. For low-end AMD integrated GPUs (0.5 GB VRAM), we achieve this mood without heavy dynamic lighting by baking environmental contrast

## 2026-12-23 20:58 UTC — Forza Horizon 5 (Open-world speed feel, boost juice, landmark readability) (5/10)

1. **Core Insight**
Forza Horizon 5 achieves an intoxicating sense of speed and open-world readability through aggressive peripheral motion blur, dynamic camera field-of-view (FOV) stretching at high velocities, and high-contrast landmark lighting. On constrained hardware (0.5 GB VRAM), we can replicate this high-octane readability without heavy post-processing by using procedural camera FOV scaling tied to velocity and low-overhead artistic signposting.

2. **Concrete Implementation Pattern**
Implement a lightweight speed-juice loop that scales camera FOV and injects screen-space motion streaks via a simple canvas/shader overlay rather than full-screen post-processing blur passes:
```typescript
// Pseudo-code: Velocity-based FOV & Speed Lines
class SpeedJuiceSystem {
    private baseFOV: number = 60;
    private maxFOVOffset: number = 15;

    update(currentSpeed: number, maxSpeed: number, camera: THREE.PerspectiveCamera) {
        const speedRatio = Math.min(currentSpeed / maxSpeed, 1.0);
        // Smoothly stretch FOV based on speed to heighten kinetic feel
        camera.fov = THREE.MathUtils.lerp(camera.fov, this.baseFOV + (this.maxFOVOffset * speedRatio), 0.1);
        camera.updateProjectionMatrix();
    }
}
```

3. **Immediate Task for DharmaVerse (3D)**
*   **Ticket DV-FH5-01:** Implement a dynamic chariot/vimana velocity FOV-stretch in Three.js + TypeScript, paired with high-emissive milestone pillars (Dvapara Yuga architecture only—e.g., Hastinapura border obelisks) that cut through atmospheric fog to maintain high-speed navigation readability for the player.

4. **Immediate Task for Yuga Chronicles (2D)**
*   **Ticket YC-FH5-01:** Build a 2D Canvas speed-line particle overlay that spawns at screen edges during high-speed forest dashes (Treta Yuga—Ayodhya/Dandaka forest trails), paired with high-contrast background parallax scrubbing to simulate open-world momentum without dropping below 60 FPS on low-end integrated graphics.
