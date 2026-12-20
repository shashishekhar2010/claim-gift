import * as THREE from 'three';

export interface ProceduralTextureSet {
  velvetAlbedo: THREE.CanvasTexture;
  velvetBump: THREE.CanvasTexture;
  velvetRoughness: THREE.CanvasTexture;
  goldBrushedBump: THREE.CanvasTexture;
  goldBrushedRoughness: THREE.CanvasTexture;
  marbleAlbedo: THREE.CanvasTexture;
  marbleRoughness: THREE.CanvasTexture;
  snowAlbedo: THREE.CanvasTexture;
  snowBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  warmGlowSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for procedural textures');
  }
  return [canvas, ctx];
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

/** Fast ImageData micro-grain overlay (orders of magnitude faster than thousands of fillRect calls) */
function addMicroGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rand: () => number,
  amplitude: number,
  alphaScale: number = 1,
): void {
  const img = ctx.getImageData(0, 0, width, height);
  const data = img.data;
  const len = data.length;
  for (let i = 0; i < len; i += 4) {
    const delta = ((rand() - 0.5) * 2 * amplitude) * alphaScale;
    data[i] = Math.min(255, Math.max(0, data[i] + delta));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + delta));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + delta));
  }
  ctx.putImageData(img, 0, 0);
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(4, Math.max(1, maxAnisotropy));
  const rand = seededRandom(20261225);

  // 1. Deep Royal Velvet Albedo (256x256 tiled cleanly with ImageData grain)
  const [velvetCanvas, vCtx] = createCanvas(256, 256);
  const vGrad = vCtx.createLinearGradient(0, 0, 256, 256);
  vGrad.addColorStop(0, '#961238');
  vGrad.addColorStop(0.48, '#620a25');
  vGrad.addColorStop(1, '#340413');
  vCtx.fillStyle = vGrad;
  vCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 42; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 14 + rand() * 34;
    const rg = vCtx.createRadialGradient(x, y, 0, x, y, r);
    const bright = rand() > 0.5;
    rg.addColorStop(0, bright ? 'rgba(205,46,90,0.095)' : 'rgba(18,2,8,0.12)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    vCtx.fillStyle = rg;
    vCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  addMicroGrain(vCtx, 256, 256, rand, 12);

  const velvetAlbedo = new THREE.CanvasTexture(velvetCanvas);
  velvetAlbedo.colorSpace = THREE.SRGBColorSpace;
  velvetAlbedo.wrapS = THREE.RepeatWrapping;
  velvetAlbedo.wrapT = THREE.RepeatWrapping;
  velvetAlbedo.anisotropy = aniso;

  // 2. Velvet micro-grain bump map (128x128 linear via ImageData)
  const [vbCanvas, vbCtx] = createCanvas(128, 128);
  vbCtx.fillStyle = '#808080';
  vbCtx.fillRect(0, 0, 128, 128);
  addMicroGrain(vbCtx, 128, 128, rand, 24);
  const velvetBump = new THREE.CanvasTexture(vbCanvas);
  velvetBump.wrapS = THREE.RepeatWrapping;
  velvetBump.wrapT = THREE.RepeatWrapping;
  velvetBump.anisotropy = aniso;

  // 3. Velvet subtle roughness variation map (128x128 linear)
  const [vrCanvas, vrCtx] = createCanvas(128, 128);
  vrCtx.fillStyle = '#d4d4d4';
  vrCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 28; i++) {
    const x = rand() * 128;
    const y = rand() * 128;
    const r = 10 + rand() * 24;
    const v = Math.floor(190 + rand() * 50);
    const rg = vrCtx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(${v},${v},${v},0.42)`);
    rg.addColorStop(1, 'rgba(212,212,212,0)');
    vrCtx.fillStyle = rg;
    vrCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const velvetRoughness = new THREE.CanvasTexture(vrCanvas);
  velvetRoughness.wrapS = THREE.RepeatWrapping;
  velvetRoughness.wrapT = THREE.RepeatWrapping;
  velvetRoughness.anisotropy = aniso;

  // 4. Brushed Satin Gold Bump & Roughness Maps (128x128 linear)
  const [gbCanvas, gbCtx] = createCanvas(128, 128);
  const [grCanvas, grCtx] = createCanvas(128, 128);
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, 128, 128);
  grCtx.fillStyle = '#404040';
  grCtx.fillRect(0, 0, 128, 128);

  for (let y = 0; y < 128; y++) {
    const v = Math.floor(114 + rand() * 30);
    gbCtx.fillStyle = `rgb(${v},${v},${v})`;
    gbCtx.fillRect(0, y, 128, 1);
    const rv = Math.floor(46 + rand() * 36);
    grCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    grCtx.fillRect(0, y, 128, 1);
  }
  const goldBrushedBump = new THREE.CanvasTexture(gbCanvas);
  goldBrushedBump.wrapS = THREE.RepeatWrapping;
  goldBrushedBump.wrapT = THREE.RepeatWrapping;
  goldBrushedBump.anisotropy = aniso;

  const goldBrushedRoughness = new THREE.CanvasTexture(grCanvas);
  goldBrushedRoughness.wrapS = THREE.RepeatWrapping;
  goldBrushedRoughness.wrapT = THREE.RepeatWrapping;
  goldBrushedRoughness.anisotropy = aniso;

  // 5. Italian Nero Marquina Dark Marble with Gold Veins (256x256)
  const [mCanvas, mCtx] = createCanvas(256, 256);
  const [mrCanvas, mrCtx] = createCanvas(256, 256);
  mCtx.fillStyle = '#08101c';
  mCtx.fillRect(0, 0, 256, 256);
  mrCtx.fillStyle = '#363636';
  mrCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 24; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 16 + rand() * 44;
    const mg = mCtx.createRadialGradient(x, y, 0, x, y, r);
    mg.addColorStop(0, rand() > 0.4 ? 'rgba(28,48,84,0.18)' : 'rgba(5,9,18,0.22)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    mCtx.fillStyle = mg;
    mCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let v = 0; v < 12; v++) {
    let x = rand() * 256;
    let y = rand() * 256;
    let angle = rand() * Math.PI * 2;
    const isGold = v % 3 !== 0;
    const width = isGold ? 0.7 + rand() * 1.1 : 0.6 + rand() * 1.2;

    mCtx.beginPath();
    mrCtx.beginPath();
    mCtx.moveTo(x, y);
    mrCtx.moveTo(x, y);
    for (let s = 0; s < 30; s++) {
      angle += (rand() - 0.5) * 0.58;
      x += Math.cos(angle) * 11;
      y += Math.sin(angle) * 11;
      mCtx.lineTo(x, y);
      mrCtx.lineTo(x, y);
    }
    mCtx.strokeStyle = isGold
      ? `rgba(238,202,110,${0.24 + rand() * 0.34})`
      : `rgba(182,208,248,${0.12 + rand() * 0.18})`;
    mCtx.lineWidth = width;
    mCtx.stroke();

    mrCtx.strokeStyle = 'rgba(130,130,130,0.45)';
    mrCtx.lineWidth = width * 2;
    mrCtx.stroke();
  }

  mCtx.strokeStyle = 'rgba(242,208,118,0.6)';
  mCtx.lineWidth = 2;
  mCtx.beginPath();
  mCtx.arc(128, 128, 116, 0, Math.PI * 2);
  mCtx.stroke();

  mCtx.strokeStyle = 'rgba(242,208,118,0.28)';
  mCtx.lineWidth = 1;
  mCtx.beginPath();
  mCtx.arc(128, 128, 106, 0, Math.PI * 2);
  mCtx.stroke();

  const marbleAlbedo = new THREE.CanvasTexture(mCanvas);
  marbleAlbedo.colorSpace = THREE.SRGBColorSpace;
  marbleAlbedo.anisotropy = aniso;

  const marbleRoughness = new THREE.CanvasTexture(mrCanvas);
  marbleRoughness.anisotropy = aniso;

  // 6. Sparkling Moonlit Snow Albedo & Micro-Bump (256x256 fast)
  const [snCanvas, snCtx] = createCanvas(256, 256);
  const [snbCanvas, snbCtx] = createCanvas(256, 256);
  snCtx.fillStyle = '#c8d9f2';
  snCtx.fillRect(0, 0, 256, 256);
  snbCtx.fillStyle = '#808080';
  snbCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 40; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 12 + rand() * 30;
    const sg = snCtx.createRadialGradient(x, y, 0, x, y, r);
    sg.addColorStop(0, rand() > 0.45 ? 'rgba(245,250,255,0.28)' : 'rgba(130,164,218,0.22)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    snCtx.fillStyle = sg;
    snCtx.fillRect(x - r, y - r, r * 2, r * 2);

    const bg = snbCtx.createRadialGradient(x, y, 0, x, y, r);
    const bright = rand() > 0.5 ? 172 : 92;
    bg.addColorStop(0, `rgba(${bright},${bright},${bright},0.34)`);
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    snbCtx.fillStyle = bg;
    snbCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  addMicroGrain(snCtx, 256, 256, rand, 14);

  const snowAlbedo = new THREE.CanvasTexture(snCanvas);
  snowAlbedo.colorSpace = THREE.SRGBColorSpace;
  snowAlbedo.wrapS = THREE.RepeatWrapping;
  snowAlbedo.wrapT = THREE.RepeatWrapping;
  snowAlbedo.repeat.set(3, 3);
  snowAlbedo.anisotropy = aniso;

  const snowBump = new THREE.CanvasTexture(snbCanvas);
  snowBump.wrapS = THREE.RepeatWrapping;
  snowBump.wrapT = THREE.RepeatWrapping;
  snowBump.repeat.set(3, 3);
  snowBump.anisotropy = aniso;

  // 7. Soft Radial Contact Shadow Plane (128x128)
  const [shadowCanvas, sCtx] = createCanvas(128, 128);
  const sGrad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  sGrad.addColorStop(0, 'rgba(2, 5, 12, 0.92)');
  sGrad.addColorStop(0.55, 'rgba(2, 5, 12, 0.42)');
  sGrad.addColorStop(1, 'rgba(2, 5, 12, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  // 8. Soft Warm Tungsten / Fairy Light Halo Sprite (64x64)
  const [glowCanvas, glCtx] = createCanvas(64, 64);
  const glGrad = glCtx.createRadialGradient(32, 32, 0, 32, 32, 31);
  glGrad.addColorStop(0, 'rgba(255, 250, 226, 1)');
  glGrad.addColorStop(0.24, 'rgba(255, 212, 126, 0.72)');
  glGrad.addColorStop(0.58, 'rgba(255, 152, 78, 0.18)');
  glGrad.addColorStop(1, 'rgba(255, 120, 40, 0)');
  glCtx.fillStyle = glGrad;
  glCtx.fillRect(0, 0, 64, 64);
  const warmGlowSprite = new THREE.CanvasTexture(glowCanvas);
  warmGlowSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    velvetAlbedo,
    velvetBump,
    velvetRoughness,
    goldBrushedBump,
    goldBrushedRoughness,
    marbleAlbedo,
    marbleRoughness,
    snowAlbedo,
    snowBump,
    contactShadow,
    warmGlowSprite,
    dispose: () => {
      velvetAlbedo.dispose();
      velvetBump.dispose();
      velvetRoughness.dispose();
      goldBrushedBump.dispose();
      goldBrushedRoughness.dispose();
      marbleAlbedo.dispose();
      marbleRoughness.dispose();
      snowAlbedo.dispose();
      snowBump.dispose();
      contactShadow.dispose();
      warmGlowSprite.dispose();
    },
  };
}
