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
