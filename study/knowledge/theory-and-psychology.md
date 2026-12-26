# Theory, Psychology & Rasa

Auto-updated by the 24/7 GitHub Cloud Brain (`cloud-brain-247.yml`).

## 2026-12-26 16:19 UTC — Visual rhythm and cognitive load management in dense low-VRAM particle effects (curiosity d3 p85)

1. **Core Insight**
Dense particle systems on a 0.5 GB VRAM AMD Radeon GPU trigger catastrophic fill-rate bottlenecks and cognitive overload unless managed via temporal staggering and *Rasa*-aligned visual rhythm. Drawing inspiration from cinematic battle choreography (such as *Battlefield 1*'s chaotic yet legible smoke and shrapnel layers), visual rhythm is maintained by clustering particle emissions into discrete rhythmic pulses rather than continuous streams. By modulating particle density in sync with auditory cadence, cognitive load stays low while preserving the emotional weight (*Vira Rasa*, heroic intensity) of divine weapons.

2. **Concrete Implementation Pattern**
To prevent VRAM thrashing and mental fatigue during intense Dvapara Yuga skirmishes, we implement a lightweight temporal sub-stepping loop in WebGL shaders and Canvas update routines. Instead of spawning 2,000 particles at once, particles are pre-allocated in a static Float32Array buffer and cycled via modulo index-pointers. Camera framing subtly pulls back during peak particle density bursts to increase peripheral legibility, while audio frequency cutoffs damp high-end noise to match visual clutter.

3. **Immediate Task for DharmaVerse (3D)**
Refactor `src/game/lowVramShader.ts` to implement a pooled, instanced point-particle update loop that avoids garbage collection and clamps maximum active fragments per draw call under 512.

4. **Immediate Task for Yuga Chronicles (2D)**
Update the 2D canvas particle emitter in `src/game/engine.ts` to skip update frames for off-screen or low-priority background dust particles when active entity count exceeds 50.

## 2026-12-26 21:45 UTC — Mapping Navarasa emotional states to dynamic audio-visual clutter thresholds (curiosity d4 p85)

1. **Core Insight**
The *Navarasa* framework provides a psychological mapping where emotional intensity must directly modulate audio-visual clutter thresholds to prevent cognitive fatigue on 0.5 GB VRAM integrated GPUs. By linking specific rasas—such as *Raudra* (Fierce/Wrath) and *Bhayanaka* (Terrible/Fear)—to dynamic culling planes, particle density clamps, and audio frequency compression, we translate classical Indian aesthetics into disciplined hardware performance. This ensures that chaotic, high-stakes moments spike psychological immersion without crashing the frame budget or overwhelming the player's working memory.

2. **Concrete Implementation Pattern**
Translate *Raudra* (Wrath) in a Dvapara Yuga context into a system that tightens the Three.js frustum culling threshold, reduces non-essential particle updates by 50%, scales up distortion screen-space shaders, and ducking mid-range ambient audio to isolate low-frequency war drums. Visually, the UI strips away non-critical HUD chrome, replacing ambient clutter with high-contrast, low-poly particle sparsity that prioritizes readability and raw emotional impact over superfluous detail.

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/lowVramShader.ts` to implement a dynamic clutter scale factor based on the active Rasa state, reducing particle emission rates and tightening vertex shader displacement bounds when `Raudra` is active.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
Implement a Canvas overlay clear-alpha and particle-pooling throttle in the 2D render loop that scales background cloud and debris draw frequency dynamically as the player's *Bhayanaka* (fear/tension) meter rises.
