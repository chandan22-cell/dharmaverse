# DharmaVerse — Project Agent Rules

These rules guide any Antigravity agent working inside `DharmaVerse`.

## Architecture
- Stack: **Three.js + TypeScript (strict) + Vite**, zero external runtime asset dependencies (all textures procedural via `src/game/textures.ts`, all audio procedural via Web Audio in `src/game/audio.ts`).
- `src/game/types.ts`: Shared state types, Astra definitions, realm config, and HUD snapshot contracts.
- `src/game/textures.ts`: Procedural `CanvasTexture` generators (stone, cedar, gold, sand, obsidian, battlefield).
- `src/game/audio.ts`: Procedural Web Audio synthesizer (Shankha conch, bow twang, Astras, footsteps/chariot rumble, block placement, ambience).
- `src/game/quests.ts`: Branching Dharma quest definitions for Ramayan & Mahabharat with dual moral/valor rewards.
- `src/game/worldBuilder.ts`: Constructs both **Ramayan** (*Bridge to Lanka*) and **Mahabharat** (*Kurukshetra Dawn*) realms with iconic landmarks, quest beacons, GPU-instanced armies (320 / 640 warriors), Chakravyuh formation rings, and Ram Setu blocks.
- `src/game/engine.ts`: Core simulation loop, physics, camera rig, voxel building, Astra combat, quest triggers (`G`), hit-flash feedback, ally squad formations, enemy/boss AI, particles, disposal, and radar projection.
- `src/ui/hud.ts`: Mythic translucent gold/ivory HUD, GTA-style circular radar, Astra wheel, Build hotbar, Realm Switcher, title/pause/victory overlays.

## Engineering Guardrails
1. Keep TypeScript `strict` clean (`npm run typecheck`) and verify production builds (`npm run build`).
2. Clamp frame delta (`Math.min(dt, 0.05)`) so tab switches never explode physics.
3. Pool or properly dispose geometries/materials when resetting or destroying realms.
4. Keep external network requests at zero so the prototype runs cleanly offline.
5. Respect the cultural dignity of Ramayan and Mahabharat — heroic, luminous, reverent tone, accurate terminology (*Ratha*, *Shankha*, *Astra*, *Chakravyuh*, *Ram Setu*, *Dharma*).

## Roadmap Next Steps
- Chunked terrain streaming & expanded landmarks (Ayodhya, Panchavati, Kishkindha, Hastinapura, Indraprastha).
- Branching Dharma quest choices and NPC dialogue system.
- GPU-instanced large battle crowds (1,000+ warriors).
- Structural physics for Ram Setu and destructible siege fortifications.
