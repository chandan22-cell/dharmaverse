# DharmaVerse — Art Direction Bible (Cloud Brain Architect Standard)

## Core Aesthetic Mandate
DharmaVerse MUST read as a **grounded, cinematic, mythic-fantasy indie game** — never as a bright, plastic, voxel/children's toy.

## Non-Negotiable Visual Rules
1. **Silhouette First:** Every architectural landmark, character, weapon, and boss must read dramatically in pure silhouette. No raw standalone boxes, plain cylinders, or naked pyramids for hero/landmark assets. Use stepped plinths, fluted shafts, corbeled brackets, bronze collars, finials, and real `.glb` models (`public/models/`).
2. **Muted, Weathered Materials:** Sandstone, cedar, earth, and basalt must look aged, dusty, and physically grounded with bump/roughness relief. Never use pure primary colors or banana-yellow gold (`#ffd700`/`#f5d273`) for large surfaces — reserve tarnished antique bronze for trim.
3. **Strong Value & Shadow Contrast:** Bright sky washes and flat ambient fill destroy depth. Keep cool, darker shadows against warm directional sunlight, and reserve high HDR brightness strictly for **divine energy, fire/braziers, danger telegraphs, and sky blooms**.
4. **Auto-Tiered Respect (`src/game/graphicsTiers.ts`):**
   - `LOW`: Fast and readable on `0.5 GB` integrated GPUs (no shadow maps, no bloom).
   - `BALANCED` / `ULTRA`: Full `PCFSoftShadowMap`, `RoomEnvironment` IBL, custom GLSL sky dome, volumetric god rays, and `UnrealBloomPass`.
5. **Strict Yuga Separation:**
   - **Treta Yuga (*Ramayana*):** Radiant golden-dawn warmth, coastal sandstone, Lanka volcanic basalt + smoldering embers.
   - **Dvapara Yuga (*Mahabharata*):** Low-angle copper twilight, deep indigo zenith, scorched terracotta battlefield.
   - NEVER blend characters, props, or motifs across Treta and Dvapara.

## Visual Critique Rubric (1–10)
- **Silhouette:** Do landmarks and actors feel sculpted or blocky?
- **Lighting Contrast:** Are shadows dramatic and readable, or flat and washed out?
- **Color Harmony:** Does the world feel earthy/mythic or bright/toy-like?
- **PBR Depth:** Do stone, wood, bronze, and water show texture relief and roughness variation?
- **VFX Polish:** Do astras, sky beams, and impacts bloom cleanly without blowing out the screen?
- **Target Bar:** `>= 8/10` overall across `ULTRA` captures.