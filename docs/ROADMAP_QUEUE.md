# DharmaVerse — Next-Task Backlog Queue

Use this queue when continuing development in a fresh Antigravity session (locally via `agy`, `/schedule`, or `/swarm`). Work top-to-bottom, verifying `npm run build` after each milestone.

## Completed (v0.1 – v0.2)
- [x] Dual-epic Three.js + TypeScript + Vite scaffold with zero external runtime assets
- [x] Ramayan (*Bridge to Lanka*) & Mahabharat (*Kurukshetra Dawn*) playable 3D realms
- [x] Procedural `CanvasTexture` surfaces & Web Audio synthesizer (Shankha, Astras, ambience)
- [x] Royal Chariot mount/boost, Minecraft-style floating Ram Setu voxel building, 4 divine Astras, ally Shankha formations
- [x] Branching **Dharma Quest System** (`src/game/quests.ts`) with choice modal & real gameplay buffs
- [x] Iconic landmarks (**Kishkindha Stone Arch**, **Panchavati Hermitage Grove**, **Sacred Banyan Shrine**, **Indraprastha Lotus Sanctuary**, **Hastinapura Watchtowers**)
- [x] **GPU-Instanced Armies** (`320` warriors in Ramayan, `640` warriors in Mahabharat)
- [x] Enemy hit-flash feedback & full Three.js geometry/material disposal on realm switch
- [x] GitHub Actions CI & GitHub Pages deploy workflows

## Up Next (v0.3 – v0.4)
- [ ] **Structural Bridge Solver**: Highlight connected vs. unsupported Ram Setu spans; let players save/load built fortifications in `localStorage`.
- [ ] **Chakravyuh Gate Wave Logic**: In Mahabharat, rotate physical barrier segments around the center arena so players pierce gaps or shatter sections with Brahmastra.
- [ ] **More Iconic Zones & Transitions**: Add a forest arena (*Dandakaranya*) and palace courtyard (*Ayodhya / Indraprastha*) reachable via realm portals.
- [ ] **Boss Telegraph Rings**: Expanding crimson ground rings before boss shockwave slams so players dodge/jump cleanly.
- [ ] **Instanced Arrows & Weather**: Dynamic golden dawn dust storms, distant lightning, and rain squalls over the sea strait.
- [ ] **Mobile Touch Controls**: Virtual joystick + Astra/Build/Mount buttons for phones/tablets.
- [ ] **Local MCP Config Template**: Connect GitHub/filesystem MCP tools safely via `~/.gemini/config/mcp_config.json` when desired.

## Connecting to GitHub Cloud
```powershell
cd C:\Users\dimpl\Projects\DharmaVerse
git remote add origin https://github.com/<your-username>/dharmaverse.git
git push -u origin main
```
Then enable **Settings → Pages → Source: GitHub Actions** to auto-publish every push.
