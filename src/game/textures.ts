import * as THREE from 'three';

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D context for procedural texture.');
  }
  return [canvas, ctx];
}

/**
 * Finalizes a procedural CanvasTexture with low-VRAM mipmap budgeting (DV-3D-PBR-01).
 * Disabling mipmaps saves ~33% GPU memory per texture and avoids upload-time mip generation
 * on 0.5 GB integrated GPUs.
 */
function finalize(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  generateMipmaps = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = generateMipmaps;
  tex.minFilter = generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 1;
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTextures {
  sand: THREE.CanvasTexture;
  battleEarth: THREE.CanvasTexture;
  limestone: THREE.CanvasTexture;
  cedar: THREE.CanvasTexture;
  gold: THREE.CanvasTexture;
  obsidian: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  divineSpriteAtlas: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(): ProceduralTextures {
  // Warm coastal sand
  const [sandC, sandCtx] = makeCanvas(256);
  sandCtx.fillStyle = '#dec08b';
  sandCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const tone = Math.random() > 0.5 ? 'rgba(255,244,214,0.28)' : 'rgba(154,116,64,0.25)';
    sandCtx.fillStyle = tone;
    sandCtx.fillRect(x, y, 2, 2);
  }
  const sand = finalize(sandC, 12, 12);

  // Crimson-ochre Kurukshetra battlefield earth
  const [earthC, earthCtx] = makeCanvas(256);
  earthCtx.fillStyle = '#9c6742';
  earthCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    earthCtx.fillStyle =
      Math.random() > 0.45 ? 'rgba(198,132,74,0.25)' : 'rgba(72,40,26,0.28)';
    earthCtx.fillRect(x, y, 3, 2);
  }
  earthCtx.strokeStyle = 'rgba(65,36,20,0.22)';
  earthCtx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    earthCtx.beginPath();
    const y = i * 16;
    earthCtx.moveTo(0, y);
    earthCtx.bezierCurveTo(85, y + 6, 170, y - 6, 256, y);
    earthCtx.stroke();
  }
  const battleEarth = finalize(earthC, 16, 16);

  // Blessed Ram-Setu limestone block
  const [stoneC, stoneCtx] = makeCanvas(128);
  stoneCtx.fillStyle = '#cfc3aa';
  stoneCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    stoneCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,250,235,0.22)' : 'rgba(92,82,66,0.22)';
    stoneCtx.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
  }
  stoneCtx.strokeStyle = 'rgba(70,60,46,0.55)';
  stoneCtx.lineWidth = 5;
  stoneCtx.strokeRect(3, 3, 122, 122);
  stoneCtx.strokeStyle = 'rgba(244,200,104,0.4)';
  stoneCtx.lineWidth = 2;
  stoneCtx.beginPath();
  stoneCtx.moveTo(30, 64);
  stoneCtx.lineTo(98, 64);
  stoneCtx.moveTo(64, 30);
  stoneCtx.lineTo(64, 98);
  stoneCtx.stroke();
  const limestone = finalize(stoneC, 1, 1);

  // Sacred Cedar wood plank
  const [woodC, woodCtx] = makeCanvas(128);
  woodCtx.fillStyle = '#8b5530';
  woodCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) {
    woodCtx.fillStyle = y % 64 === 0 ? 'rgba(116,70,38,0.6)' : 'rgba(74,42,20,0.45)';
    woodCtx.fillRect(0, y, 128, 30);
    woodCtx.fillStyle = 'rgba(42,22,10,0.6)';
    woodCtx.fillRect(0, y + 30, 128, 2);
  }
  for (let i = 0; i < 60; i++) {
    woodCtx.fillStyle = 'rgba(210,148,88,0.16)';
    woodCtx.fillRect(Math.random() * 128, Math.random() * 128, 26, 2);
  }
  woodCtx.strokeStyle = 'rgba(48,24,10,0.55)';
  woodCtx.lineWidth = 4;
  woodCtx.strokeRect(2, 2, 124, 124);
  const cedar = finalize(woodC, 1, 1);

  // Carved Temple Gold Pillar
  const [goldC, goldCtx] = makeCanvas(128);
  const grad = goldCtx.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#f5d273');
  grad.addColorStop(0.5, '#d49a30');
  grad.addColorStop(1, '#f8de8c');
  goldCtx.fillStyle = grad;
  goldCtx.fillRect(0, 0, 128, 128);
  goldCtx.strokeStyle = 'rgba(112,68,14,0.6)';
  goldCtx.lineWidth = 6;
  goldCtx.strokeRect(4, 4, 120, 120);
  goldCtx.strokeStyle = 'rgba(255,248,210,0.75)';
  goldCtx.lineWidth = 3;
  goldCtx.strokeRect(18, 18, 92, 92);
  goldCtx.beginPath();
  goldCtx.arc(64, 64, 22, 0, Math.PI * 2);
  goldCtx.stroke();
  const gold = finalize(goldC, 1, 1);

  // Lanka obsidian stone
  const [obsC, obsCtx] = makeCanvas(128);
  obsCtx.fillStyle = '#25212b';
  obsCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 600; i++) {
    obsCtx.fillStyle = Math.random() > 0.7 ? 'rgba(220,120,60,0.18)' : 'rgba(60,55,72,0.35)';
    obsCtx.fillRect(Math.random() * 128, Math.random() * 128, 4, 2);
  }
  obsCtx.strokeStyle = 'rgba(218,162,74,0.28)';
  obsCtx.lineWidth = 2;
  obsCtx.strokeRect(4, 4, 120, 120);
  const obsidian = finalize(obsC, 2, 2);

  // Stylized turquoise ocean texture
  const [waterC, waterCtx] = makeCanvas(256);
  waterCtx.fillStyle = '#1c8fa3';
  waterCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    const y = Math.random() * 256;
    const x = Math.random() * 256;
    const w = 26 + Math.random() * 48;
    waterCtx.fillStyle =
      Math.random() > 0.35 ? 'rgba(130,238,242,0.2)' : 'rgba(12,72,96,0.24)';
    waterCtx.fillRect(x, y, w, 4);
  }
  const water = finalize(waterC, 14, 14);

  // Procedural divine spark and flame sprites (1024x1024 offscreen atlas, nearest-neighbor, no mipmaps)
  const [atlasC, atlasCtx] = makeCanvas(1024);
  atlasCtx.clearRect(0, 0, 1024, 1024);
  // Draw Divine Sparks / Celestial Auras
  for (let i = 0; i < 16; i++) {
    const cx = (i % 4) * 256 + 128;
    const cy = Math.floor(i / 4) * 256 + 128;
    const sparkGrad = atlasCtx.createRadialGradient(cx, cy, 2, cx, cy, 110);
    sparkGrad.addColorStop(0, 'rgba(255, 255, 220, 1)');
    sparkGrad.addColorStop(0.3, 'rgba(255, 215, 0, 0.85)');
    sparkGrad.addColorStop(0.7, 'rgba(255, 120, 20, 0.35)');
    sparkGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    atlasCtx.fillStyle = sparkGrad;
    atlasCtx.beginPath();
    atlasCtx.arc(cx, cy, 110, 0, Math.PI * 2);
    atlasCtx.fill();
  }
  const divineSpriteAtlas = finalize(atlasC, 1, 1, false);
divineSpriteAtlas.magFilter = THREE.NearestFilter;
divineSpriteAtlas.minFilter = THREE.NearestFilter;

  return {
    sand,
    battleEarth,
    limestone,
    cedar,
    gold,
    obsidian,
    water,
    divineSpriteAtlas,
    dispose: () => {
      sand.dispose();
      battleEarth.dispose();
      limestone.dispose();
      cedar.dispose();
      gold.dispose();
      obsidian.dispose();
      water.dispose();
      divineSpriteAtlas.dispose();
    },
  };
}
