import * as THREE from 'three';
import { createOutlineMaterial } from './shaders';
import type { ThemeMode } from '../discs';

interface LetterActor {
  group: THREE.Group;
  homeX: number;
  startY: number;
  y: number;
  vy: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  delay: number;
  shattered: boolean;
}

export interface FractureIntroRig {
  group: THREE.Group;
  floorPlane: THREE.Mesh;
  letters: LetterActor[];
  reset: () => void;
  update: (elapsed: number, dt: number) => {
    phase: 'falling' | 'fracturing' | 'reconstructing' | 'entering' | 'complete';
    assembleFactor: number;
    shatteredNow: boolean;
    camZOffset: number;
  };
  retheme: (theme: ThemeMode) => void;
  dispose: () => void;
}

/**
 * Generates clean extruded architectural block-letter shapes spelling HARRI.
 * Zero external font JSON requests so there are zero 404 risks on any host.
 */
function createLetterGeometry(char: string): THREE.BufferGeometry[] {
  const mkBar = (w: number, h: number, x: number, y: number): THREE.ExtrudeGeometry => {
    const s = new THREE.Shape();
    const r = 0.03;
    const hw = w / 2;
    const hh = h / 2;
    s.moveTo(-hw + r, -hh);
    s.lineTo(hw - r, -hh);
    s.quadraticCurveTo(hw, -hh, hw, -hh + r);
    s.lineTo(hw, hh - r);
    s.quadraticCurveTo(hw, hh, hw - r, hh);
    s.lineTo(-hw + r, hh);
    s.quadraticCurveTo(-hw, hh, -hw, hh - r);
    s.lineTo(-hw, -hh + r);
    s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.035,
      bevelSegments: 3,
    });
    geo.translate(x, y, -0.14);
    return geo;
  };

  const parts: THREE.BufferGeometry[] = [];
  if (char === 'H') {
    parts.push(mkBar(0.24, 1.56, -0.42, 0));
    parts.push(mkBar(0.24, 1.56, 0.42, 0));
    parts.push(mkBar(0.84, 0.22, 0, 0.02));
  } else if (char === 'A') {
    const left = mkBar(0.23, 1.62, 0, 0);
    left.rotateZ(-0.26);
    left.translate(-0.24, 0.01, 0);
    const right = mkBar(0.23, 1.62, 0, 0);
    right.rotateZ(0.26);
    right.translate(0.24, 0.01, 0);
    parts.push(left, right, mkBar(0.68, 0.2, 0, -0.22));
  } else if (char === 'R') {
    parts.push(mkBar(0.24, 1.56, -0.36, 0));
    parts.push(mkBar(0.76, 0.22, 0.04, 0.67));
    parts.push(mkBar(0.76, 0.2, 0.04, 0.06));
    parts.push(mkBar(0.22, 0.72, 0.36, 0.36));
    const leg = mkBar(0.23, 0.88, 0, 0);
    leg.rotateZ(0.46);
    leg.translate(0.22, -0.38, 0);
    parts.push(leg);
  } else if (char === 'I') {
    parts.push(mkBar(0.26, 1.56, 0, 0));
    parts.push(mkBar(0.66, 0.18, 0, 0.69));
    parts.push(mkBar(0.66, 0.18, 0, -0.69));
  }
  return parts;
}

export function buildFractureIntro(theme: ThemeMode, isSoftwareGl: boolean): FractureIntroRig {
  const group = new THREE.Group();

  const mirrorMat = new THREE.MeshPhysicalMaterial({
    color: theme === 'asuka' ? 0xfff5f5 : 0xeaf4ff,
    metalness: 0.96,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    emissive: new THREE.Color(theme === 'asuka' ? 0x2e0408 : 0x051a2e),
    emissiveIntensity: 0.38,
  });

  const outlineMat = createOutlineMaterial(0.022, theme === 'asuka' ? '#e11d2e' : '#7dd3fc');
  outlineMat.uniforms.uOpacity.value = 0.5;

  const chars = ['H', 'A', 'R', 'R', 'I'];
  const spacing = [ -2.75, -1.35, 0.05, 1.38, 2.52 ];
  const letters: LetterActor[] = [];
  const geosToDispose: THREE.BufferGeometry[] = [];

  chars.forEach((ch, idx) => {
    const lGroup = new THREE.Group();
    const parts = createLetterGeometry(ch);
    parts.forEach((geo) => {
      geosToDispose.push(geo);
      const mesh = new THREE.Mesh(geo, mirrorMat);
      mesh.castShadow = !isSoftwareGl;
      const out = new THREE.Mesh(geo, outlineMat);
      lGroup.add(mesh, out);
    });

    const startY = 3.6 + idx * 0.25;
    lGroup.position.set(spacing[idx], startY, (idx - 2) * 0.08);
    group.add(lGroup);

    letters.push({
      group: lGroup,
      homeX: spacing[idx],
      startY,
      y: startY,
      vy: 0,
      rx: (idx % 2 === 0 ? -1 : 1) * 0.14,
      ry: (idx - 2) * 0.06,
      rz: (idx % 2 === 0 ? 1 : -1) * 0.09,
      vrx: (idx % 2 === 0 ? 1 : -1) * (1.2 + idx * 0.14),
      vry: (idx % 2 === 0 ? -1 : 1) * (0.95 + idx * 0.12),
      vrz: (idx - 2) * 0.38,
      delay: 0.35 + idx * 0.13,
      shattered: false,
    });
  });

  // Subtle dark invisible-feeling mirror impact plane
  const floorGeo = new THREE.PlaneGeometry(24, 14);
  const floorMat = new THREE.MeshStandardMaterial({
    color: theme === 'asuka' ? 0x100406 : 0x040914,
    metalness: 0.9,
    roughness: 0.14,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const floorPlane = new THREE.Mesh(floorGeo, floorMat);
  floorPlane.rotation.x = -Math.PI / 2;
  floorPlane.position.y = -1.65;
  group.add(floorPlane);

  const reset = () => {
    group.visible = true;
    floorPlane.visible = true;
    mirrorMat.opacity = 1;
    mirrorMat.transparent = false;
    floorMat.opacity = 0.42;
    letters.forEach((l, idx) => {
      l.y = l.startY;
      l.vy = 0;
      l.rx = (idx % 2 === 0 ? -1 : 1) * 0.14;
      l.ry = (idx - 2) * 0.06;
      l.rz = (idx % 2 === 0 ? 1 : -1) * 0.09;
      l.shattered = false;
      l.group.visible = true;
      l.group.scale.setScalar(1);
      l.group.position.set(l.homeX, l.y, (idx - 2) * 0.08);
      l.group.rotation.set(l.rx, l.ry, l.rz);
    });
  };

  let impactFired = false;

  const update = (elapsed: number, dt: number) => {
    let shatteredNow = false;

    // 0.0 → 1.95s: Letters float briefly in dark mirror, drop independently under gravity & shatter on mirror surface
    // 1.95 → 3.45s: Fracture shards scatter & catch theme light
    // 3.45 → 4.65s: Reconstruct into the interactive mirror-fragment field
    // 4.65 → 5.65s: Camera travels forward into the archive
    const floorY = -0.9;
    letters.forEach((l) => {
      if (l.shattered) return;
      if (elapsed >= l.delay) {
        l.vy -= 14.2 * dt; // Gravity
        l.y += l.vy * dt;
        l.rx += l.vrx * dt;
        l.ry += l.vry * dt;
        l.rz += l.vrz * dt;
        l.group.position.y = l.y;
        l.group.rotation.set(l.rx, l.ry, l.rz);

        if (l.y <= floorY) {
          l.shattered = true;
          l.group.visible = false;
          if (!impactFired) {
            impactFired = true;
            shatteredNow = true;
          }
        }
      } else {
        // Initial subtle poise before gravity engages
        l.group.position.y = 0.55 + Math.sin(elapsed * 2.2 + l.homeX) * 0.08;
        l.y = l.group.position.y;
      }
    });

    const anyAlive = letters.some((l) => !l.shattered);

    if (elapsed < 1.35 || anyAlive) {
      floorMat.opacity = 0.44 * Math.min(1, elapsed * 1.4);
      return { phase: 'falling' as const, assembleFactor: 0.92, shatteredNow, camZOffset: 1.6 };
    }

    if (elapsed < 2.65) {
      const t = (elapsed - 1.35) / 1.3;
      floorMat.opacity = 0.44 * (1 - t);
      return {
        phase: 'fracturing' as const,
        assembleFactor: Math.max(0.0, 0.08 + (1 - Math.sin(t * Math.PI * 0.5)) * 0.1),
        shatteredNow,
        camZOffset: 1.6 - t * 0.25,
      };
    }

    if (elapsed < 4.05) {
      const t = (elapsed - 2.65) / 1.4;
      const eased = 1 - Math.pow(1 - t, 3);
      floorPlane.visible = false;
      return {
        phase: 'reconstructing' as const,
        assembleFactor: eased,
        shatteredNow: false,
        camZOffset: 1.35 - eased * 0.75,
      };
    }

    if (elapsed < 5.05) {
      const t = (elapsed - 4.05) / 1.0;
      const eased = 1 - Math.pow(1 - t, 3);
      group.visible = false;
      return {
        phase: 'entering' as const,
        assembleFactor: 1.0,
        shatteredNow: false,
        camZOffset: 0.6 * (1 - eased),
      };
    }

    group.visible = false;
    return { phase: 'complete' as const, assembleFactor: 1.0, shatteredNow: false, camZOffset: 0 };
  };

  const retheme = (t: ThemeMode) => {
    mirrorMat.color.set(t === 'asuka' ? 0xfff5f5 : 0xeaf4ff);
    mirrorMat.emissive.set(t === 'asuka' ? 0x2e0408 : 0x051a2e);
    floorMat.color.set(t === 'asuka' ? 0x100406 : 0x040914);
    outlineMat.uniforms.uColor.value.set(t === 'asuka' ? '#e11d2e' : '#7dd3fc');
  };

  const dispose = () => {
    geosToDispose.forEach((g) => g.dispose());
    floorGeo.dispose();
    mirrorMat.dispose();
    floorMat.dispose();
    outlineMat.dispose();
  };

  return { group, floorPlane, letters, reset, update, retheme, dispose };
}
