import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { buildGiftBox } from '../three/giftBoxBuilder';
import { createProceduralTextures } from '../three/proceduralTextures';
import { buildWinterStage } from '../three/winterStageBuilder';

interface Scene3DProps {
  isOpened: boolean;
  isPlaying: boolean;
  burstKey: number;
  onGiftClick?: () => void;
}

// Pre-allocated scratch math objects (zero allocations per frame)
const _mat4 = new THREE.Matrix4();
const _vec3 = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pointerNdc = new THREE.Vector2();
const _lookTarget = new THREE.Vector3(0, 1.05, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export default function Scene3D({
  isOpened,
  isPlaying,
  burstKey,
  onGiftClick,
}: Scene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  // Store React state/callbacks in refs so the Three.js scene mounts once and never tears down
  const isOpenedRef = useRef(isOpened);
  const isPlayingRef = useRef(isPlaying);
  const burstKeyRef = useRef(burstKey);
  const lastHandledBurstRef = useRef(0);
  const onGiftClickRef = useRef(onGiftClick);

  isOpenedRef.current = isOpened;
  isPlayingRef.current = isPlaying;
  burstKeyRef.current = burstKey;
  onGiftClickRef.current = onGiftClick;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const isMobileViewport = (container.clientWidth || window.innerWidth) < 768;
    const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    const isLowPower = isMobileViewport || isCoarsePointer;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const dpr = isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, isLowPower ? 1.5 : 1.75);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.setPixelRatio(dpr);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = isLowPower ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x060c1a, 1);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060c1a);
    scene.fog = new THREE.FogExp2(0x070e1e, 0.03);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 110);
    camera.position.set(0, 3.1, 10.6);
    camera.lookAt(_lookTarget);

    // Studio reflection environment map via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // Balanced warm/cool studio 3-point lighting rig (<= 1 shadow caster)
    const hemiLight = new THREE.HemisphereLight(0x8cb4ff, 0x16102c, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe2b0, 1.95);
    keyLight.position.set(5.5, 9.5, 6.5);
    if (!isSoftwareGl) {
      const shadowSize = isLowPower ? 512 : 1024;
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = shadowSize;
      keyLight.shadow.mapSize.height = shadowSize;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 24;
      keyLight.shadow.camera.left = -5.0;
      keyLight.shadow.camera.right = 5.0;
      keyLight.shadow.camera.top = 5.0;
      keyLight.shadow.camera.bottom = -5.0;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
    }
    scene.add(keyLight);

    const roseRimLight = new THREE.DirectionalLight(0xff5488, 1.45);
    roseRimLight.position.set(-6.5, 4.5, -5.0);
    scene.add(roseRimLight);

    const coolRimLight = new THREE.DirectionalLight(0x55a0ff, 0.9);
    coolRimLight.position.set(5.2, 3.2, -6.0);
    scene.add(coolRimLight);

    // Studio softbox RectAreaLight on desktop GPUs only (mobile relies on fast RoomEnvironment + key/rim)
    if (!isSoftwareGl && !isLowPower) {
      RectAreaLightUniformsLib.init();
      const warmSoftbox = new THREE.RectAreaLight(0xffe0b2, 2.0, 6.5, 3.0);
      warmSoftbox.position.set(4.5, 5.2, 5.0);
      warmSoftbox.lookAt(0, 1.2, 0);
      scene.add(warmSoftbox);
    }

    // Fast ImageData-accelerated textures, hero gift box, and GPU-twinkling winter stage
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);
    const gift = buildGiftBox(textures);
    gift.root.position.y = 0;
    scene.add(gift.root);

    const stage = buildWinterStage(scene, textures, isSoftwareGl, isLowPower);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycaster strictly targeting layer 1 hit proxy
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);

    // Interactive pointer drag & parallax state
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragMoved = 0;
    let targetOrbitYaw = -0.35;
    let currentOrbitYaw = -0.35;
    let targetOrbitPitch = 0;
    let currentOrbitPitch = 0;
    let hoverParallaxX = 0;
    let hoverParallaxY = 0;
    let isHoveringGift = false;

    // Lid spring physics & animation state
    let lidAngle = 0;
    let lidVelocity = 0;
    let glowIntensity = 0;
    let starProgress = 0;
    let camTrauma = 0;
    let elapsed = 0;
    let prevTime = performance.now();
    let frameId = 0;
    let disposed = false;
    let contextLost = false;
    let lastPulseTime = 0;

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (event: PointerEvent) => {
      isDragging = true;
      dragStartX = event.clientX;
      dragStartY = event.clientY;
      dragMoved = 0;
      renderer.domElement.style.cursor = 'grabbing';
    };

    const handlePointerMove = (event: PointerEvent) => {
      updatePointerNdc(event.clientX, event.clientY);

      if (isDragging) {
        const dx = event.clientX - dragStartX;
        const dy = event.clientY - dragStartY;
        dragStartX = event.clientX;
        dragStartY = event.clientY;
        dragMoved += Math.abs(dx) + Math.abs(dy);
        targetOrbitYaw += dx * 0.008;
        targetOrbitPitch = THREE.MathUtils.clamp(targetOrbitPitch + dy * 0.004, -0.25, 0.35);
        return;
      }

      hoverParallaxX = _pointerNdc.x * 0.35;
      hoverParallaxY = _pointerNdc.y * 0.22;

      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObject(gift.hitProxy, false);
      isHoveringGift = hits.length > 0 && !isOpenedRef.current;
      renderer.domElement.style.cursor = isHoveringGift ? 'pointer' : 'grab';
    };

    let lastDragMoved = 0;

    const handlePointerUp = () => {
      if (!isDragging) return;
      isDragging = false;
      lastDragMoved = dragMoved;
      renderer.domElement.style.cursor = isHoveringGift ? 'pointer' : 'grab';
    };

    const handleClick = (event: MouseEvent) => {
      if (isOpenedRef.current || lastDragMoved >= 8) {
        lastDragMoved = 0;
        return;
      }
      updatePointerNdc(event.clientX, event.clientY);
      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObject(gift.hitProxy, false);
      if (hits.length > 0) {
        onGiftClickRef.current?.();
      }
    };

    const handlePointerLeave = () => {
      isDragging = false;
      hoverParallaxX = 0;
      hoverParallaxY = 0;
      isHoveringGift = false;
      renderer.domElement.style.cursor = 'default';
    };

    const handleResize = () => {
      if (disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      stage.fairyLightsMaterial.uniforms.uPixelRatio.value = renderer.getPixelRatio();
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
    };

    const handleContextRestored = () => {
      contextLost = false;
    };

    const domEl = renderer.domElement;
    domEl.style.cursor = 'grab';
    domEl.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    domEl.addEventListener('click', handleClick);
    domEl.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('resize', handleResize);
    domEl.addEventListener('webglcontextlost', handleContextLost);
    domEl.addEventListener('webglcontextrestored', handleContextRestored);

    // Software WebGL frame pacing using GPU fence sync + 80ms rest (never setTimeout alone)
    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const canFence = typeof gl.fenceSync === 'function' && typeof gl.getSyncParameter === 'function';
      if (!canFence) {
        frameId = window.setTimeout(cb, 85);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      if (contextLost) {
        frameId = window.setTimeout(tick, 200);
        return;
      }

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      const motionScale = prefersReducedMotion ? 0.25 : 1;
      elapsed += dt * motionScale;

      const opened = isOpenedRef.current;
      const playing = isPlayingRef.current;

      // Trigger 3D confetti burst + camera trauma whenever burstKey advances
      if (burstKeyRef.current !== lastHandledBurstRef.current) {
        lastHandledBurstRef.current = burstKeyRef.current;
        if (burstKeyRef.current > 0) {
          stage.confetti.trigger(1.55);
          camTrauma = 0.65;
          lastPulseTime = elapsed;
        }
      }

      // Gentle celebration mini-bursts while looping
      if (playing && !prefersReducedMotion && elapsed - lastPulseTime > 6.5) {
        lastPulseTime = elapsed;
        if (!stage.confetti.active) {
          stage.confetti.trigger(1.6);
        }
      }

      // Update sky aurora & ray shader clocks
      stage.skyMaterial.uniforms.uTime.value = elapsed;
      stage.skyMaterial.uniforms.uGlowBoost.value = THREE.MathUtils.damp(
        stage.skyMaterial.uniforms.uGlowBoost.value,
        opened ? 1.0 : 0.0,
        3.2,
        dt,
      );
      gift.rayMaterial.uniforms.uTime.value = elapsed;

      // Gentle idle auto-orbit when not dragging
      if (!isDragging && !prefersReducedMotion) {
        targetOrbitYaw += dt * (opened ? 0.22 : 0.16);
      }

      currentOrbitYaw = THREE.MathUtils.damp(currentOrbitYaw, targetOrbitYaw, 4.8, dt);
      currentOrbitPitch = THREE.MathUtils.damp(currentOrbitPitch, targetOrbitPitch, 4.8, dt);

      // Subtle camera framing shift:
      // - Closed: centered with full pine-tree & garland diorama framed cleanly between headline and button
      // - Opened: shifts look target downward so the glowing open gift & star crystal shine ABOVE the bottom card
      const isMobile = (container.clientWidth || window.innerWidth) < 640;
      const baseDist = opened ? (isMobile ? 12.6 : 11.4) : (isMobile ? 12.8 : 11.0);
      const baseY = opened ? (isMobile ? 4.8 : 4.15) : (isMobile ? 3.55 : 3.45);
      const targetLookY = opened ? (isMobile ? -1.95 : -1.5) : 0.92;

      const desiredCamX = Math.sin(hoverParallaxX * 0.5) * 1.15;
      const desiredCamY = baseY + hoverParallaxY * 0.75 + currentOrbitPitch * 2.2;
      const desiredCamZ = baseDist + Math.cos(hoverParallaxX * 0.4) * 0.2;

      camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamX, 3.6, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamY, 3.6, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamZ, 3.6, dt);

      _lookTarget.y = THREE.MathUtils.damp(_lookTarget.y, targetLookY, 3.6, dt);

      // Subtle camera impact shake on gift open
      let shakeX = 0;
      let shakeY = 0;
      if (camTrauma > 0.001) {
        const s = camTrauma * camTrauma * 0.16;
        shakeX = Math.sin(elapsed * 48) * s;
        shakeY = Math.cos(elapsed * 57) * s;
        camTrauma = Math.max(0, camTrauma - dt * 1.45);
      }
      camera.lookAt(_lookTarget.x + shakeX, _lookTarget.y + shakeY, _lookTarget.z);

      // Rotate entire stage smoothly around Y
      stage.stageGroup.rotation.y = currentOrbitYaw;
      gift.root.rotation.y = currentOrbitYaw;

      // Gift box anticipation wobble (when closed) or proud buoyant hover (when opened)
      const hoverScaleTarget = isHoveringGift ? 1.07 : 1.0;
      const currentScale = THREE.MathUtils.damp(gift.root.scale.x, hoverScaleTarget, 7.0, dt);
      gift.root.scale.setScalar(currentScale);

      if (!opened) {
        const wobblePulse = Math.pow(Math.max(0, Math.sin(elapsed * 1.85)), 4);
        gift.root.position.y = Math.sin(elapsed * 1.4) * 0.07 + wobblePulse * 0.08;
        gift.root.rotation.z = Math.sin(elapsed * 10.5) * wobblePulse * 0.055;
        gift.root.rotation.x = Math.cos(elapsed * 8.2) * wobblePulse * 0.035;
      } else {
        gift.root.position.y = Math.sin(elapsed * 1.65) * 0.1;
        gift.root.rotation.z = THREE.MathUtils.damp(gift.root.rotation.z, 0, 5.0, dt);
        gift.root.rotation.x = THREE.MathUtils.damp(gift.root.rotation.x, 0, 5.0, dt);
      }

      // Second-order spring physics for the hinged lid
      const targetLidAngle = opened ? -Math.PI * 0.64 : 0;
      const stiffness = opened ? 92 : 64;
      const damping = opened ? 9.5 : 10.0;
      const springForce = (targetLidAngle - lidAngle) * stiffness;
      lidVelocity += (springForce - lidVelocity * damping) * dt;
      lidAngle += lidVelocity * dt;
      gift.lidPivot.rotation.x = lidAngle;

      // Subtle breathing glint on the engraved royal wax seal medallion
      const medallionScale = 1 + Math.sin(elapsed * 2.2) * 0.03;
      gift.medallionGroup.scale.setScalar(medallionScale);

      // Rising star crystal & volumetric golden light shaft
      const glowTarget = opened ? 1.0 : 0.0;
      glowIntensity = THREE.MathUtils.damp(glowIntensity, glowTarget, 3.8, dt);
      gift.rayMaterial.uniforms.uIntensity.value =
        glowIntensity * (playing ? 0.56 + 0.1 * Math.sin(elapsed * 4.2) : 0.42);
      gift.innerCoreLight.intensity = 0.45 + glowIntensity * (playing ? 4.2 + Math.sin(elapsed * 5.0) * 0.9 : 3.2);
      gift.innerGlowMesh.visible = lidAngle < -0.04;

      starProgress = THREE.MathUtils.damp(starProgress, opened ? 1.0 : 0.0, 3.0, dt);
      gift.starCrystal.position.y = 1.0 + starProgress * 2.15 + Math.sin(elapsed * 2.4) * 0.1 * starProgress;
      gift.starCrystal.scale.setScalar(0.14 + starProgress * 1.15);
      gift.starCrystal.rotation.y += dt * (opened ? 1.65 : 0.2);

      // Animate warm halo sprite behind rising star crystal
      gift.starHalo.position.y = gift.starCrystal.position.y;
      const starHaloMat = gift.starHalo.material as THREE.SpriteMaterial;
      starHaloMat.opacity = starProgress * (playing ? 0.72 + Math.sin(elapsed * 4.5) * 0.14 : 0.55);
      const hs = 2.6 + starProgress * 1.6 + Math.sin(elapsed * 3.0) * 0.25 * starProgress;
      gift.starHalo.scale.set(hs, hs, 1);

      // Drive all 55+ fairy lights in a single GPU shader uniform update
      stage.fairyLightsMaterial.uniforms.uTime.value = elapsed;

      // Slow celestial drift on distant starfield
      stage.starsPoints.rotation.y = elapsed * 0.008;

      // Animate golden halo rings
      stage.haloRing1.rotation.z += dt * 0.18;
      stage.haloRing2.rotation.z -= dt * 0.12;
      const haloScale = 1 + (playing ? Math.sin(elapsed * 2.8) * 0.045 : 0);
      stage.haloRing1.scale.setScalar(haloScale);

      // Orbiting ornaments & floating crystal stars
      for (let i = 0; i < stage.ornaments.length; i++) {
        const o = stage.ornaments[i];
        o.orbitAngle += dt * o.orbitSpeed * (opened ? 1.55 : 1.0);
        const radius = o.orbitRadius * (opened ? 1.12 : 1.0);
        o.group.position.x = Math.cos(o.orbitAngle) * radius;
        o.group.position.z = Math.sin(o.orbitAngle) * radius;
        o.group.position.y = o.baseY + Math.sin(elapsed * 1.35 + o.bobPhase) * o.bobAmp;
        o.group.rotation.y += dt * o.spinSpeed;
      }

      // Update instanced snow crystals (zero Euler/Quaternion math!)
      const snow = stage.snow;
      for (let i = 0; i < snow.count; i++) {
        const idx = i * 3;
        snow.positions[idx + 1] -= snow.speeds[i] * dt * motionScale;
        if (snow.positions[idx + 1] < -4.2) {
          snow.positions[idx + 1] = 10.2;
        }
        const swayX = Math.sin(elapsed * 0.6 + snow.phases[i]) * 0.45;
        const s = snow.scales[i];
        _mat4.makeScale(s, s, s);
        _mat4.setPosition(snow.positions[idx] + swayX, snow.positions[idx + 1], snow.positions[idx + 2]);
        snow.mesh.setMatrixAt(i, _mat4);
      }
      snow.mesh.instanceMatrix.needsUpdate = true;

      // Update rising golden stardust
      const dust = stage.stardust;
      for (let i = 0; i < dust.count; i++) {
        const idx = i * 3;
        dust.positions[idx + 1] += dust.speeds[i] * dt * motionScale * (opened ? 1.5 : 1.0);
        if (dust.positions[idx + 1] > 8.8) {
          dust.positions[idx + 1] = -1.2;
        }
        const twinkle = 0.65 + 0.45 * Math.sin(elapsed * 3.0 + dust.phases[i]);
        const s = dust.scales[i] * twinkle;
        _vec3.set(
          dust.positions[idx] + Math.cos(elapsed * 0.45 + dust.phases[i]) * 0.25,
          dust.positions[idx + 1],
          dust.positions[idx + 2],
        );
        _scale.set(s, s, s);
        _euler.set(elapsed + dust.phases[i], elapsed * 0.8, 0);
        _quat.setFromEuler(_euler);
        _mat4.compose(_vec3, _quat, _scale);
        dust.mesh.setMatrixAt(i, _mat4);
      }
      dust.mesh.instanceMatrix.needsUpdate = true;

      // Update 3D confetti burst physics
      stage.confetti.update(dt);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      domEl.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      domEl.removeEventListener('click', handleClick);
      domEl.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('resize', handleResize);
      domEl.removeEventListener('webglcontextlost', handleContextLost);
      domEl.removeEventListener('webglcontextrestored', handleContextRestored);

      gift.dispose();
      stage.dispose();
      textures.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 bg-[radial-gradient(circle_at_50%_38%,#1b3564_0%,#0d1b36_48%,#060d1c_100%)]"
      />
    );
  }

  return (
    <div
      ref={mountRef}
      data-testid="scene-3d-canvas"
      className="fixed inset-0 z-0 overflow-hidden"
    />
  );
}
