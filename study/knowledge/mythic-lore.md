# Mythic Lore (Separated Yugas)

Auto-updated by the 24/7 GitHub Cloud Brain (`cloud-brain-247.yml`).

## 2026-12-20 22:57 UTC — Treta Yuga (Ramayana) ONLY: Kishkindha and Dandakaranya forest shrine geometry, lighting, and atmosphere (1/6)

1. **Core Insight**
To evoke the distinct isolation and ancient dread of the Treta Yuga (Ramayana) within severe 0.5 GB VRAM limits, environments must rely on procedural asset instancing and baked gradient lighting rather than heavy real-time shadows or dense geometry. Dandakaranya's oppressive canopy and Kishkindha's monolithic megaliths are structurally defined by silhouette scale and atmospheric color grading rather than high-polygon asset counts. Maintaining strict separation from Dvapara Yuga ensures lore-accurate visual motifs (e.g., rustic ascetic hermitages and primal nature versus sophisticated palaces and engineered warfare).

2. **Concrete Implementation Pattern**
Use a custom vertex shader utilizing instanced matrices (`THREE.InstancedMesh`) combined with a screen-space fog-height gradient to render thousands of Dandakaranya canopy elements with a single draw call. Compute lighting via a lightweight hemispheric sky-light paired with a single directional light that uses a low-res baked shadow map (`THREE.WebGLRenderTarget`), entirely bypassing dynamic point lights on AMD integrated graphics.

3. **Immediate Task for DharmaVerse (3D)**
*   **Ticket DV-TR-041:** Implement procedural low-poly monolith generation for Kishkindha ruins using `THREE.InstancedMesh` with a custom UV-shifted moss shader, capping total scene draw calls under 15 for the entire canyon vista.

4. **Immediate Task for Yuga Chronicles (2D)**
*   **Ticket YC-TR-012:** Build a layered parallax canvas renderer for Dandakaranya forest shrines featuring a dense, scrolling silhouette canopy (1-bit alpha green tint) moving at 0.2x speed to create claustrophobic depth without impacting 60 FPS on low-spec hardware.

## 2026-12-22 13:47 UTC — Treta Yuga (Ramayana) ONLY: Visual identity and readable combat roles of Shri Rama, Hanuman, and Lakshmana (2/6)

1. **Core Insight**
To maintain instant combat readability on budget integrated AMD hardware (0.5 GB VRAM), Treta Yuga character design must rely on exaggerated silhouette geometry and high-contrast primary color blocking rather than heavy normal maps or complex shaders. Shri Rama, Hanuman, and Lakshmana must be instantly distinguishable by posture, weapon profile, and celestial color palette alone. This minimizes pixel shader overhead while maximizing tactical clarity in real
