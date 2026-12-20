import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ProceduralTextureSet } from './proceduralTextures';

export interface OrbitingOrnament {
  group: THREE.Group;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  baseY: number;
  bobPhase: number;
  bobAmp: number;
  spinSpeed: number;
}

export interface SnowSystem {
  mesh: THREE.InstancedMesh;
  count: number;
  positions: Float32Array;
  speeds: Float32Array;
  phases: Float32Array;
  scales: Float32Array;
}

export interface ConfettiBurst3D {
  mesh: THREE.InstancedMesh;
  count: number;
  active: boolean;
  positions: Float32Array;
  velocities: Float32Array;
  rotations: Float32Array;
  rotSpeeds: Float32Array;
  scales: Float32Array;
  trigger: (originY?: number) => void;
  update: (dt: number) => void;
}

export interface FairyLightBulb {
  sprite: THREE.Sprite;
  phase: number;
  baseScale: number;
}

export interface WinterStageRig {
  skyMaterial: THREE.ShaderMaterial;
  stageGroup: THREE.Group;
  haloRing1: THREE.Mesh;
  haloRing2: THREE.Mesh;
  ornaments: OrbitingOrnament[];
  fairyBulbs: FairyLightBulb[];
  starsPoints: THREE.Points;
  snow: SnowSystem;
  stardust: SnowSystem;
  confetti: ConfettiBurst3D;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function createStarShape(outerRadius: number, innerRadius: number, points: number): THREE.Shape {
  const shape = new THREE.Shape();
  const step = Math.PI / points;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = i * step - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

export function buildWinterStage(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): WinterStageRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const rand = seededRand(122026);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // 1. Deep Midnight Aurora Sky Dome with subtle atmospheric glow behind hero
  const skyMaterial = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uGlowBoost: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uGlowBoost;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);

          vec3 nadir = vec3(0.010, 0.018, 0.045);
          vec3 horizon = vec3(0.032, 0.058, 0.135);
          vec3 zenith = vec3(0.006, 0.012, 0.036);

          vec3 col = mix(nadir, horizon, smoothstep(0.18, 0.52, h));
          col = mix(col, zenith, smoothstep(0.52, 0.92, h));

          // Aurora Borealis emerald ribbon
          float w1 = sin(dir.x * 3.6 + uTime * 0.24 + cos(dir.z * 2.2 - uTime * 0.15)) * 0.13;
          float b1 = exp(-pow((dir.y - (0.31 + w1)) * 4.5, 2.0));
          col += vec3(0.06, 0.44, 0.39) * b1 * (0.32 + uGlowBoost * 0.25);

          // Aurora Borealis twilight rose-violet ribbon
          float w2 = cos(dir.x * 2.7 - uTime * 0.19 + sin(dir.z * 2.9 + uTime * 0.14)) * 0.14;
          float b2 = exp(-pow((dir.y - (0.16 + w2)) * 4.0, 2.0));
          col += vec3(0.46, 0.11, 0.28) * b2 * (0.26 + uGlowBoost * 0.34);

          // Subtle golden horizon warmth behind the central gift
          float center = exp(-pow(length(dir.xy - vec2(0.0, 0.05)) * 1.9, 2.0));
          col += vec3(0.58, 0.36, 0.14) * center * (0.14 + uGlowBoost * 0.42);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  scene.add(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(62, 32, 24)), skyMaterial));

  // 2. Twinkling Distant Starfield (THREE.Points)
  const starCount = 340;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const _tc = new THREE.Color();
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(rand() * 0.72 + 0.05); // upper sky hemisphere
    const r = 38 + rand() * 14;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi) - 1.5;
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tone = i % 5 === 0 ? 0xffdfa0 : i % 4 === 0 ? 0xb8d4ff : 0xffffff;
    _tc.setHex(tone);
    starColors[i * 3] = _tc.r;
    starColors[i * 3 + 1] = _tc.g;
    starColors[i * 3 + 2] = _tc.b;
  }
  const starsGeo = trackGeo(new THREE.BufferGeometry());
  starsGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starsGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starsMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.28,
      vertexColors: true,
      map: textures.warmGlowSprite,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const starsPoints = new THREE.Points(starsGeo, starsMat);
  scene.add(starsPoints);

  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  // Shared luxury metallic gold material
  const brushedGoldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4cf73,
      metalness: 0.94,
      roughnessMap: textures.goldBrushedRoughness,
      roughness: 0.22,
      bumpMap: textures.goldBrushedBump,
      bumpScale: 0.008,
      clearcoat: 0.5,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.45,
    }),
  );

  // 3. Italian Nero Marquina Marble Pedestal + Sparkling Snowdrift Base Ring
  const pedestalPoints = [
    new THREE.Vector2(0.0, -0.68),
    new THREE.Vector2(3.6, -0.68),
    new THREE.Vector2(3.32, -0.36),
    new THREE.Vector2(2.75, -0.26),
    new THREE.Vector2(2.68, -0.1),
    new THREE.Vector2(2.58, 0.0),
    new THREE.Vector2(0.0, 0.0),
  ];
  const pedestalGeo = trackGeo(new THREE.LatheGeometry(pedestalPoints, 64));
  const pedestalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x070d18,
      roughness: 0.44,
      metalness: 0.3,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.85,
    }),
  );
  const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
  pedestal.receiveShadow = true;
  stageGroup.add(pedestal);

  // Gold-veined polished marble top inlay disc
  const marbleDiscGeo = trackGeo(new THREE.CircleGeometry(2.55, 64));
  marbleDiscGeo.rotateX(-Math.PI / 2);
  const marbleDiscMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.marbleAlbedo,
      roughnessMap: textures.marbleRoughness,
      roughness: 0.28,
      metalness: 0.18,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.25,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const marbleDisc = new THREE.Mesh(marbleDiscGeo, marbleDiscMat);
  marbleDisc.position.y = 0.012;
  marbleDisc.receiveShadow = true;
  stageGroup.add(marbleDisc);

  // Brushed gold chamfered trim rings
  const rimRing1 = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(2.6, 0.036, 14, 72)).rotateX(Math.PI / 2),
    brushedGoldMat,
  );
  rimRing1.position.y = -0.01;
  stageGroup.add(rimRing1);

  const rimRing2 = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(3.32, 0.03, 12, 72)).rotateX(Math.PI / 2),
    brushedGoldMat,
  );
  rimRing2.position.y = -0.36;
  stageGroup.add(rimRing2);

  // Softly contoured winter snowdrift platform encircling the pedestal
  const snowMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.snowAlbedo,
      bumpMap: textures.snowBump,
      bumpScale: 0.045,
      roughness: 0.88,
      metalness: 0.02,
      sheen: 0.35,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color(0xcde2ff),
    }),
  );
  const snowProfile = [
    new THREE.Vector2(3.1, -0.72),
    new THREE.Vector2(3.8, -0.45),
    new THREE.Vector2(5.2, -0.52),
    new THREE.Vector2(6.8, -0.82),
    new THREE.Vector2(9.2, -1.65),
    new THREE.Vector2(14.0, -3.1),
  ];
  const snowMoundGeo = trackGeo(new THREE.LatheGeometry(snowProfile, 64));
  const snowMound = new THREE.Mesh(snowMoundGeo, snowMat);
  snowMound.receiveShadow = true;
  stageGroup.add(snowMound);

  // Soft radial contact shadow directly beneath the gift box
  const contactGeo = trackGeo(new THREE.CircleGeometry(2.05, 36));
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );
  const contactShadow = new THREE.Mesh(contactGeo, contactMat);
  contactShadow.position.y = 0.02;
  stageGroup.add(contactShadow);

  // 4. Grounded Luxury Mini-Gift Boxes nestled right beside the hero on the pedestal edge!
  const sideGifts = [
    { x: -1.95, z: -0.95, w: 0.62, h: 0.48, d: 0.56, ry: 0.45, color: 0x104d3e },
    { x: 1.92, z: -0.82, w: 0.52, h: 0.64, d: 0.52, ry: -0.35, color: 0x1a2e62 },
    { x: -1.62, z: 1.05, w: 0.46, h: 0.36, d: 0.46, ry: 0.62, color: 0x6b1232 },
  ];
  for (const sg of sideGifts) {
    const g = new THREE.Group();
    const gMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: sg.color,
        roughness: 0.72,
        metalness: 0.06,
        sheen: 0.32,
        sheenColor: new THREE.Color(0xbad4ff),
      }),
    );
    const body = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(sg.w, sg.h, sg.d, 3, 0.03)), gMat);
    body.position.y = sg.h / 2;
    body.castShadow = true;
    body.receiveShadow = true;

    const lid = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(sg.w + 0.06, 0.12, sg.d + 0.06, 3, 0.02)),
      gMat,
    );
    lid.position.y = sg.h - 0.02;
    lid.castShadow = true;

    const ribA = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.08, sg.h + 0.07, sg.d + 0.08, 2, 0.01)),
      brushedGoldMat,
    );
    ribA.position.y = sg.h / 2 + 0.01;

    const ribB = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(sg.w + 0.08, sg.h + 0.07, 0.08, 2, 0.01)),
      brushedGoldMat,
    );
    ribB.position.y = sg.h / 2 + 0.01;

    const bowKnot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.065, 12, 10)), brushedGoldMat);
    bowKnot.position.y = sg.h + 0.08;

    g.add(body, lid, ribA, ribB, bowKnot);
    g.position.set(sg.x, 0.014, sg.z);
    g.rotation.y = sg.ry;
    stageGroup.add(g);
  }

  // 5. Realistic Frosted Evergreen Pine Trees arranged in a scenic winter arc behind the pedestal
  const pineMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0d362c,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2b1c12,
      roughness: 0.94,
    }),
  );
  const bulbCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff1c4,
      emissive: 0xffb340,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    }),
  );

  const fairyBulbs: FairyLightBulb[] = [];
  const treeSpecs = [
    { x: -4.8, z: -2.4, y: -0.58, scale: 1.05 },
    { x: -3.4, z: -4.5, y: -0.68, scale: 1.32 },
    { x: -1.3, z: -5.4, y: -0.74, scale: 1.12 },
    { x: 1.5, z: -5.5, y: -0.74, scale: 1.24 },
    { x: 3.6, z: -4.4, y: -0.66, scale: 1.38 },
    { x: 5.0, z: -2.2, y: -0.58, scale: 1.02 },
    { x: -5.6, z: 0.4, y: -0.72, scale: 0.85 },
    { x: 5.7, z: 0.6, y: -0.72, scale: 0.82 },
  ];

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 0.9, 10));
  const tierGeos = [
    trackGeo(new THREE.ConeGeometry(1.18, 1.45, 9)),
    trackGeo(new THREE.ConeGeometry(0.92, 1.3, 9)),
    trackGeo(new THREE.ConeGeometry(0.68, 1.15, 9)),
    trackGeo(new THREE.ConeGeometry(0.42, 0.95, 9)),
  ];
  const snowCapGeos = [
    trackGeo(new THREE.ConeGeometry(1.2, 0.48, 9)),
    trackGeo(new THREE.ConeGeometry(0.94, 0.44, 9)),
    trackGeo(new THREE.ConeGeometry(0.7, 0.4, 9)),
    trackGeo(new THREE.ConeGeometry(0.44, 0.36, 9)),
  ];
  const miniBulbGeo = trackGeo(new THREE.SphereGeometry(0.055, 8, 8));

  for (let t = 0; t < treeSpecs.length; t++) {
    const spec = treeSpecs[t];
    const tree = new THREE.Group();

    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.position.y = 0.45;
    trunk.castShadow = true;
    tree.add(trunk);

    const tierHeights = [1.25, 2.05, 2.75, 3.35];
    for (let i = 0; i < 4; i++) {
      const cone = new THREE.Mesh(tierGeos[i], pineMat);
      cone.position.y = tierHeights[i];
      cone.rotation.y = i * 0.55 + t * 0.3;
      cone.castShadow = true;
      cone.receiveShadow = true;
      tree.add(cone);

      const cap = new THREE.Mesh(snowCapGeos[i], snowMat);
      cap.position.y = tierHeights[i] + (i === 3 ? 0.34 : 0.48 - i * 0.04);
      cap.rotation.y = cone.rotation.y;
      tree.add(cap);
    }

    // Warm twinkling fairy lights draped across each pine tree
    for (let b = 0; b < 5; b++) {
      const angle = (b / 5) * Math.PI * 2 + t * 1.1;
      const tierIdx = b % 3;
      const rad = 0.85 - tierIdx * 0.2;
      const by = tierHeights[tierIdx] - 0.18;
      const bx = Math.cos(angle) * rad;
      const bz = Math.sin(angle) * rad;

      const bulb = new THREE.Mesh(miniBulbGeo, bulbCoreMat);
      bulb.position.set(bx, by, bz);
      tree.add(bulb);

      const spMat = trackMat(
        new THREE.SpriteMaterial({
          map: textures.warmGlowSprite,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const sprite = new THREE.Sprite(spMat);
      sprite.position.set(bx, by, bz);
      sprite.scale.setScalar(0.55);
      tree.add(sprite);
      fairyBulbs.push({ sprite, phase: rand() * Math.PI * 2, baseScale: 0.55 });
    }

    tree.position.set(spec.x, spec.y, spec.z);
    tree.scale.setScalar(spec.scale);
    stageGroup.add(tree);
  }

  // 6. Delicate Warm Fairy-Light Garland Arc framing behind the hero box
  const garlandCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.5, 2.75, -2.5),
    new THREE.Vector3(-2.3, 3.65, -3.6),
    new THREE.Vector3(0, 3.15, -4.1),
    new THREE.Vector3(2.3, 3.7, -3.6),
    new THREE.Vector3(4.5, 2.8, -2.5),
  ]);
  const wireMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x3b3022 }));
  const garlandWire = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(garlandCurve, 40, 0.015, 6, false)),
    wireMat,
  );
  stageGroup.add(garlandWire);

  for (let i = 0; i <= 14; i++) {
    const pt = garlandCurve.getPoint(i / 14);
    const bulb = new THREE.Mesh(miniBulbGeo, bulbCoreMat);
    bulb.position.copy(pt).y -= 0.07;
    stageGroup.add(bulb);

    const spMat = trackMat(
      new THREE.SpriteMaterial({
        map: textures.warmGlowSprite,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const sprite = new THREE.Sprite(spMat);
    sprite.position.copy(bulb.position);
    sprite.scale.setScalar(0.82);
    stageGroup.add(sprite);
    fairyBulbs.push({ sprite, phase: i * 0.55, baseScale: 0.82 });
  }

  // 7. Delicate Tilted Golden Celestial Halo Rings orbiting the Hero Gift
  const haloMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4d37e,
      emissive: 0xc28e2b,
      emissiveIntensity: 0.4,
      metalness: 0.92,
      roughness: 0.18,
      transparent: true,
      opacity: 0.65,
    }),
  );
  const haloRing1 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.35, 0.016, 10, 96)), haloMat);
  haloRing1.position.y = 1.48;
  haloRing1.rotation.set(Math.PI * 0.42, 0.15, 0);
  stageGroup.add(haloRing1);

  const haloRing2 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(4.05, 0.011, 8, 96)), haloMat);
  haloRing2.position.y = 1.48;
  haloRing2.rotation.set(Math.PI * 0.56, -0.35, 0.25);
  stageGroup.add(haloRing2);

  // 8. Orbiting Lacquered Glass Baubles & Beveled Crystal Stars
  const ornaments: OrbitingOrnament[] = [];
  const baublePalette = [
    { hex: 0xaa1d45, emissive: 0x2e0612 },
    { hex: 0x165e4b, emissive: 0x062019 },
    { hex: 0x244f94, emissive: 0x0a1a36 },
    { hex: 0xe3b44c, emissive: 0x3b2705 },
  ];
  const baubleSphereGeo = trackGeo(new THREE.SphereGeometry(0.25, 24, 20));
  const capGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.092, 0.085, 14));
  const capRingGeo = trackGeo(new THREE.TorusGeometry(0.052, 0.011, 8, 16));
  const eqGeo = trackGeo(new THREE.TorusGeometry(0.252, 0.012, 8, 32)).rotateX(Math.PI / 2);

  for (let i = 0; i < 6; i++) {
    const p = baublePalette[i % baublePalette.length];
    const g = new THREE.Group();
    const sMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: p.hex,
        emissive: p.emissive,
        emissiveIntensity: 0.25,
        roughness: 0.12,
        metalness: 0.65,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.5,
      }),
    );
    g.add(new THREE.Mesh(baubleSphereGeo, sMat));
    g.add(new THREE.Mesh(eqGeo, brushedGoldMat));
    const cap = new THREE.Mesh(capGeo, brushedGoldMat);
    cap.position.y = 0.25;
    g.add(cap);
    const loop = new THREE.Mesh(capRingGeo, brushedGoldMat);
    loop.position.y = 0.32;
    g.add(loop);

    g.scale.setScalar(0.85 + rand() * 0.4);
    stageGroup.add(g);
    ornaments.push({
      group: g,
      orbitRadius: 3.45 + (i % 3) * 0.65,
      orbitAngle: (i / 6) * Math.PI * 2 + 0.3,
      orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.09 + rand() * 0.05),
      baseY: 0.9 + (i % 3) * 0.85,
      bobPhase: rand() * Math.PI * 2,
      bobAmp: 0.14 + rand() * 0.08,
      spinSpeed: 0.35 + rand() * 0.35,
    });
  }

  const starGeo = trackGeo(
    new THREE.ExtrudeGeometry(createStarShape(0.24, 0.095, 4), {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.022,
      bevelSegments: 2,
    }),
  );
  starGeo.center();
  const crystalStarMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfff3c8,
      emissive: 0xeda938,
      emissiveIntensity: 0.68,
      roughness: 0.14,
      metalness: 0.85,
      clearcoat: 1.0,
      transparent: !isSoftwareGl,
      opacity: 0.96,
    }),
  );

  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(starGeo, crystalStarMat));
    g.scale.setScalar(0.65 + rand() * 0.52);
    stageGroup.add(g);
    ornaments.push({
      group: g,
      orbitRadius: 3.1 + (i % 3) * 0.95,
      orbitAngle: (i / 6) * Math.PI * 2 + 0.6,
      orbitSpeed: (i % 2 === 0 ? -1 : 1) * (0.11 + rand() * 0.06),
      baseY: 1.9 + (i % 3) * 0.72,
      bobPhase: rand() * Math.PI * 2,
      bobAmp: 0.16 + rand() * 0.1,
      spinSpeed: 0.75 + rand() * 0.4,
    });
  }

  // 9. Instanced 3D Snowfall
  const snowCount = 260;
  const snowMesh = new THREE.InstancedMesh(
    trackGeo(new THREE.SphereGeometry(0.042, 6, 6)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf2f7ff,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      }),
    ),
    snowCount,
  );
  snowMesh.frustumCulled = false;

  const snowPos = new Float32Array(snowCount * 3);
  const snowSpeeds = new Float32Array(snowCount);
  const snowPhases = new Float32Array(snowCount);
  const snowScales = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (rand() - 0.5) * 24;
    snowPos[i * 3 + 1] = (rand() - 0.2) * 14;
    snowPos[i * 3 + 2] = (rand() - 0.5) * 20 - 1;
    snowSpeeds[i] = 0.4 + rand() * 0.85;
    snowPhases[i] = rand() * Math.PI * 2;
    snowScales[i] = 0.45 + rand() * 1.15;
    const t = 0.88 + rand() * 0.12;
    _tc.setRGB(t * 0.92, t * 0.96, t);
    snowMesh.setColorAt(i, _tc);
  }
  if (snowMesh.instanceColor) snowMesh.instanceColor.needsUpdate = true;
  scene.add(snowMesh);

  // 10. Instanced Rising Golden Stardust Embers
  const dustCount = 85;
  const dustMesh = new THREE.InstancedMesh(
    trackGeo(new THREE.OctahedronGeometry(0.046, 0)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffe296,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
    dustCount,
  );
  dustMesh.frustumCulled = false;

  const dustPos = new Float32Array(dustCount * 3);
  const dustSpeeds = new Float32Array(dustCount);
  const dustPhases = new Float32Array(dustCount);
  const dustScales = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    const r = 1.4 + rand() * 7.8;
    const theta = rand() * Math.PI * 2;
    dustPos[i * 3] = Math.cos(theta) * r;
    dustPos[i * 3 + 1] = -0.8 + rand() * 9.5;
    dustPos[i * 3 + 2] = Math.sin(theta) * r;
    dustSpeeds[i] = 0.28 + rand() * 0.52;
    dustPhases[i] = rand() * Math.PI * 2;
    dustScales[i] = 0.45 + rand() * 1.1;
    _tc.setHex(i % 3 === 0 ? 0xffa8c4 : i % 3 === 1 ? 0xffe28f : 0x99d8ff);
    dustMesh.setColorAt(i, _tc);
  }
  if (dustMesh.instanceColor) dustMesh.instanceColor.needsUpdate = true;
  scene.add(dustMesh);

  // 11. 3D Confetti Burst System erupting from inside the gift box
  const confettiCount = 130;
  const confettiMesh = new THREE.InstancedMesh(
    trackGeo(new THREE.PlaneGeometry(0.18, 0.1)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })),
    confettiCount,
  );
  confettiMesh.frustumCulled = false;

  const cPos = new Float32Array(confettiCount * 3);
  const cVel = new Float32Array(confettiCount * 3);
  const cRot = new Float32Array(confettiCount * 3);
  const cRotSpd = new Float32Array(confettiCount * 3);
  const cScales = new Float32Array(confettiCount);
  const cPalette = [0xf4c95d, 0xe84a76, 0xffffff, 0x3ec6a8, 0x8db8ff, 0xffd1e0];
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < confettiCount; i++) {
    confettiMesh.setMatrixAt(i, zeroMat);
    _tc.setHex(cPalette[i % cPalette.length]);
    confettiMesh.setColorAt(i, _tc);
  }
  confettiMesh.instanceMatrix.needsUpdate = true;
  if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
  scene.add(confettiMesh);

  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _s = new THREE.Vector3();

  const confetti: ConfettiBurst3D = {
    mesh: confettiMesh,
    count: confettiCount,
    active: false,
    positions: cPos,
    velocities: cVel,
    rotations: cRot,
    rotSpeeds: cRotSpd,
    scales: cScales,
    trigger: (originY = 1.5) => {
      confetti.active = true;
      for (let i = 0; i < confettiCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.1 + Math.random() * 5.2;
        cPos[i * 3] = (Math.random() - 0.5) * 0.8;
        cPos[i * 3 + 1] = originY + Math.random() * 0.25;
        cPos[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
        cVel[i * 3] = Math.cos(angle) * speed;
        cVel[i * 3 + 1] = 4.8 + Math.random() * 5.8;
        cVel[i * 3 + 2] = Math.sin(angle) * speed;
        cRot[i * 3] = Math.random() * Math.PI * 2;
        cRot[i * 3 + 1] = Math.random() * Math.PI * 2;
        cRot[i * 3 + 2] = Math.random() * Math.PI * 2;
        cRotSpd[i * 3] = (Math.random() - 0.5) * 10;
        cRotSpd[i * 3 + 1] = (Math.random() - 0.5) * 10;
        cRotSpd[i * 3 + 2] = (Math.random() - 0.5) * 10;
        cScales[i] = 0.75 + Math.random() * 0.85;
      }
    },
    update: (dt: number) => {
      if (!confetti.active) return;
      let anyAlive = false;
      const drag = Math.exp(-1.2 * dt);
      for (let i = 0; i < confettiCount; i++) {
        const idx = i * 3;
        cVel[idx] *= drag;
        cVel[idx + 2] *= drag;
        cVel[idx + 1] -= 5.8 * dt;
        if (cVel[idx + 1] < -2.2) cVel[idx + 1] = -2.2;
        cPos[idx] += cVel[idx] * dt;
        cPos[idx + 1] += cVel[idx + 1] * dt;
        cPos[idx + 2] += cVel[idx + 2] * dt;
        cRot[idx] += cRotSpd[idx] * dt;
        cRot[idx + 1] += cRotSpd[idx + 1] * dt;
        cRot[idx + 2] += cRotSpd[idx + 2] * dt;
        if (cPos[idx + 1] > -3.5) {
          anyAlive = true;
          _p.set(cPos[idx], cPos[idx + 1], cPos[idx + 2]);
          _e.set(cRot[idx], cRot[idx + 1], cRot[idx + 2]);
          _q.setFromEuler(_e);
          const sc = cScales[i];
          _s.set(sc, sc, sc);
          _m.compose(_p, _q, _s);
          confettiMesh.setMatrixAt(i, _m);
        } else {
          confettiMesh.setMatrixAt(i, zeroMat);
        }
      }
      confettiMesh.instanceMatrix.needsUpdate = true;
      if (!anyAlive) confetti.active = false;
    },
  };

  return {
    skyMaterial,
    stageGroup,
    haloRing1,
    haloRing2,
    ornaments,
    fairyBulbs,
    starsPoints,
    snow: {
      mesh: snowMesh,
      count: snowCount,
      positions: snowPos,
      speeds: snowSpeeds,
      phases: snowPhases,
      scales: snowScales,
    },
    stardust: {
      mesh: dustMesh,
      count: dustCount,
      positions: dustPos,
      speeds: dustSpeeds,
      phases: dustPhases,
      scales: dustScales,
    },
    confetti,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
