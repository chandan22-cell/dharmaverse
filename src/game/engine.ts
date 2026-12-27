import * as THREE from 'three';
import { GraphicsPipeline } from './graphicsTiers';
import { trySwapWithModel } from './modelLoader';
import { createAstraProjectileMaterial, createBurstParticleMaterial, createSkyBeamMaterial, tickDivineShaders, updateSkyBeamMaterial, createShockwaveRingMaterial, updateShockwaveMaterial } from './divineShaders';
import { SoundEngine } from './audio';
import { REALM_QUESTS } from './quests';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import {
  ASTRA_LIST,
  BLOCK_LIST,
  FORMATION_LABELS,
  type AstraDefinition,
  type BlockType,
  type FormationMode,
  type GameMode,
  type HudSnapshot,
  type QuestChoice,
  type QuestDefinition,
  type RadarEntity,
  type RealmId,
} from './types';
import { buildRealm, type RealmAssets } from './worldBuilder';

const GRID_SIZE = 2;

interface PlacedBlock {
  key: string;
  gx: number;
  gy: number;
  gz: number;
  type: BlockType;
  mesh: THREE.Mesh;
}

interface Unit {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  isBoss: boolean;
  isAlly: boolean;
  attackCooldown: number;
  hitFlash: number;
}

interface Projectile {
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  damage: number;
  splashRadius: number;
  color: number;
  fromEnemy: boolean;
  astraId?: AstraDefinition['id'];
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface Shockwave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface SkyBeam {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export class DharmaVerseEngine {
  private canvas: HTMLCanvasElement;
  private onHud: (snap: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private graphics!: GraphicsPipeline;
  private textures: ProceduralTextures;
  private audio = new SoundEngine();

  private mode: GameMode = 'title';
  private realm: RealmId = 'ramayan';
  private realmAssets: RealmAssets | null = null;
  private dynamicGroup = new THREE.Group();

  // Player state
  private playerMesh: THREE.Group;
  private playerX = 0;
  private playerY = 0;
  private playerZ = 30;
  private playerVy = 0;
  private playerYaw = 0; // 0 = looking -Z (north)
  private camPitch = 0.24;
  private grounded = true;
  private hp = 120;
  private maxHp = 120;
  private energy = 100;
  private maxEnergy = 100;
  private dharma = 0;
  private wave = 1;
  private wavePending = false;
  private waveTimer = 0;
  private screenShake = 0;

  // Chariot state
  private chariotMesh: THREE.Group;
  private chariotWheels: THREE.Mesh[] = [];
  private chariotX = 6;
  private chariotY = 0;
  private chariotZ = 30;
  private chariotYaw = 0;
  private mounted = false;

  // Build state
  private buildMode = false;
  private selectedBlock: BlockType = 'limestone';
  private blocks = new Map<string, PlacedBlock>();
  private blockMaterials: Record<BlockType, THREE.MeshStandardMaterial>;
  private blockGeo = new THREE.BoxGeometry(GRID_SIZE, GRID_SIZE, GRID_SIZE);
  private ghostMesh: THREE.Mesh;
  private ghostTarget: { gx: number; gy: number; gz: number } | null = null;
  private ghostRemoveKey: string | null = null;

  // Combat & squad state
  private astraIndex = 0;
  private astraCooldown = 0;
  private pulseCooldown = 0;
  private formation: FormationMode = 'follow';
  private astraDamageMult = 1.0;
  private energyRegenMult = 1.0;
  private allyDamageMult = 1.0;
  private playerShieldMult = 1.0;
  private chariotSpeedBonus = 1.0;
  private completedQuests = new Set<string>();
  private nearbyQuest: QuestDefinition | null = null;
  private activeQuest: QuestDefinition | null = null;
  private instancedDummy = new THREE.Object3D();
  private enemies: Unit[] = [];
  private allies: Unit[] = [];
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private skyBeams: SkyBeam[] = [];
  private shockwaves: Shockwave[] = [];
  private hitstopTimer = 0;

  // Dust motes for Kurukshetra atmosphere / ocean sparkles
  private dustPoints: THREE.Points;

  // Input state
  private keys = new Set<string>();
  private pointerLocked = false;
  private dragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // Toast
  private toastText = '';
  private toastTimer = 0;

  // Loop
  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private particleGeo = new THREE.SphereGeometry(0.24, 6, 6);
  private raycaster = new THREE.Raycaster();
  private screenCenter = new THREE.Vector2(0, 0);

  constructor(canvas: HTMLCanvasElement, onHud: (snap: HudSnapshot) => void) {
    this.canvas = canvas;
    this.onHud = onHud;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); // DV-3D-DPR-01
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    // Low-VRAM mode (DV-3D-AO-01): rely on baked vertex AO + exp height fog instead of 2048px shadow maps
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 320);

    this.hemiLight = new THREE.HemisphereLight(0xb7f2ff, 0x9c7f52, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0c8, 2.2);
    this.sunLight.position.set(42, 68, 36);
    this.sunLight.castShadow = false;
    this.scene.add(this.sunLight);

    this.graphics = new GraphicsPipeline(this.renderer, this.scene, this.camera, this.sunLight, this.hemiLight);

    this.textures = createProceduralTextures();
    this.blockMaterials = {
      limestone: new THREE.MeshStandardMaterial({ map: this.textures.limestone, bumpMap: this.textures.limestoneBump, bumpScale: 0.14, roughness: 0.86 }),
      cedar: new THREE.MeshStandardMaterial({ map: this.textures.cedar, bumpMap: this.textures.cedarBump, bumpScale: 0.12, roughness: 0.88 }),
      gold: new THREE.MeshStandardMaterial({
        map: this.textures.gold,
        bumpMap: this.textures.goldBump,
        bumpScale: 0.08,
        metalness: 0.78,
        roughness: 0.34,
      }),
    };

    this.ghostMesh = new THREE.Mesh(
      new THREE.BoxGeometry(GRID_SIZE + 0.04, GRID_SIZE + 0.04, GRID_SIZE + 0.04),
      new THREE.MeshBasicMaterial({
        color: 0x6cf1e7,
        wireframe: true,
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.ghostMesh.visible = false;
    this.scene.add(this.ghostMesh);

    this.scene.add(this.dynamicGroup);

    this.playerMesh = this.createPlayerMesh();
    this.scene.add(this.playerMesh);
    void trySwapWithModel('player', this.playerMesh, () => this.graphics.refreshShadows());

    this.chariotMesh = this.createChariotMesh();
    this.scene.add(this.chariotMesh);
    void trySwapWithModel('chariot', this.chariotMesh, () => this.graphics.refreshShadows());

    this.dustPoints = this.createAtmosphericMotes();
    this.scene.add(this.dustPoints);

    this.loadRealm('ramayan', false);
    this.bindEvents();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private createPlayerMesh(): THREE.Group {
    const g = new THREE.Group();

    const skinMat = new THREE.MeshStandardMaterial({ color: 0x3b536b, roughness: 0.58, metalness: 0.08 });
    const dhotiMat = new THREE.MeshStandardMaterial({ color: 0x8a4c20, roughness: 0.88, metalness: 0.05 });
    const clothDarkMat = new THREE.MeshStandardMaterial({ color: 0x5c201b, roughness: 0.9, metalness: 0.04 });
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xb0843f, metalness: 0.78, roughness: 0.42 });
    const bronzeDarkMat = new THREE.MeshStandardMaterial({ color: 0x6e5128, metalness: 0.72, roughness: 0.52 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1a1f, roughness: 0.86 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3d281a, roughness: 0.88 });
    const bowMat = new THREE.MeshStandardMaterial({
      color: 0xc99c4a,
      metalness: 0.74,
      roughness: 0.34,
      emissive: 0x452c08,
      emissiveIntensity: 0.55,
    });

    // Wide heroic stance: armored legs, greaves & leather sandals
    for (const sx of [-0.22, 0.22]) {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.36), leatherMat);
      boot.position.set(sx, 0.06, -0.04);
      boot.castShadow = true;
      g.add(boot);

      const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.52, 8), bronzeDarkMat);
      greave.position.set(sx, 0.36, 0);
      greave.castShadow = true;
      g.add(greave);

      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), bronzeMat);
      knee.position.set(sx, 0.64, -0.06);
      g.add(knee);

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.52, 8), dhotiMat);
      thigh.position.set(sx, 0.86, 0);
      thigh.castShadow = true;
      g.add(thigh);
    }

    // Layered pleated dhoti skirt + front hanging sash
    const waistSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 0.62, 10), dhotiMat);
    waistSkirt.position.y = 0.92;
    waistSkirt.castShadow = true;
    g.add(waistSkirt);

    const frontSash = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.82, 0.06), clothDarkMat);
    frontSash.position.set(0, 0.72, -0.34);
    frontSash.rotation.x = -0.08;
    g.add(frontSash);

    // Ornate antique bronze waist belt (kamarbandh)
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.36, 0.14, 10), bronzeMat);
    belt.position.y = 1.24;
    g.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.12), bronzeMat);
    buckle.position.set(0, 1.24, -0.34);
    g.add(buckle);

    // Broad V-tapered armored torso + layered cuirass plate
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.31, 0.72, 10), skinMat);
    torso.position.y = 1.62;
    torso.castShadow = true;
    g.add(torso);

    const cuirass = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.54, 0.38), bronzeDarkMat);
    cuirass.position.set(0, 1.68, -0.06);
    cuirass.castShadow = true;
    g.add(cuirass);

    // Crossed chest sash / quiver strap
    const chestBand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.82, 0.44), bronzeMat);
    chestBand.position.set(0, 1.66, -0.02);
    chestBand.rotation.z = 0.58;
    g.add(chestBand);

    // Twin curved shoulder pauldrons
    for (const sx of [-0.46, 0.46]) {
      const pauldron = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
        bronzeMat,
      );
      pauldron.position.set(sx, 1.9, 0);
      pauldron.rotation.z = sx < 0 ? 0.45 : -0.45;
      pauldron.castShadow = true;
      g.add(pauldron);
    }

    // Arms + bronze bracers
    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.62, 8), skinMat);
    leftArm.position.set(-0.5, 1.56, -0.1);
    leftArm.rotation.z = 0.25;
    leftArm.rotation.x = 0.32;
    leftArm.castShadow = true;
    g.add(leftArm);

    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.62, 8), skinMat);
    rightArm.position.set(0.5, 1.58, -0.18);
    rightArm.rotation.z = -0.22;
    rightArm.rotation.x = 0.58;
    rightArm.castShadow = true;
    g.add(rightArm);

    const rightBracer = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.09, 0.22, 8), bronzeMat);
    rightBracer.position.set(0.54, 1.46, -0.34);
    rightBracer.rotation.x = 0.58;
    g.add(rightBracer);

    // Neck + head + dark swept hair
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.18, 8), skinMat);
    neck.position.y = 2.04;
    g.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skinMat);
    head.scale.set(0.92, 1.08, 0.96);
    head.position.y = 2.28;
    head.castShadow = true;
    g.add(head);

    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.24), hairMat);
    hairBack.position.set(0, 2.26, 0.16);
    g.add(hairBack);

    // Three-tier Kirita-Mukuta crown (band, stepped dome, narrow finial)
    const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.245, 0.12, 12), bronzeMat);
    crownBand.position.y = 2.46;
    g.add(crownBand);
    const crownMid = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.23, 0.26, 10), bronzeMat);
    crownMid.position.y = 2.64;
    g.add(crownMid);
    const crownTop = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 8), bronzeMat);
    crownTop.position.y = 2.88;
    g.add(crownTop);

    // Back quiver with feathered arrows
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.72, 8), leatherMat);
    quiver.position.set(-0.18, 1.82, 0.32);
    quiver.rotation.z = -0.35;
    quiver.rotation.x = 0.2;
    g.add(quiver);
    for (let a = 0; a < 3; a++) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.28, 5), bronzeMat);
      shaft.position.set(-0.3 + a * 0.06, 2.22, 0.34 + a * 0.02);
      shaft.rotation.z = -0.35;
      g.add(shaft);
    }

    // Recurve divine bow + bowstring
    const bow = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.042, 6, 18, Math.PI),
      bowMat,
    );
    bow.position.set(0.58, 1.56, -0.38);
    bow.rotation.z = -Math.PI / 2;
    bow.rotation.y = Math.PI / 2;
    bow.castShadow = true;
    g.add(bow);

    const stringGeo = new THREE.CylinderGeometry(0.008, 0.008, 1.5, 4);
    const bowString = new THREE.Mesh(
      stringGeo,
      new THREE.MeshBasicMaterial({ color: 0xe6d3a3 }),
    );
    bowString.position.set(0.58, 1.56, -0.38);
    g.add(bowString);

    // Layered billowing royal cape with bronze clasp
    const capeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.055), clothDarkMat);
    capeUpper.position.set(0, 1.62, 0.32);
    capeUpper.rotation.x = 0.18;
    capeUpper.castShadow = true;
    g.add(capeUpper);

    const capeLower = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.92, 0.05), clothDarkMat);
    capeLower.position.set(0, 0.92, 0.46);
    capeLower.rotation.x = 0.3;
    capeLower.castShadow = true;
    g.add(capeLower);

    return g;
  }

  private createChariotMesh(): THREE.Group {
    const g = new THREE.Group();
    const goldMat = new THREE.MeshStandardMaterial({
      map: this.textures.gold,
      color: 0xc29548,
      metalness: 0.76,
      roughness: 0.44,
    });
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.cedar, roughness: 0.75 });
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0x8f431d,
      roughness: 0.9,
      emissive: 0x2a1004,
      side: THREE.DoubleSide,
    });

    // Deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.36, 3.6), woodMat);
    deck.position.y = 0.9;
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);

    // Front golden shield wall
    const front = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.15, 0.28), goldMat);
    front.position.set(0, 1.6, -1.7);
    front.castShadow = true;
    g.add(front);

    // Side rails
    for (const sx of [-1.25, 1.25]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.75, 3.3), goldMat);
      rail.position.set(sx, 1.4, -0.05);
      rail.castShadow = true;
      g.add(rail);
    }

    // Twin spoked wheels
    this.chariotWheels = [];
    for (const sx of [-1.52, 1.52]) {
      const wheel = new THREE.Mesh(
        new THREE.TorusGeometry(0.9, 0.14, 8, 16),
        goldMat,
      );
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(sx, 0.92, 0.25);
      wheel.castShadow = true;
      g.add(wheel);
      this.chariotWheels.push(wheel);
    }

    // Stylized twin front steeds pulling the chariot
    const steedMat = new THREE.MeshStandardMaterial({ color: 0xf4ede0, roughness: 0.65 });
    for (const sx of [-0.75, 0.75]) {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 1.6), steedMat);
      body.position.set(sx, 1.15, -3.4);
      body.castShadow = true;
      g.add(body);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.8, 0.42), steedMat);
      neck.position.set(sx, 1.65, -4.1);
      neck.rotation.x = -0.35;
      g.add(neck);
    }

    // Chariot royal banner mast
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.4, 6), goldMat);
    mast.position.set(0, 3.2, -1.55);
    g.add(mast);
    const pennant = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.75), flagMat);
    pennant.position.set(0.8, 4.9, -1.55);
    g.add(pennant);

    return g;
  }

  private createUnitMesh(isAlly: boolean, isBoss: boolean): THREE.Group {
    const g = new THREE.Group();
    const s = isBoss ? 2.15 : 1.0;

    let bodyColor = 0xc63b2b;
    let accentColor = 0x261d24;
    if (isAlly) {
      bodyColor = this.realm === 'ramayan' ? 0xd98a3b : 0x298c86;
      accentColor = 0xf4c868;
    } else if (isBoss) {
      bodyColor = this.realm === 'ramayan' ? 0x6b1824 : 0x8f2018;
      accentColor = 0xffae34;
    }

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45 * s, 0.58 * s, 1.55 * s, 8),
      new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.55 }),
    );
    body.position.y = 0.8 * s;
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.32 * s, 10, 10),
      new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4 }),
    );
    head.position.y = 1.9 * s;
    head.castShadow = true;
    g.add(head);

    if (isBoss) {
      // Multi-crown radiant boss crest + twin broad shoulders
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.95 * s, 0.08 * s, 6, 18),
        new THREE.MeshBasicMaterial({ color: 0xff9b30 }),
      );
      halo.position.y = 2.1 * s;
      g.add(halo);
      const shoulder = new THREE.Mesh(
        new THREE.BoxGeometry(1.85 * s, 0.36 * s, 0.52 * s),
        new THREE.MeshStandardMaterial({ color: 0xf4c868, metalness: 0.72, roughness: 0.25 }),
      );
      shoulder.position.y = 1.48 * s;
      g.add(shoulder);
    } else if (isAlly) {
      const shield = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.08, 10),
        new THREE.MeshStandardMaterial({
          color: 0x6cf1e7,
          emissive: 0x165c58,
          metalness: 0.4,
          roughness: 0.3,
        }),
      );
      shield.rotation.x = Math.PI / 2;
      shield.position.set(0.42, 1.1, -0.35);
      g.add(shield);
    } else {
      const hornL = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.45, 5),
        new THREE.MeshStandardMaterial({ color: 0xf4c868, metalness: 0.5 }),
      );
      hornL.position.set(-0.22, 2.25, 0);
      hornL.rotation.z = 0.35;
      g.add(hornL);
      const hornR = hornL.clone();
      hornR.position.x = 0.22;
      hornR.rotation.z = -0.35;
      g.add(hornR);
    }

    return g;
  }

  private createAtmosphericMotes(): THREE.Points {
    const count = 260;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 140;
      positions[i * 3 + 1] = 1 + Math.random() * 26;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe6a3,
      size: 0.42,
      transparent: true,
      opacity: 0.58,
    });
    return new THREE.Points(geo, mat);
  }

  private blockKey(gx: number, gy: number, gz: number): string {
    return `${gx},${gy},${gz}`;
  }

  private placeBlock(gx: number, gy: number, gz: number, type: BlockType, countToast = false): boolean {
    const key = this.blockKey(gx, gy, gz);
    if (this.blocks.has(key)) return false;

    const mesh = new THREE.Mesh(this.blockGeo, this.blockMaterials[type]);
    mesh.position.set(gx * GRID_SIZE, gy * GRID_SIZE, gz * GRID_SIZE);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.blockKey = key;
    this.dynamicGroup.add(mesh);

    this.blocks.set(key, { key, gx, gy, gz, type, mesh });
    if (countToast) {
      this.spawnBurst(mesh.position.x, mesh.position.y + 0.6, mesh.position.z, 0xf4c868, 7);
      this.audio.playBlock(true);
      this.dharma += 5;
    }
    return true;
  }

  private removeBlock(key: string): boolean {
    const block = this.blocks.get(key);
    if (!block) return false;
    this.dynamicGroup.remove(block.mesh);
    this.blocks.delete(key);
    this.spawnBurst(block.mesh.position.x, block.mesh.position.y, block.mesh.position.z, 0xcfc4ad, 8);
    this.audio.playBlock(false);
    return true;
  }

  private getEffectiveGround(x: number, z: number): number {
    let ground = this.realmAssets ? this.realmAssets.getGroundHeight(x, z) : 0;
    const gx = Math.round(x / GRID_SIZE);
    const gz = Math.round(z / GRID_SIZE);
    // Check block stack beneath player
    for (let gy = -2; gy <= 8; gy++) {
      const b = this.blocks.get(this.blockKey(gx, gy, gz));
      if (b) {
        const top = gy * GRID_SIZE + GRID_SIZE / 2;
        if (top > ground && top <= this.playerY + 1.8) {
          ground = top;
        }
      }
    }
    return ground;
  }

  private clearDynamicEntities(): void {
    const disposedMats = new Set<THREE.Material>();
    for (const pt of this.particles) {
      if (!disposedMats.has(pt.mesh.material as THREE.Material)) {
        disposedMats.add(pt.mesh.material as THREE.Material);
        (pt.mesh.material as THREE.Material).dispose();
      }
    }
    for (const beam of this.skyBeams) {
      beam.mesh.geometry.dispose();
      (beam.mesh.material as THREE.Material).dispose();
    }
    while (this.dynamicGroup.children.length > 0) {
      this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    }
    this.blocks.clear();
    this.enemies = [];
    this.allies = [];
    this.projectiles = [];
    this.particles = [];
    for (const sw of this.shockwaves) { sw.mesh.geometry.dispose(); (sw.mesh.material as THREE.Material).dispose(); }
    this.shockwaves = [];
    this.skyBeams = [];
  }

  public loadRealm(realm: RealmId, startPlaying: boolean): void {
    this.realm = realm;
    if (this.realmAssets) {
      this.scene.remove(this.realmAssets.group);
      this.realmAssets.dispose();
    }
    this.clearDynamicEntities();

    this.realmAssets = buildRealm(realm, this.textures);
    this.scene.add(this.realmAssets.group);

    this.scene.background = new THREE.Color(this.realmAssets.skyColor);
    this.graphics?.setRealm(realm);
    this.scene.fog = new THREE.Fog(
      this.realmAssets.fogColor,
      this.realmAssets.fogNear,
      this.realmAssets.fogFar,
    );
    this.sunLight.color.setHex(this.realmAssets.sunColor);
    this.sunLight.intensity = this.realmAssets.sunIntensity;
    this.hemiLight.color.setHex(this.realmAssets.hemiSky);
    this.hemiLight.groundColor.setHex(this.realmAssets.hemiGround);

    // Populate starter blocks (Ram Setu / Kurukshetra barricades)
    for (const sb of this.realmAssets.starterBlocks) {
      this.placeBlock(
        Math.round(sb.x / GRID_SIZE),
        Math.round(sb.y / GRID_SIZE),
        Math.round(sb.z / GRID_SIZE),
        sb.type,
        false,
      );
    }

    // Reset player & chariot
    this.playerX = 0;
    this.playerZ = 30;
    this.playerY = this.getEffectiveGround(this.playerX, this.playerZ);
    this.playerVy = 0;
    this.playerYaw = 0;
    this.camPitch = 0.24;
    this.mounted = false;
    this.chariotX = 7;
    this.chariotZ = 29;
    this.chariotY = this.getEffectiveGround(this.chariotX, this.chariotZ);
    this.chariotYaw = 0;
    this.hp = this.maxHp;
    this.energy = this.maxEnergy;
    this.wave = 1;
    this.wavePending = false;
    this.buildMode = false;
    this.formation = 'follow';
    this.astraDamageMult = 1.0;
    this.energyRegenMult = 1.0;
    this.allyDamageMult = 1.0;
    this.playerShieldMult = 1.0;
    this.chariotSpeedBonus = 1.0;
    this.nearbyQuest = null;
    this.activeQuest = null;
    this.dharma = startPlaying ? this.dharma : 0;

    // Hide beacons for quests already completed in this realm
    if (this.realmAssets) {
      for (const [qid, beacon] of this.realmAssets.questBeacons.entries()) {
        beacon.visible = !this.completedQuests.has(qid);
      }
    }

    this.spawnAllies();
    this.spawnWave(1);

    this.audio.setRealm(realm);
    if (startPlaying) {
      this.mode = 'playing';
      this.audio.unlock();
      this.audio.playShankha();
      this.showToast(`${this.realmAssets.title} — ${this.realmAssets.subtitle}`);
    }
    this.pushHud();
  }

  private spawnAllies(count = 5, nearPlayer = false): void {
    for (let i = 0; i < count; i++) {
      const mesh = this.createUnitMesh(true, false);
      const ax = nearPlayer ? this.playerX + (i - 0.5) * 3.0 : (i - 2) * 3.2;
      const az = nearPlayer ? this.playerZ + 3.2 : 33 + Math.abs(i - 2) * 1.1;
      const ay = this.getEffectiveGround(ax, az);
      mesh.position.set(ax, ay, az);
      this.dynamicGroup.add(mesh);
      this.allies.push({
        mesh,
        x: ax,
        y: ay,
        z: az,
        vx: 0,
        vz: 0,
        hp: 100,
        maxHp: 100,
        speed: 9.2,
        radius: 0.75,
        isBoss: false,
        isAlly: true,
        attackCooldown: 0.4 + Math.random() * 0.4,
        hitFlash: 0,
      });
    }
  }

  public interactNearbyQuest(): void {
    if (this.mode !== 'playing' || !this.nearbyQuest) return;
    this.activeQuest = this.nearbyQuest;
    this.mode = 'quest';
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    this.audio.unlock();
    this.audio.playShankha();
    this.pushHud();
  }

  public selectQuestChoice(choiceId: string): void {
    if (!this.activeQuest) return;
    const quest = this.activeQuest;
    const choice: QuestChoice | undefined = quest.choices.find((c) => c.id === choiceId);
    if (!choice) return;

    this.completedQuests.add(quest.id);
    this.dharma += choice.dharmaReward;
    const beacon = this.realmAssets?.questBeacons.get(quest.id);
    if (beacon) beacon.visible = false;

    switch (choice.effect) {
      case 'vanara_blessing':
        this.energyRegenMult += 0.25;
        this.spawnAllies(2, true);
        break;
      case 'vanara_charge':
        this.allyDamageMult += 0.3;
        this.spawnAllies(1, true);
        break;
      case 'panchavati_fortify': {
        this.hp = this.maxHp;
        const bx = Math.round(quest.x / GRID_SIZE);
        const bz = Math.round(quest.z / GRID_SIZE);
        this.placeBlock(bx - 2, 0, bz - 2, 'cedar', false);
        this.placeBlock(bx + 2, 0, bz - 2, 'cedar', false);
        this.placeBlock(bx - 2, 1, bz - 2, 'gold', false);
        this.placeBlock(bx + 2, 1, bz - 2, 'gold', false);
        break;
      }
      case 'panchavati_agni':
        this.astraDamageMult += 0.25;
        this.spawnSkyBeam(quest.x, quest.z, 0xff8a30);
        break;
      case 'gita_sattva':
        this.hp = this.maxHp;
        this.energy = this.maxEnergy;
        this.playerShieldMult = 0.8;
        break;
      case 'gita_rajas':
        this.astraDamageMult += 0.3;
        this.chariotSpeedBonus = 1.24;
        break;
      case 'indraprastha_phalanx':
        this.spawnAllies(2, true);
        this.allies.forEach((a) => {
          a.hp = a.maxHp;
        });
        break;
      case 'indraprastha_astra':
        this.energy = this.maxEnergy;
        this.energyRegenMult += 0.25;
        this.spawnSkyBeam(quest.x, quest.z, 0xffe280);
        break;
    }

    this.spawnBurst(quest.x, this.getEffectiveGround(quest.x, quest.z) + 2.2, quest.z, 0xffe280, 22);
    this.activeQuest = null;
    this.nearbyQuest = null;
    this.mode = 'playing';
    this.audio.playVictory();
    this.showToast(`${quest.title}: ${choice.label} (+${choice.dharmaReward} Dharma)`);
    this.requestPointerLock();
    this.pushHud();
  }

  public closeQuestModal(): void {
    if (this.mode !== 'quest') return;
    this.activeQuest = null;
    this.mode = 'playing';
    this.pushHud();
  }

  private spawnWave(waveNum: number): void {
    this.wave = waveNum;
    const count = waveNum === 1 ? 6 : 7;
    for (let i = 0; i < count; i++) {
      const mesh = this.createUnitMesh(false, false);
      let ex: number;
      let ez: number;
      if (this.realm === 'ramayan') {
        const angle = ((i / count) - 0.5) * 2.2;
        ex = Math.sin(angle) * 18;
        ez = -26 - Math.cos(angle) * 12;
      } else {
        const angle = (i / count) * Math.PI * 2;
        ex = Math.cos(angle) * 22;
        ez = Math.sin(angle) * 16 - 8;
      }
      const ey = this.getEffectiveGround(ex, ez);
      mesh.position.set(ex, ey, ez);
      this.dynamicGroup.add(mesh);
      this.enemies.push({
        mesh,
        x: ex,
        y: ey,
        z: ez,
        vx: 0,
        vz: 0,
        hp: 75 + waveNum * 20,
        maxHp: 75 + waveNum * 20,
        speed: 6.2 + waveNum * 0.4,
        radius: 0.85,
        isBoss: false,
        isAlly: false,
        attackCooldown: 0.9 + Math.random() * 0.6,
        hitFlash: 0,
      });
    }

    if (waveNum >= 2) {
      const bossMesh = this.createUnitMesh(false, true);
      const bx = 0;
      const bz = this.realm === 'ramayan' ? -38 : -16;
      const by = this.getEffectiveGround(bx, bz);
      bossMesh.position.set(bx, by, bz);
      this.dynamicGroup.add(bossMesh);
      this.enemies.push({
        mesh: bossMesh,
        x: bx,
        y: by,
        z: bz,
        vx: 0,
        vz: 0,
        hp: 520,
        maxHp: 520,
        speed: 5.4,
        radius: 1.9,
        isBoss: true,
        isAlly: false,
        attackCooldown: 1.6,
        hitFlash: 0,
      });
      this.audio.playShankha();
      this.showToast(`${this.realmAssets?.bossName ?? 'Maharathi Boss'} Arrives!`);
    } else {
      this.showToast(`Wave ${waveNum} — Hold the Line`);
    }
  }

  public startRealm(realm: RealmId): void {
    this.dharma = 0;
    this.loadRealm(realm, true);
    this.requestPointerLock();
  }

  public switchRealm(): void {
    const next: RealmId = this.realm === 'ramayan' ? 'mahabharat' : 'ramayan';
    this.loadRealm(next, true);
  }

  public returnToTitle(): void {
    this.mode = 'title';
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
    this.pushHud();
  }

  public restartRealm(): void {
    this.dharma = 0;
    this.loadRealm(this.realm, true);
    this.requestPointerLock();
  }

  public toggleMute(): void {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.showToast(muted ? 'Audio Muted' : 'Audio Restored');
    this.pushHud();
  }

  public toggleBuildMode(): void {
    this.buildMode = !this.buildMode;
    this.ghostMesh.visible = this.buildMode && this.mode === 'playing';
    this.showToast(this.buildMode ? 'Build Mode — L-Click Place · R-Click Break' : 'Combat Mode — Astras Ready');
    this.pushHud();
  }

  public cycleFormation(): void {
    const order: FormationMode[] = ['follow', 'charge', 'shield'];
    const nextIdx = (order.indexOf(this.formation) + 1) % order.length;
    this.formation = order[nextIdx];
    this.audio.unlock();
    this.audio.playShankha();
    this.showToast(`Shankha Call: ${FORMATION_LABELS[this.formation]}`);
    this.pushHud();
  }

  private cycleAstra(): void {
    this.astraIndex = (this.astraIndex + 1) % ASTRA_LIST.length;
    const a = ASTRA_LIST[this.astraIndex];
    this.showToast(`${a.name} — ${a.description}`);
  }

  private toggleMount(): void {
    if (this.mounted) {
      this.mounted = false;
      this.playerX = this.chariotX + Math.cos(this.chariotYaw) * 2.4;
      this.playerZ = this.chariotZ - Math.sin(this.chariotYaw) * 2.4;
      this.showToast('Dismounted Royal Chariot');
      return;
    }
    const dist = Math.hypot(this.playerX - this.chariotX, this.playerZ - this.chariotZ);
    if (dist < 7.5) {
      this.mounted = true;
      this.audio.playShankha();
      this.showToast('Mounted Royal Chariot — Shift to Boost!');
    } else {
      // Summon chariot closer if far away for snappy GTA-style fun
      this.chariotX = this.playerX - Math.sin(this.playerYaw) * 3.5;
      this.chariotZ = this.playerZ - Math.cos(this.playerYaw) * 3.5;
      this.chariotY = this.getEffectiveGround(this.chariotX, this.chariotZ);
      this.chariotYaw = this.playerYaw;
      this.mounted = true;
      this.audio.playShankha();
      this.showToast('Royal Chariot Summoned!');
    }
  }

  private showToast(text: string): void {
    this.toastText = text;
    this.toastTimer = 2.6;
  }

  private requestPointerLock(): void {
    try {
      this.canvas.requestPointerLock?.();
    } catch {
      // Some embedded sandboxes disallow pointer lock; drag fallback still works.
    }
  }

  private fireAstra(): void {
    if (this.mode !== 'playing' || this.astraCooldown > 0) return;
    const astra = ASTRA_LIST[this.astraIndex];
    if (this.energy < astra.energyCost) {
      this.showToast('Recharging Astra Energy...');
      return;
    }
    this.energy -= astra.energyCost;
    this.astraCooldown = astra.cooldown;
    this.audio.unlock();
    this.audio.playAstra(astra.id);

    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.normalize();

    let projMesh: THREE.Object3D;
    if (astra.id === 'sudarshan') {
      projMesh = new THREE.Mesh(
        new THREE.TorusGeometry(0.68, 0.16, 8, 24),
        createAstraProjectileMaterial(astra.emissive, 2.35),
      );
      projMesh.rotation.x = Math.PI / 2;
    } else if (astra.id === 'brahmastra') {
      projMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.62, 1),
        createAstraProjectileMaterial(astra.emissive, 2.65),
      );
    } else {
      projMesh = new THREE.Mesh(
        new THREE.SphereGeometry(astra.id === 'vayu' ? 0.55 : 0.44, 14, 14),
        createAstraProjectileMaterial(astra.emissive, 2.05),
      );
    }

    const sx = this.playerX + dir.x * 1.6;
    const sy = this.playerY + (this.mounted ? 2.5 : 2.1) + dir.y * 0.8;
    const sz = this.playerZ + dir.z * 1.6;
    projMesh.position.set(sx, sy, sz);
    this.dynamicGroup.add(projMesh);

    this.projectiles.push({
      mesh: projMesh,
      x: sx,
      y: sy,
      z: sz,
      vx: dir.x * astra.speed,
      vy: dir.y * astra.speed,
      vz: dir.z * astra.speed,
      life: 2.8,
      damage: astra.damage * this.astraDamageMult,
      splashRadius: astra.splashRadius,
      color: astra.emissive,
      fromEnemy: false,
      astraId: astra.id,
    });
    this.screenShake = Math.max(this.screenShake, astra.id === 'brahmastra' ? 0.38 : 0.12);
  }

  private dharmaPulse(): void {
    if (this.mode !== 'playing' || this.pulseCooldown > 0) return;
    this.pulseCooldown = 1.6;
    this.audio.unlock();
    this.audio.playImpact(true);
    this.spawnBurst(this.playerX, this.playerY + 1.2, this.playerZ, 0xffe280, 18);
    this.spawnShockwave(this.playerX, this.playerY + 0.12, this.playerZ, 0xffe280, 11.5, 0.42);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
    this.screenShake = Math.max(this.screenShake, 0.28);

    for (const e of this.enemies) {
      const dx = e.x - this.playerX;
      const dz = e.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist < 10.5 && dist > 0.01) {
        const push = (1 - dist / 10.5) * 22;
        e.vx += (dx / dist) * push;
        e.vz += (dz / dist) * push;
        this.damageEnemy(e, 26, 0xffe280);
      }
    }
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const mat = createBurstParticleMaterial(color);
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      this.dynamicGroup.add(mesh);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 8.5;
      const maxLife = 0.28 + Math.random() * 0.38;
      this.particles.push({
        mesh,
        vx: Math.cos(ang) * spd,
        vy: 1.5 + Math.random() * 6.5,
        vz: Math.sin(ang) * spd,
        life: maxLife,
        maxLife,
        scale: 0.7 + Math.random() * 1.1,
      });
    }
  }

  private spawnSkyBeam(x: number, z: number, color: number): void {
    const geo = new THREE.CylinderGeometry(1.4, 3.2, 46, 12, 1, true);
    const mat = createSkyBeamMaterial(color);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 22, z);
    this.dynamicGroup.add(mesh);
    this.skyBeams.push({ mesh, life: 0.55, maxLife: 0.55 });
  }

  private spawnShockwave(x: number, y: number, z: number, color: number, maxRadius: number, duration: number): void {
    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = createShockwaveRingMaterial(color);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(0.5);
    this.dynamicGroup.add(mesh);
    this.shockwaves.push({ mesh, life: duration, maxLife: duration, maxRadius });
  }

  private damageEnemy(enemy: Unit, amount: number, color: number): void {
    enemy.hp -= amount;
    enemy.hitFlash = 0.14;
    this.spawnBurst(enemy.x, enemy.y + (enemy.isBoss ? 2.4 : 1.2), enemy.z, color, enemy.isBoss ? 8 : 5);
    if (enemy.hp <= 0) {
      this.dharma += enemy.isBoss ? 500 : 80;
      this.spawnBurst(enemy.x, enemy.y + 1.5, enemy.z, 0xffd166, enemy.isBoss ? 28 : 14);
      if (enemy.isBoss) {
        this.spawnSkyBeam(enemy.x, enemy.z, 0xffe280);
      }
      this.dynamicGroup.remove(enemy.mesh);
    }
  }

  private updateBuildGhost(): void {
    if (!this.buildMode || this.mode !== 'playing') {
      this.ghostMesh.visible = false;
      this.ghostTarget = null;
      this.ghostRemoveKey = null;
      return;
    }

    this.raycaster.setFromCamera(this.screenCenter, this.camera);
    const blockMeshes = Array.from(this.blocks.values()).map((b) => b.mesh);
    const hits = this.raycaster.intersectObjects(blockMeshes, false);

    if (hits.length > 0 && hits[0].distance < 28) {
      const hit = hits[0];
      const key = hit.object.userData.blockKey as string | undefined;
      this.ghostRemoveKey = key ?? null;
      if (hit.face) {
        const p = hit.object.position
          .clone()
          .add(hit.face.normal.clone().multiplyScalar(GRID_SIZE));
        const gx = Math.round(p.x / GRID_SIZE);
        const gy = Math.round(p.y / GRID_SIZE);
        const gz = Math.round(p.z / GRID_SIZE);
        this.ghostTarget = { gx, gy, gz };
        this.ghostMesh.position.set(gx * GRID_SIZE, gy * GRID_SIZE, gz * GRID_SIZE);
        this.ghostMesh.visible = true;
        return;
      }
    }

    // Fallback: project forward at player feet level so Ram Setu blocks float effortlessly over water!
    this.ghostRemoveKey = null;
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    const targetPos = new THREE.Vector3(
      this.playerX + forward.x * 7.5,
      this.playerY + forward.y * 2.5,
      this.playerZ + forward.z * 7.5,
    );
    const gx = Math.round(targetPos.x / GRID_SIZE);
    const gy = Math.max(-1, Math.round(targetPos.y / GRID_SIZE));
    const gz = Math.round(targetPos.z / GRID_SIZE);
    this.ghostTarget = { gx, gy, gz };
    this.ghostMesh.position.set(gx * GRID_SIZE, gy * GRID_SIZE, gz * GRID_SIZE);
    this.ghostMesh.visible = true;
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;

    // Animated world details (waves, Chakravyuh rings, flags, quest beacons, instanced armies)
    if (this.realmAssets) {
      if (this.realmAssets.waterMesh) {
        this.realmAssets.waterMesh.position.y = -0.85 + Math.sin(this.elapsed * 1.4) * 0.1;
        this.textures.water.offset.x = (this.elapsed * 0.03) % 1;
        this.textures.water.offset.y = (this.elapsed * 0.018) % 1;
      }
      this.realmAssets.chakravyuhRings.forEach((ring, i) => {
        ring.rotation.z += (i % 2 === 0 ? 0.18 : -0.14) * dt;
      });
      this.realmAssets.bannerFlags.forEach((flag, i) => {
        flag.rotation.y = Math.sin(this.elapsed * 3.1 + i * 1.4) * 0.24;
      });
      this.realmAssets.questBeacons.forEach((beacon) => {
        if (beacon.visible && beacon.children[1]) {
          beacon.children[1].rotation.y += 1.6 * dt;
          beacon.children[1].position.y = 3.4 + Math.sin(this.elapsed * 2.5) * 0.28;
        }
      });
      // Animate GPU-instanced armies subtly with zero per-frame allocations
      for (const army of this.realmAssets.instancedArmies) {
        for (let i = 0; i < army.count; i++) {
          const p = army.baseMatrices[i];
          const bob = Math.abs(Math.sin(this.elapsed * 2.2 + p.phase)) * 0.14;
          this.instancedDummy.position.set(p.x, p.y + bob, p.z);
          this.instancedDummy.rotation.set(0, p.yaw, 0);
          this.instancedDummy.scale.setScalar(p.scale);
          this.instancedDummy.updateMatrix();
          army.mesh.setMatrixAt(i, this.instancedDummy.matrix);
        }
        army.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    this.dustPoints.rotation.y += 0.012 * dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
    }
    this.screenShake = Math.max(0, this.screenShake - dt * 1.6);

    if (this.mode !== 'playing') {
      // Dramatic cinematic orbit on splash/end overlays
      const ang = this.elapsed * 0.18;
      this.camera.position.set(Math.sin(ang) * 44, 18, Math.cos(ang) * 44 + 8);
      this.camera.lookAt(0, 4, -8);
      this.playerMesh.position.set(this.playerX, this.playerY, this.playerZ);
      this.chariotMesh.position.set(this.chariotX, this.chariotY, this.chariotZ);
      return;
    }

    // Cooldowns & regen
    this.astraCooldown = Math.max(0, this.astraCooldown - dt);
    this.pulseCooldown = Math.max(0, this.pulseCooldown - dt);
    this.energy = Math.min(this.maxEnergy, this.energy + dt * 18 * this.energyRegenMult);

    // Check nearby uncompleted Dharma quest beacon
    this.nearbyQuest = null;
    for (const q of REALM_QUESTS[this.realm]) {
      if (this.completedQuests.has(q.id)) continue;
      if (Math.hypot(this.playerX - q.x, this.playerZ - q.z) < 8.0) {
        this.nearbyQuest = q;
        break;
      }
    }

    // Keyboard turn fallback (Left/Right arrows)
    if (this.keys.has('ArrowLeft')) this.playerYaw += 2.2 * dt;
    if (this.keys.has('ArrowRight')) this.playerYaw -= 2.2 * dt;

    // Movement vector relative to camera yaw
    const forwardInput =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const sideInput = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const boosting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    const baseSpeed = this.mounted
      ? (boosting ? 26 : 17.5) * this.chariotSpeedBonus
      : boosting
        ? 14.5
        : 9.8;
    const fx = -Math.sin(this.playerYaw);
    const fz = -Math.cos(this.playerYaw);
    const rx = Math.cos(this.playerYaw);
    const rz = -Math.sin(this.playerYaw);

    let mx = fx * forwardInput + rx * sideInput;
    let mz = fz * forwardInput + rz * sideInput;
    const mLen = Math.hypot(mx, mz);
    if (mLen > 0.01) {
      mx /= mLen;
      mz /= mLen;
    }

    this.playerX = THREE.MathUtils.clamp(this.playerX + mx * baseSpeed * dt, -52, 52);
    this.playerZ = THREE.MathUtils.clamp(this.playerZ + mz * baseSpeed * dt, -50, 52);

    // Gravity & Jump
    const groundY = this.getEffectiveGround(this.playerX, this.playerZ);
    if (this.keys.has('Space') && this.grounded) {
      this.playerVy = this.mounted ? 11.5 : 9.8;
      this.grounded = false;
    }
    this.playerVy -= 24 * dt;
    this.playerY += this.playerVy * dt;
    if (this.playerY <= groundY) {
      this.playerY = groundY;
      this.playerVy = 0;
      this.grounded = true;
    }

    if (this.mounted) {
      this.chariotX = this.playerX;
      this.chariotY = this.playerY;
      this.chariotZ = this.playerZ;
      this.chariotYaw = this.playerYaw;
      const wheelSpin = mLen * baseSpeed * dt * 1.1;
      for (const w of this.chariotWheels) {
        w.rotation.x -= wheelSpin;
      }
      if (mLen > 0.01 && Math.random() < 0.35) {
        this.spawnBurst(
          this.chariotX + (Math.random() - 0.5) * 2.2,
          this.chariotY + 0.3,
          this.chariotZ + Math.cos(this.chariotYaw) * 1.6,
          this.realm === 'ramayan' ? 0xf2dfc0 : 0xd49664,
          1,
        );
      }
      this.playerMesh.position.set(this.chariotX, this.chariotY + 0.9, this.chariotZ);
      this.playerMesh.rotation.y = this.chariotYaw;
    } else {
      const bob = mLen > 0.01 && this.grounded ? Math.sin(this.elapsed * 12) * 0.08 : 0;
      this.playerMesh.position.set(this.playerX, this.playerY + bob, this.playerZ);
      this.playerMesh.rotation.y = this.playerYaw;
    }

    this.chariotMesh.position.set(this.chariotX, this.chariotY, this.chariotZ);
    this.chariotMesh.rotation.y = this.chariotYaw;

    // Third-person camera rig
    const camDist = this.mounted ? 12.2 : 8.6;
    const camHeight = this.mounted ? 5.6 : 4.2;
    const shakeX = (Math.random() - 0.5) * this.screenShake;
    const shakeY = (Math.random() - 0.5) * this.screenShake;
    const targetCamPos = new THREE.Vector3(
      this.playerX + Math.sin(this.playerYaw) * camDist * Math.cos(this.camPitch) + shakeX,
      this.playerY + camHeight + Math.sin(this.camPitch) * camDist * 0.72 + shakeY,
      this.playerZ + Math.cos(this.playerYaw) * camDist * Math.cos(this.camPitch),
    );
    this.camera.position.lerp(targetCamPos, Math.min(1, dt * 11));
    this.camera.lookAt(
      this.playerX - Math.sin(this.playerYaw) * 5,
      this.playerY + (this.mounted ? 2.6 : 2.1),
      this.playerZ - Math.cos(this.playerYaw) * 5,
    );

    this.updateBuildGhost();
    this.updateAllies(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);

    // Wave progression
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    if (this.enemies.length === 0 && !this.wavePending) {
      if (this.wave >= 2) {
        this.mode = 'victory';
        this.audio.playVictory();
        if (document.pointerLockElement === this.canvas) document.exitPointerLock();
      } else {
        this.wavePending = true;
        this.waveTimer = 2.0;
        this.hp = Math.min(this.maxHp, this.hp + 35);
        this.showToast('Wave Cleared! Reinforcements Approaching...');
      }
    }
    if (this.wavePending) {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) {
        this.wavePending = false;
        this.spawnWave(this.wave + 1);
      }
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.mode = 'defeat';
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    }
  }

  private updateAllies(dt: number): void {
    this.allies.forEach((ally, idx) => {
      ally.attackCooldown = Math.max(0, ally.attackCooldown - dt);

      // Determine formation anchor
      let tx = this.playerX;
      let tz = this.playerZ;
      if (this.formation === 'follow') {
        const ang = (idx - 2) * 0.55;
        tx = this.playerX + Math.sin(this.playerYaw + ang) * 5.2;
        tz = this.playerZ + Math.cos(this.playerYaw + ang) * 5.2;
      } else if (this.formation === 'shield') {
        const ang = (idx / this.allies.length) * Math.PI * 2 + this.elapsed * 0.8;
        tx = this.playerX + Math.cos(ang) * 4.2;
        tz = this.playerZ + Math.sin(ang) * 4.2;
      } else {
        const nearest = this.findNearestEnemy(ally.x, ally.z);
        if (nearest) {
          tx = nearest.x;
          tz = nearest.z;
        }
      }

      const dx = tx - ally.x;
      const dz = tz - ally.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.4) {
        ally.x += (dx / dist) * ally.speed * dt;
        ally.z += (dz / dist) * ally.speed * dt;
        ally.mesh.rotation.y = Math.atan2(dx, dz);
      }
      ally.y = this.getEffectiveGround(ally.x, ally.z);
      ally.mesh.position.set(ally.x, ally.y, ally.z);

      // Engage nearby enemies
      const foe = this.findNearestEnemy(ally.x, ally.z);
      if (foe && ally.attackCooldown <= 0) {
        const fDist = Math.hypot(foe.x - ally.x, foe.z - ally.z);
        if (fDist < (this.formation === 'charge' ? 4.2 : 3.2)) {
          ally.attackCooldown = this.formation === 'charge' ? 0.65 : 0.9;
          const baseAllyDmg = this.formation === 'charge' ? 18 : 11;
          this.damageEnemy(foe, baseAllyDmg * this.allyDamageMult, 0x6cf1e7);
        }
      }
    });
  }

  private updateEnemies(dt: number): void {
    const damageMitigation = (this.formation === 'shield' ? 0.52 : 1.0) * this.playerShieldMult;

    for (const e of this.enemies) {
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      const bodyMesh = e.mesh.children[0] as THREE.Mesh | undefined;
      if (bodyMesh && bodyMesh.material instanceof THREE.MeshStandardMaterial) {
        bodyMesh.material.emissive.setHex(e.hitFlash > 0 ? 0xffb347 : 0x000000);
        bodyMesh.material.emissiveIntensity = e.hitFlash > 0 ? 0.85 : 0;
      }

      const dx = this.playerX - e.x;
      const dz = this.playerZ - e.z;
      const dist = Math.hypot(dx, dz);

      if (dist > e.radius + 1.4) {
        e.vx += (dx / dist) * e.speed * 2.5 * dt;
        e.vz += (dz / dist) * e.speed * 2.5 * dt;
      }

      // Apply knockback damping
      e.vx *= Math.pow(0.08, dt);
      e.vz *= Math.pow(0.08, dt);
      e.x = THREE.MathUtils.clamp(e.x + e.vx * dt, -52, 52);
      e.z = THREE.MathUtils.clamp(e.z + e.vz * dt, -52, 52);
      e.y = this.getEffectiveGround(e.x, e.z);
      e.mesh.position.set(e.x, e.y, e.z);
      e.mesh.rotation.y = Math.atan2(dx, dz);

      // Melee strike
      if (dist < e.radius + 2.1 && e.attackCooldown <= 0) {
        e.attackCooldown = e.isBoss ? 1.3 : 1.15;
        this.hp -= (e.isBoss ? 15 : 8) * damageMitigation;
        this.screenShake = Math.max(this.screenShake, 0.22);
        this.audio.playImpact(e.isBoss);
      }

      // Boss ranged shockwave orb
      if (e.isBoss && dist > 8 && dist < 44 && e.attackCooldown <= 0) {
        e.attackCooldown = 2.1;
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.72, 16, 16),
          createAstraProjectileMaterial(0xff4526, 2.55),
        );
        const sy = e.y + 3.2;
        orb.position.set(e.x, sy, e.z);
        this.dynamicGroup.add(orb);
        const speed = 22;
        this.projectiles.push({
          mesh: orb,
          x: e.x,
          y: sy,
          z: e.z,
          vx: (dx / dist) * speed,
          vy: (this.playerY + 1.5 - sy) * 0.45,
          vz: (dz / dist) * speed,
          life: 3.2,
          damage: 14 * damageMitigation,
          splashRadius: 2.5,
          color: 0xff4526,
          fromEnemy: true,
        });
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const alive: Projectile[] = [];
    for (const p of this.projectiles) {
      p.life -= dt;
      if (p.life <= 0) {
        this.dynamicGroup.remove(p.mesh);
        continue;
      }

      // Sudarshan Chakra active homing
      if (p.astraId === 'sudarshan') {
        p.mesh.rotation.z += 16 * dt;
        const target = this.findNearestEnemy(p.x, p.z);
        if (target) {
          const dx = target.x - p.x;
          const dy = target.y + (target.isBoss ? 2.2 : 1.2) - p.y;
          const dz = target.z - p.z;
          const len = Math.hypot(dx, dy, dz) || 1;
          p.vx = THREE.MathUtils.lerp(p.vx, (dx / len) * 36, dt * 8);
          p.vy = THREE.MathUtils.lerp(p.vy, (dy / len) * 36, dt * 8);
          p.vz = THREE.MathUtils.lerp(p.vz, (dz / len) * 36, dt * 8);
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      let hit = false;
      if (p.fromEnemy) {
        const pd = Math.hypot(p.x - this.playerX, p.z - this.playerZ);
        if (pd < 1.8 && Math.abs(p.y - (this.playerY + 1.5)) < 2.2) {
          this.hp -= p.damage;
          this.screenShake = Math.max(this.screenShake, 0.25);
          this.spawnBurst(p.x, p.y, p.z, p.color, 10);
          this.spawnShockwave(p.x, this.getEffectiveGround(p.x, p.z) + 0.12, p.z, 0xff4526, 4.5, 0.3);
          hit = true;
        }
      } else {
        for (const e of this.enemies) {
          if (e.hp <= 0) continue;
          const d = Math.hypot(p.x - e.x, p.z - e.z);
          if (d < e.radius + 1.0 && Math.abs(p.y - (e.y + 1.6)) < (e.isBoss ? 3.8 : 2.5)) {
            hit = true;
            break;
          }
        }
        const groundY = this.getEffectiveGround(p.x, p.z);
        if (p.y <= groundY + 0.2) hit = true;

        if (hit) {
          this.audio.playImpact(p.astraId === 'brahmastra');
          if (p.astraId === 'brahmastra') {
            this.spawnSkyBeam(p.x, p.z, 0xffe280);
            this.spawnShockwave(p.x, groundY + 0.14, p.z, 0xffe280, 14.0, 0.52);
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.065);
            this.screenShake = Math.max(this.screenShake, 0.5);
          }
          this.spawnBurst(p.x, Math.max(p.y, groundY + 0.4), p.z, p.color, p.astraId === 'brahmastra' ? 24 : 12);
          for (const e of this.enemies) {
            if (e.hp <= 0) continue;
            const d = Math.hypot(p.x - e.x, p.z - e.z);
            if (d <= p.splashRadius + e.radius) {
              this.damageEnemy(e, p.damage, p.color);
              if (p.astraId === 'vayu' && d > 0.01) {
                e.vx += ((e.x - p.x) / d) * 20;
                e.vz += ((e.z - p.z) / d) * 20;
              }
            }
          }
        }
      }

      if (hit) {
        this.dynamicGroup.remove(p.mesh);
      } else {
        alive.push(p);
      }
    }
    this.projectiles = alive;
  }

  private updateParticles(dt: number): void {
    const alive: Particle[] = [];
    for (const pt of this.particles) {
      pt.life -= dt;
      if (pt.life <= 0) {
        this.dynamicGroup.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        continue;
      }
      pt.vy -= 12 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      const ratio = pt.life / pt.maxLife;
      pt.mesh.scale.setScalar(pt.scale * ratio);
      (pt.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
      alive.push(pt);
    }
    this.particles = alive;

    tickDivineShaders();
    const aliveBeams: SkyBeam[] = [];
    for (const beam of this.skyBeams) {
      beam.life -= dt;
      if (beam.life <= 0) {
        this.dynamicGroup.remove(beam.mesh);
        beam.mesh.geometry.dispose();
        (beam.mesh.material as THREE.Material).dispose();
        continue;
      }
      const r = beam.life / beam.maxLife;
      updateSkyBeamMaterial(beam.mesh.material, r);
      beam.mesh.scale.set(1 + (1 - r) * 0.8, 1, 1 + (1 - r) * 0.8);
      aliveBeams.push(beam);
    }
    this.skyBeams = aliveBeams;

    const aliveShockwaves: Shockwave[] = [];
    for (const sw of this.shockwaves) {
      sw.life -= dt;
      if (sw.life <= 0) {
        this.dynamicGroup.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        (sw.mesh.material as THREE.Material).dispose();
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      const eased = 1 - Math.pow(1 - p, 2.5);
      sw.mesh.scale.setScalar(0.5 + eased * sw.maxRadius);
      updateShockwaveMaterial(sw.mesh.material, 1 - p);
      aliveShockwaves.push(sw);
    }
    this.shockwaves = aliveShockwaves;
  }

  private findNearestEnemy(x: number, z: number): Unit | null {
    let best: Unit | null = null;
    let bestDist = Infinity;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  private pushHud(): void {
    const boss = this.enemies.find((e) => e.isBoss && e.hp > 0);
    const astra = ASTRA_LIST[this.astraIndex];
    const radarEntities: RadarEntity[] = [];

    if (this.realmAssets) {
      for (const lm of this.realmAssets.landmarks) {
        radarEntities.push({ x: lm.x, z: lm.z, kind: 'landmark' });
      }
    }
    const realmQuests = REALM_QUESTS[this.realm];
    let questsCompleted = 0;
    for (const q of realmQuests) {
      if (this.completedQuests.has(q.id)) {
        questsCompleted += 1;
      } else {
        radarEntities.push({ x: q.x, z: q.z, kind: 'quest' });
      }
    }
    if (!this.mounted) {
      radarEntities.push({ x: this.chariotX, z: this.chariotZ, kind: 'chariot' });
    }
    for (const a of this.allies) {
      radarEntities.push({ x: a.x, z: a.z, kind: 'ally' });
    }
    for (const e of this.enemies) {
      radarEntities.push({ x: e.x, z: e.z, kind: e.isBoss ? 'boss' : 'enemy' });
    }

    this.onHud({
      mode: this.mode,
      realm: this.realm,
      realmTitle: this.realmAssets?.title ?? 'RAMAYAN',
      realmSubtitle: this.realmAssets?.subtitle ?? 'Bridge to Lanka',
      hp: this.hp,
      maxHp: this.maxHp,
      energy: this.energy,
      maxEnergy: this.maxEnergy,
      dharma: this.dharma,
      wave: this.wave,
      enemiesAlive: this.enemies.length,
      alliesAlive: this.allies.length,
      instancedArmyCount: this.realmAssets?.instancedArmyCount ?? 0,
      blocksPlaced: this.blocks.size,
      mounted: this.mounted,
      buildMode: this.buildMode,
      selectedBlock: this.selectedBlock,
      activeAstra: astra.id,
      astraCooldownRatio: Math.min(1, this.astraCooldown / astra.cooldown),
      formation: this.formation,
      muted: this.audio.isMuted(),
      pointerLocked: this.pointerLocked,
      bossName: this.realmAssets?.bossName ?? 'Guardian',
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : 1,
      bossActive: Boolean(boss),
      nearbyQuest: this.nearbyQuest,
      activeQuest: this.activeQuest,
      questsCompleted,
      questsTotal: realmQuests.length,
      toastText: this.toastText,
      toastVisible: this.toastTimer > 0,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      radarEntities,
    });
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    if (this.hitstopTimer > 0) { this.hitstopTimer = Math.max(0, this.hitstopTimer - dt); this.graphics.render(); return; }
    this.lastTime = now;

    this.stepSimulation(dt);
    this.graphics.render();

    this.hudTimer += dt;
    if (this.hudTimer >= 0.05) {
      this.hudTimer = 0;
      this.pushHud();
    }
  };

  private onKeyDown = (ev: KeyboardEvent): void => {
    if (ev.code === 'Tab') {
      ev.preventDefault();
      if (this.mode === 'playing') this.switchRealm();
      return;
    }
    this.keys.add(ev.code);
    if (this.mode !== 'playing') return;

    if (ev.code === 'KeyQ') this.cycleAstra();
    else if (ev.code === 'KeyE') this.toggleMount();
    else if (ev.code === 'KeyB') this.toggleBuildMode();
    else if (ev.code === 'KeyF') this.cycleFormation();
    else if (ev.code === 'KeyG') this.interactNearbyQuest();
    else if (ev.code === 'KeyM') this.toggleMute();
    else if (ev.code === 'Digit1' || ev.code === 'Digit2' || ev.code === 'Digit3') {
      const idx = Number(ev.code.slice(-1)) - 1;
      this.selectedBlock = BLOCK_LIST[idx].id;
      this.showToast(`Block: ${BLOCK_LIST[idx].name}`);
    }
  };

  private onKeyUp = (ev: KeyboardEvent): void => {
    this.keys.delete(ev.code);
  };

  private onMouseMove = (ev: MouseEvent): void => {
    if (this.mode !== 'playing') return;
    if (this.pointerLocked) {
      this.playerYaw -= ev.movementX * 0.0026;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + ev.movementY * 0.002, -0.35, 0.85);
    } else if (this.dragging) {
      const dx = ev.clientX - this.lastMouseX;
      const dy = ev.clientY - this.lastMouseY;
      this.lastMouseX = ev.clientX;
      this.lastMouseY = ev.clientY;
      this.playerYaw -= dx * 0.0045;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.003, -0.35, 0.85);
    }
  };

  private onMouseDown = (ev: MouseEvent): void => {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    if (!this.pointerLocked && ev.button === 0) {
      this.dragging = true;
      this.lastMouseX = ev.clientX;
      this.lastMouseY = ev.clientY;
      this.requestPointerLock();
    }

    if (ev.button === 0) {
      if (this.buildMode && this.ghostTarget) {
        const placed = this.placeBlock(
          this.ghostTarget.gx,
          this.ghostTarget.gy,
          this.ghostTarget.gz,
          this.selectedBlock,
          true,
        );
        if (!placed) this.showToast('Space already occupied');
      } else {
        this.fireAstra();
      }
    } else if (ev.button === 2) {
      if (this.buildMode && this.ghostRemoveKey) {
        this.removeBlock(this.ghostRemoveKey);
      } else {
        this.dharmaPulse();
      }
    }
  };

  private onMouseUp = (): void => {
    this.dragging = false;
  };

  private onContextMenu = (ev: MouseEvent): void => {
    ev.preventDefault();
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
  };

  private onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.graphics.resize(window.innerWidth, window.innerHeight);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    if (this.realmAssets) {
      this.realmAssets.dispose();
    }
    this.clearDynamicEntities();
    this.blockGeo.dispose();
    this.particleGeo.dispose();
    Object.values(this.blockMaterials).forEach((m) => m.dispose());
    this.textures.dispose();
    this.audio.dispose();
    this.graphics.dispose();
    this.renderer.dispose();
  }
}
