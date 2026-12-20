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

export interface WinterStageRig {
  skyMaterial: THREE.ShaderMaterial;
  fairyLightsMaterial: THREE.ShaderMaterial;
  stageGroup: THREE.Group;
  haloRing1: THREE.Mesh;
  haloRing2: THREE.Mesh;
  ornaments: OrbitingOrnament[];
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
  isMobile: boolean,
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

  // 1. Rich Midnight Aurora Sky Dome (vibrant emerald + rose aurora ribbons)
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

          vec3 nadir = vec3(0.008, 0.016, 0.042);
          vec3 horizon = vec3(0.036, 0.068, 0.165);
          vec3 zenith = vec3(0.005, 0.011, 0.036);

          vec3 col = mix(nadir, horizon, smoothstep(0.18, 0.52, h));
          col = mix(col, zenith, smoothstep(0.52, 0.92, h));

          float w1 = sin(dir.x * 3.4 + uTime * 0.25 + cos(dir.z * 2.1 - uTime * 0.16)) * 0.13;
          float b1 = exp(-pow((dir.y - (0.31 + w1)) * 4.2, 2.0));
          col += vec3(0.06, 0.52, 0.44) * b1 * (0.36 + uGlowBoost * 0.28);

          float w2 = cos(dir.x * 2.6 - uTime * 0.2 + sin(dir.z * 2.8 + uTime * 0.14)) * 0.14;
          float b2 = exp(-pow((dir.y - (0.16 + w2)) * 3.9, 2.0));
          col += vec3(0.54, 0.13, 0.34) * b2 * (0.3 + uGlowBoost * 0.38);

          float center = exp(-pow(length(dir.xy - vec2(0.0, 0.05)) * 1.85, 2.0));
          col += vec3(0.66, 0.4, 0.16) * center * (0.16 + uGlowBoost * 0.44);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  scene.add(new THREE.Mesh(trackGeo(new THREE.SphereGeometry(58, 22, 16)), skyMaterial));

  // 2. Twinkling Distant Starfield (1 draw call)
  const starCount = isMobile ? 210 : 300;
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const _tc = new THREE.Color();
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(rand() * 0.72 + 0.05);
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
      size: 0.34,
      vertexColors: true,
      map: textures.warmGlowSprite,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const starsPoints = new THREE.Points(starsGeo, starsMat);
  scene.add(starsPoints);

  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  // Shared fast luxury metallic gold material
  const brushedGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf6d378,
      metalness: 0.94,
      roughnessMap: textures.goldBrushedRoughness,
      roughness: 0.2,
      bumpMap: textures.goldBrushedBump,
      bumpScale: 0.008,
      envMapIntensity: 1.5,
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
  const pedestalGeo = trackGeo(new THREE.LatheGeometry(pedestalPoints, 42));
  const pedestalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x070e1c,
      roughness: 0.34,
      metalness: 0.38,
      envMapIntensity: 1.0,
    }),
  );
  const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
  pedestal.receiveShadow = true;
  stageGroup.add(pedestal);

  // Gold-veined polished marble top inlay disc (MeshPhysicalMaterial kept for glossy clearcoat hero floor)
  const marbleDiscGeo = trackGeo(new THREE.CircleGeometry(2.55, 42));
  marbleDiscGeo.rotateX(-Math.PI / 2);
  const marbleDiscMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.marbleAlbedo,
      roughnessMap: textures.marbleRoughness,
      roughness: 0.26,
      metalness: 0.2,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.3,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const marbleDisc = new THREE.Mesh(marbleDiscGeo, marbleDiscMat);
  marbleDisc.position.y = 0.012;
  marbleDisc.receiveShadow = true;
  stageGroup.add(marbleDisc);

  const rimRing1 = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(2.6, 0.036, 10, 48)).rotateX(Math.PI / 2),
    brushedGoldMat,
  );
  rimRing1.position.y = -0.01;
  stageGroup.add(rimRing1);

  const rimRing2 = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(3.32, 0.03, 8, 48)).rotateX(Math.PI / 2),
    brushedGoldMat,
  );
  rimRing2.position.y = -0.36;
  stageGroup.add(rimRing2);

  // Softly contoured winter snowdrift platform (fast MeshStandardMaterial!)
  const snowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6effc,
      map: textures.snowAlbedo,
      bumpMap: textures.snowBump,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.02,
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
  const snowMoundGeo = trackGeo(new THREE.LatheGeometry(snowProfile, 40));
  const snowMound = new THREE.Mesh(snowMoundGeo, snowMat);
  snowMound.receiveShadow = true;
  stageGroup.add(snowMound);

  // Soft radial contact shadow directly beneath the gift box
  const contactGeo = trackGeo(new THREE.CircleGeometry(2.05, 28));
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

  // 4. Grounded Luxury Mini-Gift Boxes (fast MeshStandardMaterial)
  const sideGifts = [
    { x: -1.95, z: -0.95, w: 0.62, h: 0.48, d: 0.56, ry: 0.45, color: 0x115847 },
    { x: 1.92, z: -0.82, w: 0.52, h: 0.64, d: 0.52, ry: -0.35, color: 0x1f3673 },
    { x: -1.62, z: 1.05, w: 0.46, h: 0.36, d: 0.46, ry: 0.62, color: 0x7a1439 },
  ];
  const miniKnotGeo = trackGeo(new THREE.SphereGeometry(0.065, 10, 8));
  for (const sg of sideGifts) {
    const g = new THREE.Group();
    const gMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: sg.color,
        roughness: 0.56,
        metalness: 0.14,
      }),
    );
    const body = new THREE.Mesh(trackGeo(new RoundedBoxGeometry(sg.w, sg.h, sg.d, 2, 0.03)), gMat);
    body.position.y = sg.h / 2;
    body.receiveShadow = true;

    const lid = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(sg.w + 0.06, 0.12, sg.d + 0.06, 2, 0.02)),
      gMat,
    );
    lid.position.y = sg.h - 0.02;

    const ribA = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(0.08, sg.h + 0.07, sg.d + 0.08, 1, 0.01)),
      brushedGoldMat,
    );
    ribA.position.y = sg.h / 2 + 0.01;

    const ribB = new THREE.Mesh(
      trackGeo(new RoundedBoxGeometry(sg.w + 0.08, sg.h + 0.07, 0.08, 1, 0.01)),
      brushedGoldMat,
    );
    ribB.position.y = sg.h / 2 + 0.01;

    const bowKnot = new THREE.Mesh(miniKnotGeo, brushedGoldMat);
    bowKnot.position.y = sg.h + 0.08;

    g.add(body, lid, ribA, ribB, bowKnot);
    g.position.set(sg.x, 0.014, sg.z);
    g.rotation.y = sg.ry;
    stageGroup.add(g);
  }

  // 5. Realistic Frosted Evergreen Pine Trees + Collect Fairy-Light Positions into 1 Single Draw Call!
  const pineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0e3b30,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const barkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2b1c12,
      roughness: 0.94,
    }),
  );

  const fairyPositions: number[] = [];
  const fairyPhases: number[] = [];
  const fairySizes: number[] = [];
  const fairyColors: number[] = [];

  const treeSpecs = [
    { x: -4.9, z: -2.4, y: -0.58, scale: 1.05 },
    { x: -3.5, z: -4.5, y: -0.68, scale: 1.24 },
    { x: -1.85, z: -5.5, y: -0.74, scale: 0.96 },
    { x: 1.95, z: -5.6, y: -0.74, scale: 1.04 },
    { x: 3.7, z: -4.4, y: -0.66, scale: 1.26 },
    { x: 5.1, z: -2.2, y: -0.58, scale: 1.0 },
    { x: -5.7, z: 0.4, y: -0.72, scale: 0.85 },
    { x: 5.8, z: 0.6, y: -0.72, scale: 0.82 },
  ];

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.22, 0.9, 8));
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

  const paletteHex = [0xffd87a, 0xffefb8, 0xffa6bd, 0xffe296];
  for (let t = 0; t < treeSpecs.length; t++) {
    const spec = treeSpecs[t];
    const tree = new THREE.Group();

    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.position.y = 0.45;
    tree.add(trunk);

    const tierHeights = [1.25, 2.05, 2.75, 3.35];
    for (let i = 0; i < 4; i++) {
      const cone = new THREE.Mesh(tierGeos[i], pineMat);
      cone.position.y = tierHeights[i];
      cone.rotation.y = i * 0.55 + t * 0.3;
      tree.add(cone);

      const cap = new THREE.Mesh(snowCapGeos[i], snowMat);
      cap.position.y = tierHeights[i] + (i === 3 ? 0.34 : 0.48 - i * 0.04);
      cap.rotation.y = cone.rotation.y;
      tree.add(cap);
    }

    // Store world-space fairy-light coordinates for GPU-twinkling Points batch
    for (let b = 0; b < 5; b++) {
      const angle = (b / 5) * Math.PI * 2 + t * 1.1;
      const tierIdx = b % 3;
      const rad = 0.85 - tierIdx * 0.2;
      const bx = spec.x + Math.cos(angle) * rad * spec.scale;
      const by = spec.y + (tierHeights[tierIdx] - 0.18) * spec.scale;
      const bz = spec.z + Math.sin(angle) * rad * spec.scale;
      fairyPositions.push(bx, by, bz);
      fairyPhases.push(rand() * Math.PI * 2);
      fairySizes.push(0.55 + rand() * 0.35);
      _tc.setHex(paletteHex[(t + b) % paletteHex.length]);
      fairyColors.push(_tc.r, _tc.g, _tc.b);
    }

    tree.position.set(spec.x, spec.y, spec.z);
    tree.scale.setScalar(spec.scale);
    stageGroup.add(tree);
  }

  // 6. Delicate Warm Fairy-Light Garland Arc framing behind the hero box (clears upper headline)
  const garlandCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.5, 2.15, -2.5),
    new THREE.Vector3(-2.3, 2.85, -3.7),
    new THREE.Vector3(0, 2.38, -4.15),
    new THREE.Vector3(2.3, 2.88, -3.7),
    new THREE.Vector3(4.5, 2.18, -2.5),
  ]);
  const wireMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xd4b068,
      transparent: true,
      opacity: 0.42,
    }),
  );
  const garlandWire = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(garlandCurve, 26, 0.011, 5, false)),
    wireMat,
  );
  stageGroup.add(garlandWire);

  for (let i = 0; i <= 16; i++) {
    const pt = garlandCurve.getPoint(i / 16);
    fairyPositions.push(pt.x, pt.y - 0.06, pt.z);
    fairyPhases.push(i * 0.55);
    fairySizes.push(1.15);
    _tc.setHex(i % 2 === 0 ? 0xffe291 : 0xfff8e6);
    fairyColors.push(_tc.r, _tc.g, _tc.b);
  }

  // Single GPU-animated sparkling fairy-light system (warm glowing bokeh, 1 draw call!)
  const fairyGeo = trackGeo(new THREE.BufferGeometry());
  fairyGeo.setAttribute('position', new THREE.Float32BufferAttribute(fairyPositions, 3));
  fairyGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(fairyPhases, 1));
  fairyGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(fairySizes, 1));
  fairyGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(fairyColors, 3));

  const fairyLightsMaterial = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: isMobile ? 1.5 : Math.min(window.devicePixelRatio || 1, 1.75) },
        uMap: { value: textures.warmGlowSprite },
      },
      vertexShader: `
        attribute float aPhase;
        attribute float aSize;
        attribute vec3 aColor;
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vColor = aColor;
          vTwinkle = 0.72 + 0.34 * sin(uTime * 2.4 + aPhase);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * vTwinkle * uPixelRatio * (430.0 / max(1.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.02) discard;
          vec3 core = mix(vColor, vec3(1.0, 0.98, 0.92), smoothstep(0.55, 0.95, tex.a) * 0.55);
          gl_FragColor = vec4(core * (1.2 + 0.35 * vTwinkle), tex.a * (0.85 + 0.25 * vTwinkle));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const fairyPoints = new THREE.Points(fairyGeo, fairyLightsMaterial);
  stageGroup.add(fairyPoints);

  // 7. Delicate Tilted Golden Celestial Halo Rings orbiting the Hero Gift
  const haloMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4d37e,
      emissive: 0xc28e2b,
      emissiveIntensity: 0.45,
      metalness: 0.92,
      roughness: 0.18,
      transparent: true,
      opacity: 0.68,
    }),
  );
  const haloRing1 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.35, 0.016, 8, 64)), haloMat);
  haloRing1.position.y = 1.48;
  haloRing1.rotation.set(Math.PI * 0.42, 0.15, 0);
  stageGroup.add(haloRing1);

  const haloRing2 = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(4.05, 0.011, 6, 64)), haloMat);
  haloRing2.position.y = 1.48;
  haloRing2.rotation.set(Math.PI * 0.56, -0.35, 0.25);
  stageGroup.add(haloRing2);

  // 8. Orbiting Lacquered Glass Baubles & Beveled Crystal Stars (fast MeshStandardMaterial!)
  const ornaments: OrbitingOrnament[] = [];
  const baublePalette = [
    { hex: 0xba1f4b, emissive: 0x380716 },
    { hex: 0x1a6e58, emissive: 0x062019 },
    { hex: 0x2a5cb0, emissive: 0x0a1a36 },
    { hex: 0xebb94f, emissive: 0x3b2705 },
  ];
  const baubleSphereGeo = trackGeo(new THREE.SphereGeometry(0.25, 16, 14));
  const capGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.092, 0.085, 10));
  const capRingGeo = trackGeo(new THREE.TorusGeometry(0.052, 0.011, 6, 12));
  const eqGeo = trackGeo(new THREE.TorusGeometry(0.252, 0.012, 6, 20)).rotateX(Math.PI / 2);

  for (let i = 0; i < 6; i++) {
    const p = baublePalette[i % baublePalette.length];
    const g = new THREE.Group();
    const sMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: p.hex,
        emissive: p.emissive,
        emissiveIntensity: 0.3,
        roughness: 0.14,
        metalness: 0.78,
        envMapIntensity: 1.55,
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

    g.scale.setScalar(0.68 + rand() * 0.26);
    stageGroup.add(g);
    ornaments.push({
      group: g,
      orbitRadius: 4.15 + (i % 3) * 0.65,
      orbitAngle: (i / 6) * Math.PI * 2 - 0.15,
      orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.08 + rand() * 0.04),
      baseY: 1.05 + (i % 3) * 0.72,
      bobPhase: rand() * Math.PI * 2,
      bobAmp: 0.12 + rand() * 0.06,
      spinSpeed: 0.35 + rand() * 0.3,
    });
  }

  const starGeo = trackGeo(
    new THREE.ExtrudeGeometry(createStarShape(0.24, 0.095, 4), {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.02,
      bevelSegments: 1,
    }),
  );
  starGeo.center();
  const crystalStarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3c8,
      emissive: 0xeda938,
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.86,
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

  // 9. Instanced 3D Snowfall (lean count on mobile, soft rounded icosahedrons)
  const snowCount = isMobile ? 165 : 220;
  const snowMesh = new THREE.InstancedMesh(
    trackGeo(new THREE.IcosahedronGeometry(0.036, 0)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf4f8ff,
        transparent: true,
        opacity: 0.78,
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
    snowScales[i] = 0.45 + rand() * 1.1;
    const t = 0.88 + rand() * 0.12;
    _tc.setRGB(t * 0.92, t * 0.96, t);
    snowMesh.setColorAt(i, _tc);
  }
  if (snowMesh.instanceColor) snowMesh.instanceColor.needsUpdate = true;
  scene.add(snowMesh);

  // 10. Instanced Rising Golden Stardust Embers
  const dustCount = isMobile ? 48 : 68;
  const dustMesh = new THREE.InstancedMesh(
    trackGeo(new THREE.OctahedronGeometry(0.048, 0)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffe296,
        transparent: true,
        opacity: 0.88,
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
  const confettiCount = isMobile ? 88 : 120;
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
        const speed = 2.1 + Math.random() * 5.0;
        cPos[i * 3] = (Math.random() - 0.5) * 0.8;
        cPos[i * 3 + 1] = originY + Math.random() * 0.25;
        cPos[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
        cVel[i * 3] = Math.cos(angle) * speed;
        cVel[i * 3 + 1] = 4.8 + Math.random() * 5.6;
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
    fairyLightsMaterial,
    stageGroup,
    haloRing1,
    haloRing2,
    ornaments,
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
