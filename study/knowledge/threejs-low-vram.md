# Three.js & Low-VRAM 3D

Auto-updated by the 24/7 GitHub Cloud Brain (`cloud-brain-247.yml`).

## 2026-12-20 13:57 UTC — InstancedMesh and draw-call batching for ancient temple courtyards on 0.5 GB VRAM (1/6)

### 1. Core Insight
When rendering ancient temple courtyards on integrated AMD Radeon GPUs with a strict 0.5 GB VRAM ceiling, traditional mesh duplication destroys performance via draw-call overhead. By replacing individual meshes with `THREE.InstancedMesh`, you can render thousands of repetitive architectural elements (pillars, stone tiles, lanterns) in a single draw call. This drastically reduces CPU-to-GPU state switching while keeping memory footprints minimal.

### 2. Concrete Implementation Pattern
Allocate a single shared geometry and material, then use a matrix array to position, scale, and rotate each instance dynamically via `setMatrixAt()`. Always flag the instance matrix attribute as dynamic (`usage = THREE.DynamicDrawUsage`) only if positions change per frame; otherwise, leave it static for maximum driver optimization.

```typescript
const geometry = new THREE.BoxGeometry(1, 4, 1);
const material = new THREE.MeshStandardMaterial({ color: 0xd4af37 });
const count = 500;

const templePillars = new THREE.InstancedMesh(geometry, material, count);
const matrix = new THREE.Matrix4();

for (let i = 0; i < count; i++) {
  matrix.setPosition(i * 3, 2, 0);
  templePillars.setMatrixAt(i, matrix);
}
templePillars.instanceMatrix.needsUpdate = true;
scene.add(templePillars);
```

### 3. Immediate Task for DharmaVerse (3D)
* **Ticket DV-3D-042:** Refactor the Treta Yuga (Ramayana) Ayodhya courtyard asset loader to batch repetitive stone pillars and perimeter walls into a unified `THREE.InstancedMesh`, capping total draw calls under 15 for the entire environment.

### 4. Immediate Task for Yuga Chronicles (2D)
* **Ticket YC-2D-019:** Implement a spatial grid-based rendering culling system for the Dvapara Yuga (Mahabharata) Hastinapura palace tilemap to ensure only visible background pillars are processed in the 2D canvas render loop.

## 2026-12-21 11:23 UTC — Baked vertex ambient occlusion and lightweight fog depth instead of real-time shadows (2/6)

1. **Core Insight**
Real-time shadow maps and dynamic volumetric lighting destroy frame rates on integrated AMD Radeon GPUs with 0.5 GB VRAM. Pre-calculating ambient occlusion into vertex color attributes eliminates runtime shadow map calculations entirely while preserving directional depth cues. Combining this with a lightweight, camera-space exponential depth fog provides rich atmospheric perspective at zero additional GPU cost.

2. **Concrete Implementation Pattern**
Compute vertex AO in Blender or via a custom node script by raycasting local hemisphere occlusion per vertex and writing the scalar (0.0 to 1.0) into the geometry's `color` attribute (`BufferGeometry.setAttribute('color', ...)`). Ensure `Material.vertexColors = true` is set in Three.js. For fog, inject custom GLSL chunks into standard materials via `onBeforeCompile` to calculate exponential height-based fog directly in the fragment shader using `gl_FragCoord.z`.

3. **Immediate Task for DharmaVerse (3D)**
**Ticket DV-3D-AO-01:** Implement a shader snippet injector via `material.onBeforeCompile` for the Treta Yuga forest assets (e.g., Dandaka forest canopy) that multiplies diffuse lighting by the geometry's vertex color AO attribute and applies a lightweight exponential distance fog using camera depth.

4. **Immediate Task for Yuga Chronicles (2D)**
**Ticket YC-2D-BG-01:** Bake static pre-rendered ambient occlusion drop-shadow gradients directly into the Dvapara Yuga background tile sprite sheets for Hastinapura architecture, bypassing runtime canvas shadow operations.

## 2026-12-22 21:11 UTC — Procedural PBR-lite canvas textures and mipmap budgeting in Three.js (3/6)

1. **Core Insight**
Procedural PBR-lite textures generated via HTML5 `OffscreenCanvas` bypass heavy disk asset loads while keeping VRAM consumption under strict control for integrated AMD GPUs. By manually generating base color and roughness maps into a single `Uint8Array` texture atlas and explicitly disabling full mipmaps for non-scrolling assets, we prevent texture memory bloat and eliminate memory thrashing.

2. **Concrete Implementation Pattern**
```typescript
// Generate a low-VRAM 512x512 PBR-lite texture (RGB: Albedo, A: Roughness)
const canvas = new OffscreenCanvas(512, 512);
const ctx = canvas.getContext('2d')!;
// Draw procedural noise/patterns
ctx.fillStyle = '#222'; ctx.fillRect(0, 0, 512, 512);
const imgData = ctx.getImageData(0, 0, 512, 512);

const texture = new THREE.CanvasTexture(canvas as unknown as HTMLCanvasElement);
texture.generateMipmaps = false; // Save 33% VRAM per texture
texture.minFilter = THREE.LinearFilter; // Avoid mipmap generation cost
texture.magFilter = THREE.LinearFilter;
```

3. **Immediate Task for DharmaVerse (3D)**
**Ticket DV-3D-PBR-01:** Implement a procedural stone-texture generator using `OffscreenCanvas` for Treta Yuga temple pillars, packing roughness into the alpha channel to avoid loading separate map files on the 0.5 GB VRAM target.

4. **Immediate Task for Yuga Chronicles (2D)**
**Ticket YC-2D-CANVAS-01:** Optimize dynamic background tile rendering by reusing a single offscreen buffer context for the Dvapara Yuga palace floors, preventing garbage collection spikes during rapid scrolling.

## 2026-12-24 04:09 UTC — Frustum culling, LOD rings, and DPR capping (max 1.5) for smooth 60 FPS on integrated GPUs (4/6)

1. **Core Insight**
Integrated AMD Radeon GPUs with 0.5 GB VRAM collapse under high fill rates and unculled draw calls. Capping the Device Pixel Ratio (DPR) to 1.5 prevents internal resolution scaling from choking the memory bus, while dynamic frustum culling and distance-based LOD rings restrict active vertex processing to what is strictly visible to the player.

2. **Concrete Implementation Pattern**
```typescript
// DPR & Frustum/LOD setup for low-VRAM 3D
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));

// Per-frame LOD ring and frustum culling update loop
const frustum = new THREE.Frustum();
const cameraMatrix = new THREE.Matrix4();

function updateSceneCulling(camera: THREE.PerspectiveCamera, objects: THREE.Object3D[]) {
    camera.updateMatrixWorld();
    cameraMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(cameraMatrix);

    for (let i = 0, l = objects.length; i < l; i++) {
        const obj = objects[i];
        // 1. Frustum Culling
        if (obj.geometry && !frustum.intersectsObject(obj)) {
            obj.visible = false;
            continue;
        }
        
        // 2. Distance LOD Ring
        const dist = camera.position.distanceTo(obj.position);
        obj.visible = true;
        if (dist > 100) {
            obj.userData.setLOD(2); // Low poly / Imposter
        } else if (dist > 50) {
            obj.userData.setLOD(1); // Medium poly
        } else {
            obj.userData.setLOD(0); // High detail (Treta Yuga asset)
        }
    }
}
```

3. **Immediate Task for DharmaVerse (3D)**
Implement a distance-based geometry LOD switcher for the Dandaka Forest asset pack (Treta Yuga), swapping high-poly Sal tree meshes for billboard imposters when distance exceeds 60 units, integrated with the main render loop.

4. **Immediate Task for Yuga Chronicles (2D)**
*Not applicable to this 3D track.* (Reserved for future 2D canvas optimization topics like dirty-rectangle rendering or layer caching for Dvapara Yuga battlefields).

## 2026-12-25 11:14 UTC — GPU-friendly particle pools for dust motes, embers, and energy auras (5/6)

### 1. Core Insight
To prevent garbage collection stutters and VRAM exhaustion on an integrated AMD Radeon GPU (0.5 GB VRAM), avoid instantiating dynamic particle objects during runtime. Instead, allocate a single `THREE.InstancedBufferGeometry` paired with a custom or basic `THREE.ShaderMaterial`, and update particle positions via a CPU-driven Float32Array recycling loop.

### 2. Concrete Implementation Pattern
Use a flat Float32Array buffer for position/lifetime tracking and push updates directly to an `InstancedBufferAttribute` with `dynamicUsage = true`. Wrap recycling logic in a tight, loop-based particle manager:

```ts
class ParticlePool {
  private count: number;
  private positions: Float32Array;
  private lifetimes: Float32Array;
  private mesh: THREE.InstancedMesh;

  constructor(count: number, geometry: THREE.BufferGeometry, material: THREE.Material) {
    this.count = count;
    this.positions = new Float32Array(count * 3);
    this.lifetimes = new Float32Array(count * 2); // [currentLife, maxLife]
    
    const instGeom = new THREE.InstancedBufferGeometry();
    // Copy attributes from base geometry...
    this.mesh = new THREE.InstancedMesh(instGeom, material, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  public update(delta: number) {
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < this.count; i++) {
      this.lifetimes[i * 2] += delta;
      if (this.lifetimes[i * 2] >= this.lifetimes[i * 2 + 1]) {
        // Reset particle to emitter origin
        this.positions[i * 3] = 0; // x
        this.positions[i * 3 + 1] = 0; // y
        this.positions[i * 3 + 2] = 0; // z
        this.lifetimes[i * 2] = 0;
      } else {
        // Apply velocity vector
        this.positions[i * 3 + 1] += delta * 1.5; 
      }
      matrix.setPosition(this.positions[i*3], this.positions[i*3+1], this.positions[i*3+2]);
      this.mesh.setMatrixAt(i, matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
```

### 3. Immediate Task for DharmaVerse (3D)
* **Ticket DV-PART-01:** Implement a low-VRAM `InstancedMesh` dust mote and golden ember pool for the Dandaka Forest scene (Treta Yuga), capping total active particles at 500 to maintain 60 FPS on the target AMD Radeon integrated GPU. 

### 4. Immediate Task for Yuga Chronicles (2D)
* **Ticket YC-PART-01:** Build a pooled object array for Dvapara Yuga energy-aura sparks using an offscreen canvas or typed-array coordinate tracker, ensuring zero runtime object allocation during intense Kurukshetra battlefield spell effects.
