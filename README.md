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

## Uranium's Brain & Self-Evolving Body (Public Cloud)

This public repository hosts **Uranium's Brain** — the unified, unlimited free-minute GitHub Cloud Brain merged with public-safe Uranium capabilities (**trading bots remain strictly private** in `chandan22-cell/uranium` and `chandan22-cell/my-trading-bot`):

- **Uranium's Brain 24-7 Learning** (`cloud-brain-247.yml`): Memory-grounded & sensory-coupled R&D cycles every 2 hours (`17 */2 * * *`).
- **Eyes (Visual Critic) & Ears (Audio Critic)** (`cloud-brain-eyes.yml`, `cloud-brain-ears.yml`): Live Playwright WebGL screenshot/WebM critique + OfflineAudioContext DSP critique.
- **Auto-Implement** (`cloud-brain-implement.yml`): Opens verified single-file `src/` PRs for DharmaVerse.
- **Unlimited Agent Factory** (`agent-forge.yml`, `scripts/agent-factory.mjs`): Evolves existing specialists and dynamically spawns **any number** of new verified agents and divisions on demand (`agents/registry.json`, 19+ composable profiles in `agents/profiles.json`, zero hard cap, zero private leaks, strict Treta/Dvapara Yuga separation).
- **Uranium's Own Body** (`uranium-body/`, `uranium-body-forge.yml`, `scripts/uranium-body-builder.mjs`): Zero-CDN, offline-first Command Deck with interactive procedural 3D Neural Avatar Core, live swarm visualization, pure Node.js HTTP API server, portable CLI, and autonomous PR-based self-evolution.

Run Uranium's Body locally (zero extra npm installs required):
```bash
node uranium-body/src/cli.mjs serve
```
Open `http://127.0.0.1:4040`.

Inspect or spawn unlimited specialist agents:
```bash
node scripts/agent-factory.mjs status
node scripts/agent-factory.mjs route --task "Optimize WebGL shadows on 0.5 GB VRAM"
node scripts/agent-factory.mjs spawn --goal "Connect Yuga Chronicles automated checks" --count 4 --dry-run
```

### Owner-Only Limitless Mode (Hardwired Authorization Gate)
Because this repository is public, **no secret code or PIN is ever hardcoded in git**. Limitless execution (`scripts/limitless-runner.mjs`, `/api/limitless/*`, `uranium-limitless-mission.yml`) fails closed unless verified as the owner:

- **Local PC / Command Deck UI / CLI:** Initialize your private salted `scrypt` owner hash (stored only in gitignored `.uranium-owner.json`, with exponential lockout after 5 wrong attempts):
```bash
node scripts/owner-auth.mjs init
node uranium-body/src/cli.mjs limitless "Your mission goal"
```
- **GitHub Cloud (`uranium-limitless-mission.yml`):** Never enter your secret code in public `workflow_dispatch` inputs. Instead, generate a salted hash locally (`node scripts/owner-auth.mjs hash`) and save it as GitHub Secret `URANIUM_OWNER_CODE_HASH`. The workflow enforces `github.actor == 'chandan22-cell'` AND checks that secret before running resumable multi-wave missions.

### Uranium Sovereign Core (100-Mind Authority Engine)
- Pure-JS neuro-symbolic Mixture-of-Experts (`uranium-core/src/neural-engine.mjs`) housing **100 distinct learned specialist minds** (10 domains × 10 specialties) trained from scratch with real backpropagation + hardwired symbolic safety vetoes.
- **24/7 Gemini Teacher Distillation** (`uranium-core-247.yml`, `scripts/sovereign-core-trainer.mjs`): Runs every 2 hours on free public Actions minutes, grows the dataset & unseen holdout benchmark using wired `GEMINI_API_KEY`, and evaluates all 7 strict readiness gates (including **100% safety traps** and `>= 85%` unseen holdout accuracy).
- **Automatic Authority Handover** (`scripts/authority-router.mjs`): Starts honestly in `training` mode (`geminiRole: "teacher"`). Once ALL 7/7 benchmark gates pass, **Uranium Sovereign Core automatically promotes to `primaryAuthority: "uranium-sovereign-core"` and demotes Gemini strictly to `advisor` (suggester)** — while your **Owner Gate** always stays supreme above both.

## Roadmap

- Chunked terrain streaming and expanded landmarks (*Ayodhya*, *Panchavati*, *Kishkindha*, *Hastinapura*, *Indraprastha*)
- Expanded branching *Dharma* quest choices and NPC dialogue system
- Larger GPU-instanced battle crowds (1,000+ warriors)
- Structural physics for *Ram Setu* and destructible siege fortifications

## About the Project

Created by **Chandan Sharma** (Diploma in Computer Engineering, Government Polytechnic, Daman · Vapi, India) with **Google AI & Antigravity** to bring Indian epics to a global audience through accessible, culturally respectful 3D browser games.

- **Companion Project:** [Yuga Chronicles](https://github.com/chandan22-cell/yuga-chronicles) ([Live Demo](https://chandan22-cell.github.io/yuga-chronicles/))
- **GitHub:** https://github.com/chandan22-cell
