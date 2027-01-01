import * as THREE from 'three';

/**
 * Low-VRAM rendering helpers (DV-3D-AO-01).
 *
 * Replaces expensive real-time 2048x2048 PCFSoftShadowMap passes with:
 * 1. Deterministic baked vertex ambient occlusion stored in geometry `color` attributes.
 * 2. Lightweight height-weighted exponential distance fog injected via `onBeforeCompile`.
 *
 * Presets are kept strictly separated between Treta Yuga (Ramayana) and Dvapara Yuga (Mahabharata).
 */
export interface AoFogPreset {
  aoStrength: number;
  fogDensity: number;
  fogHeightFalloff: number;
  fogBaseHeight: number;
}

/** Treta Yuga (Ramayana): sunlit coastal strait, Dandaka/Panchavati foliage, turquoise mist. */
export const TRETA_AO_FOG_PRESET: AoFogPreset = {
  aoStrength: 0.92,
  fogDensity: 0.0085,
  fogHeightFalloff: 0.085,
  fogBaseHeight: -0.6,
};

/** Dvapara Yuga (Mahabharata): Kurukshetra dawn plains, dusty amber battlefield haze. */
export const DVAPARA_AO_FOG_PRESET: AoFogPreset = {
  aoStrength: 0.96,
  fogDensity: 0.0108,
  fogHeightFalloff: 0.11,
  fogBaseHeight: 0.0,
};

const PROGRAM_CACHE_KEY = 'dv-ao-expfog-v1';

function writeGrayscaleAO(geo: THREE.BufferGeometry, aoValues: Float32Array): void {
  geo.setAttribute('color', new THREE.BufferAttribute(aoValues, 3));
}

/**
 * Bakes vertical + hemisphere-normal ambient occlusion into a geometry's `color` attribute.
 * Lower crevices and downward-facing surfaces darken gently while sunlit tops remain bright.
 */
export function bakeVerticalGradientAO(
  geo: THREE.BufferGeometry,
  aoMin = 0.48,
  aoMax = 1.0,
  normalUpWeight = 0.32,
): void {
  const pos = geo.attributes.position;
  if (!pos) return;
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  if (!geo.boundingBox) {
    geo.computeBoundingBox();
  }
  const bbox = geo.boundingBox;
  const minY = bbox ? bbox.min.y : 0;
  const spanY = bbox ? Math.max(bbox.max.y - bbox.min.y, 0.001) : 1;
  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const range = aoMax - aoMin;

  for (let i = 0; i < pos.count; i++) {
    const heightT = THREE.MathUtils.clamp((pos.getY(i) - minY) / spanY, 0, 1);
    const ny = norm ? norm.getY(i) : 0.5;
    const skyT = THREE.MathUtils.clamp(0.5 + 0.5 * ny, 0, 1);
    const t = heightT * (1 - normalUpWeight) + skyT * normalUpWeight;
    const ao = aoMin + range * t;
    const idx = i * 3;
    colors[idx] = ao;
    colors[idx + 1] = ao;
    colors[idx + 2] = ao;
  }

  writeGrayscaleAO(geo, colors);
}

/**
 * Bakes self-occlusion for foliage canopies (palm fronds, banyan crowns) so inner/underside
 * vertices receive cool shade while outer upper surfaces catch direct light.
 */
export function bakeCanopyAO(
  geo: THREE.BufferGeometry,
  aoMin = 0.38,
  aoMax = 1.0,
  radialWeight = 0.35,
): void {
  const pos = geo.attributes.position;
  if (!pos) return;
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  if (!geo.boundingBox) {
    geo.computeBoundingBox();
  }
  const bbox = geo.boundingBox;
  const minY = bbox ? bbox.min.y : 0;
  const spanY = bbox ? Math.max(bbox.max.y - bbox.min.y, 0.001) : 1;
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  if (bbox) {
    bbox.getCenter(center);
    bbox.getSize(size);
  }
  const maxRadius = Math.max(size.length() * 0.5, 0.001);
  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const range = aoMax - aoMin;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const heightT = THREE.MathUtils.clamp((y - minY) / spanY, 0, 1);
    const ny = norm ? norm.getY(i) : 0.5;
    const skyT = THREE.MathUtils.clamp(0.5 + 0.5 * ny, 0, 1);
    const dist = Math.hypot(x - center.x, y - center.y, z - center.z);
    const radialT = THREE.MathUtils.clamp(dist / maxRadius, 0, 1);
    const t =
      heightT * (1 - radialWeight) * 0.65 +
      skyT * (1 - radialWeight) * 0.35 +
      radialT * radialWeight;
    const ao = aoMin + range * THREE.MathUtils.clamp(t, 0, 1);
    const idx = i * 3;
    colors[idx] = ao;
    colors[idx + 1] = ao;
    colors[idx + 2] = ao;
  }

  writeGrayscaleAO(geo, colors);
}

/**
 * Bakes local horizon ambient occlusion onto a heightfield terrain mesh by sampling
 * neighboring heights around each vertex.
 */
export function bakeTerrainAO(
  geo: THREE.BufferGeometry,
  getGroundHeight: (x: number, z: number) => number,
  sampleRadius = 3.0,
  aoMin = 0.54,
  aoMax = 1.0,
): void {
  const pos = geo.attributes.position;
  if (!pos) return;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let occ = 0;
    occ += Math.max(0, getGroundHeight(x + sampleRadius, z) - y);
    occ += Math.max(0, getGroundHeight(x - sampleRadius, z) - y);
    occ += Math.max(0, getGroundHeight(x, z + sampleRadius) - y);
    occ += Math.max(0, getGroundHeight(x, z - sampleRadius) - y);
    // Normalize occlusion gently so ridges pop and shallow troughs hold grounding depth
    const occFactor = THREE.MathUtils.clamp(occ / (sampleRadius * 0.85), 0, 1);
    const ao = aoMax - (aoMax - aoMin) * occFactor;
    const idx = i * 3;
    colors[idx] = ao;
    colors[idx + 1] = ao;
    colors[idx + 2] = ao;
  }

  writeGrayscaleAO(geo, colors);
}

/**
 * Injects baked vertex AO diffuse/indirect weighting and lightweight height-based
 * exponential distance fog (using camera-space `vFogDepth`) into a `MeshStandardMaterial`.
 */
export function applyBakedAoAndExpFog(
  material: THREE.MeshStandardMaterial,
  preset: AoFogPreset,
  useVertexAo = true,
): void {
  if (useVertexAo) {
    material.vertexColors = true;
  }
  const effectiveAoStrength = useVertexAo ? preset.aoStrength : 0.0;

  material.customProgramCacheKey = () => PROGRAM_CACHE_KEY;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDvAoStrength = { value: effectiveAoStrength };
    shader.uniforms.uDvFogDensity = { value: preset.fogDensity };
    shader.uniforms.uDvFogHeightFalloff = { value: preset.fogHeightFalloff };
    shader.uniforms.uDvFogBaseHeight = { value: preset.fogBaseHeight };
    shader.uniforms.uDvCurrentTime = { value: 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vDvWorldY;
uniform float uDvCurrentTime;
#ifdef USE_INSTANCING
attribute float aDvPhaseOffset;
attribute float aDvFlightDuration;
#endif`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 dvWorldPos = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
	dvWorldPos = instanceMatrix * dvWorldPos;
	float dvAge = uDvCurrentTime - aDvPhaseOffset;
	if (dvAge < 0.0 || dvAge > aDvFlightDuration) {
		gl_Position = vec4(0.0, 0.0, 0.0, -1.0);
		return;
	}
#endif
dvWorldPos = modelMatrix * dvWorldPos;
vDvWorldY = dvWorldPos.y;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vDvWorldY;
uniform float uDvAoStrength;
uniform float uDvFogDensity;
uniform float uDvFogHeightFalloff;
uniform float uDvFogBaseHeight;`,
      )
      .replace(
        '#include <color_fragment>',
        `#if defined( USE_COLOR_ALPHA )
	diffuseColor.a *= vColor.a;
	float dvDiffAo = clamp( mix( 1.0, vColor.r, uDvAoStrength ), 0.0, 1.0 );
	diffuseColor.rgb *= mix( 1.0, dvDiffAo, 0.55 );
#elif defined( USE_COLOR )
	float dvDiffAo = clamp( mix( 1.0, vColor.r, uDvAoStrength ), 0.0, 1.0 );
	diffuseColor.rgb *= mix( 1.0, dvDiffAo, 0.55 );
#endif`,
      )
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
#if defined( USE_COLOR )
	float dvIndAo = clamp( mix( 1.0, vColor.r, uDvAoStrength ), 0.0, 1.0 );
	reflectedLight.indirectDiffuse *= dvIndAo;
#endif`,
      )
      .replace(
        '#include <fog_fragment>',
        `#ifdef USE_FOG
	float dvHeightFactor = exp( -max( vDvWorldY - uDvFogBaseHeight, 0.0 ) * uDvFogHeightFalloff );
	float dvEffDepth = vFogDepth * ( 0.65 + 0.55 * dvHeightFactor );
	float dvFogFactor = clamp( 1.0 - exp( -uDvFogDensity * uDvFogDensity * dvEffDepth * dvEffDepth ), 0.0, 1.0 );
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, dvFogFactor );
#endif`,
      );
  };
  material.needsUpdate = true;
}

/**
 * Traverses a group and bakes vertical vertex AO onto any MeshStandardMaterial geometry
 * that doesn't already have a custom `color` attribute, then injects the Yuga-specific
 * AO + exponential depth fog shader once per unique material instance.
 */
/**
 * Appends custom instanced buffer attributes for phase offsets and flight durations
 * to enable low-VRAM GPU-side trajectory calculation for Dvapara Yuga projectile salvos.
 */
export function setupProjectileInstancedAttributes(
  instancedMesh: THREE.InstancedMesh,
  phaseOffsets: Float32Array,
  flightDurations: Float32Array,
): void {
  instancedMesh.geometry.setAttribute(
    'aDvPhaseOffset',
    new THREE.InstancedBufferAttribute(phaseOffsets, 1)
  );
  instancedMesh.geometry.setAttribute(
    'aDvFlightDuration',
    new THREE.InstancedBufferAttribute(flightDurations, 1)
  );
}

export function updateProjectileAttributesSlice(
  instancedMesh: THREE.InstancedMesh,
  phaseOffsets: Float32Array,
  flightDurations: Float32Array,
  startIndex: number,
  count: number
): void {
  const phaseAttr = instancedMesh.geometry.getAttribute('aDvPhaseOffset') as THREE.InstancedBufferAttribute;
  const flightAttr = instancedMesh.geometry.getAttribute('aDvFlightDuration') as THREE.InstancedBufferAttribute;
  if (!phaseAttr || !flightAttr) return;

  const phaseDest = phaseAttr.array as Float32Array;
  const flightDest = flightAttr.array as Float32Array;

  phaseDest.set(phaseOffsets.subarray(startIndex, startIndex + count), startIndex);
  flightDest.set(flightDurations.subarray(startIndex, startIndex + count), startIndex);

  phaseAttr.needsUpdate = true;
  flightAttr.needsUpdate = true;
}

/**
 * Pre-allocated static particle vertex attribute buffer pool for low-VRAM fill-rate optimization.
 * Respects 0.5 GB AMD Radeon iGPU memory constraints by avoiding per-frame GC allocations.
 */
export function createPooledStaticParticleBuffer(maxParticles: number): {
  geometry: THREE.BufferGeometry;
  positions: Float32Array;
  velocities: Float32Array;
  update: (timeDelta: number) => void;
} {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(maxParticles * 3);
  const velocities = new Float32Array(maxParticles * 3);

  for (let i = 0; i < maxParticles * 3; i += 3) {
    positions[i] = (Math.random() - 0.5) * 10.0;
    positions[i + 1] = Math.random() * 5.0;
    positions[i + 2] = (Math.random() - 0.5) * 10.0;

    velocities[i] = (Math.random() - 0.5) * 0.2;
    velocities[i + 1] = -Math.random() * 0.5 - 0.1;
    velocities[i + 2] = (Math.random() - 0.5) * 0.2;
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const update = (timeDelta: number) => {
    const posAttr = geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < maxParticles * 3; i += 3) {
      arr[i] += velocities[i] * timeDelta;
      arr[i + 1] += velocities[i + 1] * timeDelta;
      arr[i + 2] += velocities[i + 2] * timeDelta;

      if (arr[i + 1] < 0.0) {
        arr[i + 1] = 5.0;
      }
    }
    posAttr.needsUpdate = true;
  };

  return { geometry, positions, velocities, update };
}

export function applyBakedAoToGroup(
  group: THREE.Group,
  preset: AoFogPreset,
  aoMin = 0.48,
  skipMat?: THREE.Material,
): void {
  const bakedGeos = new Set<THREE.BufferGeometry>();
  const patchedMats = new Set<THREE.Material>();

  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh)) return;
    const mat = obj.material;
    if (!(mat instanceof THREE.MeshStandardMaterial) || mat === skipMat) return;
    if (!bakedGeos.has(obj.geometry)) {
      bakedGeos.add(obj.geometry);
      if (!obj.geometry.attributes.color) {
        bakeVerticalGradientAO(obj.geometry, aoMin, 1.0, 0.32);
      }
    }
    if (!patchedMats.has(mat)) {
      patchedMats.add(mat);
      applyBakedAoAndExpFog(mat, preset, true);
    }
  });
}
