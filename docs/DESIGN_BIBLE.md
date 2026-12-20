# DharmaVerse — Ramayan & Mahabharat Game Design Bible

> **Vision**: Synthesize the open-world freedom of *GTA V*, the creative block-building of *Minecraft*, the high-stakes mythic combat of *Elden Ring / God of War*, and the large-scale tactical formations of *Total War* into a living, culturally grounded dual-epic universe spanning **Ramayan** and **Mahabharat**.

---

## 1. Benchmark Synthesis — What We Learn & How We Push Beyond

| Reference Game | Signature Pillar | How DharmaVerse Evolves It |
| :--- | :--- | :--- |
| **GTA V** | Seamless open world, vehicles, wanted heat, live radar, instant character/area switch | Dual-epic **Realm Switch** (`Tab`) between coastal Lanka & dawn Kurukshetra, **Royal Chariot (Ratha)** & flying mount traversal, dynamic **Dharma/Threat Heat**, circular radar minimap |
| **Minecraft** | Intuitive voxel placing/breaking, emergent structures | **Ram Setu & Field Fortification** building — floating blessed limestone spans over ocean waves, sacred cedar watchtowers, golden pillars that give allies cover and elevated vantage points |
| **Elden Ring / God of War** | Readable boss attacks, mythic weapons, monumental scale | **Divine Astra Wheel** (`Q`): *Agni Astra* (fire burst), *Vayu Astra* (knockback gale), *Brahmastra* (golden sky beam), *Sudarshan Chakra* (homing radiant disc) + telegraphed boss shockwaves |
| **Total War** | Squad command, formations, morale | Live **Shankha (Conch) Formation Calls** (`F`): *Follow Guard*, *Wedge Charge*, and *Chakravyuh / Shield Ring* — commanding Vanara warriors in Ramayan and Pandava troops in Mahabharat |

---

## 2. The Two Playable Realms (Vertical Slice)

### Realm I — Ramayan: *Bridge to Lanka*
- **Setting**: Sunlit golden coast overlooking turquoise waves, Ayodhya-style shikhara gate, swaying palms, floating limestone bridge gap across the sea, and Lanka's obsidian fortress.
- **Core Loop**:
  1. Explore the coastal camp or mount the **Golden Chariot** (`E`) to race along the beach.
  2. Enter **Build Mode** (`B`) and construct **Ram Setu** across the sea (`1` Limestone, `2` Sacred Cedar, `3` Gold Pillar) to reach Lanka — or cross boldly with chariot boosts.
  3. Rally your **Vanara squad** (`F`) and unleash Astras against **Rakshasa waves** and the towering **Lanka Citadel Guardian** boss.
  4. Build **Dharma** score and clear waves to unlock stronger Astra resonance.

### Realm II — Mahabharat: *Kurukshetra Dawn*
- **Setting**: Sweeping crimson-amber battlefield at sunrise, dust motes, fluttering royal banners, war tents, terrain mounds, rotating concentric **Chakravyuh** formation rings of Kaurava warriors, and sacred lotus pillars.
- **Core Loop**:
  1. Ride the **War Ratha** (`E`) at high speed around the outer Chakravyuh rings with drifting dust trails.
  2. Switch Astras (`Q`) to pierce shields (*Brahmastra*), blast flanks (*Agni*), scatter rings (*Vayu*), or snipe the **Maharathi Boss** (*Sudarshan Chakra*).
  3. Use **Tactical Conch Calls** (`F`) to shift allied **Pandava soldiers** between *Follow*, *Charge*, and *Shield Ring*.
  4. Erect **Sacred Cedar & Gold Barricades** (`B`) directly on the battlefield to reshape choke points.

---

## 3. Technical Architecture (Web 3D Vertical Slice → Full Production)

### Current Stack (`DharmaVerse` v0.1)
- **Renderer**: Three.js (WebGL2), ACES Filmic tone mapping, dynamic hemisphere + directional sun shadows, atmospheric fog, procedural canvas textures, custom wave/particle animations.
- **Language & Build**: TypeScript 5 + Vite 6 (strict typing, zero runtime external asset dependencies).
- **Audio**: Procedural **Web Audio API** synthesizer (Shankha conch shell resonance, bow twang, Astra ignition, block clack, chariot rumble, realm ambient drone, victory chimes).
- **Architecture**:
  - `src/game/types.ts` — Shared immutable contracts, Astra definitions, HUD snapshot interface, control enums.
  - `src/game/textures.ts` — Procedural PBR-style `CanvasTexture` generator (stone, cedar, gold, sand, obsidian, battlefield earth).
  - `src/game/audio.ts` — Procedural Web Audio engine with mute toggle & realm-aware ambience.
  - `src/game/worldBuilder.ts` — Constructs both **Ramayan** & **Mahabharat** environments, animated ocean, palms, temples, tents, banners, Chakravyuh rings, and Ram Setu starter blocks.
  - `src/game/engine.ts` — Fixed-capped simulation loop, third-person camera rig, player + chariot physics, voxel raycast building/breaking, Astra projectiles & sky beams, ally formation AI, Rakshasa/Kaurava & boss state machines, particle pools, minimap projection.
  - `src/ui/hud.ts` — Mythic translucent gold/ivory HUD, GTA-style radar minimap, Astra wheel, Build hotbar, Realm switcher, splash title screen, pause/victory overlays.

### Roadmap to AAA / Next-Gen Scale
1. **Phase 2 — Rich Open World & Quests** (WebGPU / Three.js r170+ or Godot 4 / UE5):
   - Chunked streaming terrain covering Ayodhya → Dandakaranya → Kishkindha → Rameshwaram → Lanka, and Hastinapura → Indraprastha → Kurukshetra.
   - Branching **Dharma Choice System** where sparing, protecting, or challenging NPCs shifts world state, faction respect, and endings.
2. **Phase 3 — Physics & Voxel Destruction**:
   - Structural integrity solver for Ram Setu, wooden forts, and burning arrow ignition.
   - Physics-rigged horses, bow draw tension arcs, ragdoll impact reactions, and chariot drift physics.
3. **Phase 4 — Co-Op & Large Battles**:
   - Instanced crowd rendering (GPU-skinned `InstancedMesh` / compute shaders for 2,000+ warriors).
   - WebRTC/WebSocket co-op multiplayer (2–8 players forming a Rathika + Sarathi crew!).
4. **Phase 5 — Authentic Art, Music & Voice**:
   - Commissioned classical Indian orchestral stems (sitar, tabla, flute, mridangam, shankha), Sanskrit/Hindi/English narration, and motion-captured sword/bow/mace kata.

---

## 4. Controls Reference

| Key / Input | Action |
| :--- | :--- |
| `W A S D` / Arrows | Move / Drive Chariot |
| `Shift` | Sprint / Chariot Boost |
| `Space` | Jump / Chariot Leap |
| `Mouse` (Click canvas) | Aim camera (Pointer Lock) — or drag / `Arrow` fallback |
| `Left Click` | Fire Divine Astra (Combat) / Place Block (Build Mode) |
| `Right Click` | Break Block (Build Mode) / Heavy Dash Pulse (Combat) |
| `Q` | Cycle Divine Astra (*Agni*, *Vayu*, *Brahmastra*, *Sudarshan*) |
| `E` | Mount / Dismount Royal Chariot |
| `B` | Toggle Minecraft-Style Build Mode |
| `1` / `2` / `3` | Select Block (*Limestone*, *Sacred Cedar*, *Gold Pillar*) |
| `F` | Sound Shankha — Cycle Ally Formation (*Follow*, *Charge*, *Shield Ring*) |
| `Tab` | Switch Epic Realm (**Ramayan** ↔ **Mahabharat**) |
| `M` | Toggle Procedural Audio Mute |
| `Esc` | Release Pointer / Pause Menu |
