# DharmaVerse — Ramayan & Mahabharat 3D

**Dual-Epic 3D Action Sandbox** running directly in the browser with **Three.js + TypeScript (strict) + Vite** and zero external runtime asset dependencies.

**Live Demo:** https://chandan22-cell.github.io/dharmaverse/

---

## Two Playable Realms

- **Realm I · Coastal Epic — Ramayan** (*Bridge to Lanka*)
- **Realm II · Dawn Battlefield — Mahabharat** (*Kurukshetra Dawn*)

Switch seamlessly between realms with iconic landmarks, quest beacons, and distinct atmospheric palettes.

## Key Features

- **GPU-Instanced Armies:** Large-scale battlefield formations (320 / 640 warriors) with **Chakravyuh** formation rings (`src/game/worldBuilder.ts`).
- **Ram Setu Building:** Voxel/fortification building mode and build hotbar.
- **Branching Dharma Quests:** Dual moral/valor rewards (`src/game/quests.ts`).
- **Astra Combat & AI:** Ally squad formations, enemy/boss AI, hit-flash feedback, selectable Astras, and chariot (*Ratha*) mounting (`src/game/engine.ts`).
- **Zero-Friction Procedural Assets:** Procedural `CanvasTexture` surface maps (`src/game/textures.ts`), low-VRAM shader helpers (`src/game/lowVramShader.ts`), and Web Audio API synthesis for *Shankha* conch, bow twang, Astras, footsteps, chariot rumble, block placement, and ambience (`src/game/audio.ts`).
- **Gold/Ivory HUD:** Circular radar, Astra wheel, Build hotbar, Realm Switcher, and title/pause/victory overlays (`src/ui/hud.ts`).

## Controls

| Key / Action | Function |
| --- | --- |
| `WASD` | Move |
| `Click` | Fire Astra / Place Block |
| `Q` | Cycle Astra |
| `E` | Mount / Dismount Chariot (*Ratha*) |
| `B` | Build Mode |
| `F` | *Shankha* Formation |
| `G` | Quest Trigger |
| `Tab` | Switch Realm |

## Project Structure

```text
dharmaverse/
├── docs/              # DESIGN_BIBLE.md, ROADMAP_QUEUE.md
├── scripts/           # Helper scripts
├── src/
│   ├── game/
│   │   ├── audio.ts
│   │   ├── engine.ts
│   │   ├── lowVramShader.ts
│   │   ├── quests.ts
│   │   ├── textures.ts
│   │   ├── types.ts
│   │   └── worldBuilder.ts
│   ├── ui/
│   │   └── hud.ts
│   ├── main.ts
│   └── styles.css
├── study/             # Automated learning logs
└── .github/workflows/ # CI, GitHub Pages deploy & automation
```

## Run Locally

```bash
npm install
npm run dev
```

Typecheck and build for production:

```bash
npm run typecheck
npm run build
npm run preview
```

## Roadmap

- Chunked terrain streaming and expanded landmarks (*Ayodhya*, *Panchavati*, *Kishkindha*, *Hastinapura*, *Indraprastha*)
- Expanded branching *Dharma* quest choices and NPC dialogue system
- Larger GPU-instanced battle crowds (1,000+ warriors)
- Structural physics for *Ram Setu* and destructible siege fortifications

## About the Project

Created by **Chandan Sharma** (Diploma in Computer Engineering, Government Polytechnic, Daman · Vapi, India) with **Google AI & Antigravity** to bring Indian epics to a global audience through accessible, culturally respectful 3D browser games.

- **Companion Project:** [Yuga Chronicles](https://github.com/chandan22-cell/yuga-chronicles) ([Live Demo](https://chandan22-cell.github.io/yuga-chronicles/))
- **GitHub:** https://github.com/chandan22-cell
