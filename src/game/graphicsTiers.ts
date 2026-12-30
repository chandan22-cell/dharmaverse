import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type GraphicsTier = 'low' | 'balanced' | 'ultra';

export function createProceduralNoiseTexture(type: 'roughness' | 'normal'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const imgData = ctx.createImageData(256, 256);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const x = (i / 4) % 256;
      const y = Math.floor((i / 4) / 256);
      const noise = (Math.sin(x * 0.2) * Math.cos(y * 0.2) + Math.sin(x * 0.05) * 0.5 + 0.5) * 127 + 64;
      const val = Math.min(255, Math.max(0, Math.floor(noise)));
      if (type === 'roughness') {
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
      } else {
        data[i] = 128 + Math.floor((Math.random() - 0.5) * 40);
        data[i + 1] = 128 + Math.floor((Math.random() - 0.5) * 40);
        data[i + 2] = 255;
      }
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

interface TierConfig {
  label: string;
  maxDpr: number;
  shadows: boolean;
  shadowSize: number;
  bloom: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  envMap: boolean;
  skyShader: boolean;
  godRays: boolean;
  exposure: number;
}

interface RealmAtmosphere {
  sunColor: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  horizonColor: number;
  zenithColor: number;
  rayColor: number;
}

const STORAGE_KEY = 'dv_graphics_tier';
const TIER_ORDER: readonly GraphicsTier[] = ['low', 'balanced', 'ultra'];

// Strictly separated atmospheric identities for Treta Yuga vs Dvapara Yuga
const REALM_ATMOSPHERES: Record<'ramayan' | 'mahabharat', RealmAtmosphere> = {
  ramayan: {
    // Treta Yuga: radiant golden-dawn sanctity
    sunColor: 0xffe8b6,
    sunPos: [42, 68, 36],
    hemiSky: 0x7cb6c9,
    hemiGround: 0x5c462e,
    horizonColor: 0xfadca8,
    zenithColor: 0x3b72b0,
    rayColor: 0xffe6a8,
  },
  mahabharat: {
    // Dvapara Yuga: dramatic low-angle twilight-copper battlefield
    sunColor: 0xffc184,
    sunPos: [-48, 34, 42],
    hemiSky: 0x56648a,
    hemiGround: 0x3b261d,
    horizonColor: 0xe6956c,
    zenithColor: 0x1e2c4f,
    rayColor: 0xffb36b,
  },
};

const TIER_CONFIGS: Record<GraphicsTier, TierConfig> = {
  low: {
    label: 'LOW',
    maxDpr: 1.5,
    shadows: false,
    shadowSize: 0,
    bloom: false,
    bloomStrength: 0,
    bloomRadius: 0,
    bloomThreshold: 1,
    envMap: false,
    skyShader: false,
    godRays: false,
    exposure: 1.02,
  },
  balanced: {
    label: 'BALANCED',
    maxDpr: 1.75,
    shadows: true,
    shadowSize: 1024,
    bloom: true,
    bloomStrength: 0.28,
    bloomRadius: 0.45,
    bloomThreshold: 0.88,
    envMap: true,
    skyShader: true,
    godRays: false,
    exposure: 1.04,
  },
  ultra: {
    label: 'ULTRA',
    maxDpr: 2.0,
    shadows: true,
    shadowSize: 2048,
    bloom: true,
    bloomStrength: 0.42,
    bloomRadius: 0.55,
    bloomThreshold: 0.82,
    envMap: true,
    skyShader: true,
    godRays: true,
    exposure: 1.06,
  },
};

export function detectGraphicsTier(renderer: THREE.WebGLRenderer): GraphicsTier {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY) as GraphicsTier | null;
    if (saved === 'low' || saved === 'balanced' || saved === 'ultra') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }

  let gpuName = '';
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      gpuName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    }
  } catch {
    // Ignore WebGL debug extension errors
  }

  const lower = gpuName.toLowerCase();
  const isSoftwareOrIntegrated =
    /swiftshader|llvmpipe|intel\(r\)\s*(hd|uhd)|amd radeon\(tm\) graphics|radeon graphics|adreno|mali/i.test(lower);
  const isDiscreteHigh =
    /rtx|rx\s*[6789]\d{3}|gtx\s*(16|20|30|40)|apple m[1-9]|arc\s*a[57]/i.test(lower);

  const nav = navigator as Navigator & { deviceMemory?: number };
  const memGb = nav.deviceMemory ?? 8;

  if (isDiscreteHigh && memGb >= 8) return 'ultra';
  if (isSoftwareOrIntegrated || memGb <= 4) return 'low';
  return 'balanced';
}

function createSkyDome(sunDir: THREE.Vector3): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunDir.clone().normalize() },
      uHorizonColor: { value: new THREE.Color(0xfadca8) },
      uZenithColor: { value: new THREE.Color(0x3b72b0) },
      uSunColor: { value: new THREE.Color(0xffe8b6) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uHorizonColor;
      uniform vec3 uZenithColor;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        float grad = pow(clamp(dir.y, 0.0, 1.0), 0.55);
        vec3 col = mix(uHorizonColor, uZenithColor, grad);

        // Atmospheric horizon glow band
        float horizonBand = exp(-abs(dir.y) * 9.0);
        col = mix(col, uSunColor, horizonBand * 0.38);

        // Soft solar disc + halo
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 11.0) * 0.45;
        float core = smoothstep(0.9965, 0.9992, sunDot) * 1.2;
        col += uSunColor * (halo + core);

        // Subtle upper-sky shimmer
        float shimmer = sin(dir.x * 8.0 + uTime * 0.15) * cos(dir.z * 8.0 - uTime * 0.12);
        col += uSunColor * max(shimmer, 0.0) * 0.015 * h;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(290, 28, 16), material);
  mesh.name = '__dv_sky_dome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, material };
}

function createGodRays(sunDir: THREE.Vector3): {
  group: THREE.Group;
  material: THREE.ShaderMaterial;
  orient: (dir: THREE.Vector3) => void;
} {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xffe6a8) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        float radial = 1.0 - abs(vUv.x * 2.0 - 1.0);
        float edge = pow(clamp(radial, 0.0, 1.0), 2.2);
        float fade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float pulse = 0.72 + 0.28 * sin(uTime * 0.65 + vUv.x * 6.0);
        float alpha = edge * fade * 0.085 * pulse;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const group = new THREE.Group();
  group.name = '__dv_god_rays';
  const positions: [number, number, number][] = [
    [-22, 42, -18],
    [8, 48, -10],
    [26, 40, 14],
    [-8, 44, 24],
  ];

  const shaftGeo = new THREE.PlaneGeometry(14, 110);
  const shafts: THREE.Mesh[] = [];
  for (const [x, y, z] of positions) {
    const shaft = new THREE.Mesh(shaftGeo, material);
    shaft.name = '__dv_god_ray_shaft';
    shaft.position.set(x, y, z);
    group.add(shaft);
    shafts.push(shaft);
  }

  const orient = (dir: THREE.Vector3): void => {
    const baseDir = dir.clone().normalize();
    shafts.forEach((shaft, idx) => {
      const [x, y, z] = positions[idx];
      shaft.position.set(x + baseDir.x * 16, y, z + baseDir.z * 16);
      shaft.lookAt(x - baseDir.x * 40, -10, z - baseDir.z * 40);
      shaft.rotation.z = 0.28;
    });
  };

  orient(sunDir);
  return { group, material, orient };
}

function isNonShadowMaterial(mat: THREE.Material | THREE.Material[]): boolean {
  const mats = Array.isArray(mat) ? mat : [mat];
  return mats.every((m) => {
    const std = m as THREE.MeshBasicMaterial;
    return (
      Boolean(std.wireframe) ||
      (m.transparent && m.opacity < 0.7) ||
      m.blending === THREE.AdditiveBlending
    );
  });
}

function isFlatSurface(mesh: THREE.Mesh): boolean {
  const n = mesh.name.toLowerCase();
  if (/(ground|floor|terrain|water|sea|river|sandplane|horizon)/i.test(n)) {
    return true;
  }
  const geo = mesh.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return false;
  const sx = (bb.max.x - bb.min.x) * Math.abs(mesh.scale.x);
  const sy = (bb.max.y - bb.min.y) * Math.abs(mesh.scale.y);
  const sz = (bb.max.z - bb.min.z) * Math.abs(mesh.scale.z);
  const span = Math.max(sx, sz);
  return span > 28 && sy < 0.6;
}

export class GraphicsPipeline {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private envTex: THREE.Texture | null = null;
  private skyDome: { mesh: THREE.Mesh; material: THREE.ShaderMaterial };
  private godRays: {
    group: THREE.Group;
    material: THREE.ShaderMaterial;
    orient: (dir: THREE.Vector3) => void;
  };
  private badge: HTMLButtonElement | null = null;
  private currentTier: GraphicsTier;
  private activeRealm: 'ramayan' | 'mahabharat' = 'ramayan';
  private lastSkyHex = 0x99ccff;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.sunLight = sunLight;
    this.hemiLight = hemiLight;

    this.skyDome = createSkyDome(sunLight.position);
    this.scene.add(this.skyDome.mesh);

    this.godRays = createGodRays(sunLight.position);
    this.scene.add(this.godRays.group);

    this.currentTier = detectGraphicsTier(renderer);
    this.applyTier(this.currentTier, false);
    this.mountBadge();
    window.addEventListener('keydown', this.onKeyDown);
  }

  public getTier(): GraphicsTier {
    return this.currentTier;
  }

  public cycleTier(): GraphicsTier {
    const nextIdx = (TIER_ORDER.indexOf(this.currentTier) + 1) % TIER_ORDER.length;
    const next = TIER_ORDER[nextIdx];
    this.applyTier(next, true);
    return next;
  }

  public setRealm(realmId: string): void {
    this.activeRealm = realmId.toLowerCase().includes('mahabharat') ? 'mahabharat' : 'ramayan';
    this.applyRealmLighting();
    this.refreshShadows();
  }

  private applyRealmLighting(): void {
    const atmo = REALM_ATMOSPHERES[this.activeRealm];
    this.sunLight.color.setHex(atmo.sunColor);
    this.sunLight.position.set(atmo.sunPos[0], atmo.sunPos[1], atmo.sunPos[2]);
    this.hemiLight.color.setHex(atmo.hemiSky);
    this.hemiLight.groundColor.setHex(atmo.hemiGround);

    this.skyDome.material.uniforms.uHorizonColor.value.setHex(atmo.horizonColor);
    this.skyDome.material.uniforms.uZenithColor.value.setHex(atmo.zenithColor);
    this.skyDome.material.uniforms.uSunColor.value.setHex(atmo.sunColor);
    this.skyDome.material.uniforms.uSunDir.value.copy(this.sunLight.position).normalize();

    this.godRays.material.uniforms.uColor.value.setHex(atmo.rayColor);
    this.godRays.orient(this.sunLight.position);

    if (this.sunLight.castShadow) {
      this.sunLight.shadow.camera.updateProjectionMatrix();
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public refreshShadows(): void {
    const enable = TIER_CONFIGS[this.currentTier].shadows;
    this.scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.name.startsWith('__dv_')) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        return;
      }
      if (!enable) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        return;
      }
      if (isNonShadowMaterial(obj.material)) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        return;
      }
      obj.receiveShadow = true;
      obj.castShadow = !isFlatSurface(obj);
    });

    if (enable) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public applyTier(tier: GraphicsTier, persist = true): void {
    this.currentTier = tier;
    const cfg = TIER_CONFIGS[tier];

    if (persist) {
      try {
        window.localStorage.setItem(STORAGE_KEY, tier);
      } catch {
        // Ignore storage access errors
      }
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.maxDpr));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = cfg.exposure;

    // Shadows
    this.renderer.shadowMap.enabled = cfg.shadows;
    if (cfg.shadows) {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.sunLight.castShadow = true;
      if (this.sunLight.shadow.mapSize.x !== cfg.shadowSize) {
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
        this.sunLight.shadow.mapSize.set(cfg.shadowSize, cfg.shadowSize);
      }
      const d = 72;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 1;
      this.sunLight.shadow.camera.far = 220;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.03;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    } else {
      this.sunLight.castShadow = false;
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }

    // Tier light intensity balance
    this.hemiLight.intensity = tier === 'ultra' ? 0.42 : tier === 'balanced' ? 0.54 : 0.70;
    this.sunLight.intensity = tier === 'ultra' ? 2.75 : tier === 'balanced' ? 2.35 : 1.95;
    this.sunLight.intensity = tier === 'ultra' ? 2.55 : tier === 'balanced' ? 2.35 : 2.2;

    // Procedural IBL reflections (makes gold / metallic props gleam)
    if (cfg.envMap) {
      if (!this.envTex) {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const room = new RoomEnvironment();
        this.envTex = pmrem.fromScene(room, 0.04).texture;
        room.dispose();
        pmrem.dispose();
      }
      this.scene.environment = this.envTex;
    } else {
      this.scene.environment = null;
    }

    // Sky shader & god rays
    this.skyDome.mesh.visible = cfg.skyShader;
    this.godRays.group.visible = cfg.godRays;
    this.applyRealmLighting();
    this.refreshShadows();

    // Bloom composer
    if (cfg.bloom) {
      if (!this.composer) {
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloomPass = new UnrealBloomPass(
          new THREE.Vector2(window.innerWidth, window.innerHeight),
          cfg.bloomStrength,
          cfg.bloomRadius,
          cfg.bloomThreshold,
        );
        this.composer.addPass(this.bloomPass);
        this.composer.addPass(new OutputPass());
      } else if (this.bloomPass) {
        this.bloomPass.strength = cfg.bloomStrength;
        this.bloomPass.radius = cfg.bloomRadius;
        this.bloomPass.threshold = cfg.bloomThreshold;
      }
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.maxDpr));
      this.composer.setSize(window.innerWidth, window.innerHeight);
    }

    this.updateBadge();
  }

  public syncAtmosphere(skyHex: number): void {
    this.lastSkyHex = skyHex;
    // Detect realm switch cleanly if called without setRealm()
    const c = new THREE.Color(this.lastSkyHex);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    if (hsl.l < 0.36 && this.activeRealm !== 'mahabharat') {
      this.activeRealm = 'mahabharat';
    }
    this.applyRealmLighting();
    this.refreshShadows();
  }

  public resize(width: number, height: number): void {
    const cfg = TIER_CONFIGS[this.currentTier];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.maxDpr));
    this.renderer.setSize(width, height);
    if (this.composer && cfg.bloom) {
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.maxDpr));
      this.composer.setSize(width, height);
      this.bloomPass?.resolution.set(width, height);
    }
  }

  public render(): void {
    const t = performance.now() * 0.001;
    const cfg = TIER_CONFIGS[this.currentTier];

    if (cfg.skyShader) {
      this.skyDome.material.uniforms.uTime.value = t;
    }
    if (cfg.godRays) {
      this.godRays.material.uniforms.uTime.value = t;
    }

    if (cfg.bloom && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.key === 'F8') {
      ev.preventDefault();
      this.cycleTier();
    }
  };

  private mountBadge(): void {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = 'Click or press F8 to switch graphics tier (Low / Balanced / Ultra)';
    btn.style.cssText =
      'position:fixed;right:12px;bottom:12px;z-index:50;padding:5px 10px;border-radius:999px;' +
      'border:1px solid rgba(255,255,255,0.22);background:rgba(12,16,24,0.68);color:#f3e7cf;' +
      'font:600 11px/1.2 system-ui,-apple-system,sans-serif;letter-spacing:0.06em;' +
      'cursor:pointer;backdrop-filter:blur(6px);transition:background 120ms ease;';
    btn.addEventListener('click', () => {
      this.cycleTier();
      btn.blur();
    });
    document.body.appendChild(btn);
    this.badge = btn;
    this.updateBadge();
  }

  private updateBadge(): void {
    if (!this.badge) return;
    const cfg = TIER_CONFIGS[this.currentTier];
    const dot =
      this.currentTier === 'ultra' ? '#ffd166' : this.currentTier === 'balanced' ? '#6cf1e7' : '#9aa5b1';
    this.badge.innerHTML =
      `<span style="display:inline-block;width:7px;height:7px;border-radius:50%;` +
      `background:${dot};margin-right:6px;vertical-align:middle;"></span>GFX: ${cfg.label} (F8)`;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.badge?.remove();
    this.badge = null;
    this.composer?.dispose();
    this.skyDome.mesh.geometry.dispose();
    this.skyDome.material.dispose();
    this.godRays.group.children.forEach((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    });
    this.godRays.material.dispose();
    this.sunLight.shadow.map?.dispose();
    this.envTex?.dispose();
  }
}