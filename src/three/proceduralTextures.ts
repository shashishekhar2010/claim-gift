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

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, maxAnisotropy);
  const rand = seededRandom(20261225);

  // 1. Deep Royal Velvet Albedo (rich burgundy-crimson luxury fabric)
  const [velvetCanvas, vCtx] = createCanvas(512, 512);
  const vGrad = vCtx.createLinearGradient(0, 0, 512, 512);
  vGrad.addColorStop(0, '#8d1134');
  vGrad.addColorStop(0.45, '#5e0a23');
  vGrad.addColorStop(1, '#360413');
  vCtx.fillStyle = vGrad;
  vCtx.fillRect(0, 0, 512, 512);

  // Subtle organic velvet pile mottling (makes it look truly tactile, never plastic!)
  for (let i = 0; i < 480; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 8 + rand() * 26;
    const rg = vCtx.createRadialGradient(x, y, 0, x, y, r);
    const bright = rand() > 0.5;
    rg.addColorStop(0, bright ? 'rgba(180,38,76,0.065)' : 'rgba(20,2,10,0.08)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    vCtx.fillStyle = rg;
    vCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 16000; i++) {
    vCtx.fillStyle = rand() > 0.5 ? 'rgba(255,190,205,0.032)' : 'rgba(15,0,6,0.05)';
    vCtx.fillRect(rand() * 512, rand() * 512, 1.5, 1.5);
  }

  const velvetAlbedo = new THREE.CanvasTexture(velvetCanvas);
  velvetAlbedo.colorSpace = THREE.SRGBColorSpace;
  velvetAlbedo.wrapS = THREE.RepeatWrapping;
  velvetAlbedo.wrapT = THREE.RepeatWrapping;
  velvetAlbedo.anisotropy = aniso;

  // 2. Velvet micro-grain bump map (linear)
  const [vbCanvas, vbCtx] = createCanvas(256, 256);
  vbCtx.fillStyle = '#808080';
  vbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = Math.floor(110 + rand() * 38);
    vbCtx.fillStyle = `rgb(${v},${v},${v})`;
    vbCtx.fillRect(rand() * 256, rand() * 256, 1.5, 1.5);
  }
  const velvetBump = new THREE.CanvasTexture(vbCanvas);
  velvetBump.wrapS = THREE.RepeatWrapping;
  velvetBump.wrapT = THREE.RepeatWrapping;
  velvetBump.anisotropy = aniso;

  // 3. Velvet subtle roughness variation map (linear: 0.72–0.92 range)
  const [vrCanvas, vrCtx] = createCanvas(256, 256);
  vrCtx.fillStyle = '#d4d4d4';
  vrCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 6 + rand() * 22;
    const v = Math.floor(188 + rand() * 52);
    const rg = vrCtx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(${v},${v},${v},0.35)`);
    rg.addColorStop(1, 'rgba(212,212,212,0)');
    vrCtx.fillStyle = rg;
    vrCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const velvetRoughness = new THREE.CanvasTexture(vrCanvas);
  velvetRoughness.wrapS = THREE.RepeatWrapping;
  velvetRoughness.wrapT = THREE.RepeatWrapping;
  velvetRoughness.anisotropy = aniso;

  // 4. Brushed Satin Gold Bump & Roughness Maps (linear)
  const [gbCanvas, gbCtx] = createCanvas(256, 256);
  const [grCanvas, grCtx] = createCanvas(256, 256);
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, 256, 256);
  grCtx.fillStyle = '#404040';
  grCtx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    const v = Math.floor(114 + rand() * 28);
    gbCtx.fillStyle = `rgb(${v},${v},${v})`;
    gbCtx.fillRect(0, y, 256, 1);
    const rv = Math.floor(48 + rand() * 34);
    grCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    grCtx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 360; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const w = 30 + rand() * 110;
    gbCtx.fillStyle = rand() > 0.5 ? 'rgba(210,210,210,0.14)' : 'rgba(60,60,60,0.14)';
    gbCtx.fillRect(x, y, w, 1);
    grCtx.fillStyle = rand() > 0.5 ? 'rgba(110,110,110,0.18)' : 'rgba(30,30,30,0.18)';
    grCtx.fillRect(x, y, w, 1);
  }
  const goldBrushedBump = new THREE.CanvasTexture(gbCanvas);
  goldBrushedBump.wrapS = THREE.RepeatWrapping;
  goldBrushedBump.wrapT = THREE.RepeatWrapping;
  goldBrushedBump.anisotropy = aniso;

  const goldBrushedRoughness = new THREE.CanvasTexture(grCanvas);
  goldBrushedRoughness.wrapS = THREE.RepeatWrapping;
  goldBrushedRoughness.wrapT = THREE.RepeatWrapping;
  goldBrushedRoughness.anisotropy = aniso;

  // 5. Italian Nero Marquina Dark Marble with Delicate Gold Veins (Pedestal Top)
  const [mCanvas, mCtx] = createCanvas(512, 512);
  const [mrCanvas, mrCtx] = createCanvas(512, 512);
  mCtx.fillStyle = '#09101c';
  mCtx.fillRect(0, 0, 512, 512);
  mrCtx.fillStyle = '#383838'; // glossy polished stone base
  mrCtx.fillRect(0, 0, 512, 512);

  // Subtle mineral cloud depth
  for (let i = 0; i < 160; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 18 + rand() * 68;
    const mg = mCtx.createRadialGradient(x, y, 0, x, y, r);
    mg.addColorStop(0, rand() > 0.4 ? 'rgba(24,42,72,0.14)' : 'rgba(6,10,18,0.2)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    mCtx.fillStyle = mg;
    mCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Flowing champagne-gold & icy-white marble veins
  for (let v = 0; v < 14; v++) {
    let x = rand() * 512;
    let y = rand() * 512;
    let angle = rand() * Math.PI * 2;
    const isGold = v % 3 !== 0;
    const width = isGold ? 0.9 + rand() * 1.4 : 0.7 + rand() * 1.8;

    mCtx.beginPath();
    mrCtx.beginPath();
    mCtx.moveTo(x, y);
    mrCtx.moveTo(x, y);
    for (let s = 0; s < 48; s++) {
      angle += (rand() - 0.5) * 0.55;
      x += Math.cos(angle) * 14;
      y += Math.sin(angle) * 14;
      mCtx.lineTo(x, y);
      mrCtx.lineTo(x, y);
    }
    mCtx.strokeStyle = isGold
      ? `rgba(232,197,107,${0.18 + rand() * 0.28})`
      : `rgba(180,205,245,${0.1 + rand() * 0.16})`;
    mCtx.lineWidth = width;
    mCtx.stroke();

    mrCtx.strokeStyle = 'rgba(130,130,130,0.45)';
    mrCtx.lineWidth = width * 2.2;
    mrCtx.stroke();
  }

  // Fine radial gold inlay border ring
  mCtx.strokeStyle = 'rgba(238,204,116,0.52)';
  mCtx.lineWidth = 2.5;
  mCtx.beginPath();
  mCtx.arc(256, 256, 232, 0, Math.PI * 2);
  mCtx.stroke();

  mCtx.strokeStyle = 'rgba(238,204,116,0.25)';
  mCtx.lineWidth = 1.2;
  mCtx.beginPath();
  mCtx.arc(256, 256, 214, 0, Math.PI * 2);
  mCtx.stroke();

  const marbleAlbedo = new THREE.CanvasTexture(mCanvas);
  marbleAlbedo.colorSpace = THREE.SRGBColorSpace;
  marbleAlbedo.anisotropy = aniso;

  const marbleRoughness = new THREE.CanvasTexture(mrCanvas);
  marbleRoughness.anisotropy = aniso;

  // 6. Sparkling Moonlit Snow Albedo & Micro-Bump
  const [snCanvas, snCtx] = createCanvas(512, 512);
  const [snbCanvas, snbCtx] = createCanvas(512, 512);
  snCtx.fillStyle = '#c8d8ef';
  snCtx.fillRect(0, 0, 512, 512);
  snbCtx.fillStyle = '#808080';
  snbCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 360; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 10 + rand() * 38;
    const sg = snCtx.createRadialGradient(x, y, 0, x, y, r);
    sg.addColorStop(0, rand() > 0.45 ? 'rgba(240,248,255,0.22)' : 'rgba(130,162,212,0.18)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    snCtx.fillStyle = sg;
    snCtx.fillRect(x - r, y - r, r * 2, r * 2);

    const bg = snbCtx.createRadialGradient(x, y, 0, x, y, r);
    const bright = rand() > 0.5 ? 168 : 96;
    bg.addColorStop(0, `rgba(${bright},${bright},${bright},0.28)`);
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    snbCtx.fillStyle = bg;
    snbCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Tiny ice-crystal glints
  for (let i = 0; i < 2400; i++) {
    snCtx.fillStyle = 'rgba(255,255,255,0.75)';
    snCtx.fillRect(rand() * 512, rand() * 512, 1.5, 1.5);
  }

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

  // 7. Soft Radial Contact Shadow Plane
  const [shadowCanvas, sCtx] = createCanvas(256, 256);
  const sGrad = sCtx.createRadialGradient(128, 128, 16, 128, 128, 124);
  sGrad.addColorStop(0, 'rgba(2, 5, 12, 0.92)');
  sGrad.addColorStop(0.55, 'rgba(2, 5, 12, 0.42)');
  sGrad.addColorStop(1, 'rgba(2, 5, 12, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  // 8. Soft Warm Tungsten / Fairy Light Halo Sprite
  const [glowCanvas, glCtx] = createCanvas(128, 128);
  const glGrad = glCtx.createRadialGradient(64, 64, 0, 64, 64, 62);
  glGrad.addColorStop(0, 'rgba(255, 248, 220, 1)');
  glGrad.addColorStop(0.22, 'rgba(255, 210, 120, 0.68)');
  glGrad.addColorStop(0.55, 'rgba(255, 150, 75, 0.16)');
  glGrad.addColorStop(1, 'rgba(255, 120, 40, 0)');
  glCtx.fillStyle = glGrad;
  glCtx.fillRect(0, 0, 128, 128);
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
