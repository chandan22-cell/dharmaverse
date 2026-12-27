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

function finalize(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
  generateMipmaps = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = generateMipmaps;
  tex.minFilter = generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = generateMipmaps ? 4 : 1;
  tex.needsUpdate = true;
  return tex;
}

function addNoise(
  ctx: CanvasRenderingContext2D,
  size: number,
  count: number,
  lightAlpha: number,
  darkAlpha: number,
  maxSize = 3,
): void {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 1 + Math.random() * maxSize;
    const h = 1 + Math.random() * maxSize;
    ctx.fillStyle =
      Math.random() > 0.5
        ? `rgba(255,245,225,${lightAlpha})`
        : `rgba(18,14,10,${darkAlpha})`;
    ctx.fillRect(x, y, w, h);
  }
}

export interface ProceduralTextures {
  sand: THREE.CanvasTexture;
  sandBump: THREE.CanvasTexture;
  battleEarth: THREE.CanvasTexture;
  battleEarthBump: THREE.CanvasTexture;
  limestone: THREE.CanvasTexture;
  limestoneBump: THREE.CanvasTexture;
  cedar: THREE.CanvasTexture;
  cedarBump: THREE.CanvasTexture;
  gold: THREE.CanvasTexture;
  goldBump: THREE.CanvasTexture;
  obsidian: THREE.CanvasTexture;
  obsidianBump: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  divineSpriteAtlas: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(): ProceduralTextures {
  // 1. Muted wind-rippled coastal sand + bump
  const [sandC, sandCtx] = makeCanvas(256);
  const [sandBC, sandBCtx] = makeCanvas(256);
  sandCtx.fillStyle = '#a98c63';
  sandCtx.fillRect(0, 0, 256, 256);
  sandBCtx.fillStyle = '#808080';
  sandBCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    const wave = Math.sin((y / 256) * Math.PI * 16);
    sandCtx.fillStyle = wave > 0 ? 'rgba(218,188,142,0.16)' : 'rgba(92,68,42,0.16)';
    sandCtx.fillRect(0, y, 256, 5);
    const v = Math.round(128 + wave * 34);
    sandBCtx.fillStyle = `rgb(${v},${v},${v})`;
    sandBCtx.fillRect(0, y, 256, 5);
  }
  addNoise(sandCtx, 256, 5200, 0.16, 0.18, 2);
  addNoise(sandBCtx, 256, 3600, 0.22, 0.22, 2);
  const sand = finalize(sandC, 12, 12, true);
  const sandBump = finalize(sandBC, 12, 12, false);

  // 2. War-torn Kurukshetra earth + wheel-rut bump
  const [earthC, earthCtx] = makeCanvas(256);
  const [earthBC, earthBCtx] = makeCanvas(256);
  earthCtx.fillStyle = '#5c3c28';
  earthCtx.fillRect(0, 0, 256, 256);
  earthBCtx.fillStyle = '#808080';
  earthBCtx.fillRect(0, 0, 256, 256);
  // Ash / scorched patches
  for (let i = 0; i < 24; i++) {
    const gx = Math.random() * 256;
    const gy = Math.random() * 256;
    const gr = 14 + Math.random() * 30;
    const g = earthCtx.createRadialGradient(gx, gy, 2, gx, gy, gr);
    g.addColorStop(0, 'rgba(28,18,14,0.34)');
    g.addColorStop(1, 'rgba(28,18,14,0)');
    earthCtx.fillStyle = g;
    earthCtx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
  }
  addNoise(earthCtx, 256, 5500, 0.12, 0.24, 3);
  addNoise(earthBCtx, 256, 4200, 0.28, 0.28, 3);
  for (let i = 0; i < 12; i++) {
    const y = i * 22 + 4;
    earthCtx.strokeStyle = 'rgba(28,16,10,0.28)';
    earthCtx.lineWidth = 3;
    earthBCtx.strokeStyle = 'rgba(30,30,30,0.6)';
    earthBCtx.lineWidth = 4;
    earthCtx.beginPath();
    earthBCtx.beginPath();
    earthCtx.moveTo(0, y);
    earthBCtx.moveTo(0, y);
    earthCtx.bezierCurveTo(85, y + 7, 170, y - 7, 256, y);
    earthBCtx.bezierCurveTo(85, y + 7, 170, y - 7, 256, y);
    earthCtx.stroke();
    earthBCtx.stroke();
  }
  const battleEarth = finalize(earthC, 16, 16, true);
  const battleEarthBump = finalize(earthBC, 16, 16, false);

  // 3. Weathered carved ashlar sandstone + deep mortar bump
  const [stoneC, stoneCtx] = makeCanvas(256);
  const [stoneBC, stoneBCtx] = makeCanvas(256);
  stoneCtx.fillStyle = '#8b7b63';
  stoneCtx.fillRect(0, 0, 256, 256);
  stoneBCtx.fillStyle = '#2a2a2a';
  stoneBCtx.fillRect(0, 0, 256, 256);

  const rows = 4;
  const cols = 2;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const bx = c * cw + offset + 3;
      const by = r * rh + 3;
      const bw = cw - 6;
      const bh = rh - 6;
      const tint = (Math.random() - 0.5) * 24;
      const rr = Math.round(148 + tint);
      const gg = Math.round(132 + tint * 0.9);
      const bb = Math.round(106 + tint * 0.75);
      stoneCtx.fillStyle = `rgb(${rr},${gg},${bb})`;
      stoneCtx.fillRect(bx, by, bw, bh);

      // Subtle top bevel highlight & bottom soot grime
      const bevel = stoneCtx.createLinearGradient(0, by, 0, by + bh);
      bevel.addColorStop(0, 'rgba(255,244,220,0.14)');
      bevel.addColorStop(0.5, 'rgba(0,0,0,0)');
      bevel.addColorStop(1, 'rgba(28,22,16,0.28)');
      stoneCtx.fillStyle = bevel;
      stoneCtx.fillRect(bx, by, bw, bh);

      // Bump block face
      stoneBCtx.fillStyle = '#d2d2d2';
      stoneBCtx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
      stoneBCtx.strokeStyle = '#9e9e9e';
      stoneBCtx.lineWidth = 2;
      stoneBCtx.strokeRect(bx + 4, by + 4, bw - 8, bh - 8);
    }
  }
  addNoise(stoneCtx, 256, 3800, 0.11, 0.18, 3);
  addNoise(stoneBCtx, 256, 2800, 0.18, 0.22, 2);
  const limestone = finalize(stoneC, 1, 1, true);
  const limestoneBump = finalize(stoneBC, 1, 1, false);

  // 4. Aged dark Himalayan cedar planks + grain bump
  const [woodC, woodCtx] = makeCanvas(256);
  const [woodBC, woodBCtx] = makeCanvas(256);
  woodCtx.fillStyle = '#472c1a';
  woodCtx.fillRect(0, 0, 256, 256);
  woodBCtx.fillStyle = '#303030';
  woodBCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    const shade = (y / 64) % 2 === 0 ? '#53331e' : '#402616';
    woodCtx.fillStyle = shade;
    woodCtx.fillRect(0, y + 2, 256, 60);
    woodBCtx.fillStyle = '#c8c8c8';
    woodBCtx.fillRect(0, y + 2, 256, 60);
    // Plank grain lines
    for (let g = 0; g < 22; g++) {
      const gy = y + 4 + Math.random() * 54;
      woodCtx.fillStyle = Math.random() > 0.5 ? 'rgba(130,86,48,0.18)' : 'rgba(20,10,4,0.28)';
      woodCtx.fillRect(0, gy, 256, 1 + Math.random() * 2);
      woodBCtx.fillStyle = Math.random() > 0.5 ? 'rgba(240,240,240,0.22)' : 'rgba(70,70,70,0.28)';
      woodBCtx.fillRect(0, gy, 256, 1.5);
    }
    // Forged iron nail heads
    woodCtx.fillStyle = '#221e1c';
    woodBCtx.fillStyle = '#ffffff';
    for (const nx of [14, 242]) {
      woodCtx.fillRect(nx - 2, y + 10, 4, 4);
      woodCtx.fillRect(nx - 2, y + 50, 4, 4);
      woodBCtx.fillRect(nx - 2, y + 10, 4, 4);
      woodBCtx.fillRect(nx - 2, y + 50, 4, 4);
    }
  }
  const cedar = finalize(woodC, 1, 1, true);
  const cedarBump = finalize(woodBC, 1, 1, false);

  // 5. Tarnished antique temple bronze/gold + embossed bump
  const [goldC, goldCtx] = makeCanvas(256);
  const [goldBC, goldBCtx] = makeCanvas(256);
  const grad = goldCtx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#c29342');
  grad.addColorStop(0.5, '#8f6324');
  grad.addColorStop(1, '#b68638');
  goldCtx.fillStyle = grad;
  goldCtx.fillRect(0, 0, 256, 256);
  goldBCtx.fillStyle = '#808080';
  goldBCtx.fillRect(0, 0, 256, 256);

  // Hammered bronze dimples
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 2 + Math.random() * 5;
    goldCtx.fillStyle = Math.random() > 0.5 ? 'rgba(248,218,148,0.12)' : 'rgba(54,32,8,0.18)';
    goldCtx.beginPath();
    goldCtx.arc(x, y, r, 0, Math.PI * 2);
    goldCtx.fill();
    goldBCtx.fillStyle = Math.random() > 0.5 ? 'rgba(175,175,175,0.22)' : 'rgba(80,80,80,0.22)';
    goldBCtx.beginPath();
    goldBCtx.arc(x, y, r, 0, Math.PI * 2);
    goldBCtx.fill();
  }
  // Recessed oxidized border + embossed lotus medallion
  goldCtx.strokeStyle = 'rgba(46,28,10,0.68)';
  goldCtx.lineWidth = 10;
  goldCtx.strokeRect(8, 8, 240, 240);
  goldCtx.strokeStyle = 'rgba(232,196,118,0.52)';
  goldCtx.lineWidth = 3;
  goldCtx.strokeRect(24, 24, 208, 208);

  goldBCtx.strokeStyle = '#d8d8d8';
  goldBCtx.lineWidth = 8;
  goldBCtx.strokeRect(18, 18, 220, 220);
  goldBCtx.strokeStyle = '#404040';
  goldBCtx.lineWidth = 5;
  goldBCtx.strokeRect(32, 32, 192, 192);
  goldCtx.strokeStyle = 'rgba(52,32,12,0.52)';
  goldCtx.lineWidth = 4;
  goldCtx.beginPath();
  goldCtx.arc(128, 128, 52, 0, Math.PI * 2);
  goldCtx.stroke();
  goldBCtx.strokeStyle = '#e6e6e6';
  goldBCtx.lineWidth = 6;
  goldBCtx.beginPath();
  goldBCtx.arc(128, 128, 52, 0, Math.PI * 2);
  goldBCtx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = 128 + Math.cos(a) * 52;
    const py = 128 + Math.sin(a) * 52;
    goldCtx.fillStyle = 'rgba(242,210,136,0.45)';
    goldCtx.beginPath();
    goldCtx.arc(px, py, 9, 0, Math.PI * 2);
    goldCtx.fill();
    goldBCtx.fillStyle = '#f0f0f0';
    goldBCtx.beginPath();
    goldBCtx.arc(px, py, 9, 0, Math.PI * 2);
    goldBCtx.fill();
  }
  const gold = finalize(goldC, 1, 1, true);
  const goldBump = finalize(goldBC, 1, 1, false);

  // 6. Cracked volcanic Lanka basalt + subtle ember fissures
  const [obsC, obsCtx] = makeCanvas(256);
  const [obsBC, obsBCtx] = makeCanvas(256);
  obsCtx.fillStyle = '#1b1820';
  obsCtx.fillRect(0, 0, 256, 256);
  obsBCtx.fillStyle = '#b4b4b4';
  obsBCtx.fillRect(0, 0, 256, 256);
  addNoise(obsCtx, 256, 3600, 0.08, 0.34, 3);
  addNoise(obsBCtx, 256, 3200, 0.22, 0.3, 3);
  for (let i = 0; i < 14; i++) {
    let cx = Math.random() * 256;
    let cy = Math.random() * 256;
    obsCtx.strokeStyle = i < 4 ? 'rgba(196,82,28,0.28)' : 'rgba(10,8,12,0.7)';
    obsCtx.lineWidth = i < 4 ? 1.5 : 2.2;
    obsBCtx.strokeStyle = '#181818';
    obsBCtx.lineWidth = 3;
    obsCtx.beginPath();
    obsBCtx.beginPath();
    obsCtx.moveTo(cx, cy);
    obsBCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 44;
      cy += (Math.random() - 0.5) * 44;
      obsCtx.lineTo(cx, cy);
      obsBCtx.lineTo(cx, cy);
    }
    obsCtx.stroke();
    obsBCtx.stroke();
  }
  const obsidian = finalize(obsC, 2, 2, true);
  const obsidianBump = finalize(obsBC, 2, 2, false);

  // 7. Deep cinematic ocean texture + wave bump
  const [waterC, waterCtx] = makeCanvas(256);
  const [waterBC, waterBCtx] = makeCanvas(256);
  waterCtx.fillStyle = '#114454';
  waterCtx.fillRect(0, 0, 256, 256);
  waterBCtx.fillStyle = '#7c7c7c';
  waterBCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 80; i++) {
    const y = Math.random() * 256;
    const x = Math.random() * 256;
    const w = 24 + Math.random() * 68;
    const bright = Math.random() > 0.45;
    waterCtx.fillStyle = bright ? 'rgba(84,162,184,0.16)' : 'rgba(6,28,38,0.26)';
    waterCtx.beginPath();
    waterCtx.ellipse(x, y, w * 0.5, 3 + Math.random() * 3, 0, 0, Math.PI * 2);
    waterCtx.fill();
    waterBCtx.fillStyle = bright ? 'rgba(205,205,205,0.25)' : 'rgba(60,60,60,0.25)';
    waterBCtx.beginPath();
    waterBCtx.ellipse(x, y, w * 0.5, 3.5, 0, 0, Math.PI * 2);
    waterBCtx.fill();
  }
  const water = finalize(waterC, 14, 14, true);
  const waterBump = finalize(waterBC, 14, 14, false);

  // Procedural divine spark and flame sprites (1024x1024 offscreen atlas, nearest-neighbor, no mipmaps)
  const [atlasC, atlasCtx] = makeCanvas(1024);
  atlasCtx.clearRect(0, 0, 1024, 1024);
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
  const divineSpriteAtlas = finalize(atlasC, 1, 1, true, false);
  divineSpriteAtlas.magFilter = THREE.NearestFilter;
  divineSpriteAtlas.minFilter = THREE.NearestFilter;

  return {
    sand,
    sandBump,
    battleEarth,
    battleEarthBump,
    limestone,
    limestoneBump,
    cedar,
    cedarBump,
    gold,
    goldBump,
    obsidian,
    obsidianBump,
    water,
    waterBump,
    divineSpriteAtlas,
    dispose: () => {
      sand.dispose();
      sandBump.dispose();
      battleEarth.dispose();
      battleEarthBump.dispose();
      limestone.dispose();
      limestoneBump.dispose();
      cedar.dispose();
      cedarBump.dispose();
      gold.dispose();
      goldBump.dispose();
      obsidian.dispose();
      obsidianBump.dispose();
      water.dispose();
      waterBump.dispose();
      divineSpriteAtlas.dispose();
    },
  };
}