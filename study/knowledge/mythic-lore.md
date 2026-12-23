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

## 2026-12-23 15:21 UTC — Treta Yuga (Ramayana) ONLY: Indrajit illusion mechanics vs Ravana multi-phase arena pacing (3/6)

# Mythic Lore Study Note: Treta Yuga (Ramayana)
**Topic:** Indrajit Illusion Mechanics vs. Ravana Multi-Phase Arena Pacing

---

### 1. **Core Insight**
For hardware constrained by 0.5 GB VRAM and 7.4 GB RAM, illusion mechanics (Indrajit) must rely on low-overhead instanced rendering and spatial cloning rather than high-poly asset duplication. Simultaneously, multi-phase boss arenas (Ravana) require strict state-driven resource swapping to prevent garbage collection spikes and maintain a locked 60 FPS frame budget.

### 2. **Concrete Implementation Pattern**
Implement Indrajit’s illusions via `THREE.InstancedMesh` with a shared base geometry and shader-driven opacity/offset modulation to keep draw calls minimal. For Ravana's arena transitions, use a pooled singleton manager that pre-loads phase assets during a lightweight canvas fade, freeing the previous phase's geometries and materials in a single frame.

```typescript
// Conceptual: Lightweight Illusion & Phase Swap Manager
class TretaEncounterManager {
  private illusionMesh: THREE.InstancedMesh;
  
  constructor(baseGeo: THREE.BufferGeometry, baseMat: THREE.Material, maxClones: number) {
    this.illusionMesh = new THREE.InstancedMesh(baseGeo, baseMat, maxClones);
    // Initialize matrices off-screen to avoid VRAM allocation spikes
  }

  public updateIllusionTransforms(transforms: THREE.Matrix4[]) {
    transforms.forEach((matrix, i) => this.illusionMesh.setMatrixAt(i, matrix));
    this.illusionMesh.instanceMatrix.needsUpdate = true;
  }

  public transitionPhase(nextPhaseData: any) {
    // Drop references for GC and load new low-footprint phase assets
    this.illusionMesh.dispose();
    // Load Ravana Phase N+1 assets safely within memory budget
  }
}
```

### 3. **Immediate Task for DharmaVerse (3D)**
* **Ticket DV-3D-882:** Optimize Indrajit’s *Maya* (Illusion) skill by refactoring clone generation from individual mesh clones to a single `THREE.InstancedMesh` pool, capping active instances at 12 to respect the 0.5 GB VRAM limit.

### 4. **Immediate Task for Yuga Chronicles (2D)**
* **Ticket YC-2D-441:** Build a canvas-based multi-phase state machine for Ravana's throne room arena, ensuring sprite sheets for Phase 1 (Minister advisors) and Phase 2 (Ten-headed manifestation) are explicitly garbage-collected via reference nulling during the interim screen wipe.
