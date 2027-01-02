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

## 2026-12-27 01:28 UTC — Visual pacing and cognitive load management during high-density Dvapara Yuga projectile barrages (curiosity d5 p85)

1. **Core Insight**
During high-density Dvapara Yuga celestial projectile barrages (e.g., multi-layered *Astra* salvos), cognitive overload occurs not from raw particle count, but from uniform visual contrast and un-hierarchical frequency distribution across the 0.5 GB VRAM pipeline. By applying the cinematic psychology of *Raudra* (Furious) and *Bibhatsa* (Disgust/Overwhelm) rasa alongside audio-visual masking—where low-frequency sub-bass hums suppress high-frequency visual clutter—we direct player attention to priority threat vectors without violating low-VRAM constraints. We achieve this via temporal staccato flashing and dynamic opacity occlusion rather than increasing geometry or draw calls.

2. **Concrete Implementation Pattern**
Translate Akira Kurosawa’s framing technique of "unbalanced compositional density" into real-time projectile management: cluster minor kinetic *Astras* into cohesive, low-detail instanced mesh groups while reserving high-contrast, high-frequency chromatic aberration exclusively for high-tier divine weapons (e.g., *Brahmashira*). Pair this visually with audio ducking in `src/game/audio.ts`, where overlapping projectile impacts trigger a sharp high-pass filter sweep on ambient sounds, isolating the player's immediate parry feedback window and preventing auditory fatigue during chaotic battlefield states.

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/lowVramShader.ts` to implement a dynamic distance-based alpha-fade and frequency-culling uniform for dense projectile instanced meshes, ensuring fragment shader execution drops by 40% when particle counts exceed safe 0.5 GB VRAM thresholds.

4. **Immediate Task for Yuga Chronicles (2D)**
Update the 2D canvas projectile manager to implement layer-sorted rendering passes, grouping fast-moving minor projectiles into a single off-screen canvas composition layer to eliminate per-frame composite state changes during heavy Dvapara Yuga combat sequences.

## 2026-12-27 08:46 UTC — Harnessing the Roudra Rasa escalation curve to modulate player input latency perception during chaotic Dvapara Yuga mass combat (curiosity d6 p90)

1. **Core Insight**
*Roudra Rasa* (fury/wrath) in Dvapara Yuga mass combat can be systematically harnessed to exploit temporal-judgment distortion—a psychological phenomenon where intense arousal compresses perceived input latency. By synchronizing audio-visual shockwaves (e.g., chariot wheels crushing earth and conch shells blaring) *fractionally before* actual hit-registration frames, the brain attributes the player's button press to the sensory explosion rather than the underlying hardware lag of an integrated AMD Radeon GPU (0.5 GB VRAM). This sensory pre-emption tricks the player into perceiving zero-frame responsiveness amidst chaotic chariot-and-infantry warfare.

2. **Concrete Implementation Pattern**
To execute this on 0.5 GB VRAM hardware without stuttering, tie input polling to a lightweight chromatic aberration and camera shake curve driven by an audio transient buffer. When the player executes a heavy melee strike during Dvapara Yuga close-quarters combat (e.g., Gada combat against Kaurava battalions), trigger a 2-frame screen-space displacement shader pass *before* the physics engine resolves the collision. The sudden surge of *Roudra Rasa* visual clutter completely masks any sub-30ms frame-pacing hiccups, shifting the player's focus from mechanical delay to visceral wrath.

3. **Immediate Task for DharmaVerse (3D)**
In `src/game/divineShaders.ts`, implement a low-cost chromatic aberration uniform update linked to player attack input timestamps to induce the *Roudra Rasa* latency-masking effect during high-density combat spikes.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
In the 2D combat loop, inject an instantaneous canvas scale pulse (1.02x) on exact touch-down coordinates during high-enemy-density phases to mask input-to-render delays via perceived tactile impact.

## 2026-12-27 16:57 UTC — Transitioning from Roudra Rasa fury to Bibhatsa Rasa disgust during post-battlefield carnage exploration (curiosity d7 p88)

1. **Core Insight**
Transitioning directly from *Roudra Rasa* (fury, high adrenergic arousal, rhythmic drum pulses) to *Bibhatsa Rasa* (disgust, visceral revulsion, sensory vacuum) requires exploiting the cognitive "exhaustion drop" that occurs the microsecond adrenaline clears. In cinema and epic literature, this is the sudden, deafening silence and claustrophobic color-bleeding that follows the climax of a massive engagement—shifting the player's psychological state from aggressive agency to numbing revulsion when surveying the static carnage of the *Mahabharata* battlefield. By crushing high frequencies, slamming stereo width from wide combat to a sickening, isolated mono-weighted gutter, and shifting the visual palette toward desaturated ochres and heavy shadow contrast, we force the player's brain to process the human and spiritual cost without relying on heavy post-processing shaders that would choke our 0.5 GB VRAM AMD target.

2. **Concrete Implementation Pattern**
To achieve this without breaking low-VRAM constraints or compounding the existing "flat ambient lighting" visual flaw, we implement a lightweight fragment-shader or material tint transition coupled with a Web Audio DSP state swap:
- **Audio DSP Pacing:** Instantly clamp stereo width to near-zero (addressing the 0.122 narrowness flaw deliberately to induce claustrophobia), high-pass strip all air frequencies above 4kHz, and introduce a low-frequency wet convolution drone that mimics ringing ears in a hollowed-out landscape.
- **Camera & Lighting Framing:** Lock the camera's FOV into a slow, breathless downward drift, while shifting directional light parameters in `worldBuilder.ts` to harsh, low-angle, high-contrast shadows that expose the raw geometry of defeat rather than flat, uniform brightness.
- **HUD Disgust Cue:** Remove vibrant ability indicators and replace them with a creeping, desaturated vignette via `hud.ts` that pulses at a sluggish, post-exhaustion heart rate (35 BPM).

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/divineShaders.ts` or `src/game/worldBuilder.ts` to implement a dynamic ambient lighting contrast multiplier and desaturation uniform triggered when the *Roudra Rasa* combat state switches to *Bibhatsa Rasa*, deepening shadow contrast to fix flat lighting across landscape obstacles.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
Implement a Canvas composite-operation color-grading pass that instantly desaturates the game viewport into a chalky, blood-drained sepia tone alongside a sluggish, drooping camera screen-shake decay when entering post-battlefield exploration.

## 2026-12-27 22:12 UTC — Pacing the psychological recovery window between Bibhatsa Rasa disgust and Shanta Rasa peace in post-war Dvapara Yuga exploration (curiosity d8 p88)

1. **Core Insight**
Moving the player from the oppressive, visceral revulsion of *Bibhatsa Rasa* (post-war Kurukshetra carnage) into the profound stillness of *Shanta Rasa* requires an intentional psychological recovery window, modeled after cinematic breath-holds and acoustic decompression. Instead of an abrupt tonal snap, the transition demands a deliberate attenuation of spatial audio frequencies (cutting the muddy low-mids and introducing high-frequency "air" for wind and open skies), combined with a slow, stabilizing camera focal-length expansion. By clearing out the sensory clutter—fading aggressive UI and lowering contrast—the engine allows the player's cognitive load to reset from survival-driven disgust to meditative acceptance of cosmic impermanence in post-war Dvapara Yuga.

2. **Concrete Implementation Pattern**
Translate this psychological decompression into engine parameters by implementing a gradual sensory washout:
- **Audio DSP (`src/game/audio.ts`)**: When entering a Shanta zone, apply a low-pass filter sweep while simultaneously widening stereo panning and injecting a delicate, high-frequency procedural air layer (pink noise filtered above 8kHz) to counteract the narrow 0.122 stereo width flaw.
- **Camera & Lighting (`src/game/worldBuilder.ts` & `src/main.ts`)**: Smoothly ramp down uniform ambient intensity, increase shadow contrast, and widen the field of view (FOV) from a claustrophobic 45° to a contemplative 65°, letting the desolate yet vast landscape breathe.
- **HUD (`src/ui/hud.ts`)**: Dissolve all combat readiness indicators and minimap markers over a 4-second linear interpolation window, leaving only subtle, low-frequency pulse markers for meditative checkpoints.

3. **Immediate Task for DharmaVerse (3D)**
In `src/game/audio.ts`, implement a `transitionToShantaRasa(durationMs)` method that sweeps the Master BiquadLowPassFilter cutoff from 800Hz to 18000Hz, widens stereo spatializer azimuths, and introduces a subtle, low-gain high-frequency air stream to relieve the 98.1% low-mid spectral concentration.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
In the 2D canvas rendering loop, introduce a post-processing color-grading step that desaturates blood-red and bile-yellow chromatic channels over a 3-second window, replacing them with cooling slate-blue and ash-grey tones while fading out active combat button HUD overlays to signal the onset of Shanta Rasa.

## 2026-12-27 22:40 UTC — Mapping Shanta Rasa (Peace) and Adbhuta Rasa (Wonder) to expansive low-clutter audio-visual breathing room (curiosity d5 p85)

1. **Core Insight**
Transitioning from post-war recovery to *Shanta Rasa* (Peace) and *Adbhuta Rasa* (Wonder) requires absolute low-clutter breathing room—contrasting against prior lessons on high-density chaos or raw post-battle disgust by systematically stripping away visual noise and widening acoustic stereo fields. Drawing from foundational cinematic composition and ambient soundscape theory, true awe is engineered by expanding scale through negative space, dropping ambient light uniformity to restore deep shadow contrast, and unmuting high-frequency stereo width so ambient whispers breathe across the soundstage rather than collapsing to mono.

2. **Concrete Implementation Pattern**
To achieve this in low-VRAM constraints without heavy assets, we decouple *Adbhuta Rasa* from particle clutter: scale is conveyed via stark, low-poly silhouette framing against a sweeping gradient horizon with high shadow contrast, avoiding flat uniform ambient lighting. Aurally, we widen the stereo field from the current 0.095 narrow span to 0.65+ using phase-offset procedural delay lines on high-frequency resonance, while shifting sub-bass energy away from the clogged 97.5% low-mid band down into true sub-bass rumbles (<60Hz) to give the landscape physical resonance.

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/audio.ts` to implement a dedicated `playShantaAdbhutaSoundscape()` method utilizing a stereo spreader node (dual panner nodes with opposing azimuth offsets) and a low-frequency oscillator filter sweep that drops sub-bass concentration from the low-mid muddy spectrum into a clean <60Hz rumble when entering serene architectural sectors.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
Implement an atmospheric canvas clearing pass in the 2D renderer that reduces active sprite draw calls by 70% during *Shanta Rasa* narrative interludes, substituting dense environmental clutter with slow-panning, high-contrast silhouette layers and wide-panned ambient oscillator frequencies to induce a psychological sense of vast, open calm.

## 2026-12-28 02:07 UTC — Balancing Adbhuta Rasa visual scale with integrated AMD Radeon 0.5GB VRAM draw-call budgets (curiosity d6 p90)

1. **Core Insight**
Adbhuta Rasa (Wonder) in mythic scale fails on 0.5GB VRAM AMD integrated hardware when rendered via brute-force geometry or high-frequency full-screen post-processing overlays. By treating scale as a *framing and contrast problem* rather than a vertex-density problem—using low-frequency silhouette occlusion, minimalist fog-distance gradient stepping, and wide stereo acoustic expansion—we induce visceral awe while maintaining sub-15ms frame times. Moving past prior lessons on low-clutter breathing room, we now couple visual scale directly to the hardware's fill-rate limits by utilizing single-pass vertex-shader skybox/horizon warping instead of heavy multi-layered particle systems.

2. **Concrete Implementation Pattern**
To evoke cosmic grandeur without triggering VRAM thrashing or draw-call overhead, implement a lightweight procedural horizon-glow and fog gradient in `src/game/divineShaders.ts` that shifts the color temperature dynamically based on vertical camera pitch. Pair this visual openness with an immediate audio-spatial widening technique in `src/game/audio.ts`: un-sum the stereo field by injecting a phase-offset delay line across high-frequency procedural resonance tails, expanding stereo width from the current narrow 0.095 baseline out to 0.65. This simultaneous transition from flattened, uniform ambient lighting to vast chromatic depth mimics monumental epic architecture.

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/divineShaders.ts` to implement a lightweight, low-VRAM horizon-gradient vertex shader that replaces uniform ambient flat-shading with a vertical atmospheric density ramp, providing massive scale contrast for Adbhuta Rasa vistas without adding geometry.

4. **Immediate Task for Yuga Chronicles (2D)**
Implement a dynamic layer-parallax scaling function on the 2D HTML5 Canvas renderer that separates distant divine monolithic backdrops from mid-ground action by shifting alpha gradients based on vertical scrolling velocity, reinforcing visual depth without consuming extra texture memory.

## 2026-12-28 09:45 UTC — Cognitive load management during multi-touch combat sequences in low-RAM environments (curiosity d4 p85)

1. **Core Insight**
Managing cognitive load during multi-touch combat sequences in low-RAM environments requires offloading working memory from visual channels to temporal-auditory channels, preventing CPU/GPU pipeline saturation on 0.5 GB VRAM integrated hardware. By leveraging Gestalt grouping principles (proximity and similarity) combined with rhythmic auditory telegraphing (anchored in classical Indian Tala structures), the brain processes high-density threat clusters as unified macro-patterns rather than individual frantic sprites. This ensures that chaotic Dvapara Yuga mass engagements remain tactically readable without increasing draw calls or cluttering the low-resolution viewport.

2. **Concrete Implementation Pattern**
Translate multi-touch input and spatial threat data into structured rhythmic cues via the Web Audio API while dynamically culling non-essential particle updates. When multiple melee entities converge in a Dvapara Yuga skirmish, group their visual updates into staggered frame-slices using a lightweight requestAnimationFrame scheduler, while mapping incoming touch gestures to distinct pitch-shifted audio pulses that corroborate tactile feedback. This keeps the UI minimal, drops unnecessary DOM reflows, and replaces costly high-frequency visual flash alerts with low-overhead frequency modulation.

3. **Immediate Task for DharmaVerse (3D)**
Implement a lightweight spatial culling loop in `src/engine.ts` that throttles non-active distance entity matrix updates to 15fps when active multi-touch input count exceeds 2, protecting the 0.5 GB VRAM budget during heavy tactical encounters.

4. **Immediate Task for Yuga Chronicles (2D)**
Update touch-action event handling in the 2D input layer to bind virtual thumbstick coordinates with a strict circular deadzone, eliminating edge-of-screen swipe-out cancellations during multi-touch combat sequences on Android browsers.

## 2026-12-28 20:48 UTC — Auditory chunking as a cognitive load bypass during high-density Dvapara Yuga projectile barrages (curiosity d5 p90)

1. **Core Insight**
During high-density Dvapara Yuga projectile barrages—such as multi-tiered celestial arrow volleys—cognitive overload shatters player reaction times unless auditory chunking groups individual projectiles into rhythmic, macro-perceptual bursts. By mapping high-frequency transient hits into composite polyrhythmic clusters using Web Audio synthesis, the brain parses an overwhelming visual storm as a singular patterned threat rather than tracking dozens of chaotic data points. Building directly upon our prior work with Doppler frequency shifts and Chakra Vyuha rotation rates, this auditory grouping reduces working memory strain on low-RAM hardware without needing expensive particle physics or high-fidelity geometry.

2. **Concrete Implementation Pattern**
Instead of triggering an isolated sound effect for every incoming projectile during a Dvapara Yuga chariot clash, the audio engine aggregates projectiles into a spatialized sub-group (e.g., groups of four), firing a single composite sound event with a modulated harmonic filter sweep. In `src/game/audio.ts`, we expand our stereo panning and routing logic to dynamically widen the soundstage (addressing the current narrow 0.161 stereo width flaw) and introduce high-shelf air register boosts on impact nodes to pull players out of the muddy 97.9% low-mid spectral dominance zone.

3. **Immediate Task for DharmaVerse (3D)**
Fix the unused variable compiler warning in `src/game/audio.ts` (where `finalTarget` caused a previous build failure) and add a lightweight grouping function that batches rapid-fire Dvapara Yuga projectile audio events into single synthesized polyrhythmic bursts with expanded stereo width.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
Implement a lightweight auditory manager in the 2D canvas architecture that throttles projectile sound triggers into rhythmic audio bursts during heavy on-screen enemy archer attacks, preventing audio buffer saturation and keeping player focus razor-sharp.

## 2026-12-28 23:00 UTC — Using micro-silence gaps between Dvapara Yuga projectile cluster bursts to reset player reaction latency (curiosity d6 p95)

1. **Core Insight**
Building on auditory chunking, micro-silence gaps (20–50ms zero-amplitude attenuation frames) injected between rapid Dvapara Yuga projectile cluster bursts clear working memory registers without triggering sensory deprivation or breaking combat flow. By puncturing relentless auditory density with micro-pauses before high-velocity volleys, the human brain’s central executive network resets refractory reaction periods, mitigating input lag perception and decision paralysis under extreme visual clutter on 0.5 GB VRAM hardware.

2. **Concrete Implementation Pattern**
In `src/game/audio.ts`, manage projectile cluster scheduling via a rhythmic envelope pattern where every 4th burst is succeeded by a 35ms master-gain ducking window to zero, aligning with a stark visual strobe frame in `src/game/divineShaders.ts`. This leverages psychological temporal framing—borrowed from suspense cinema editing cuts—allowing players to mentally catalogue incoming cluster vectors and execute precision defensive dodges rather than panic-spamming inputs.

3. **Immediate Task for DharmaVerse (3D)**
Implement a micro-silence scheduler inside the Web Audio synthesis loop that inserts 30ms attenuation intervals between Dvapara Yuga projectile barrages, reducing low-mid frequency masking to give room for spatial panning cues.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
Update the 2D projectile burst emitter loop to drop audio volume to zero for exactly two frames between multi-shot volleys, updating the active touch state handler to clear buffered ghost inputs during this exact clearance window.

## 2026-12-29 02:03 UTC — Psychological refraction windows in multi-stage Dvapara Yuga ranged combat encounters (curiosity d7 p92)

1. **Core Insight**
Psychological refraction windows in multi-stage Dvapara Yuga ranged combat (such as complex archer duels or celestial astras) exploit the cognitive refractory period—the brief neurological delay during which the player's brain processes high-velocity visual trajectories before being able to issue a motor response. By introducing micro-oscillations in projectile tracking speed *just* inside this threshold, we force a perceptual double-take, heightening tactical tension without inflating VRAM draw calls or breaking low-end frame pacing.

2. **Concrete Implementation Pattern**
Translate this cognitive refraction window into an audio-visual cadence: as a ranged projectile enters the final 30% of its trajectory toward the player's chariot, subtly notch down the audio high-mids while introducing a sharp, 15ms stereo pan shift. This acts as an acoustic prism, separating the incoming threat vector from ambient battle din and giving the player's auditory cortex a clean spatial anchor to execute a split-second dodge or parry decision.

3. **Immediate Task for DharmaVerse (3D)**
Implement spatial panning and high-frequency filtering inside `src/game/audio.ts` for incoming Dvapara Yuga ranged projectiles, mapping stereo coordinates directly to relative projectile positions without exceeding the 0.5GB VRAM budget or spawning heavy audio nodes.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
Add a visual "refraction flash"—a single-frame color inversion or chromatic aberration ripple on the canvas context—whenever a multi-stage ranged projectile transitions between acceleration phases, signaling the cognitive window to the player.

## 2026-12-29 04:13 UTC — Neurological cueing of Dvapara Yuga chariot wheel rotation speed as a subconscious pacing meter for ranged attack intervals (curiosity d8 p92)

1. **Core Insight**
By tying the angular velocity of Dvapara Yuga chariot wheel rotation directly to projectile attack cadence and rhythmic audio triggers, the player's vestibular and visual systems naturally synchronize with the combat tempo. This subconscious pacing meter bypasses cognitive load by transforming physical motion into an intuitive predictive cue for ranged engagement windows. Advancing beyond static multi-stage refraction, this dynamic wheel-speed entrainment conditions the player to anticipate attack bursts purely through rotational inertia and sound-wave frequency shifting.

2. **Concrete Implementation Pattern**
Map the chariot wheel's angular rotation speed ($\omega$) inside `engine.ts` to both the visual spin animation rate and a Web Audio pitch/tempo modulator in `audio.ts`. As $\omega$ accelerates during tactical maneuvers, scale the frequency of low-mid rolling rumble effects and shorten the time interval between auto-fired ranged projectiles. To counteract our current narrow stereo width (0.165) and low-mid spectral congestion (93.7%), pan the wheel audio subtly across the stereo field based on lateral screen coordinates, freeing up high-frequency headroom for crisp projectile release transients.

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/audio.ts` to accept a chariot wheel rotation velocity parameter, dynamically modulating playback rate and panning for rolling sound effects to establish a subconscious spatial pacing meter for ranged attacks.

4. **Immediate Task for Yuga Chronicles (2D)**
Implement a canvas-based rotating chariot wheel sprite in the 2D render loop whose angular velocity visually dictates the telegraphing flash duration for upcoming enemy projectile barrages.

## 2026-12-29 07:41 UTC — Vestibular entrainment and player reaction time compression during high-speed Dvapara Yuga chariot maneuvers (curiosity d9 p95)

1. **Core Insight**
Vestibular entrainment during high-speed Dvapara Yuga chariot maneuvers relies on rhythmic optical flow and micro-stutter temporal anchoring to compress player reaction times without inducing motion sickness. By synchronizing peripheral motion vectors with periodic low-frequency audio transients (avoiding mono constraints), the brain anticipates lateral G-force shifts, narrowing the cognitive window required to execute defensive or offensive timing inputs.

2. **Concrete Implementation Pattern**
To simulate visceral velocity on an integrated AMD Radeon (0.5 GB VRAM) without heavy post-processing pipelines, we apply a lightweight chromatic aberration and dynamic field-of-view pulse driven by chariot speed uniforms. Simultaneously, we map audio panners to wide stereo channels (pushing away from the current 0.11 narrow width) to establish spatial lateralization of wheels tearing across the Kurukshetra terrain, using brief psychoacoustic frequency sweeps in the upper-mid range to cue impending directional turns.

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/divineShaders.ts` or `src/game/engine.ts` to inject a lightweight vertex-level radial stretch uniform tied to chariot velocity vectors, simulating high-speed vestibular tunnel vision without multi-pass render targets.

4. **Immediate Task for Yuga Chronicles (2D)**
Implement a canvas-space parallax velocity filter that accelerates background tile strips non-linearly during rapid dash states, paired with an instantaneous screen-shake decay curve that mirrors acute vestibular acceleration.

## 2026-12-29 12:29 UTC — Psychological framing of speed vs control during Arjuna's chariot navigation under multi-vector projectile pressure (curiosity d10 p95)

1. **Core Insight**
When navigating high

## 2026-12-29 12:40 UTC — Mapping stereo field width expansion (0.122 to 0.85) to player panic response curves during high-stakes mythological encirclement events (curiosity d8 p85)

1. **Core Insight**
Mapping stereo field width expansion dynamically from 0.122 to 0.85 during high-stakes Dvapara Yuga encirclement events leverages psychoacoustic startle responses and spatial disorientation to simulate cognitive overload. As enemy density and threat vectors converge on the player's chariot, widening the stereo panorama forces the auditory cortex to track peripheral sound sources across a broader binaural arc, replicating the hyper-vigilant tunnel-vision-to-panic transition described in epic combat accounts. This technique bypasses intellectual processing by weaponizing phase correlation shifts to induce visceral claustrophobia followed by sudden spatial exposure.

2. **Concrete Implementation Pattern**
To execute this under strict 0.5 GB VRAM and lightweight Web Audio constraints, tie the master stereo panner's width parameter directly to the normalized proximity vector of surrounding hostile combatants in `src/game/audio.ts`. When encirclement pressure crosses a threshold ($>0.7$), interpolate the panning spread from a centered $0.122$ box to a wide $0.85$ field, simultaneously dropping mid-frequency reverb tails to isolate dry, threatening spatial cues. Complement this audio widening with a subtle chromatic aberration pulse and HUD vignette constriction in `src/ui/hud.ts`, creating a synchronized sensory convergence that forces the player to rely on spatial audio cues rather than visual clutter.

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/audio.ts` to implement a dynamic stereo width expansion function that scales the separation of multi-vector combat audio cues from 0.122 to 0.85 based on active enemy proximity metrics.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
Implement a dynamic canvas audio-visual flash filter in Yuga Chronicles that scales screen-edge vignette intensity inversely with simulated stereo field expansion during multi-directional projectile encirclement.

## 2026-12-29 15:18 UTC — Modulating binaural phase offsets during Dvapara Yuga chariot wheel grinding to heighten speed perception without increasing frame rate (curiosity d9 p95)

1. **Core Insight**
Building upon prior vestibular entrainment and pitch-speed cueing work, we exploit the auditory *precedence

## 2026-12-29 21:11 UTC — Balancing cognitive load during the transition from Shanta Rasa back to operational duty in Dvapara Yuga (curiosity d9 p85)

1. **Core Insight**
Transitioning player focus from *Shanta Rasa* (profound serenity, post-conflict equilibrium, or contemplative stillness) back to tactical *Rudra* or *Veera Rasa* (operational fury/heroism) in Dvapara Yuga requires a calculated cognitive "re-anchoring." If the shift is instantaneous, it induces sensory whiplash and player disorientation; if too sluggish, it breaks engagement. By utilizing graduated audio-visual pacing—specifically widening the ultra-narrow stereo field (currently stuck at ~0.134) in tandem with a deliberate sub-bass frequency sweep—we safely guide the player's working memory out of deep meditative stillness and back into the rigorous tactical calculations required on the Kurukshetra battlefield.

2. **Concrete Implementation Pattern**
To engineer this cognitive transition without exceeding our 0.5 GB VRAM target on AMD Radeon hardware, we manipulate the Web Audio API and HUD element opacity simultaneously. Over a 1.2-second window (matching cinematic cut-to-action framing), we interpolate the master stereo width from a mono-like 0.15 up to a combat-ready 0.75, while injecting a low-pass filter sweep on the ambient channel to restore presence frequencies (starved at 95.6% low-mids). Simultaneously, the UI fades in tactical indicators via lightweight CSS/Canvas class transformations, ensuring the player's prefrontal cortex re-engages with threat assessment rather than static contemplation.

3. **Immediate Task for DharmaVerse (3D)**
Implement a smooth transition function in `src/game/audio.ts` that scales the stereo width and adjusts EQ filter cutoff coefficients over time when shifting state from *Shanta* meditation zones to active Dvapara Yuga chariot combat.

4. **Immediate Task for Yuga Chronicles (2D)**
Build a lightweight Canvas HUD state-transition manager that gracefully slides tactical cooldown counters into view over 30 frames when breaking out of resting inventory/dialogue screens.

## 2026-12-30 02:40 UTC — Neurological gating of cognitive load during the shift from Shanta Rasa to tactical decision-making in Dvapara Yuga (curiosity d10 p94)

1. **Core Insight**

## 2026-12-30 11:50 UTC — Modulating audio stereo width and phase-offset delays to correct narrow soundscapes during high-wonder atmospheric shifts (curiosity d7 p85)

1. **Core Insight**
To cure the identified narrow stereo collapse (0.121 width) during *Adbhuta Rasa* (wonder) atmospheric shifts in Dvapara Yuga, we must dynamically decouple psychoacoustic phase-offset delays from static pan nodes. By applying a Haas-effect micro-delay (15–35ms) paired with decorrelated mid-side stereo widening on temple bells and divine *Astra* activation cues, we trick the auditory cortex into perceiving an expansive, cavernous acoustic space without allocating extra CPU or VRAM overhead. This preserves precious cycles on the integrated AMD Radeon GPU while satisfying the listener's innate neurological expectation of architectural vastness.

2. **Concrete Implementation Pattern**
Translate this into a lightweight Web Audio DSP routine inside `src/game/audio.ts`: split the mono divine sound source into Mid and Side components using simple summing/differencing, attenuate the Side channel dynamically based on player wonder states, and route them through asymmetrical delay nodes. Pair this audio expansion visually with a subtle cinematic camera FOV pulse (expanding from 60 to 63 degrees over 400ms) to synchronize vestibular and auditory expansion during critical Dvapara Yuga revelatory moments.

3. **Immediate Task for DharmaVerse (3D)**
Implement a dynamic stereo width multiplier and micro-delay stage inside `src/game/audio.ts` that scales with active *Adbhuta Rasa* environmental triggers, forcing the active stereo field out of its 0.121 mono collapse toward a rich 0.75 spatial width.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
In the 2D audio manager, map player proximity to divine artifacts to an exponential stereo-panning function using balanced balance-nodes, ensuring off-screen *Astra* activations cue directional spatial awareness across mobile/desktop stereo outputs.

## 2026-12-30 19:28 UTC — Balancing upper harmonic shimmer and air bands (0% to 15%) in Web Audio biquad filters to prevent ear fatigue during extended Dvapara Yuga temple sequences (curiosity d8 p92)

1. **Core Insight**
To eliminate listener ear fatigue during prolonged Dvapara Yuga temple or assembly hall sequences (such as strategic councils in Hastinapura), high-frequency air bands (12kHz–20kHz) must be dynamically managed via a high-shelf biquad filter rather than left statically unpopulated or excessively bright. Prolonged exposure to raw upper harmonic shimmer overstimulates the cochlea's basal membrane, inducing psychological exhaustion that contradicts the contemplative, measured weight of *Shanta* and *Vira Rasa*. By applying a gentle, context-aware attenuation (capping upper-band energy at 5–12% relative total spectral weight) coupled with subtle psychoacoustic saturation, we preserve the ethereal resonance of sanctum bells and conches without triggering auditory overload on integrated hardware.

2. **Concrete Implementation Pattern**
In `src/game/audio.ts`, instantiate a Web Audio `BiquadFilterNode` set to `highshelf` with its frequency mapped between 10kHz and 14kHz, and gain dynamically adjusted from -3dB to +1.5dB depending on the active spatial geometry (wider stone halls vs. intimate chambers). Pair this with a low-overhead runtime envelope follower that eases high-frequency gain changes over 400ms during audio state transitions, preventing abrupt high-end pops that pierce player focus during extended tactical dialogue sequences.

3. **Immediate Task for DharmaVerse (3D)**
Implement dynamic high-shelf biquad filtering in `src/game/audio.ts` to tame upper harmonic shimmer in temple environments, ensuring air-band energy remains safely capped to prevent auditory fatigue during long strategic sessions.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
Update the 2D audio mixer loop in Yuga Chronicles to apply a parallel gentle high-frequency roll-off on ambient temple tracks when UI menus or council screens are active, maintaining a clear separation between crisp UI feedback blips and lush background soundscapes.

## 2026-12-31 01:01 UTC — Mapping psychoacoustic spectral balance transitions between Dvapara Yuga court assemblies and battlefield reverberation spaces (curiosity d9 p90)

1. **Core Insight**
Transitioning spatial acoustics from the confined, stone-and-velvet dampening of a Dvapara Yuga court assembly to the open-air, infinite impulse decay of a Kurukshetra battlefield requires a psychoacoustic dynamic impulse-response crossfade. By simultaneously widening the stereo correlation coefficient and shifting the high-mid spectral centroid from 1.2 kHz (stone-arch chamber resonance) to 4.5 kHz (wind-torn chariot plumes), we bypass the current 94.8% low-mid spectral muffle without triggering high-frequency ear fatigue. This acoustic shift leverages the human brain's interaural time difference (ITD) processing to instantly convey spatial scale and tactical tension.

2. **Concrete Implementation Pattern**
In `src/game/audio.ts`, implement a real-time DSP transition curve that links court-to-battlefield state changes to Web Audio API biquad filter nodes and stereo panner spread parameters. When entering the battlefield state, widen the stereo separation vector from 0.129 to 0.75 via a phase-decorrelated dual-delay node, while boosting the air band (10 kHz to 16 kHz) by +3 dB to counteract the flat spectral balance. Simultaneously, apply an exponential decay envelope to simulate the loss of early architectural reflections, forcing the player's cognitive apparatus to rely on dynamic directional cues for incoming threats.

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/audio.ts` to add a dynamic court-to-battlefield DSP transition helper that widens stereo width from 0.129 to 0.75 and scales high-mid frequency filters to eliminate the 94.8% low-mid spectral dominance.

4. **Immediate Task for Yuga Chronicles (2D Canvas Combat)**
Implement a Canvas-based spatial audio visualizer HUD indicator in `src/ui/hud.ts` that maps real-time stereo panning and frequency balance (sub-bass vs. air band) to an expanding particle ring during high-intensity Dvapara Yuga weapon impacts.

## 2026-12-31 09:21 UTC — Psychoacoustic masking thresholds during simultaneous Dvapara Yuga conch shell blasts and chariot axle screeching (curiosity d10 p88)

1. **Core Insight**
Simultaneous Dvapara Yuga conch shell blasts (*Panchajanya*) and hardened iron chariot axle screeches create destructive psychoacoustic masking across the 250Hz–2.5kHz critical band, wiping out vocal intelligibility and spatial awareness. By engineering dynamic downward sidechain compression mapped to spectral centroid shifts rather than raw amplitude, we preserve the piercing upper-mid harmonics of the conch while carving a surgical notch for chariot friction noise. This psychological relief mechanism prevents auditory fatigue on low-RAM integrated AMD Radeon hardware without requiring heavy multi-tap convolution reverbs.

2. **Concrete Implementation Pattern**
In `src/game/audio.ts`, implement a real-time Web Audio API biquad filter chain linked to an explicit spectral sidechain node. When the conch blast transient triggers, instantly duck the 1.2kHz–3.5kHz band of the chariot axle screech buffer by -12dB using a fast 5ms attack and 120ms release curve, while simultaneously boosting the conch's air band (8kHz+) by +3dB. This structural audio layering trick fools the player's cochlea into perceiving both sounds at maximum volume without actual RMS clipping or stereo phase cancellation.

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/audio.ts` to implement spectral masking ducking for simultaneous Dvapara Yuga conch triggers and axle screech loops, ensuring the stereo width metric rises cleanly above the current 0.15 baseline.

4. **Immediate Task for Yuga Chronicles (2D)**
Update the Canvas 2D audio manager to dynamically lower the volume of continuous chariot grinding tracks when combat conch sound effects fire, preventing the high-density mid-frequency pileup on low-power mobile/PC runtimes.

## 2026-12-31 17:52 UTC — Psychoacoustic separation of Dvapara Yuga war conches from iron chariot friction using dynamic mid-band sidechain compression (curiosity d11 p95)

1. **Core Insight**
To maintain perceptual clarity between Dvapara Yuga war conches (*Panchajanya*/*Devadatta*) and iron chariot friction (*nemis*) without introducing artifacts on an integrated AMD Radeon (0.5 GB VRAM), we implement a dynamic mid-band sidechain compression node within the Web Audio graph. Because the low-mid spectrum (95.7% energy weight) heavily masks transient presence, driving a fast-release compressor via sidechain input from the conch's upper-formant frequencies dynamically carves a precise notch in the chariot axle's 1.2 kHz – 2.5 kHz resonant zone. This preserves the iron-screech mechanical tension while allowing the sacred conch's piercing psychoacoustic impact to cut cleanly through the mix without mono-summing cancellation or GC-heavy audio node re-allocations.

2. **Concrete Implementation Pattern**
Translate this psychoacoustic carving into low-overhead Web Audio DSP by reusing a single pre-allocated `DynamicsCompressorNode` and a dedicated `BiquadFilterNode` sidechain bandpass filter within `src/game/audio.ts`. When a Dvapara Yuga battle sequence triggers a conch blast, route its signal to the sidechain input of the chariot friction sub-mix. Ensure release curves are tuned (e.g., 120ms) to prevent audio pumping, keeping the stereo width wide and avoiding the narrow 0.147 mono-summed collapse observed in telemetry.

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/audio.ts` to instantiate a persistent sidechain compression network for Dvapara Yuga battlefield audio channels, ensuring zero dynamic node allocation during real-time chariot charges.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
Implement a lightweight canvas visualizer response hook in `src/main.ts` that triggers screen-space micro-shake or chromatic aberration sync'd to the sidechain compression gain reduction envelope during intense Dvapara Yuga conch-and-chariot clashes.

## 2026-12-31 23:31 UTC — Psychoacoustic balance of Dvapara Yuga bowstring twangs against iron chariot friction using sidechain ducking (curiosity d12 p88)

1. **Core Insight**
Building strictly on prior mid-band sidechain compression work, this lesson targets the psychoacoustic frequency congestion where Dvapara Yuga bowstring twangs (fundamental transients around 1.2kHz–3.2kHz) clash directly against the coarse iron chariot friction and axle screeches (harsh abrasive harmonics spanning 800Hz–4.5kHz). By implementing frequency-conscious sidechain ducking via a zero-allocation Web Audio biquad filter chain in `src/game/audio.ts`, the bowstring’s sharp martial release transient cleanly carves through the continuous metallic grind without raising overall master bus gain or triggering ear fatigue.

2. **Concrete Implementation Pattern**
To achieve this on the low-VRAM AMD integrated GPU/CPU target without garbage collection spikes, pre-allocate a lightweight dynamics compressor node coupled to a dedicated bandpass sidechain filter node for the chariot audio bus. When a Dvapara Yuga bowstring trigger event fires, transiently attenuate the 1kHz–3.5kHz band of the iron chariot friction loop by 4.5dB with a snappy 2ms attack and 45ms release, widening the perceived stereo soundstage away from the mono-clogged 96.1% low-mid puddle observed in current audio telemetry.

3. **Immediate Task for DharmaVerse (3D)**
Implement sidechain ducking between the bowstring release sound generator and the iron chariot friction bus in `src/game/audio.ts`, routing the ducked audio through pre-allocated biquad filters to protect the 0.5 GB VRAM / CPU headroom.

4. **Immediate Task for Yuga Chronicles (2D)**
Map touch-release weapon draw vectors in `src/game/engine.ts` to trigger synchronized multi-channel audio events that apply equivalent amplitude envelope ducking to background metallic environment loops.

## 2027-01-01 06:46 UTC — Psychoacoustic phase-decorrelation techniques for widening Dvapara Yuga drone busses without increasing memory footprint (curiosity d13 p92)

1. **Core Insight**
Widening Dvapara Yuga drone busses (such as the Tanpura and atmospheric reverb returns) on ultra-tight hardware requires zero extra VRAM or buffer allocations by exploiting psychoacoustic precedence (Haas effect) and phase decorrelation via static sample-delay taps and inverted all-pass filter networks. Rather than doubling voice counts or instantiating expensive spatial panner nodes, offsetting left and right channel biquad filter cutoff frequencies by micro-cents combined with a 15–25ms inter-channel delay tricks the auditory cortex into perceiving an expansive, immersive court/temple space while maintaining a near-zero memory footprint and pristine mono-compatibility.

2. **Concrete Implementation Pattern**
In `src/game/audio.ts`, intercept the master drone bus before summing to destination. Split the signal into a stereo pair using two parallel `DelayNode` instances with differing micro-delays (e.g., Left: 0ms, Right: 18ms) and apply subtle, opposing biquad filter frequency tweaks. Pair this audio width expansion with narrative pacing in Dvapara Yuga assembly scenes—as high-tension counsel unfolds, dynamically automate the stereo width coefficient outward from 0.15 to 0.75, matching the psychological expansion of the assembly hall's perceived architectural scale without a single extra asset allocation.

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/audio.ts` to implement a zero-allocation stereo phase-decorrelation decorator for the Dvapara Yuga drone bus using micro-delay taps and biquad split-frequency filtering.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
In the 2D sound manager, implement a lightweight pseudo-stereo pan mapper that shifts weapon-clash and conch sample playback buffers across left/right HTML5 Web Audio gain nodes based on player coordinate offsets, widening the 2D soundstage without extra decoder overhead.

## 2027-01-01 23:33 UTC — Thermal-aware multi-band transient shaping for Dvapara Yuga conch shell battle-horns under CPU throttling (curiosity d14 p90)

1. **Core Insight**
To maintain psychological dread during heavy CPU throttling without starving the 7.4 GB RAM or 0.5 GB VRAM, Dvapara Yuga (Mahabharata) conch shell battle-horns require thermal-aware multi-band transient shaping. As frame rates degrade under massive troop calculations, dynamically modulating the attack and sustain coefficients of a lightweight Web Audio multi-band envelope processor preserves the perceived sonic punch of the conch without allocating new buffer nodes. By shifting energy away from thermally choked low-mid frequencies (which currently saturate at 95.9% in telemetry) toward high-presence transient triggers, the audio engine tricks the player's brain into feeling continuous battlefield pressure despite severe hardware stutter.

2. **Concrete Implementation Pattern**
Implement a zero-allocation transient shaper in `src/game/audio.ts` that checks system performance metrics (or mock thermal state via `performance.now()` frame delta spikes). When frame times exceed 33ms (dropping below 30 FPS), ramp down the sustained low-mid envelope follower coefficient while boosting the high-frequency attack multiplier. In terms of *Rasa*, this sudden transient crispness amidst visual stutter mimics *Bhayanaka* (terror) and *Rudra* (fury)—the sudden piercing blast of Panchajanya or Devadatta cutting through the chaotic noise of Kurukshetra.

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/audio.ts` to include a thermal-aware transient shaping updater function that adjusts existing Web Audio biquad and gain node parameters in-place based on frame-rate delta, ensuring no dynamic node creation occurs during runtime.

4. **Immediate Task for Yuga Chronicles (2D)**
Update the 2D Canvas audio controller in Yuga Chronicles to scale synthetic conch shell attack envelope durations down when mobile/browser CPU throttling events trigger execution delays, preserving punchy feedback during rapid weapon-swap actions.

## 2027-01-02 06:00 UTC — Psychoacoustic balance of Dvapara Yuga war conch high-frequency transients against thermal-induced low-pass filtering (curiosity d15 p95)

1. **Core Insight**
To bypass AMD integrated thermal throttling (0.5 GB VRAM / 7.4 GB RAM constraints) while resolving the severe low-mid frequency masking (95.9% spectral weight) and flat stereo image (0.12 width), we introduce a zero-allocation, temperature-scaled dynamic high-shelf boost. As the CPU thermal state climbs under Kurukshetra Dvapara Yuga battlefield load, we dynamically tilt high-frequency biquad filter coefficients above 6 kHz—recovering the brilliant, piercing metallic transients of Panchajanya or Devadatta war conches without spawning new heap memory or triggering garbage collection spikes.

2. **Concrete Implementation Pattern**
Translate this psychoacoustic air recovery into Web Audio graph manipulation inside `src/game/audio.ts`. Instead of instantiating new filter nodes or panner nodes per blast (which collapses stereo width to 0.12 and starves the 7.4 GB RAM budget), maintain a persistent, pre-allocated `BiquadFilterNode` (type `'highshelf'`, frequency set to 6500 Hz) and a `StereoPannerNode` (pan randomized between -0.6 and +0.6 per conch call). Scale the filter's `.gain` property directly from the thermal throttling sensor metric (0.0 to 1.0), injecting +3dB to +6dB of air when thermal limits near threshold, instantly restoring acoustic presence and spatial width.

3. **Immediate Task for DharmaVerse (3D)**
In `src/game/audio.ts`, implement a lightweight pre-allocated `StereoPannerNode` and a temperature-scaled high-shelf biquad filter node to widen stereo imaging past 0.12 and lift high-frequency conch transients above the 95.9% low-mid mud.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
In the 2D audio manager, map multi-touch weapon swap frequency rates to an exponential decay envelope on high-pass filter cutoff frequencies, preventing tactile audio clipping during rapid Dvapara Yuga inventory cycling on low-spec hardware.

## 2027-01-02 07:12 UTC — Psychoanalytic balance of Dvapara Yuga war conch high-frequency transients against thermal-induced low-pass filtering (curiosity d16 p92)

1. **Core Insight**
To resolve the severely narrow stereo width (0.162) and extreme lowMid masking (95.6%) identified in the latest Web Audio diagnostics, we must implement psychoacoustic Haas-effect precedence delays coupled with dynamic high-shelf excitation on the Dvapara Yuga war conch busses. By offsetting left and right channel transient arrivals by 12–18ms under zero-allocation buffer conditions, we trick the AMD integrated GPU/CPU pipeline into widening the soundstage without allocating additional memory or triggering thermal throttling.

2. **Concrete Implementation Pattern**
In `src/game/audio.ts`, manage spatial presence by applying a zero-allocation `DelayNode` pair with cross-feed attenuation to the conch shell node graph. Simultaneously, use a lightweight biquad filter configured as a high-shelf boost (+3.5dB at 4.2kHz) to slice through the oppressive lowMid mud, restoring vocal and horn clarity without exceeding the 0.5 GB VRAM / low-power constraints.

3. **Immediate Task for DharmaVerse (3D)**
Update `src/game/audio.ts` to implement zero-allocation Haas-effect stereo widening and high-shelf EQ correction for Dvapara Yuga conch audio nodes, driving stereo width past 0.60.

4. **Immediate Task for Yuga Chronicles (2D Canvas)**
Implement a lightweight canvas visualizer particle response in `src/game/engine.ts` that triggers screen-edge shockwave distortion rings when high-frequency conch transients cross the 4kHz threshold, reinforcing spatial audio cues visually on low-end hardware.
