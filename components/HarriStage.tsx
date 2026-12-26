'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { DISC_CATALOGUE, type DiscChapter, type ThemeMode } from '@/lib/discs';
import { archiveAudio } from '@/lib/audio';
import { assetUrl } from '@/lib/basePath';
import { createContactShadowTexture } from '@/lib/textures';
import { createMirrorFieldMaterial } from '@/lib/three/shaders';
import {
  buildDiscRig,
  buildMachineExplodedStack,
  rethemeDiscRig,
  type DiscRig,
} from '@/lib/three/discAssembly';
import { buildFractureIntro } from '@/lib/three/fractureIntro';

export type IntroPhase = 'falling' | 'fracturing' | 'reconstructing' | 'entering' | 'complete';

interface HarriStageProps {
  theme: ThemeMode;
  activeDiscId: string | null;
  focusedDiscId: string | null;
  hoveredDiscId: string | null;
  focusSpinNonce: number;
  introReplayToken: number;
  skipIntroSignal: number;
  hardwareExploded: number;
  soundMuted: boolean;
  onSelectDisc: (id: string | null) => void;
  onHoverDisc: (id: string | null) => void;
  onIntroPhaseChange: (phase: IntroPhase) => void;
  onWebglError?: () => void;
}

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _ptrNdc = new THREE.Vector2();
const _ptrPrev = new THREE.Vector2();
const _ptrWorld = new THREE.Vector3();
const _ptrVel = new THREE.Vector2();

function createIrregularShardGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    -0.14, -0.09, 0.014,
     0.18, -0.05, 0.014,
     0.02,  0.19, 0.014,

    -0.14, -0.09, -0.014,
     0.02,  0.19, -0.014,
     0.18, -0.05, -0.014,

    -0.14, -0.09, 0.014,
    -0.14, -0.09, -0.014,
     0.18, -0.05, 0.014,

     0.18, -0.05, 0.014,
    -0.14, -0.09, -0.014,
     0.18, -0.05, -0.014,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

export default function HarriStage({
  theme,
  activeDiscId,
  focusedDiscId,
  hoveredDiscId,
  focusSpinNonce,
  introReplayToken,
  skipIntroSignal,
  hardwareExploded,
  soundMuted,
  onSelectDisc,
  onHoverDisc,
  onIntroPhaseChange,
  onWebglError,
}: HarriStageProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const bgParallaxRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);

  const stateRef = useRef({
    theme,
    activeDiscId,
    focusedDiscId,
    hoveredDiscId,
    hardwareExploded,
    soundMuted,
    onSelectDisc,
    onHoverDisc,
    onIntroPhaseChange,
  });

  useEffect(() => {
    stateRef.current = {
      theme,
      activeDiscId,
      focusedDiscId,
      hoveredDiscId,
      hardwareExploded,
      soundMuted,
      onSelectDisc,
      onHoverDisc,
      onIntroPhaseChange,
    };
  }, [
    theme,
    activeDiscId,
    focusedDiscId,
    hoveredDiscId,
    hardwareExploded,
    soundMuted,
    onSelectDisc,
    onHoverDisc,
    onIntroPhaseChange,
  ]);

  const rethemeRef = useRef<((t: ThemeMode) => void) | null>(null);
  const resetIntroRef = useRef<(() => void) | null>(null);
  const skipIntroRef = useRef<(() => void) | null>(null);
  const triggerShowcaseSpinRef = useRef<((id: string) => void) | null>(null);

  useEffect(() => {
    rethemeRef.current?.(theme);
  }, [theme]);

  useEffect(() => {
    if (introReplayToken > 0) {
      resetIntroRef.current?.();
    }
  }, [introReplayToken]);

  useEffect(() => {
    if (skipIntroSignal > 0) {
      skipIntroRef.current?.();
    }
  }, [skipIntroSignal]);

  // Trigger a crisp 3D showcase spin whenever user navigates discs with arrow keys
  useEffect(() => {
    if (focusSpinNonce > 0 && focusedDiscId) {
      triggerShowcaseSpinRef.current?.(focusedDiscId);
    }
  }, [focusSpinNonce, focusedDiscId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let isMobile = container.clientWidth < 768;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true, // Transparent so NERV Headquarters backdrop shows behind shards & glass cases
        powerPreference: 'high-performance',
      });
    } catch {
      onWebglError?.();
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      isMobile ? 54 : 42,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      80
    );
    camera.position.set(0, 0.22, isMobile ? 11.4 : 9.2);

    // Three-point studio rig tuned to moody Asuka Red / Rei Blue (no white washout)
    const hemi = new THREE.HemisphereLight(0xffd8dc, 0x120306, 0.48);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4f5, 1.9);
    keyLight.position.set(6, 7, 9);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(
      stateRef.current.theme === 'asuka' ? 0xff1f33 : 0x38bdf8,
      2.35
    );
    rimLight.position.set(-7, 2.8, -4.5);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(
      stateRef.current.theme === 'asuka' ? 0xffbfc6 : 0xbce2ff,
      0.55
    );
    fillLight.position.set(-3, -5.5, 6.5);
    scene.add(fillLight);

    // Local cursor specular light across glass facets
    const cursorLight = new THREE.PointLight(
      stateRef.current.theme === 'asuka' ? 0xff2a3a : 0x7dd3fc,
      2.4,
      7.5,
      1.6
    );
    cursorLight.position.set(0, 0, 2.6);
    scene.add(cursorLight);

    // Instanced broken-mirror shard field
    const shardCount = isMobile ? 650 : 1850;
    const baseShardGeo = createIrregularShardGeometry();
    const instancedShardGeo = new THREE.InstancedBufferGeometry();
    instancedShardGeo.setAttribute('position', baseShardGeo.attributes.position);
    instancedShardGeo.setAttribute('normal', baseShardGeo.attributes.normal);

    const homeArr = new Float32Array(shardCount * 3);
    const burstArr = new Float32Array(shardCount * 3);
    const metaArr = new Float32Array(shardCount * 4);

    const rand = (seed: number) => {
      const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
      return x - Math.floor(x);
    };

    for (let i = 0; i < shardCount; i++) {
      const r1 = rand(i * 3.1 + 1);
      const r2 = rand(i * 3.1 + 2);
      const r3 = rand(i * 3.1 + 3);
      const r4 = rand(i * 3.1 + 4);
      const r5 = rand(i * 3.1 + 5);

      homeArr[i * 3 + 0] = (r1 - 0.5) * 23.0;
      homeArr[i * 3 + 1] = (r2 - 0.5) * 14.5;
      homeArr[i * 3 + 2] = -1.2 - Math.pow(r3, 1.2) * 7.8;

      const theta = r4 * Math.PI * 2;
      const phi = (r5 - 0.5) * Math.PI;
      const dist = 0.6 + r3 * 2.2;
      burstArr[i * 3 + 0] = Math.cos(theta) * Math.cos(phi) * dist * 1.45;
      burstArr[i * 3 + 1] = Math.sin(phi) * dist;
      burstArr[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * dist;

      metaArr[i * 4 + 0] = 0.72 + Math.pow(r4, 1.4) * 1.45;
      metaArr[i * 4 + 1] = r1 * Math.PI * 2;
      metaArr[i * 4 + 2] = 0.35 + r5 * 0.9;
      metaArr[i * 4 + 3] = r2;
    }

    instancedShardGeo.setAttribute('aHome', new THREE.InstancedBufferAttribute(homeArr, 3));
    instancedShardGeo.setAttribute('aBurstDir', new THREE.InstancedBufferAttribute(burstArr, 3));
    instancedShardGeo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(metaArr, 4));
    instancedShardGeo.instanceCount = shardCount;

    const mirrorMat = createMirrorFieldMaterial();
    const syncMirrorTheme = (t: ThemeMode) => {
      if (t === 'asuka') {
        hemi.color.setHex(0xffd8dc);
        hemi.groundColor.setHex(0x120306);
        mirrorMat.uniforms.uAccent.value.set('#e11d2e');
        mirrorMat.uniforms.uSecondary.value.set('#f7f4f4');
        mirrorMat.uniforms.uDeep.value.set('#140406');
      } else {
        hemi.color.setHex(0xd4ecff);
        hemi.groundColor.setHex(0x040d1c);
        mirrorMat.uniforms.uAccent.value.set('#38bdf8');
        mirrorMat.uniforms.uSecondary.value.set('#f0f8ff');
        mirrorMat.uniforms.uDeep.value.set('#051020');
      }
    };
    syncMirrorTheme(stateRef.current.theme);

    const shardMesh = new THREE.Mesh(instancedShardGeo, mirrorMat);
    shardMesh.frustumCulled = false;
    shardMesh.renderOrder = 0;
    scene.add(shardMesh);

    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 5),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.38, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, -3.2, -0.5);
    scene.add(shadowPlane);

    const introRig = buildFractureIntro(stateRef.current.theme, isSoftwareGl);
    scene.add(introRig.group);

    const archiveGroup = new THREE.Group();
    scene.add(archiveGroup);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const rigs: DiscRig[] = DISC_CATALOGUE.map((disc: DiscChapter) => {
      const rig = buildDiscRig(disc, stateRef.current.theme, isSoftwareGl, maxAniso);
      rig.root.position.set(disc.stagePos[0], disc.stagePos[1], disc.stagePos[2]);
      rig.root.rotation.set(disc.stageRot[0], disc.stageRot[1], disc.stageRot[2]);
      rig.root.scale.setScalar(disc.stageScale);
      rig.entranceProgress = 1;
      archiveGroup.add(rig.root);
      return rig;
    });

    // Extra showcase spin angle offset per disc triggered on arrow-key selection
    const showcaseSpinAngles: Record<string, number> = {};
    DISC_CATALOGUE.forEach((d) => {
      showcaseSpinAngles[d.id] = 0;
    });

    triggerShowcaseSpinRef.current = (id: string) => {
      // Subtract a full revolution smoothly instead of snapping an in-progress rotation
      showcaseSpinAngles[id] = Math.max(-Math.PI * 4, showcaseSpinAngles[id] - Math.PI * 2);
      const rig = rigs.find((r) => r.disc.id === id);
      if (rig) {
        rig.discSpinVel = Math.min(8, rig.discSpinVel + 2.8);
      }
    };

    const machineStack = buildMachineExplodedStack(stateRef.current.theme);
    machineStack.group.visible = false;
    scene.add(machineStack.group);

    // Splash screen disabled: launch straight into the live interactive archive
    let introElapsed = 99;
    let lastReportedPhase: IntroPhase = 'complete';
    let archiveRevealTime = 10;
    let currentExploded = 0;

    introRig.group.visible = false;
    introRig.floorPlane.visible = false;
    mirrorMat.uniforms.uAssemble.value = 1.0;
    stateRef.current.onIntroPhaseChange('complete');

    resetIntroRef.current = () => {
      introElapsed = 0;
      archiveRevealTime = 0;
      lastReportedPhase = 'falling';
      introRig.reset();
      rigs.forEach((rig) => {
        rig.entranceProgress = 0;
      });
      stateRef.current.onSelectDisc(null);
      stateRef.current.onIntroPhaseChange('falling');
    };

    skipIntroRef.current = () => {
      introElapsed = 99;
      archiveRevealTime = Math.max(archiveRevealTime, 1.8);
      introRig.group.visible = false;
      introRig.floorPlane.visible = false;
      mirrorMat.uniforms.uAssemble.value = 1.0;
      lastReportedPhase = 'complete';
      try {
        sessionStorage.setItem('harri_intro_seen', '1');
      } catch {
        // ignore
      }
      stateRef.current.onIntroPhaseChange('complete');
    };

    rethemeRef.current = (nextTheme: ThemeMode) => {
      rimLight.color.setHex(nextTheme === 'asuka' ? 0xff1f33 : 0x38bdf8);
      fillLight.color.setHex(nextTheme === 'asuka' ? 0xffd6d9 : 0xd6eeff);
      cursorLight.color.setHex(nextTheme === 'asuka' ? 0xff2a3a : 0x7dd3fc);
      syncMirrorTheme(nextTheme);
      introRig.retheme(nextTheme);
      machineStack.retheme(nextTheme);
      rigs.forEach((rig) => rethemeDiscRig(rig, nextTheme, maxAniso));
    };

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const hitTargets = rigs.map((r) => r.hitBox);

    let pointerInside = false;
    let isDraggingDisc = false;
    let dragStartX = 0;
    let dragMoved = false;
    let lastRaycastTime = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _ptrNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _ptrNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointerInside = true;

      if (isDraggingDisc && (stateRef.current.activeDiscId || stateRef.current.focusedDiscId)) {
        const dx = e.clientX - dragStartX;
        if (Math.abs(dx) > 4) dragMoved = true;
        dragStartX = e.clientX;
        const targetId = stateRef.current.activeDiscId || stateRef.current.focusedDiscId;
        const activeRig = rigs.find((r) => r.disc.id === targetId);
        if (activeRig) {
          activeRig.discSpinVel = THREE.MathUtils.clamp(activeRig.discSpinVel + dx * 0.04, -14, 14);
        }
        return;
      }

      const now = performance.now();
      if (now - lastRaycastTime < 38 || lastReportedPhase !== 'complete') return;
      lastRaycastTime = now;

      if (stateRef.current.activeDiscId) return;
      raycaster.setFromCamera(_ptrNdc, camera);
      const hits = raycaster.intersectObjects(hitTargets, false);
      const hitId = hits.length > 0 ? (hits[0].object.userData.discId as string) : null;
      if (hitId !== stateRef.current.hoveredDiscId) {
        stateRef.current.onHoverDisc(hitId);
        renderer.domElement.style.cursor = hitId ? 'pointer' : 'default';
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (lastReportedPhase !== 'complete') return;
      dragMoved = false;
      dragStartX = e.clientX;
      if (stateRef.current.activeDiscId || stateRef.current.focusedDiscId) {
        isDraggingDisc = true;
      }
    };

    const handlePointerUp = () => {
      const wasDragging = isDraggingDisc;
      isDraggingDisc = false;
      if (lastReportedPhase !== 'complete') return;
      if (wasDragging && dragMoved) return;

      if (!stateRef.current.activeDiscId) {
        raycaster.setFromCamera(_ptrNdc, camera);
        const hits = raycaster.intersectObjects(hitTargets, false);
        if (hits.length > 0) {
          const hitId = hits[0].object.userData.discId as string;
          archiveAudio.playGlassChime(
            stateRef.current.theme === 'asuka' ? 620 : 760,
            stateRef.current.soundMuted
          );
          stateRef.current.onSelectDisc(hitId);
        }
      }
    };

    const handlePointerLeave = () => {
      pointerInside = false;
      isDraggingDisc = false;
      stateRef.current.onHoverDisc(null);
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointermove', handlePointerMove, { passive: true });
    dom.addEventListener('pointerdown', handlePointerDown);
    dom.addEventListener('pointerup', handlePointerUp);
    dom.addEventListener('pointerleave', handlePointerLeave);

    const handleResize = () => {
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      isMobile = w < 768;
      camera.aspect = w / h;
      camera.fov = isMobile ? 54 : 42;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let lastTime = performance.now();
    let globalTime = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const TAU = Math.PI * 2;
    let smoothDt = 1 / 60;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.035, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;
      smoothDt += (rawDt - smoothDt) * 0.35;
      const dt = smoothDt;
      globalTime += dt;

      // Subtle parallax motion on the NERV Headquarters background image
      if (bgParallaxRef.current) {
        const px = pointerInside ? -_ptrNdc.x * 16 : Math.sin(globalTime * 0.16) * 8;
        const py = pointerInside ? _ptrNdc.y * 10 : Math.cos(globalTime * 0.12) * 5;
        bgParallaxRef.current.style.transform = `scale(1.06) translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
      }

      _ptrVel.set(
        (_ptrNdc.x - _ptrPrev.x) / Math.max(dt, 0.016),
        (_ptrNdc.y - _ptrPrev.y) / Math.max(dt, 0.016)
      );
      _ptrPrev.lerp(_ptrNdc, 0.18);

      _rayOrigin.copy(camera.position);
      _rayDir.set(_ptrNdc.x, _ptrNdc.y, 0.5).unproject(camera).sub(_rayOrigin).normalize();
      const distToPlane = _rayDir.z !== 0 ? -_rayOrigin.z / _rayDir.z : 10;
      _ptrWorld.copy(_rayOrigin).addScaledVector(_rayDir, Math.max(2, Math.min(24, distToPlane)));

      mirrorMat.uniforms.uTime.value = globalTime;
      mirrorMat.uniforms.uPointer.value.lerp(_ptrWorld, 0.14);
      mirrorMat.uniforms.uPointerVel.value.lerp(_ptrVel.clampLength(0, 6), 0.18);
      mirrorMat.uniforms.uPointerActive.value = THREE.MathUtils.damp(
        mirrorMat.uniforms.uPointerActive.value,
        pointerInside ? 1 : 0,
        6,
        dt
      );

      cursorLight.position.x = THREE.MathUtils.damp(cursorLight.position.x, _ptrWorld.x * 0.85, 7, dt);
      cursorLight.position.y = THREE.MathUtils.damp(cursorLight.position.y, _ptrWorld.y * 0.85, 7, dt);
      cursorLight.intensity = THREE.MathUtils.damp(cursorLight.intensity, pointerInside ? 2.6 : 0.9, 4, dt);

      let camZBonus = 0;
      if (lastReportedPhase !== 'complete') {
        introElapsed += dt;
        const step = introRig.update(introElapsed, dt);
        mirrorMat.uniforms.uAssemble.value = step.assembleFactor;
        camZBonus = step.camZOffset;

        if (step.shatteredNow) {
          archiveAudio.playFractureImpact(stateRef.current.soundMuted);
        }
        if (step.phase !== lastReportedPhase) {
          lastReportedPhase = step.phase;
          if (step.phase === 'complete') {
            try {
              sessionStorage.setItem('harri_intro_seen', '1');
            } catch {
              // ignore
            }
          }
          stateRef.current.onIntroPhaseChange(step.phase);
        }
      }

      const introSettled = lastReportedPhase === 'entering' || lastReportedPhase === 'complete';
      if (introSettled) {
        archiveRevealTime += dt;
      }

      const activeId = stateRef.current.activeDiscId;
      const focusedId = stateRef.current.focusedDiscId;
      const hoveredId = stateRef.current.hoveredDiscId;

      // Smoothly push glass mirror shards back behind the opened jewel case & disc
      mirrorMat.uniforms.uRetreat.value = THREE.MathUtils.damp(
        mirrorMat.uniforms.uRetreat.value,
        activeId ? 1.0 : 0.0,
        4.0,
        dt
      );

      const targetCamX = activeId ? 0 : pointerInside ? _ptrNdc.x * 0.42 : 0;
      const targetCamY = activeId ? 0.06 : pointerInside ? 0.22 + _ptrNdc.y * 0.24 : 0.22;
      const targetCamZ = (activeId ? (isMobile ? 9.4 : 7.4) : isMobile ? 11.4 : 9.2) + camZBonus;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 4.4, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 4.4, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 4.4, dt);
      camera.lookAt(0, 0.08, 0);

      rigs.forEach((rig, idx) => {
        const isActive = activeId === rig.disc.id;
        const isFocused = !activeId && focusedId === rig.disc.id;
        const isHovered = hoveredId === rig.disc.id;
        const isDimmed = (activeId !== null && !isActive) || (activeId === null && focusedId !== null && !isFocused);

        // Smoothly damp extra showcase spin kick back to 0 so the cover lands crisp & forward!
        showcaseSpinAngles[rig.disc.id] = isActive
          ? 0
          : THREE.MathUtils.damp(showcaseSpinAngles[rig.disc.id], 0, 5.2, dt);

        const staggerDelay = idx * 0.09;
        const rawT = Math.max(0, Math.min(1, (archiveRevealTime - staggerDelay) / 1.0));
        const easeOut = 1 - Math.pow(1 - rawT, 3);
        rig.entranceProgress = easeOut;

        const enterOffX = (1 - easeOut) * 6.8;
        const enterOffY = -(1 - easeOut) * 4.9;
        const enterOffZ = (1 - easeOut) * 3.8;
        const enterSpinY = (1 - easeOut) * Math.PI * 0.85;

        const hoverTarget = (isHovered || isFocused) && !activeId ? 1 : 0;
        const hoverForce = (hoverTarget - rig.hoverAmount) * 145 - rig.hoverVel * 16;
        rig.hoverVel += hoverForce * dt;
        rig.hoverAmount += rig.hoverVel * dt;

        // Collision-free two-stage mechanical sequencing (strictly clamped to [0, 1], zero overshoot):
        // - Opening: lid swings open past ~86° (0.68) BEFORE the CD lifts off the spindle.
        // - Closing: CD seats back flat on the spindle (< 0.04) BEFORE the lid swings shut.
        if (isActive) {
          rig.lidProgress = THREE.MathUtils.clamp(
            THREE.MathUtils.damp(rig.lidProgress, 1, 7.2, dt),
            0,
            1
          );
          const liftTarget = rig.lidProgress > 0.68 ? 1 : 0;
          rig.discLift = THREE.MathUtils.clamp(
            THREE.MathUtils.damp(rig.discLift, liftTarget, 7.8, dt),
            0,
            1
          );
        } else {
          rig.discLift = THREE.MathUtils.clamp(
            THREE.MathUtils.damp(rig.discLift, 0, 10.5, dt),
            0,
            1
          );
          if (rig.discLift < 0.04) {
            rig.discLift = rig.discLift < 0.005 ? 0 : rig.discLift;
            rig.lidProgress = THREE.MathUtils.clamp(
              THREE.MathUtils.damp(rig.lidProgress, 0, 7.8, dt),
              0,
              1
            );
          }
        }

        if (!isDraggingDisc) {
          rig.discSpinVel *= Math.exp(-2.8 * dt);
          if (Math.abs(rig.discSpinVel) < 0.001) rig.discSpinVel = 0;
        }
        // Smooth clockwise optical CD spin centered squarely on the spindle hub; strictly 2π-wrapped for shader stability
        const baseSpin = isFocused ? 0.55 : isHovered ? 0.68 : 0.14;
        const idleSpin = THREE.MathUtils.lerp(baseSpin, 1.85, rig.discLift);
        rig.discSpin -= (idleSpin + rig.discSpinVel) * dt;
        if (rig.discSpin <= -TAU) rig.discSpin += TAU;
        else if (rig.discSpin >= TAU) rig.discSpin -= TAU;
        rig.discSpinGroup.rotation.z = rig.discSpin;

        rig.discMat.uniforms.uTime.value = globalTime;
        rig.discMat.uniforms.uDiscAngle.value = rig.discSpin;
        rig.discMat.uniforms.uHover.value = Math.max(rig.hoverAmount, rig.lidProgress);

        if (isActive) {
          // Center the open jewel case cleanly inside the left visible half opposite ChapterOverlay
          _v3A.set(isMobile ? 0 : -1.35, isMobile ? 0.2 : 0.06, isMobile ? 0.5 : 0.72);
          _v3B.set(0.03, 0.12, 0.0);
        } else if (isFocused) {
          // Bring the arrow-selected disc cleanly up front & center
          _v3A.set(0.0, 0.22 + Math.sin(globalTime * 1.4) * 0.04, 2.45);
          _v3B.set(
            0.02,
            showcaseSpinAngles[rig.disc.id] + Math.sin(globalTime * 0.7) * 0.06,
            0.0
          );
        } else {
          const floatY = Math.sin(globalTime * 0.65 + idx * 0.9) * 0.055;
          _v3A.set(
            rig.disc.stagePos[0] + enterOffX,
            rig.disc.stagePos[1] + enterOffY + floatY + rig.hoverAmount * 0.2,
            rig.disc.stagePos[2] + enterOffZ + rig.hoverAmount * 0.55 - (isDimmed ? 3.8 : 0)
          );
          _v3B.set(
            rig.disc.stageRot[0] - rig.hoverAmount * 0.06,
            rig.disc.stageRot[1] + enterSpinY + Math.sin(globalTime * 0.32 + idx) * 0.035,
            rig.disc.stageRot[2] + rig.hoverAmount * 0.02
          );
        }

        const posDamp = isFocused ? 6.8 : isDimmed ? 7.6 : 5.6;
        rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, _v3A.x, posDamp, dt);
        rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, _v3A.y, posDamp, dt);
        rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, _v3A.z, posDamp, dt);

        rig.root.rotation.x = THREE.MathUtils.damp(rig.root.rotation.x, _v3B.x, 5.6, dt);
        rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, _v3B.y, 5.6, dt);
        rig.root.rotation.z = THREE.MathUtils.damp(rig.root.rotation.z, _v3B.z, 5.6, dt);

        const targetScale = isActive
          ? isMobile
            ? 0.85
            : 0.94
          : isFocused
            ? isMobile
              ? 1.02
              : 1.2
            : isDimmed
              ? rig.disc.stageScale * 0.68
              : rig.disc.stageScale * (1 + rig.hoverAmount * 0.075);
        const curScale = THREE.MathUtils.damp(rig.root.scale.x, targetScale, 6, dt);
        rig.root.scale.setScalar(curScale);

        // Hinged lid opens outward; tray stays anchored; CD stays strictly concentric on spindle hub
        rig.lidPivot.rotation.y = -rig.lidProgress * 2.22;
        rig.trayGroup.position.set(0, 0, 0);
        rig.discSpinGroup.position.x = 0.08;
        rig.discSpinGroup.position.y = 0.0;
        rig.discSpinGroup.position.z = 0.022 + rig.discLift * 0.065;
        rig.discSpinGroup.rotation.y = 0;

        // Keep front cover sleeve opaque when closed (and discSpinGroup hidden) without triggering shader recompiles
        const lidOpenEnough = rig.lidProgress > 0.06;
        rig.jacketMat.depthWrite = !lidOpenEnough;
        rig.jacketMat.opacity = lidOpenEnough
          ? THREE.MathUtils.lerp(1.0, 0.40, rig.lidProgress)
          : 1.0;
        rig.discSpinGroup.visible = rig.lidProgress > 0.04 || rig.discLift > 0.005;

        rig.root.visible = introSettled && (activeId === null || isActive);
      });

      const showStack = activeId === 'machine' && stateRef.current.hardwareExploded > 0.02;
      currentExploded = THREE.MathUtils.damp(
        currentExploded,
        activeId === 'machine' ? stateRef.current.hardwareExploded : 0,
        5,
        dt
      );
      machineStack.group.visible = showStack || currentExploded > 0.04;
      if (machineStack.group.visible) {
        machineStack.group.position.set(isMobile ? 0 : -1.35, 0.06, 1.15);
        machineStack.group.rotation.y = globalTime * 0.26;
        machineStack.group.rotation.x = 0.28;
        const s = 0.56 * currentExploded;
        machineStack.group.scale.setScalar(Math.max(0.01, s));
        const offsets = [2.2, 1.35, 0.45, -0.45, -1.35, -2.2];
        machineStack.layers.forEach((layer, i) => {
          layer.position.y = offsets[i] * currentExploded;
        });
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      dom.removeEventListener('pointermove', handlePointerMove);
      dom.removeEventListener('pointerdown', handlePointerDown);
      dom.removeEventListener('pointerup', handlePointerUp);
      dom.removeEventListener('pointerleave', handlePointerLeave);
      dom.removeEventListener('webglcontextlost', onContextLost);
      dom.removeEventListener('webglcontextrestored', onContextRestored);

      introRig.dispose();
      rigs.forEach((rig) => {
        rig.disposeTextures();
        rig.discMat.dispose();
        rig.glassMat.dispose();
        rig.trayMat.dispose();
        rig.jacketMat.dispose();
        rig.spineMat.dispose();
      });
      baseShardGeo.dispose();
      instancedShardGeo.dispose();
      mirrorMat.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (dom.parentNode === container) {
        container.removeChild(dom);
      }
    };
  }, [onWebglError]);

  return (
    <div className="fixed inset-0 z-0 overflow-hidden bg-[var(--bg)]">
      {/* Uploaded Dark Textured NERV Emblem Wallpaper with Subtle Parallax */}
      <div
        ref={bgParallaxRef}
        aria-hidden="true"
        className="absolute inset-0 bg-cover bg-center will-change-transform transition-[filter] duration-500"
        style={{
          backgroundImage: `url(${assetUrl('/assets/aistudio/wallpaperflare.com_wallpaper_2ded252f.jpg')})`,
          filter:
            theme === 'asuka'
              ? 'brightness(0.56) contrast(1.18) saturate(0.82)'
              : 'brightness(0.56) contrast(1.16) saturate(0.90)',
        }}
      />
      {/* Theme-Aware Atmospheric Tint Veil */}
      <div
        aria-hidden="true"
        className="absolute inset-0 transition-all duration-500"
        style={{ background: 'var(--hq-tint)' }}
      />
      {/* Transparent WebGL2 3D Canvas */}
      <div ref={mountRef} className="relative z-10 h-full w-full" />
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg)]/90 p-6 text-center">
          <div className="liquid-glass radius-organic-md max-w-sm p-6">
            <p className="font-display text-2xl font-semibold tracking-tight text-[var(--ink)]">
              Graphics context paused
            </p>
            <p className="mt-2 text-sm text-[var(--ink-muted)]">
              Your browser reclaimed the 3D surface. Reload the page to restore the interactive disc stage.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
