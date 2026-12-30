import * as THREE from 'three';

const sharedTime = { value: 0 };

const DIVINE_PARTICLE_POOL_SIZE = 10000;
export const divineParticleBuffer = new Float32Array(DIVINE_PARTICLE_POOL_SIZE * 7);
export const divineParticleMetadata = new Int32Array(DIVINE_PARTICLE_POOL_SIZE);

export function tickDivineShaders(): void {
  sharedTime.value = performance.now() * 0.001;
}

/**
 * HDR-boosted Fresnel + swirling energy core shader for divine astras.
 * Crosses the UnrealBloomPass threshold (0.82-0.88) cleanly in Balanced & Ultra
 * while still looking vibrant and zero-overhead in Low.
 */
export function createAstraProjectileMaterial(
  colorHex: number,
  hdrIntensity = 2.25,
): THREE.ShaderMaterial {
  const baseColor = new THREE.Color(colorHex);
  const coreColor = baseColor.clone().lerp(new THREE.Color(0xffffff), 0.62);

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: sharedTime,
      uColor: { value: baseColor },
      uCoreColor: { value: coreColor },
      uIntensity: { value: hdrIntensity },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vLocalPos = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uCoreColor;
      uniform float uIntensity;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        float ndv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.1);
        float core = pow(ndv, 1.6);

        float swirl = 0.78 + 0.22 * sin(vLocalPos.x * 14.0 + vLocalPos.y * 10.0 - uTime * 9.5);
        float pulse = 0.90 + 0.10 * sin(uTime * 11.0);

        vec3 col = mix(uColor, uCoreColor, core * 0.85) * (0.55 + fresnel * 1.15) * swirl * pulse;
        gl_FragColor = vec4(col * uIntensity, 0.96);
      }
    `,
  });
}

/**
 * Volumetric additive sky beam with soft edge fade, rising helical energy bands,
 * and ground flare — triggers crisp HDR bloom in Balanced & Ultra.
 */
export function createSkyBeamMaterial(colorHex: number): THREE.ShaderMaterial {
  const baseColor = new THREE.Color(colorHex);
  const coreColor = baseColor.clone().lerp(new THREE.Color(0xffffff), 0.7);

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedTime,
      uColor: { value: baseColor },
      uCoreColor: { value: coreColor },
      uLifeRatio: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uCoreColor;
      uniform float uLifeRatio;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        // Soft cylindrical falloff so the beam has no harsh edges
        float ndv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
        float edge = pow(ndv, 1.5);

        // Rising helical energy bands
        float band = 0.65 + 0.35 * sin(vUv.y * 28.0 - uTime * 10.0 + vUv.x * 6.28318);
        // Stronger ground impact flare, smooth fade at sky top
        float vertFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
        float groundFlare = exp(-vUv.y * 6.5) * 1.1;

        vec3 col = mix(uColor, uCoreColor, pow(ndv, 2.6) * 0.8 + groundFlare * 0.35);
        float alpha = clamp((edge * vertFade * band + groundFlare * edge * 0.45) * uLifeRatio, 0.0, 1.0);

        gl_FragColor = vec4(col * 2.15 * alpha, alpha);
      }
    `,
  });
}

export function updateSkyBeamMaterial(mat: THREE.Material | THREE.Material[], lifeRatio: number): void {
  if (Array.isArray(mat)) {
    mat.forEach((m) => updateSkyBeamMaterial(m, lifeRatio));
    return;
  }
  if (mat instanceof THREE.ShaderMaterial && mat.uniforms.uLifeRatio) {
    mat.uniforms.uLifeRatio.value = Math.max(0, lifeRatio);
  } else if (mat instanceof THREE.MeshBasicMaterial) {
    mat.opacity = Math.max(0, lifeRatio) * 0.78;
  }
}

/**
 * HDR-boosted additive spark material so impact bursts and Dharma Pulse glow under bloom.
 */
export function createBurstParticleMaterial(colorHex: number): THREE.MeshBasicMaterial {
  const c = new THREE.Color(colorHex).multiplyScalar(1.85);
  return new THREE.MeshBasicMaterial({
    color: c,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}
/**
 * Expanding HDR ground shockwave ring for Dharma Pulse, Brahmastra & boss impacts.
 */
export function createShockwaveRingMaterial(colorHex: number): THREE.ShaderMaterial {
  const baseColor = new THREE.Color(colorHex);
  const hotColor = baseColor.clone().lerp(new THREE.Color(0xffffff), 0.58);

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: baseColor },
      uHotColor: { value: hotColor },
      uAlpha: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uHotColor;
      uniform float uAlpha;
      varying vec2 vUv;

      void main() {
        float dist = length(vUv - 0.5) * 2.0;
        float rim = smoothstep(0.62, 0.90, dist) * smoothstep(1.0, 0.90, dist);
        float innerGlow = smoothstep(0.35, 0.86, dist) * (1.0 - smoothstep(0.86, 1.0, dist)) * 0.35;
        vec3 col = mix(uColor, uHotColor, rim * 0.85);
        float a = clamp((rim + innerGlow) * uAlpha, 0.0, 1.0);
        gl_FragColor = vec4(col * 2.4 * a, a);
      }
    `,
  });
}

export function updateShockwaveMaterial(
  mat: THREE.Material | THREE.Material[],
  alpha: number,
): void {
  if (Array.isArray(mat)) {
    mat.forEach((m) => updateShockwaveMaterial(m, alpha));
    return;
  }
  if (mat instanceof THREE.ShaderMaterial && mat.uniforms.uAlpha) {
    mat.uniforms.uAlpha.value = Math.max(0, alpha);
  }
}