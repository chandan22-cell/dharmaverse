import * as THREE from 'three';
import {
  applyBakedAoAndExpFog,
  applyBakedAoToGroup,
  bakeCanopyAO,
  bakeTerrainAO,
  DVAPARA_AO_FOG_PRESET,
  TRETA_AO_FOG_PRESET,
} from './lowVramShader';
import { REALM_QUESTS } from './quests';
import type { ProceduralTextures } from './textures';
import type { BlockType, RealmId } from './types';

export interface InstancedArmyGroup {
  mesh: THREE.InstancedMesh;
  baseMatrices: Array<{ x: number; y: number; z: number; yaw: number; phase: number; scale: number }>;
  count: number;
}

export interface RealmAssets {
  group: THREE.Group;
  waterMesh?: THREE.Mesh;
  chakravyuhRings: THREE.Mesh[];
  bannerFlags: THREE.Mesh[];
  questBeacons: Map<string, THREE.Group>;
  instancedArmies: InstancedArmyGroup[];
  instancedArmyCount: number;
  starterBlocks: Array<{ x: number; y: number; z: number; type: BlockType }>;
  landmarks: Array<{ x: number; z: number }>;
  skyColor: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  title: string;
  subtitle: string;
  bossName: string;
  getGroundHeight: (x: number, z: number) => number;
  dispose: () => void;
}

function makePalmTree(x: number, y: number, z: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.9 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 7.2, 7), trunkMat);
  trunk.position.y = 3.6;
  trunk.rotation.z = ((seed % 5) - 2) * 0.04;
  trunk.castShadow = true;
  g.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x2c8a47,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const leafGeo = new THREE.ConeGeometry(0.65, 3.6, 4);
  bakeCanopyAO(leafGeo, 0.4, 1.0, 0.35);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + seed;
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(Math.cos(angle) * 1.4, 7.0, Math.sin(angle) * 1.4);
    leaf.rotation.z = Math.PI * 0.56;
    leaf.rotation.y = -angle;
    leaf.scale.set(0.55, 1, 1);
    leaf.castShadow = true;
    g.add(leaf);
  }
  return g;
}

function makeBanner(
  x: number,
  y: number,
  z: number,
  color: number,
  flags: THREE.Mesh[],
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 7.2, 6),
    new THREE.MeshStandardMaterial({ color: 0x4b331d, roughness: 0.8 }),
  );
  pole.position.y = 3.6;
  pole.castShadow = true;
  g.add(pole);

  const finial = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.28),
    new THREE.MeshStandardMaterial({ color: 0xf4c868, metalness: 0.75, roughness: 0.25 }),
  );
  finial.position.y = 7.35;
  g.add(finial);

  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 1.0, 4, 1),
    new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.6 }),
  );
  flag.position.set(1.05, 6.2, 0);
  g.add(flag);
  flags.push(flag);
  return g;
}

function makeShikharaGate(x: number, y: number, z: number, tex: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.limestone, bumpMap: tex.limestoneBump, bumpScale: 0.16, roughness: 0.88 });
  const goldMat = new THREE.MeshStandardMaterial({
    map: tex.gold,
    metalness: 0.62,
    roughness: 0.28,
  });

  const left = new THREE.Mesh(new THREE.BoxGeometry(2.6, 8.5, 2.6), stoneMat);
  left.position.set(-4.6, 4.25, 0);
  left.castShadow = true;
  left.receiveShadow = true;
  g.add(left);

  const right = left.clone();
  right.position.x = 4.6;
  g.add(right);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(13.2, 2.1, 3.0), stoneMat);
  lintel.position.set(0, 9.2, 0);
  lintel.castShadow = true;
  g.add(lintel);

  const tier1 = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.8, 2.4), goldMat);
  tier1.position.set(0, 11.1, 0);
  g.add(tier1);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(2.8, 4.6, 4), goldMat);
  spire.position.set(0, 14.3, 0);
  spire.rotation.y = Math.PI / 4;
  g.add(spire);

  return g;
}

function makeWarTent(x: number, y: number, z: number, color: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.9, 2.6, 6),
    new THREE.MeshStandardMaterial({ color: 0xe9dec8, roughness: 0.85 }),
  );
  base.position.y = 1.3;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(4.2, 2.8, 6),
    new THREE.MeshStandardMaterial({ color, roughness: 0.65 }),
  );
  roof.position.y = 4.0;
  roof.castShadow = true;
  g.add(roof);

  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xf4c868, metalness: 0.8, roughness: 0.2 }),
  );
  tip.position.y = 5.45;
  g.add(tip);
  return g;
}

function makeKishkindhaArch(x: number, y: number, z: number, tex: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.limestone, bumpMap: tex.limestoneBump, bumpScale: 0.16, color: 0x9c886c, roughness: 0.9 });
  const goldMat = new THREE.MeshStandardMaterial({ map: tex.gold, bumpMap: tex.goldBump, bumpScale: 0.1, metalness: 0.82, roughness: 0.34 });

  for (const sx of [-3.6, 3.6]) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(2.0, 7.2, 2.2), stoneMat);
    col.position.set(sx, 3.6, 0);
    col.castShadow = true;
    col.receiveShadow = true;
    g.add(col);

    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), goldMat);
    cap.position.set(sx, 7.8, 0);
    g.add(cap);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(10.0, 1.8, 2.6), stoneMat);
  beam.position.set(0, 7.6, 0);
  beam.castShadow = true;
  g.add(beam);

  const crown = new THREE.Mesh(new THREE.ConeGeometry(1.8, 2.8, 4), goldMat);
  crown.position.set(0, 9.8, 0);
  crown.rotation.y = Math.PI / 4;
  g.add(crown);
  return g;
}

function makePanchavatiShrine(x: number, y: number, z: number, tex: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const woodMat = new THREE.MeshStandardMaterial({ map: tex.cedar, bumpMap: tex.cedarBump, bumpScale: 0.14, roughness: 0.88 });
  const goldMat = new THREE.MeshStandardMaterial({ map: tex.gold, bumpMap: tex.goldBump, bumpScale: 0.1, metalness: 0.82, roughness: 0.36 });

  const floor = new THREE.Mesh(
    new THREE.CylinderGeometry(4.6, 5.1, 0.7, 8),
    new THREE.MeshStandardMaterial({ map: tex.limestone, bumpMap: tex.limestoneBump, bumpScale: 0.14, roughness: 0.88 }),
  );
  floor.position.y = 0.35;
  floor.receiveShadow = true;
  g.add(floor);

  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.2, 6), woodMat);
    post.position.set(Math.cos(ang) * 3.1, 2.6, Math.sin(ang) * 3.1);
    post.castShadow = true;
    g.add(post);

    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd070 }),
    );
    lamp.position.set(Math.cos(ang) * 3.8, 1.0, Math.sin(ang) * 3.8);
    g.add(lamp);
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.8, 8), woodMat);
  roof.position.y = 6.0;
  roof.castShadow = true;
  g.add(roof);

  const kalasha = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), goldMat);
  kalasha.position.y = 7.6;
  g.add(kalasha);
  return g;
}

function makeBanyanShrine(x: number, y: number, z: number, tex: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const altar = new THREE.Mesh(
    new THREE.CylinderGeometry(4.4, 4.9, 0.9, 8),
    new THREE.MeshStandardMaterial({ map: tex.limestone, bumpMap: tex.limestoneBump, bumpScale: 0.14, roughness: 0.9 }),
  );
  altar.position.y = 0.45;
  altar.receiveShadow = true;
  g.add(altar);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b472c, roughness: 0.94 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.35, 6.2, 9), trunkMat);
  trunk.position.y = 3.6;
  trunk.castShadow = true;
  g.add(trunk);

  // Aerial roots
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const root = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 5.2, 5), trunkMat);
    root.position.set(Math.cos(a) * 2.1, 2.8, Math.sin(a) * 2.1);
    g.add(root);
  }

  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2f753a, roughness: 0.82 });
  const crownGeo = new THREE.DodecahedronGeometry(4.6, 1);
  bakeCanopyAO(crownGeo, 0.36, 1.0, 0.38);
  const crown = new THREE.Mesh(crownGeo, canopyMat);
  crown.scale.set(1.25, 0.65, 1.25);
  crown.position.y = 7.5;
  crown.castShadow = true;
  g.add(crown);
  return g;
}

function makeLotusSanctuary(x: number, y: number, z: number, tex: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const goldMat = new THREE.MeshStandardMaterial({ map: tex.gold, bumpMap: tex.goldBump, bumpScale: 0.1, metalness: 0.82, roughness: 0.32 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.limestone, color: 0xf4e8d2, roughness: 0.72 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.8, 0.8, 12), stoneMat);
  base.position.y = 0.4;
  base.receiveShadow = true;
  g.add(base);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.0, 4), goldMat);
    petal.position.set(Math.cos(a) * 3.1, 1.6, Math.sin(a) * 3.1);
    petal.rotation.z = -Math.cos(a) * 0.75;
    petal.rotation.x = Math.sin(a) * 0.75;
    g.add(petal);
  }

  const lotusOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.25),
    new THREE.MeshBasicMaterial({ color: 0xffe696 }),
  );
  lotusOrb.position.y = 3.2;
  g.add(lotusOrb);
  return g;
}

function makeWatchtower(x: number, y: number, z: number, tex: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const obsMat = new THREE.MeshStandardMaterial({ map: tex.obsidian, bumpMap: tex.obsidianBump, bumpScale: 0.18, roughness: 0.74, metalness: 0.18 });
  const goldMat = new THREE.MeshStandardMaterial({ map: tex.gold, bumpMap: tex.goldBump, bumpScale: 0.1, metalness: 0.82, roughness: 0.36 });

  const tower = new THREE.Mesh(new THREE.BoxGeometry(5.5, 14, 5.5), obsMat);
  tower.position.y = 7;
  tower.castShadow = true;
  tower.receiveShadow = true;
  g.add(tower);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 4.8, 4), goldMat);
  roof.position.y = 16.4;
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  return g;
}

function makeQuestBeacon(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.75, 28),
    new THREE.MeshBasicMaterial({
      color: 0x6cf1e7,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.25;
  g.add(ring);

  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.95),
    new THREE.MeshBasicMaterial({ color: 0xffe280 }),
  );
  crystal.position.y = 3.4;
  g.add(crystal);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.45, 22, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffe280,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
    }),
  );
  beam.position.y = 11.2;
  g.add(beam);

  return g;
}

function makeInstancedArmy(
  positions: Array<{ x: number; y: number; z: number; yaw: number; phase: number; scale: number }>,
  bodyColor: number,
): InstancedArmyGroup {
  const geo = new THREE.CylinderGeometry(0.42, 0.56, 1.85, 6);
  geo.translate(0, 0.92, 0);
  const mat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.62,
    metalness: 0.14,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, positions.length);
  mesh.castShadow = false;
  mesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  positions.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.yaw, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;

  return { mesh, baseMatrices: positions, count: positions.length };
}

function generateGridRank(
  rows: number,
  cols: number,
  originX: number,
  originZ: number,
  spacingX: number,
  spacingZ: number,
  yaw: number,
  getGroundHeight: (x: number, z: number) => number,
): Array<{ x: number; y: number; z: number; yaw: number; phase: number; scale: number }> {
  const out: Array<{ x: number; y: number; z: number; yaw: number; phase: number; scale: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const jitterX = Math.sin(r * 3.1 + c * 7.3) * 0.35;
      const jitterZ = Math.cos(r * 5.7 + c * 2.1) * 0.35;
      const x = originX + (c - (cols - 1) / 2) * spacingX + jitterX;
      const z = originZ + r * spacingZ + jitterZ;
      out.push({
        x,
        y: getGroundHeight(x, z),
        z,
        yaw,
        phase: (r * 0.8 + c * 0.4) % (Math.PI * 2),
        scale: 0.92 + ((r + c) % 3) * 0.08,
      });
    }
  }
  return out;
}

function disposeGroupResources(group: THREE.Group): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
      if (!disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!disposedMats.has(m)) {
          disposedMats.add(m);
          m.dispose();
        }
      }
    }
  });
}

export function buildRealm(realm: RealmId, textures: ProceduralTextures): RealmAssets {
  const group = new THREE.Group();
  const bannerFlags: THREE.Mesh[] = [];
  const chakravyuhRings: THREE.Mesh[] = [];
  const questBeacons = new Map<string, THREE.Group>();
  const instancedArmies: InstancedArmyGroup[] = [];
  const landmarks: Array<{ x: number; z: number }> = [];
  const starterBlocks: Array<{ x: number; y: number; z: number; type: BlockType }> = [];

  if (realm === 'ramayan') {
    const getGroundHeight = (_x: number, z: number): number => {
      if (z >= 14) return 0;
      if (z <= -14) return 0.6;
      return -1.35;
    };

    // Animated turquoise ocean
    const waterGeo = new THREE.PlaneGeometry(240, 240, 28, 28);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      map: textures.water,
      color: 0x35c3d6,
      transparent: true,
      opacity: 0.86,
      roughness: 0.28,
      metalness: 0.18,
    });
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = -0.85;
    waterMesh.receiveShadow = true;
    applyBakedAoAndExpFog(waterMat, TRETA_AO_FOG_PRESET, false);
    group.add(waterMesh);

    const southLand = new THREE.Mesh(
      new THREE.BoxGeometry(128, 2.4, 62),
      new THREE.MeshStandardMaterial({ map: textures.sand, bumpMap: textures.sandBump, bumpScale: 0.12, roughness: 0.94 }),
    );
    southLand.position.set(0, -1.2, 45);
    southLand.receiveShadow = true;
    group.add(southLand);

    const northLand = new THREE.Mesh(
      new THREE.BoxGeometry(124, 3.0, 62),
      new THREE.MeshStandardMaterial({ map: textures.sand, bumpMap: textures.sandBump, bumpScale: 0.14, color: 0x9c8666, roughness: 0.95 }),
    );
    northLand.position.set(0, -0.9, -45);
    northLand.receiveShadow = true;
    group.add(northLand);

    // Iconic Landmarks
    group.add(makeShikharaGate(0, 0, 48, textures));
    group.add(makeKishkindhaArch(-24, 0, 24, textures));
    group.add(makePanchavatiShrine(24, 0, 24, textures));
    landmarks.push({ x: 0, z: 48 }, { x: -24, z: 24 }, { x: 24, z: 24 }, { x: 0, z: -54 });

    // Golden Lanka Obsidian Citadel
    const citadelGroup = new THREE.Group();
    citadelGroup.position.set(0, 0.6, -54);
    const obsMat = new THREE.MeshStandardMaterial({ map: textures.obsidian, bumpMap: textures.obsidianBump, bumpScale: 0.18, roughness: 0.72, metalness: 0.22 });
    const goldMat = new THREE.MeshStandardMaterial({
      map: textures.gold,
      metalness: 0.7,
      roughness: 0.25,
    });
    const mainKeep = new THREE.Mesh(new THREE.BoxGeometry(26, 14, 14), obsMat);
    mainKeep.position.y = 7;
    mainKeep.castShadow = true;
    mainKeep.receiveShadow = true;
    citadelGroup.add(mainKeep);

    for (const sx of [-13, 0, 13]) {
      const h = sx === 0 ? 24 : 18;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(7, h, 7), obsMat);
      tower.position.set(sx, h / 2, -2);
      tower.castShadow = true;
      citadelGroup.add(tower);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 7.2, 4), goldMat);
      roof.position.set(sx, h + 3.6, -2);
      roof.rotation.y = Math.PI / 4;
      citadelGroup.add(roof);
    }

    for (const bx of [-7, 7]) {
      const glow = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 3.6, 0.4),
        new THREE.MeshBasicMaterial({ color: 0xff8a30 }),
      );
      glow.position.set(bx, 7, 7.05);
      citadelGroup.add(glow);
    }
    group.add(citadelGroup);

    const palmCoords: Array<[number, number, number]> = [
      [-18, 0, 32],
      [-32, 0, 38],
      [18, 0, 32],
      [32, 0, 38],
      [-38, 0, 50],
      [38, 0, 50],
      [-24, 0.6, -24],
      [22, 0.6, -26],
      [-36, 0.6, -34],
      [36, 0.6, -36],
    ];
    palmCoords.forEach(([x, y, z], i) => group.add(makePalmTree(x, y, z, i * 1.7)));

    group.add(makeBanner(-8, 0, 17, 0xea7c2a, bannerFlags));
    group.add(makeBanner(8, 0, 17, 0xea7c2a, bannerFlags));
    group.add(makeBanner(-9, 0.6, -17, 0xc63b2b, bannerFlags));
    group.add(makeBanner(9, 0.6, -17, 0xc63b2b, bannerFlags));

    // GPU-Instanced flanking armies (160 Vanara allies + 160 Rakshasa legion = 320 warriors!)
    const vanaraLeft = generateGridRank(4, 20, -34, 42, 2.2, 2.2, Math.PI, getGroundHeight);
    const vanaraRight = generateGridRank(4, 20, 34, 42, 2.2, 2.2, Math.PI, getGroundHeight);
    const vanaraArmy = makeInstancedArmy([...vanaraLeft, ...vanaraRight], 0xd98a3b);
    group.add(vanaraArmy.mesh);
    instancedArmies.push(vanaraArmy);

    const rakshasaLeft = generateGridRank(4, 20, -36, -42, 2.2, 2.2, 0, getGroundHeight);
    const rakshasaRight = generateGridRank(4, 20, 36, -42, 2.2, 2.2, 0, getGroundHeight);
    const rakshasaArmy = makeInstancedArmy([...rakshasaLeft, ...rakshasaRight], 0x5c1a24);
    group.add(rakshasaArmy.mesh);
    instancedArmies.push(rakshasaArmy);

    // Quest beacons
    for (const q of REALM_QUESTS.ramayan) {
      const beacon = makeQuestBeacon(q.x, getGroundHeight(q.x, q.z), q.z);
      group.add(beacon);
      questBeacons.set(q.id, beacon);
    }

    // Starter Ram Setu floating limestone bridge (with buildable center gap)
    for (let z = 12; z >= -12; z -= 2) {
      if (z === 0 || z === -2) continue;
      for (const x of [-2, 0, 2]) {
        starterBlocks.push({ x, y: -0.4, z, type: 'limestone' });
      }
    }
    starterBlocks.push({ x: -4, y: 1.0, z: 14, type: 'gold' });
    starterBlocks.push({ x: -4, y: 3.0, z: 14, type: 'gold' });
    starterBlocks.push({ x: 4, y: 1.0, z: 14, type: 'gold' });
    starterBlocks.push({ x: 4, y: 3.0, z: 14, type: 'gold' });

    const lotusPad = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 5.2, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffe280,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45,
      }),
    );
    lotusPad.rotation.x = -Math.PI / 2;
    lotusPad.position.set(0, -0.78, -1);
    group.add(lotusPad);

    // Apply Treta Yuga (Ramayana) baked vertex AO + coastal exponential depth fog
    applyBakedAoToGroup(group, TRETA_AO_FOG_PRESET, 0.48, waterMat);

    const instancedArmyCount = instancedArmies.reduce((sum, a) => sum + a.count, 0);

    return {
      group,
      waterMesh,
      chakravyuhRings,
      bannerFlags,
      questBeacons,
      instancedArmies,
      instancedArmyCount,
      starterBlocks,
      landmarks,
      skyColor: 0x6ec3dc,
      fogColor: 0x99dce6,
      fogNear: 52,
      fogFar: 175,
      sunColor: 0xfff0c8,
      sunIntensity: 2.2,
      hemiSky: 0xb7f2ff,
      hemiGround: 0x9c7f52,
      title: 'RAMAYAN',
      subtitle: 'Bridge to Lanka',
      bossName: 'Lanka Citadel Guardian',
      getGroundHeight,
      dispose: () => disposeGroupResources(group),
    };
  }

  // ===== MAHABHARAT: KURUKSHETRA DAWN =====
  const getGroundHeight = (x: number, z: number): number => {
    const dist = Math.hypot(x, z);
    const gentleRoll = Math.sin(x * 0.045) * Math.cos(z * 0.045) * 0.45;
    const outerRidge = dist > 56 ? Math.min((dist - 56) * 0.16, 4.5) : 0;
    return gentleRoll + outerRidge;
  };

  const terrainGeo = new THREE.PlaneGeometry(190, 190, 56, 56);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, getGroundHeight(vx, vz));
  }
  terrainGeo.computeVertexNormals();
  bakeTerrainAO(terrainGeo, getGroundHeight, 3.0, 0.56, 1.0);
  const terrainMesh = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({ map: textures.battleEarth, roughness: 0.94 }),
  );
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Rotating concentric Chakravyuh formation rings
  const ringSpecs = [
    { inner: 9.5, outer: 10.4, color: 0xf4c868, opacity: 0.55 },
    { inner: 18.0, outer: 19.1, color: 0xea7c2a, opacity: 0.42 },
    { inner: 27.5, outer: 28.6, color: 0xc63b2b, opacity: 0.34 },
  ];
  ringSpecs.forEach((spec, i) => {
    const geo = new THREE.RingGeometry(spec.inner, spec.outer, 48, 1, 0, Math.PI * 1.72);
    const mat = new THREE.MeshBasicMaterial({
      color: spec.color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: spec.opacity,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = i * 1.1;
    mesh.position.set(0, 0.52 + i * 0.03, -6);
    group.add(mesh);
    chakravyuhRings.push(mesh);
  });

  // Iconic Landmarks
  group.add(makeWarTent(-20, getGroundHeight(-20, 44), 44, 0xd46a22));
  group.add(makeWarTent(20, getGroundHeight(20, 44), 44, 0xd46a22));
  group.add(makeWarTent(-22, getGroundHeight(-22, -46), -46, 0x8f1f24));
  group.add(makeWarTent(22, getGroundHeight(22, -46), -46, 0x8f1f24));
  group.add(makeBanyanShrine(-22, getGroundHeight(-22, 22), 22, textures));
  group.add(makeLotusSanctuary(22, getGroundHeight(22, 20), 20, textures));
  group.add(makeWatchtower(-40, getGroundHeight(-40, -32), -32, textures));
  group.add(makeWatchtower(40, getGroundHeight(40, -32), -32, textures));
  group.add(makeShikharaGate(0, getGroundHeight(0, -56), -56, textures));
  landmarks.push(
    { x: 0, z: -6 },
    { x: -22, z: 22 },
    { x: 22, z: 20 },
    { x: -40, z: -32 },
    { x: 40, z: -32 },
  );

  // Sacred lotus pillars framing the Chakravyuh
  const pillarMat = new THREE.MeshStandardMaterial({
    map: textures.gold,
    metalness: 0.58,
    roughness: 0.32,
  });
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const px = Math.cos(angle) * 32;
    const pz = Math.sin(angle) * 32 - 6;
    const py = getGroundHeight(px, pz);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 6.2, 8), pillarMat);
    pillar.position.set(px, py + 3.1, pz);
    pillar.castShadow = true;
    group.add(pillar);
  }

  for (const bx of [-12, 12]) {
    group.add(makeBanner(bx, getGroundHeight(bx, 28), 28, 0xf4a836, bannerFlags));
    group.add(makeBanner(bx, getGroundHeight(bx, -36), -36, 0xb8292b, bannerFlags));
  }

  // GPU-Instanced grand battlefield ranks (320 Pandava + 320 Kaurava = 640 warriors!)
  const pandavaLeft = generateGridRank(8, 20, -44, 34, 2.2, 2.2, Math.PI, getGroundHeight);
  const pandavaRight = generateGridRank(8, 20, 44, 34, 2.2, 2.2, Math.PI, getGroundHeight);
  const pandavaArmy = makeInstancedArmy([...pandavaLeft, ...pandavaRight], 0x2b8c86);
  group.add(pandavaArmy.mesh);
  instancedArmies.push(pandavaArmy);

  const kauravaLeft = generateGridRank(8, 20, -44, -46, 2.2, 2.2, 0, getGroundHeight);
  const kauravaRight = generateGridRank(8, 20, 44, -46, 2.2, 2.2, 0, getGroundHeight);
  const kauravaArmy = makeInstancedArmy([...kauravaLeft, ...kauravaRight], 0x8a1f20);
  group.add(kauravaArmy.mesh);
  instancedArmies.push(kauravaArmy);

  // Quest beacons
  for (const q of REALM_QUESTS.mahabharat) {
    const beacon = makeQuestBeacon(q.x, getGroundHeight(q.x, q.z), q.z);
    group.add(beacon);
    questBeacons.set(q.id, beacon);
  }

  for (const x of [-6, -4, 4, 6]) {
    starterBlocks.push({ x, y: 1.0, z: 18, type: 'cedar' });
  }
  starterBlocks.push({ x: -8, y: 1.0, z: 18, type: 'gold' });
  starterBlocks.push({ x: 8, y: 1.0, z: 18, type: 'gold' });

  // Apply Dvapara Yuga (Mahabharata) baked vertex AO + Kurukshetra dawn exponential fog
  applyBakedAoToGroup(group, DVAPARA_AO_FOG_PRESET, 0.48);

  const instancedArmyCount = instancedArmies.reduce((sum, a) => sum + a.count, 0);

  return {
    group,
    chakravyuhRings,
    bannerFlags,
    questBeacons,
    instancedArmies,
    instancedArmyCount,
    starterBlocks,
    landmarks,
    skyColor: 0xc97642,
    fogColor: 0xd98a52,
    fogNear: 38,
    fogFar: 162,
    sunColor: 0xffd092,
    sunIntensity: 2.35,
    hemiSky: 0xffcfa0,
    hemiGround: 0x5c3624,
    title: 'MAHABHARAT',
    subtitle: 'Kurukshetra Dawn',
    bossName: 'Maharathi War-Chariot',
    getGroundHeight,
    dispose: () => disposeGroupResources(group),
  };
}
