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

  const lean = ((seed % 5) - 2) * 0.14;
  const height = 6.8 + (seed % 3) * 0.9;
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c412c, roughness: 0.94 });

  // Segmented curving ringed trunk
  const segs = 6;
  let cx = 0;
  let cy = 0;
  for (let s = 0; s < segs; s++) {
    const t0 = s / segs;
    const t1 = (s + 1) / segs;
    const segH = height / segs;
    const rBot = 0.42 * (1 - t0 * 0.52);
    const rTop = 0.42 * (1 - t1 * 0.52);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH * 1.08, 7), trunkMat);
    const sway = Math.pow(t0, 1.4) * lean * 2.2;
    seg.position.set(cx + sway * 0.35, cy + segH * 0.5, 0);
    seg.rotation.z = -lean * (0.25 + t0 * 0.45);
    seg.castShadow = true;
    seg.receiveShadow = true;
    g.add(seg);
    cx += sway * 0.22;
    cy += segH * 0.96;
  }

  // Crown anchor + coconut cluster
  const crown = new THREE.Group();
  crown.position.set(cx, cy, 0);
  g.add(crown);

  const nutMat = new THREE.MeshStandardMaterial({ color: 0x3b2a19, roughness: 0.88 });
  for (let n = 0; n < 3; n++) {
    const a = (n / 3) * Math.PI * 2 + seed;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 7), nutMat);
    nut.position.set(Math.cos(a) * 0.22, -0.18, Math.sin(a) * 0.22);
    crown.add(nut);
  }

  // Muted, weathered two-tier drooping fronds
  const frondMatUpper = new THREE.MeshStandardMaterial({ color: 0x3a5a32, roughness: 0.84, side: THREE.DoubleSide });
  const frondMatLower = new THREE.MeshStandardMaterial({ color: 0x2c4527, roughness: 0.88, side: THREE.DoubleSide });
  const frondGeo = new THREE.ConeGeometry(0.42, 2.2, 4);
  bakeCanopyAO(frondGeo, 0.35, 1.0, 0.35);

  const tiers: Array<{ count: number; pitch: number; droop: number; mat: THREE.Material; scale: number }> = [
    { count: 5, pitch: 0.55, droop: 1.25, mat: frondMatUpper, scale: 0.9 },
    { count: 7, pitch: 1.15, droop: 1.72, mat: frondMatLower, scale: 1.15 },
  ];
  for (const tier of tiers) {
    for (let i = 0; i < tier.count; i++) {
      const angle = (i / tier.count) * Math.PI * 2 + seed + tier.pitch;
      const arm = new THREE.Group();
      arm.rotation.y = angle;
      // Inner rising frond segment
      const seg1 = new THREE.Mesh(frondGeo, tier.mat);
      seg1.position.set(0.95 * tier.scale, 0.22, 0);
      seg1.rotation.z = -(Math.PI * 0.5 - 0.32);
      seg1.scale.set(0.42, tier.scale, 1.15);
      seg1.castShadow = true;
      arm.add(seg1);
      // Outer drooping frond tip
      const seg2 = new THREE.Mesh(frondGeo, tier.mat);
      seg2.position.set(2.45 * tier.scale, -0.35, 0);
      seg2.rotation.z = -(Math.PI * 0.5 + tier.droop * 0.32);
      seg2.scale.set(0.34, tier.scale * 0.92, 0.9);
      seg2.castShadow = true;
      arm.add(seg2);
      crown.add(arm);
    }
  }
  return g;
}

function makeWovenBannerTexture(hexColor: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const base = `#${hexColor.toString(16).padStart(6, '0')}`;

  // Deep weathered cloth gradient
  const grad = ctx.createLinearGradient(0, 0, 256, 128);
  grad.addColorStop(0, base);
  grad.addColorStop(0.65, base);
  grad.addColorStop(1, '#1e1612');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle woven linen grain & dirt along bottom edge
  for (let y = 0; y < 128; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,240,210,0.04)';
    ctx.fillRect(0, y, 256, 1);
  }
  const grime = ctx.createLinearGradient(0, 92, 0, 128);
  grime.addColorStop(0, 'rgba(0,0,0,0)');
  grime.addColorStop(1, 'rgba(18,12,8,0.45)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 92, 256, 36);

  // Tarnished antique gold border trim
  ctx.strokeStyle = 'rgba(194,149,72,0.82)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 10, 240, 108);
  ctx.strokeStyle = 'rgba(194,149,72,0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 20, 220, 88);

  // Centered sacred diamond emblem
  ctx.fillStyle = 'rgba(208,162,82,0.72)';
  ctx.beginPath();
  ctx.moveTo(118, 34);
  ctx.lineTo(148, 64);
  ctx.lineTo(118, 94);
  ctx.lineTo(88, 64);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3b332d, roughness: 0.94, metalness: 0.08 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b2616, roughness: 0.9 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xa67c3c, metalness: 0.76, roughness: 0.46 });

  // Stepped stone anchor plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.45, 0.92), stoneMat);
  base.position.y = 0.225;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const plinthCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.35, 8), bronzeMat);
  plinthCollar.position.y = 0.6;
  g.add(plinthCollar);

  // Dark weathered timber pole with iron/bronze collars
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.105, 7.2, 8), woodMat);
  pole.position.y = 3.85;
  pole.castShadow = true;
  g.add(pole);

  for (const cy of [2.4, 4.9, 6.75]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 8), bronzeMat);
    band.position.y = cy;
    g.add(band);
  }

  // Horizontal mounting crossbar
  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.35, 6), bronzeMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(1.12, 6.75, 0);
  g.add(crossbar);

  // Antique bronze kalasha finial
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), bronzeMat);
  finial.position.y = 7.62;
  g.add(finial);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.46, 6), bronzeMat);
  tip.position.y = 7.98;
  g.add(tip);

  // Woven cloth banner with swallowtail notch feel via texture & matte roughness
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(2.25, 1.12, 6, 2),
    new THREE.MeshStandardMaterial({
      map: makeWovenBannerTexture(color),
      side: THREE.DoubleSide,
      roughness: 0.92,
      metalness: 0.04,
    }),
  );
  flag.position.set(1.14, 6.18, 0);
  flag.castShadow = true;
  g.add(flag);
  flags.push(flag);
  return g;
}

function makeShikharaGate(x: number, y: number, z: number, tex: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.limestone, bumpMap: tex.limestoneBump, bumpScale: 0.18, roughness: 0.88 });
  const darkStoneMat = new THREE.MeshStandardMaterial({ map: tex.limestone, bumpMap: tex.limestoneBump, bumpScale: 0.2, color: 0x7c6c56, roughness: 0.92 });
  const goldMat = new THREE.MeshStandardMaterial({ map: tex.gold, bumpMap: tex.goldBump, bumpScale: 0.12, color: 0xc29548, metalness: 0.76, roughness: 0.46 });
  const emberMat = new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff7b1a, emissiveIntensity: 2.2, roughness: 0.4 });

  const addBox = (w: number, h: number, d: number, px: number, py: number, pz: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(px, py, pz);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  for (const sx of [-4.8, 4.8]) {
    // Stepped adhishthana plinth
    addBox(4.0, 0.7, 4.0, sx, 0.35, 0, darkStoneMat);
    addBox(3.4, 0.6, 3.4, sx, 1.0, 0, stoneMat);
    addBox(3.0, 0.4, 3.0, sx, 1.5, 0, goldMat);

    // Core shaft + corner pilasters for fluted silhouette
    addBox(2.2, 6.2, 2.2, sx, 4.8, 0, stoneMat);
    for (const dx of [-1.05, 1.05]) {
      for (const dz of [-1.05, 1.05]) {
        addBox(0.55, 6.0, 0.55, sx + dx, 4.8, dz, darkStoneMat);
      }
    }
    // Bronze collar bands
    addBox(2.85, 0.32, 2.85, sx, 3.4, 0, goldMat);
    addBox(2.85, 0.32, 2.85, sx, 6.2, 0, goldMat);

    // Flared lotus capital
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.2, 0.85, 8), darkStoneMat);
    cap.position.set(sx, 8.2, 0);
    cap.castShadow = true;
    g.add(cap);
    addBox(3.4, 0.45, 3.4, sx, 8.8, 0, goldMat);

    // Flanking stone brazier with HDR ember flame
    const bzX = sx < 0 ? sx + 2.2 : sx - 2.2;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 1.5, 6), darkStoneMat);
    ped.position.set(bzX, 0.75, 1.8);
    g.add(ped);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.28, 0.35, 8), goldMat);
    bowl.position.set(bzX, 1.65, 1.8);
    g.add(bowl);
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), emberMat);
    flame.position.set(bzX, 2.02, 1.8);
    g.add(flame);
  }

  // Corbeled arch brackets framing the opening
  for (const sx of [-3.0, 3.0]) {
    addBox(1.4, 0.7, 1.8, sx, 7.6, 0, darkStoneMat);
    addBox(0.9, 0.65, 1.6, sx * 0.85, 8.25, 0, stoneMat);
  }

  // Layered lintel + projecting kapota cornice
  addBox(14.0, 1.35, 3.2, 0, 9.7, 0, stoneMat);
  addBox(15.0, 0.55, 3.9, 0, 10.65, 0, darkStoneMat);
  addBox(12.2, 0.4, 3.0, 0, 11.1, 0, goldMat);

  // Tapering multi-tier Nagara shikhara superstructure
  const tiers: [number, number, number, number][] = [
    [9.4, 1.35, 2.7, 11.95],
    [7.0, 1.3, 2.35, 13.25],
    [4.9, 1.25, 2.0, 14.5],
    [3.1, 1.1, 1.65, 15.65],
  ];
  tiers.forEach(([w, h, d, py], i) => {
    addBox(w, h, d, 0, py, 0, i % 2 === 0 ? stoneMat : darkStoneMat);
    addBox(w + 0.35, 0.24, d + 0.35, 0, py + h * 0.5, 0, goldMat);
  });

  // Ribbed amalaka disc + kalasha finial
  const amalaka = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.36, 8, 16), stoneMat);
  amalaka.rotation.x = Math.PI / 2;
  amalaka.position.set(0, 16.55, 0);
  g.add(amalaka);

  const kalashaBody = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), goldMat);
  kalashaBody.scale.set(1, 1.25, 1);
  kalashaBody.position.set(0, 17.35, 0);
  g.add(kalashaBody);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.65, 8), goldMat);
  spire.position.set(0, 18.65, 0);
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
    new THREE.MeshStandardMaterial({ color: 0xa67c3c, metalness: 0.76, roughness: 0.46 }),
  );
  tip.position.y = 5.45;
  g.add(tip);
  return g;
}

function makeKishkindhaArch(x: number, y: number, z: number, tex: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.limestone, bumpMap: tex.limestoneBump, bumpScale: 0.18, color: 0x907c62, roughness: 0.92 });
  const woodMat = new THREE.MeshStandardMaterial({ map: tex.cedar, bumpMap: tex.cedarBump, bumpScale: 0.14, roughness: 0.88 });
  const goldMat = new THREE.MeshStandardMaterial({ map: tex.gold, bumpMap: tex.goldBump, bumpScale: 0.12, color: 0xc29548, metalness: 0.76, roughness: 0.46 });

  for (const sx of [-3.8, 3.8]) {
    // Stepped base plinth
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.7, 3.1), stoneMat);
    b1.position.set(sx, 0.35, 0);
    b1.castShadow = true;
    b1.receiveShadow = true;
    g.add(b1);

    const b2 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.6, 2.5), woodMat);
    b2.position.set(sx, 1.0, 0);
    g.add(b2);

    // Fluted octagonal stone pillar
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.08, 6.2, 8), stoneMat);
    col.position.set(sx, 4.4, 0);
    col.castShadow = true;
    col.receiveShadow = true;
    g.add(col);

    // Bronze rings
    for (const ry of [2.8, 5.8]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.14, 6, 12), goldMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(sx, ry, 0);
      g.add(ring);
    }

    // Capital & miniature side turret
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 2.4), stoneMat);
    cap.position.set(sx, 7.65, 0);
    g.add(cap);

    const turret = new THREE.Mesh(new THREE.ConeGeometry(0.78, 1.85, 6), goldMat);
    turret.position.set(sx, 10.6, 0);
    g.add(turret);
  }

  // Twin torana crossbeams with carved overhang
  const lowBeam = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.85, 2.3), woodMat);
  lowBeam.position.set(0, 7.8, 0);
  lowBeam.castShadow = true;
  g.add(lowBeam);

  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(11.8, 1.0, 2.7), stoneMat);
  topBeam.position.set(0, 9.1, 0);
  topBeam.castShadow = true;
  g.add(topBeam);

  const crownBar = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.65, 2.1), goldMat);
  crownBar.position.set(0, 10.0, 0);
  g.add(crownBar);

  const amalaka = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.24, 6, 12), stoneMat);
  amalaka.rotation.x = Math.PI / 2;
  amalaka.position.set(0, 10.65, 0);
  g.add(amalaka);

  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.1, 8), goldMat);
  crown.position.set(0, 11.95, 0);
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
  const obsMat = new THREE.MeshStandardMaterial({ map: tex.obsidian, bumpMap: tex.obsidianBump, bumpScale: 0.22, roughness: 0.72, metalness: 0.2 });
  const goldMat = new THREE.MeshStandardMaterial({ map: tex.gold, bumpMap: tex.goldBump, bumpScale: 0.12, metalness: 0.84, roughness: 0.36 });
  const slitMat = new THREE.MeshStandardMaterial({ color: 0xff5a20, emissive: 0xff3b0d, emissiveIntensity: 2.3, roughness: 0.3 });

  // Battered sloped bastion plinth
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.4, 2.8, 4), obsMat);
  base.position.y = 1.4;
  base.rotation.y = Math.PI / 4;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Main shaft
  const tower = new THREE.Mesh(new THREE.BoxGeometry(5.2, 11.8, 5.2), obsMat);
  tower.position.y = 8.4;
  tower.castShadow = true;
  tower.receiveShadow = true;
  g.add(tower);

  // Corner buttresses
  for (const bx of [-2.55, 2.55]) {
    for (const bz of [-2.55, 2.55]) {
      const but = new THREE.Mesh(new THREE.BoxGeometry(1.15, 13.0, 1.15), obsMat);
      but.position.set(bx, 7.6, bz);
      but.castShadow = true;
      g.add(but);
    }
  }

  // Tarnished bronze banding rings
  for (const ry of [5.0, 10.6, 13.8]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.42, 6.3), goldMat);
    band.position.y = ry;
    g.add(band);
  }

  // Glowing ember arrow slits on all 4 faces
  for (const side of [0, 1, 2, 3]) {
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.1, 0.25), slitMat);
    const angle = (side * Math.PI) / 2;
    slit.position.set(Math.sin(angle) * 2.66, 9.6, Math.cos(angle) * 2.66);
    slit.rotation.y = angle;
    g.add(slit);
  }

  // Projecting crenellated parapet + corner merlons
  const deck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.9, 7.2), obsMat);
  deck.position.y = 14.55;
  deck.castShadow = true;
  g.add(deck);

  for (const mx of [-3.0, 0, 3.0]) {
    for (const mz of [-3.0, 3.0]) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.25, 0.85), obsMat);
      merlon.position.set(mx, 15.55, mz);
      g.add(merlon);
    }
  }

  // Stepped dark bronze spire roof + iron finial
  const roofLower = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.6, 4), obsMat);
  roofLower.position.y = 16.3;
  roofLower.rotation.y = Math.PI / 4;
  g.add(roofLower);

  const roofUpper = new THREE.Mesh(new THREE.ConeGeometry(2.6, 4.2, 4), goldMat);
  roofUpper.position.y = 19.2;
  roofUpper.rotation.y = Math.PI / 4;
  g.add(roofUpper);

  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.24, 2.2, 6), goldMat);
  spike.position.y = 22.1;
  g.add(spike);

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

  // Static bounding sphere setup for low-VRAM culling optimization
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 85.0);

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

    // Golden Lanka Obsidian Citadel — Sculpted Dravida-Nagara Basalt & Antique-Bronze Fortress
    const citadelGroup = new THREE.Group();
    citadelGroup.position.set(0, 0.6, -54);
    const obsMat = new THREE.MeshStandardMaterial({
      map: textures.obsidian,
      bumpMap: textures.obsidianBump,
      bumpScale: 0.24,
      roughness: 0.8,
      metalness: 0.18,
    });
    const obsDarkMat = new THREE.MeshStandardMaterial({
      color: 0x262129,
      map: textures.obsidian,
      bumpMap: textures.obsidianBump,
      bumpScale: 0.28,
      roughness: 0.88,
      metalness: 0.12,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xc29548,
      map: textures.gold,
      metalness: 0.78,
      roughness: 0.42,
    });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff7b28 });
    const emberCoreMat = new THREE.MeshBasicMaterial({ color: 0xffc668 });

    // Stepped foundation plinths with bronze cornice trims
    const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(36, 2.2, 22), obsDarkMat);
    plinth1.position.y = 1.1;
    plinth1.castShadow = true;
    plinth1.receiveShadow = true;
    citadelGroup.add(plinth1);

    const plinth1Trim = new THREE.Mesh(new THREE.BoxGeometry(36.6, 0.42, 22.6), goldMat);
    plinth1Trim.position.y = 2.2;
    citadelGroup.add(plinth1Trim);

    const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(31, 2.0, 17.5), obsDarkMat);
    plinth2.position.y = 3.2;
    plinth2.castShadow = true;
    plinth2.receiveShadow = true;
    citadelGroup.add(plinth2);

    const plinth2Trim = new THREE.Mesh(new THREE.BoxGeometry(31.5, 0.36, 18.0), goldMat);
    plinth2Trim.position.y = 4.2;
    citadelGroup.add(plinth2Trim);

    // Grand approach steps
    for (let st = 0; st < 4; st++) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(10.5 - st * 0.4, 0.65, 2.0),
        obsDarkMat,
      );
      step.position.set(0, 0.35 + st * 0.62, 12.2 - st * 1.1);
      step.receiveShadow = true;
      citadelGroup.add(step);
    }

    // Core fortress body + bronze parapet cornice
    const mainKeep = new THREE.Mesh(new THREE.BoxGeometry(27, 11.2, 14), obsMat);
    mainKeep.position.y = 9.8;
    mainKeep.castShadow = true;
    mainKeep.receiveShadow = true;
    citadelGroup.add(mainKeep);

    const keepCornice = new THREE.Mesh(new THREE.BoxGeometry(28.2, 0.75, 15.2), goldMat);
    keepCornice.position.y = 15.5;
    citadelGroup.add(keepCornice);

    // Sculpted facade buttresses / pilasters for dramatic shadow rhythm
    for (const px of [-11.5, -6.8, 6.8, 11.5]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(1.5, 11.8, 1.5), obsDarkMat);
      pilaster.position.set(px, 9.8, 7.1);
      pilaster.castShadow = true;
      citadelGroup.add(pilaster);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.45, 1.9), goldMat);
      collar.position.set(px, 14.9, 7.1);
      citadelGroup.add(collar);
    }

    // Grand central sanctum portal (jambs, corbeled lintel, ember recess)
    for (const jx of [-3.1, 3.1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(1.6, 8.2, 2.2), obsDarkMat);
      jamb.position.set(jx, 8.3, 7.2);
      jamb.castShadow = true;
      citadelGroup.add(jamb);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 2.6), goldMat);
      cap.position.set(jx, 12.2, 7.2);
      citadelGroup.add(cap);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.15, 2.7), goldMat);
    lintel.position.set(0, 12.9, 7.25);
    citadelGroup.add(lintel);
    const doorRecess = new THREE.Mesh(new THREE.BoxGeometry(4.6, 7.2, 0.5), emberMat);
    doorRecess.position.set(0, 7.8, 7.08);
    citadelGroup.add(doorRecess);
    const doorInner = new THREE.Mesh(new THREE.BoxGeometry(2.6, 5.2, 0.58), emberCoreMat);
    doorInner.position.set(0, 7.0, 7.12);
    citadelGroup.add(doorInner);

    // Helper: multi-tiered Nagara-Dravida shikhara tower with amalaka + kalasha finial
    const addShikhara = (tx: number, tz: number, baseW: number, bodyH: number, tiers: number) => {
      const towerBase = new THREE.Mesh(
        new THREE.BoxGeometry(baseW, bodyH, baseW),
        obsMat,
      );
      towerBase.position.set(tx, 4.2 + bodyH * 0.5, tz);
      towerBase.castShadow = true;
      towerBase.receiveShadow = true;
      citadelGroup.add(towerBase);

      // Corner vertical ribs on tower shaft
      for (const rx of [-1, 1]) {
        for (const rz of [-1, 1]) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(1.1, bodyH + 0.4, 1.1), obsDarkMat);
          rib.position.set(tx + rx * (baseW * 0.48), 4.2 + bodyH * 0.5, tz + rz * (baseW * 0.48));
          citadelGroup.add(rib);
        }
      }

      // Glowing narrow sanctum arrow slits on front face
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.65, bodyH * 0.42, 0.35), emberMat);
      slit.position.set(tx, 4.2 + bodyH * 0.62, tz + baseW * 0.51);
      citadelGroup.add(slit);

      // Stacked tapering shikhara tiers edged with antique bronze moldings
      let curY = 4.2 + bodyH;
      let curW = baseW * 1.06;
      for (let t = 0; t < tiers; t++) {
        const tierH = Math.max(1.15, 2.15 - t * 0.14);
        const stone = new THREE.Mesh(
          new THREE.BoxGeometry(curW, tierH * 0.78, curW),
          t % 2 === 0 ? obsDarkMat : obsMat,
        );
        stone.position.set(tx, curY + tierH * 0.39, tz);
        stone.castShadow = true;
        citadelGroup.add(stone);

        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(curW * 1.09, tierH * 0.24, curW * 1.09),
          goldMat,
        );
        trim.position.set(tx, curY + tierH * 0.86, tz);
        citadelGroup.add(trim);

        curY += tierH;
        curW *= 0.79;
      }

      // Fluted amalaka disc + kalasha spire finial
      const amalaka = new THREE.Mesh(
        new THREE.CylinderGeometry(curW * 0.62, curW * 0.74, 0.9, 12),
        goldMat,
      );
      amalaka.position.set(tx, curY + 0.45, tz);
      citadelGroup.add(amalaka);

      const kalasha = new THREE.Mesh(
        new THREE.ConeGeometry(curW * 0.38, 3.1, 8),
        goldMat,
      );
      kalasha.position.set(tx, curY + 2.3, tz);
      citadelGroup.add(kalasha);
    };

    // Grand central vimana + two flanking shikhara towers
    addShikhara(0, -1.6, 10.6, 13.5, 6);
    addShikhara(-12.2, -1.2, 6.8, 10.8, 4);
    addShikhara(12.2, -1.2, 6.8, 10.8, 4);

    // Outer flanking crenellated corner bastions
    for (const bx of [-16.8, 16.8]) {
      const bastion = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 12.2, 8), obsDarkMat);
      bastion.position.set(bx, 6.1, 5.4);
      bastion.castShadow = true;
      bastion.receiveShadow = true;
      citadelGroup.add(bastion);
      const bBand = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, 0.5, 8), goldMat);
      bBand.position.set(bx, 11.4, 5.4);
      citadelGroup.add(bBand);
      const bCap = new THREE.Mesh(new THREE.ConeGeometry(2.7, 2.9, 8), goldMat);
      bCap.position.set(bx, 13.8, 5.4);
      citadelGroup.add(bCap);
    }

    // Twin flaming approach braziers
    for (const fx of [-5.8, 5.8]) {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.55, 1.4, 8), goldMat);
      bowl.position.set(fx, 1.8, 11.8);
      citadelGroup.add(bowl);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.9, 7), emberMat);
      flame.position.set(fx, 3.35, 11.8);
      citadelGroup.add(flame);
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

    group.add(makeBanner(-8, 0, 17, 0xa65320, bannerFlags));
    group.add(makeBanner(8, 0, 17, 0xa65320, bannerFlags));
    group.add(makeBanner(-9, 0.6, -17, 0x72231e, bannerFlags));
    group.add(makeBanner(9, 0.6, -17, 0x72231e, bannerFlags));

    // GPU-Instanced flanking armies (160 Vanara allies + 160 Rakshasa legion = 320 warriors!)
    const vanaraLeft = generateGridRank(4, 20, -34, 42, 2.2, 2.2, Math.PI, getGroundHeight);
    const vanaraRight = generateGridRank(4, 20, 34, 42, 2.2, 2.2, Math.PI, getGroundHeight);
    const vanaraArmy = makeInstancedArmy([...vanaraLeft, ...vanaraRight], 0x945c2c);
    group.add(vanaraArmy.mesh);
    instancedArmies.push(vanaraArmy);

    const rakshasaLeft = generateGridRank(4, 20, -36, -42, 2.2, 2.2, 0, getGroundHeight);
    const rakshasaRight = generateGridRank(4, 20, 36, -42, 2.2, 2.2, 0, getGroundHeight);
    const rakshasaArmy = makeInstancedArmy([...rakshasaLeft, ...rakshasaRight], 0x42151c);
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
    { inner: 18.0, outer: 19.1, color: 0xa65320, opacity: 0.42 },
    { inner: 27.5, outer: 28.6, color: 0x72231e, opacity: 0.34 },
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
  const pandavaArmy = makeInstancedArmy([...pandavaLeft, ...pandavaRight], 0x245956);
  group.add(pandavaArmy.mesh);
  instancedArmies.push(pandavaArmy);

  const kauravaLeft = generateGridRank(8, 20, -44, -46, 2.2, 2.2, 0, getGroundHeight);
  const kauravaRight = generateGridRank(8, 20, 44, -46, 2.2, 2.2, 0, getGroundHeight);
  const kauravaArmy = makeInstancedArmy([...kauravaLeft, ...kauravaRight], 0x591b1d);
  group.add(kauravaArmy.mesh);
  instancedArmies.push(kauravaArmy);

  // Quest beacons
  for (const q of REALM_QUESTS.mahabharat) {
    const beacon = makeQuestBeacon(q.x, getGroundHeight(q.x, q.z), q.z);
    group.add(beacon);
    questBeacons.set(q.id, beacon);
  }

  // Sculpted multi-tiered bridge entrance pylons, corbeled stone profiles, and bronze collars
  function makeBridgeTowerPylon(bx: number, by: number, bz: number, tex: ProceduralTextures): THREE.Group {
    const bg = new THREE.Group();
    bg.position.set(bx, by, bz);
    const sandstoneMat = new THREE.MeshStandardMaterial({ map: tex.limestone, bumpMap: tex.limestoneBump, bumpScale: 0.26, color: 0x907c62, roughness: 0.88 });
    const darkStoneMat = new THREE.MeshStandardMaterial({ map: tex.limestone, bumpMap: tex.limestoneBump, bumpScale: 0.22, color: 0x5e5245, roughness: 0.94 });
    const bronzeMat = new THREE.MeshStandardMaterial({ map: tex.gold, bumpMap: tex.goldBump, bumpScale: 0.14, color: 0xa67c3c, metalness: 0.78, roughness: 0.44 });
    const emberMat = new THREE.MeshStandardMaterial({ color: 0xff8030, emissive: 0xff5010, emissiveIntensity: 2.1, roughness: 0.35 });

    // Stepped plinth base tiers
    const base1 = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.6, 4.8), darkStoneMat);
    base1.position.y = 0.3;
    base1.castShadow = true;
    base1.receiveShadow = true;
    bg.add(base1);

    const base2 = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.7, 4.0), sandstoneMat);
    base2.position.y = 0.95;
    base2.castShadow = true;
    base2.receiveShadow = true;
    bg.add(base2);

    const collar1 = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.32, 4.3), bronzeMat);
    collar1.position.y = 1.48;
    bg.add(collar1);

    // Main weathered tower shaft with fluted corner pilasters
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(3.2, 5.4, 3.2), sandstoneMat);
    shaft.position.y = 4.35;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    bg.add(shaft);

    for (const dx of [-1.55, 1.55]) {
      for (const dz of [-1.55, 1.55]) {
        const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.4, 0.55), darkStoneMat);
        pilaster.position.set(dx, 4.35, dz);
        pilaster.castShadow = true;
        bg.add(pilaster);
      }
    }

    const collar2 = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.32, 3.55), bronzeMat);
    collar2.position.y = 7.2;
    bg.add(collar2);

    // Glowing niche with sentinel flame relic
    const niche = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.4), darkStoneMat);
    niche.position.set(0, 4.2, 1.62);
    bg.add(niche);

    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), emberMat);
    flame.position.set(0, 4.2, 1.82);
    bg.add(flame);

    // Corbeled kapota cornice & crowning Amalaka + Kalasha spire
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, 4.2), darkStoneMat);
    cornice.position.y = 7.45;
    cornice.castShadow = true;
    bg.add(cornice);

    const amalaka = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.55, 8), bronzeMat);
    amalaka.position.y = 7.95;
    bg.add(amalaka);

    const spires = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.1, 8), bronzeMat);
    spires.position.y = 9.3;
    bg.add(spires);

    return bg;
  }

  for (const bx of [-12, -4, 4, 12]) {
    group.add(makeBridgeTowerPylon(bx, getGroundHeight(bx, 18), 18, textures));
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
