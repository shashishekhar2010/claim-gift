import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ProceduralTextureSet } from './proceduralTextures';

export interface GiftBoxRig {
  root: THREE.Group;
  lidPivot: THREE.Group;
  bowGroup: THREE.Group;
  medallionGroup: THREE.Group;
  innerGlowMesh: THREE.Mesh;
  innerCoreLight: THREE.PointLight;
  lightRaysGroup: THREE.Group;
  rayMaterial: THREE.ShaderMaterial;
  hitProxy: THREE.Mesh;
  starCrystal: THREE.Mesh;
  starHalo: THREE.Sprite;
  dispose: () => void;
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

export function buildGiftBox(textures: ProceduralTextureSet): GiftBoxRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const root = new THREE.Group();
  root.name = 'HeroLuxuryGiftBox';

  // 1. Photorealistic PBR Material Library (distinct roughness/metalness contrast)
  const velvetMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.velvetAlbedo,
      bumpMap: textures.velvetBump,
      bumpScale: 0.012,
      roughnessMap: textures.velvetRoughness,
      roughness: 0.92,
      metalness: 0.04,
      sheen: 0.42,
      sheenRoughness: 0.56,
      sheenColor: new THREE.Color(0xc93b63),
    }),
  );

  const innerLiningMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x220714,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  const brushedGoldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4cf73,
      metalness: 0.95,
      roughnessMap: textures.goldBrushedRoughness,
      roughness: 0.22,
      bumpMap: textures.goldBrushedBump,
      bumpScale: 0.009,
      clearcoat: 0.55,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.5,
    }),
  );

  const silkRibbonMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xeabf58,
      metalness: 0.82,
      roughnessMap: textures.goldBrushedRoughness,
      roughness: 0.26,
      bumpMap: textures.goldBrushedBump,
      bumpScale: 0.006,
      clearcoat: 0.82,
      clearcoatRoughness: 0.16,
      sheen: 0.65,
      sheenRoughness: 0.25,
      sheenColor: new THREE.Color(0xfff1c4),
      envMapIntensity: 1.4,
    }),
  );

  const boxWidth = 2.12;
  const boxDepth = 2.12;
  const boxHeight = 1.58;

  // 2. Stepped Chamfered Gold Base Plinth (bottom-center pivot at y = 0)
  const plinthGeo = trackGeo(new RoundedBoxGeometry(boxWidth + 0.16, 0.15, boxDepth + 0.16, 4, 0.04));
  const plinth = new THREE.Mesh(plinthGeo, brushedGoldMat);
  plinth.position.y = 0.075;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  root.add(plinth);

  // 3. Smoothly Beveled Hollow Velvet Box Walls (catches soft curved specular highlights!)
  const wallThick = 0.16;
  const wallHeight = boxHeight - 0.1;
  const wallY = 0.13 + wallHeight / 2;

  const floorGeo = trackGeo(new RoundedBoxGeometry(boxWidth, 0.16, boxDepth, 3, 0.03));
  const floorMesh = new THREE.Mesh(floorGeo, velvetMat);
  floorMesh.position.y = 0.18;
  floorMesh.receiveShadow = true;
  root.add(floorMesh);

  const fbWallGeo = trackGeo(new RoundedBoxGeometry(boxWidth, wallHeight, wallThick, 4, 0.045));
  const frontWall = new THREE.Mesh(fbWallGeo, velvetMat);
  frontWall.position.set(0, wallY, boxDepth / 2 - wallThick / 2);
  frontWall.castShadow = true;
  frontWall.receiveShadow = true;
  root.add(frontWall);

  const backWall = new THREE.Mesh(fbWallGeo, velvetMat);
  backWall.position.set(0, wallY, -boxDepth / 2 + wallThick / 2);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  root.add(backWall);

  const sideWallGeo = trackGeo(
    new RoundedBoxGeometry(wallThick, wallHeight, boxDepth - wallThick * 0.85, 4, 0.045),
  );
  const leftWall = new THREE.Mesh(sideWallGeo, velvetMat);
  leftWall.position.set(-boxWidth / 2 + wallThick / 2, wallY, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  root.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, velvetMat);
  rightWall.position.set(boxWidth / 2 - wallThick / 2, wallY, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  root.add(rightWall);

  // Dark recessed interior velvet cushion floor
  const innerFloorGeo = trackGeo(new THREE.PlaneGeometry(boxWidth - wallThick * 1.9, boxDepth - wallThick * 1.9));
  innerFloorGeo.rotateX(-Math.PI / 2);
  const innerFloor = new THREE.Mesh(innerFloorGeo, innerLiningMat);
  innerFloor.position.y = 0.3;
  root.add(innerFloor);

  // Glowing radiant golden bed inside box cavity
  const innerGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffebb0,
      emissive: 0xffb940,
      emissiveIntensity: 2.2,
      roughness: 0.18,
      metalness: 0.1,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const innerGlowGeo = trackGeo(new THREE.CircleGeometry(0.8, 36));
  innerGlowGeo.rotateX(-Math.PI / 2);
  const innerGlowMesh = new THREE.Mesh(innerGlowGeo, innerGlowMat);
  innerGlowMesh.position.y = 0.94;
  root.add(innerGlowMesh);

  // Diamond-cut rising crystal star + soft warm halo sprite inside box
  const starGeo = trackGeo(
    new THREE.ExtrudeGeometry(createStarShape(0.48, 0.19, 8), {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.045,
      bevelSegments: 3,
    }),
  );
  starGeo.center();
  const starCrystalMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfff5cc,
      emissive: 0xf4ae34,
      emissiveIntensity: 0.95,
      metalness: 0.82,
      roughness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.6,
    }),
  );
  const starCrystal = new THREE.Mesh(starGeo, starCrystalMat);
  starCrystal.position.set(0, 1.0, 0);
  starCrystal.scale.setScalar(0.14);
  root.add(starCrystal);

  const starHaloMat = trackMat(
    new THREE.SpriteMaterial({
      map: textures.warmGlowSprite,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const starHalo = new THREE.Sprite(starHaloMat);
  starHalo.position.set(0, 1.0, 0);
  starHalo.scale.set(3.2, 3.2, 1);
  root.add(starHalo);

  // Sleek Beveled Top Brass Lip Frame
  const lipWidth = boxWidth + 0.06;
  const lipThickness = 0.055;
  const lipH = 0.065;
  const lipFBGeo = trackGeo(new RoundedBoxGeometry(lipWidth, lipH, lipThickness, 2, 0.015));
  const lipFront = new THREE.Mesh(lipFBGeo, brushedGoldMat);
  lipFront.position.set(0, boxHeight + 0.02, boxDepth / 2 - 0.02);
  root.add(lipFront);

  const lipBack = new THREE.Mesh(lipFBGeo, brushedGoldMat);
  lipBack.position.set(0, boxHeight + 0.02, -boxDepth / 2 + 0.02);
  root.add(lipBack);

  const lipLRGeo = trackGeo(new RoundedBoxGeometry(lipThickness, lipH, lipWidth, 2, 0.015));
  const lipLeft = new THREE.Mesh(lipLRGeo, brushedGoldMat);
  lipLeft.position.set(-boxWidth / 2 + 0.02, boxHeight + 0.02, 0);
  root.add(lipLeft);

  const lipRight = new THREE.Mesh(lipLRGeo, brushedGoldMat);
  lipRight.position.set(boxWidth / 2 - 0.02, boxHeight + 0.02, 0);
  root.add(lipRight);

  // 4. Sculpted Fluted Gold Corner Columns (adds rich jewelry-case realism)
  const colGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.06, boxHeight - 0.04, 16));
  const finialGeo = trackGeo(new THREE.SphereGeometry(0.072, 14, 12));
  const cx = boxWidth / 2 - 0.01;
  const cz = boxDepth / 2 - 0.01;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const col = new THREE.Mesh(colGeo, brushedGoldMat);
      col.position.set(sx * cx, boxHeight / 2 + 0.08, sz * cz);
      col.castShadow = true;
      root.add(col);

      const cap = new THREE.Mesh(finialGeo, brushedGoldMat);
      cap.position.set(sx * cx, 0.14, sz * cz);
      root.add(cap);
    }
  }

  // 5. Rounded Satin Gold Crossing Ribbons wrapping snugly around box body
  const ribW = 0.28;
  const ribFBGeo = trackGeo(new RoundedBoxGeometry(ribW, wallHeight - 0.04, boxDepth + 0.055, 3, 0.02));
  const ribFB = new THREE.Mesh(ribFBGeo, silkRibbonMat);
  ribFB.position.set(0, wallY, 0);
  ribFB.castShadow = true;
  root.add(ribFB);

  const ribLRGeo = trackGeo(new RoundedBoxGeometry(boxWidth + 0.055, wallHeight - 0.04, ribW, 3, 0.02));
  const ribLR = new THREE.Mesh(ribLRGeo, silkRibbonMat);
  ribLR.position.set(0, wallY, 0);
  ribLR.castShadow = true;
  root.add(ribLR);

  // Subtle horizontal ribbon band around middle with gold piping edge
  const bandGeo = trackGeo(new RoundedBoxGeometry(boxWidth + 0.04, 0.16, boxDepth + 0.04, 3, 0.02));
  const band = new THREE.Mesh(bandGeo, brushedGoldMat);
  band.position.set(0, boxHeight * 0.46, 0);
  root.add(band);

  // 6. Engraved Royal Gold Seal Medallion on Front Center Intersection
  const medallionGroup = new THREE.Group();
  medallionGroup.position.set(0, boxHeight * 0.46, boxDepth / 2 + 0.055);
  root.add(medallionGroup);

  const sealRimGeo = trackGeo(new THREE.TorusGeometry(0.18, 0.028, 12, 32));
  const sealRim = new THREE.Mesh(sealRimGeo, brushedGoldMat);
  medallionGroup.add(sealRim);

  const sealDiscGeo = trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.035, 32));
  sealDiscGeo.rotateX(Math.PI / 2);
  const sealDiscMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x8f163b,
      roughness: 0.24,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    }),
  );
  const sealDisc = new THREE.Mesh(sealDiscGeo, sealDiscMat);
  medallionGroup.add(sealDisc);

  const sealStarGeo = trackGeo(
    new THREE.ExtrudeGeometry(createStarShape(0.105, 0.045, 5), {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    }),
  );
  sealStarGeo.center();
  const sealStar = new THREE.Mesh(sealStarGeo, brushedGoldMat);
  sealStar.position.z = 0.024;
  medallionGroup.add(sealStar);

  // 7. Inner Warm Amber Core Light + Volumetric Additive Light Shafts
  const innerCoreLight = new THREE.PointLight(0xffcb6b, 0.45, 14, 1.4);
  innerCoreLight.position.set(0, 1.3, 0);
  root.add(innerCoreLight);

  const rayMaterial = trackMat(
    new THREE.ShaderMaterial({
      uniforms: {
        uIntensity: { value: 0.0 },
        uTime: { value: 0.0 },
        uColorA: { value: new THREE.Color(0xffe79e) },
        uColorB: { value: new THREE.Color(0xff6b97) },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPosition.xyz);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform float uIntensity;
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDir;
        void main() {
          float verticalFade = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.24, 1.0, vUv.y));
          float fresnel = pow(abs(dot(vNormal, vViewDir)), 1.75);
          float rays = 0.65 + 0.35 * sin(vUv.x * 43.98 + uTime * 1.9) * sin(vUv.y * 7.5 - uTime * 1.4);
          vec3 col = mix(uColorA, uColorB, vUv.y * 0.55);
          gl_FragColor = vec4(col, verticalFade * fresnel * rays * uIntensity);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );

  const lightRaysGroup = new THREE.Group();
  lightRaysGroup.position.set(0, 1.48, 0);
  const outerConeGeo = trackGeo(new THREE.CylinderGeometry(2.45, 0.68, 5.2, 32, 1, true));
  const outerCone = new THREE.Mesh(outerConeGeo, rayMaterial);
  outerCone.position.y = 2.4;
  lightRaysGroup.add(outerCone);

  const innerConeGeo = trackGeo(new THREE.CylinderGeometry(1.25, 0.44, 4.0, 24, 1, true));
  const innerCone = new THREE.Mesh(innerConeGeo, rayMaterial);
  innerCone.position.y = 1.9;
  lightRaysGroup.add(innerCone);
  root.add(lightRaysGroup);

  // 8. Smoothly Rounded Hinged Lid Group (rear edge hinge)
  const lidWidth = boxWidth + 0.24;
  const lidDepth = boxDepth + 0.24;
  const lidHeight = 0.44;
  const lidOffsetZ = lidDepth / 2;

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, boxHeight + 0.02, -lidDepth / 2);
  root.add(lidPivot);

  const lidGeo = trackGeo(new RoundedBoxGeometry(lidWidth, lidHeight, lidDepth, 5, 0.075));
  const lidMesh = new THREE.Mesh(lidGeo, velvetMat);
  lidMesh.position.set(0, lidHeight / 2, lidOffsetZ);
  lidMesh.castShadow = true;
  lidMesh.receiveShadow = true;
  lidPivot.add(lidMesh);

  // Lower brushed-gold bevel trim collar on lid
  const lidTrimGeo = trackGeo(new RoundedBoxGeometry(lidWidth + 0.04, 0.08, lidDepth + 0.04, 3, 0.02));
  const lidTrim = new THREE.Mesh(lidTrimGeo, brushedGoldMat);
  lidTrim.position.set(0, 0.055, lidOffsetZ);
  lidPivot.add(lidTrim);

  // Smooth crossing satin ribbons over lid
  const lidRibFBGeo = trackGeo(new RoundedBoxGeometry(ribW + 0.02, lidHeight + 0.035, lidDepth + 0.055, 3, 0.025));
  const lidRibFB = new THREE.Mesh(lidRibFBGeo, silkRibbonMat);
  lidRibFB.position.set(0, lidHeight / 2 + 0.008, lidOffsetZ);
  lidPivot.add(lidRibFB);

  const lidRibLRGeo = trackGeo(new RoundedBoxGeometry(lidWidth + 0.055, lidHeight + 0.035, ribW + 0.02, 3, 0.025));
  const lidRibLR = new THREE.Mesh(lidRibLRGeo, silkRibbonMat);
  lidRibLR.position.set(0, lidHeight / 2 + 0.008, lidOffsetZ);
  lidPivot.add(lidRibLR);

  // 9. Plush Multi-Layered Sculpted Silk Ribbon Bow
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, lidHeight + 0.02, lidOffsetZ);
  lidPivot.add(bowGroup);

  const knotGeo = trackGeo(new THREE.SphereGeometry(0.19, 24, 18));
  knotGeo.scale(1.18, 0.72, 1.18);
  const knot = new THREE.Mesh(knotGeo, brushedGoldMat);
  knot.position.y = 0.1;
  knot.castShadow = true;
  bowGroup.add(knot);

  const mainAngles = [Math.PI * 0.2, Math.PI * 0.8, Math.PI * 1.2, Math.PI * 1.8];
  for (let i = 0; i < mainAngles.length; i++) {
    const a = mainAngles[i];
    const pts = [
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(Math.cos(a) * 0.36, 0.44, Math.sin(a) * 0.36),
      new THREE.Vector3(Math.cos(a) * 0.78, 0.48, Math.sin(a) * 0.78),
      new THREE.Vector3(Math.cos(a) * 0.66, 0.12, Math.sin(a) * 0.66),
      new THREE.Vector3(0, 0.06, 0),
    ];
    const curve = new THREE.CatmullRomCurve3(pts, false);
    const loopGeo = trackGeo(new THREE.TubeGeometry(curve, 32, 0.095, 12, false));
    loopGeo.scale(1, 0.68, 1);
    const loop = new THREE.Mesh(loopGeo, i % 2 === 0 ? brushedGoldMat : silkRibbonMat);
    loop.castShadow = true;
    bowGroup.add(loop);
  }

  // Secondary upper crown loops for authentic full couture bow silhouette
  for (const dir of [-1, 1]) {
    const pts = [
      new THREE.Vector3(0, 0.1, 0),
      new THREE.Vector3(dir * 0.26, 0.56, dir * 0.08),
      new THREE.Vector3(dir * 0.52, 0.58, -dir * 0.06),
      new THREE.Vector3(dir * 0.38, 0.18, 0),
      new THREE.Vector3(0, 0.07, 0),
    ];
    const curve = new THREE.CatmullRomCurve3(pts, false);
    const geo = trackGeo(new THREE.TubeGeometry(curve, 26, 0.072, 10, false));
    geo.scale(1, 0.72, 1);
    const mesh = new THREE.Mesh(geo, brushedGoldMat);
    mesh.castShadow = true;
    bowGroup.add(mesh);
  }

  // Flowing curved front ribbon tails draped smoothly down the lid edge
  for (const side of [-1, 1]) {
    const pts = [
      new THREE.Vector3(side * 0.08, 0.06, 0.12),
      new THREE.Vector3(side * 0.34, 0.04, 0.52),
      new THREE.Vector3(side * 0.52, 0.01, 0.96),
      new THREE.Vector3(side * 0.66, -0.26, 1.24),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const tailGeo = trackGeo(new THREE.TubeGeometry(curve, 24, 0.07, 10, false));
    tailGeo.scale(1, 0.32, 1);
    const tail = new THREE.Mesh(tailGeo, silkRibbonMat);
    tail.castShadow = true;
    bowGroup.add(tail);
  }

  // 10. Dedicated Invisible Raycast Hit Proxy (Layer 1)
  const hitProxyGeo = trackGeo(new THREE.BoxGeometry(2.7, 2.85, 2.7));
  const hitProxyMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
  const hitProxy = new THREE.Mesh(hitProxyGeo, hitProxyMat);
  hitProxy.position.y = 1.3;
  hitProxy.layers.set(1);
  hitProxy.name = 'GiftHitProxy';
  root.add(hitProxy);

  return {
    root,
    lidPivot,
    bowGroup,
    medallionGroup,
    innerGlowMesh,
    innerCoreLight,
    lightRaysGroup,
    rayMaterial,
    hitProxy,
    starCrystal,
    starHalo,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
