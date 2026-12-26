import * as THREE from 'three';
import type { DiscChapter, ThemeMode } from '../discs';
import { createCaseJacketTexture, createDiscArtworkTexture } from '../textures';
import { createOpticalDiscMaterial } from './shaders';

export interface DiscRig {
  disc: DiscChapter;
  root: THREE.Group;
  hitBox: THREE.Mesh;
  lidPivot: THREE.Group;
  trayGroup: THREE.Group;
  discSpinGroup: THREE.Group;
  discMat: THREE.ShaderMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  trayMat: THREE.MeshPhysicalMaterial;
  jacketMat: THREE.MeshStandardMaterial;
  spineMat: THREE.MeshStandardMaterial;
  // Clamped two-stage kinematics state (prevents lid/CD clipping on open & close)
  lidProgress: number;
  discLift: number;
  hoverAmount: number;
  hoverVel: number;
  discSpin: number;
  discSpinVel: number;
  entranceProgress: number;
  disposeTextures: () => void;
}

/**
 * Helper: rounded rectangle THREE.Shape centered at origin.
 */
function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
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
  return s;
}

/**
 * Builds a physical polycarbonate & machined-aluminum jewel case with rounded beveled edges,
 * opaque front sleeve insert (zero CD bleed when closed), hinged lid, anchored internal tray,
 * brushed chrome spindle hub, and iridescent spinning optical disc with central hole.
 */
export function buildDiscRig(
  disc: DiscChapter,
  theme: ThemeMode,
  _isSoftwareGl: boolean,
  maxAnisotropy: number
): DiscRig {
  const root = new THREE.Group();
  const accentHex = theme === 'asuka' ? disc.accentHexAsuka : disc.accentHexRei;
  const themeMix = theme === 'asuka' ? 0.0 : 1.0;

  const caseW = 1.92;
  const caseH = 1.72;
  const cornerR = 0.14;

  // Smoky 60%-transparent liquid-crystal glass shell (transmission=0 prevents milky white blow-out over transparent alpha canvas)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: theme === 'asuka' ? 0x22080c : 0x08192e,
    metalness: 0.14,
    roughness: 0.08,
    transmission: 0,
    transparent: true,
    opacity: 0.40,
    ior: 1.52,
    reflectivity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    sheen: 0.35,
    sheenColor: new THREE.Color(theme === 'asuka' ? 0xff2a3a : 0x7dd3fc),
    sheenRoughness: 0.25,
    envMapIntensity: 0.95,
    depthWrite: false,
  });

  const trayMat = new THREE.MeshPhysicalMaterial({
    color: theme === 'asuka' ? 0x160a0d : 0x091322,
    metalness: 0.42,
    roughness: 0.30,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.85,
  });

  const spineMat = new THREE.MeshStandardMaterial({
    color: theme === 'asuka' ? 0x2e1217 : 0x112540,
    metalness: 0.84,
    roughness: 0.20,
    envMapIntensity: 1.1,
  });

  // 1. Rear rounded glass shell (z ∈ [-0.1805, -0.0495])
  const shellShape = createRoundedRectShape(caseW, caseH, cornerR);
  const backGeo = new THREE.ExtrudeGeometry(shellShape, {
    depth: 0.075,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.028,
    bevelSegments: 4,
    curveSegments: 14,
  });
  backGeo.center();
  const backShell = new THREE.Mesh(backGeo, glassMat);
  backShell.position.z = -0.115;
  backShell.renderOrder = 1;
  root.add(backShell);

  // 2. Machined spine bar & hinge barrels along the left side
  const spineGeo = new THREE.CylinderGeometry(0.055, 0.055, caseH - 0.14, 16);
  const spine = new THREE.Mesh(spineGeo, spineMat);
  spine.position.set(-caseW / 2 + 0.03, 0, -0.002);
  root.add(spine);

  const hingeGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.16, 16);
  const hingeTop = new THREE.Mesh(hingeGeo, spineMat);
  hingeTop.position.set(-caseW / 2 + 0.03, caseH * 0.34, 0.0);
  const hingeBot = new THREE.Mesh(hingeGeo, spineMat);
  hingeBot.position.set(-caseW / 2 + 0.03, -caseH * 0.34, 0.0);
  root.add(hingeTop, hingeBot);

  // 3. Anchored internal tray seated cleanly in front of backShell (z ∈ [-0.048, -0.014])
  const trayGroup = new THREE.Group();
  const trayShape = createRoundedRectShape(caseW - 0.16, caseH - 0.14, cornerR * 0.78);
  const trayGeo = new THREE.ExtrudeGeometry(trayShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.012,
    bevelSegments: 2,
    curveSegments: 10,
  });
  trayGeo.center();
  const trayMesh = new THREE.Mesh(trayGeo, trayMat);
  trayMesh.position.set(0.05, 0, -0.031);
  trayGroup.add(trayMesh);

  // Brushed chrome hub collar resting flush on trayMesh (z ∈ [-0.014, +0.010])
  const hubRingGeo = new THREE.TorusGeometry(0.165, 0.012, 12, 32);
  const hubRingMat = new THREE.MeshStandardMaterial({
    color: 0xe6e8ec,
    metalness: 0.96,
    roughness: 0.12,
    envMapIntensity: 1.6,
  });
  const hubRing = new THREE.Mesh(hubRingGeo, hubRingMat);
  hubRing.position.set(0.08, 0, -0.002);
  trayGroup.add(hubRing);

  // Central spindle (radius <= 0.105 < innerPoly inner radius 0.112; z ∈ [-0.014, +0.020])
  const spindleGeo = new THREE.CylinderGeometry(0.088, 0.105, 0.034, 16);
  spindleGeo.rotateX(Math.PI / 2);
  const spindle = new THREE.Mesh(spindleGeo, spineMat);
  spindle.position.set(0.08, 0, 0.003);
  trayGroup.add(spindle);

  // 4. Physical optical disc with realistic central hole & iridescent shader (no cartoon outline!)
  const discSpinGroup = new THREE.Group();
  discSpinGroup.position.set(0.08, 0, 0.022);

  const discTex = createDiscArtworkTexture(disc, theme, maxAnisotropy);
  const discMat = createOpticalDiscMaterial(discTex, accentHex, themeMix);

  const discFaceGeo = new THREE.RingGeometry(0.158, 0.74, 72, 2);
  const uvAttr = discFaceGeo.attributes.uv;
  const posAttr = discFaceGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    uvAttr.setXY(i, x / (0.74 * 2) + 0.5, y / (0.74 * 2) + 0.5);
  }
  uvAttr.needsUpdate = true;

  const discFace = new THREE.Mesh(discFaceGeo, discMat);
  discFace.renderOrder = 2;
  discSpinGroup.add(discFace);

  // Crisp machined chrome perimeter bevel rim
  const discRimGeo = new THREE.TorusGeometry(0.74, 0.011, 12, 72);
  const discRim = new THREE.Mesh(discRimGeo, hubRingMat);
  discSpinGroup.add(discRim);

  // Clear polycarbonate collar around central hole
  const innerPolyGeo = new THREE.RingGeometry(0.112, 0.16, 40);
  const innerPoly = new THREE.Mesh(innerPolyGeo, glassMat);
  discSpinGroup.add(innerPoly);

  root.add(trayGroup);
  root.add(discSpinGroup);

  // 5. Hinged front glass lid + opaque-when-closed rounded film jacket insert
  // Inner glass face (root.z = 0.0445) clears seated CD rim (root.z = 0.033)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(-caseW / 2 + 0.04, 0, 0.058);

  const frontLid = new THREE.Mesh(backGeo, glassMat);
  frontLid.position.set(caseW / 2 - 0.04, 0, 0.052);
  frontLid.renderOrder = 4;
  lidPivot.add(frontLid);

  // Pre-compile jacketMat with transparent=true so open/close transitions never trigger a GLSL recompile hitch.
  // While closed, opacity stays 1.0, depthWrite stays true, and discSpinGroup is hidden (zero CD bleed).
  const jacketTex = createCaseJacketTexture(disc, theme, maxAnisotropy);
  const jacketMat = new THREE.MeshStandardMaterial({
    map: jacketTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: jacketTex,
    emissiveIntensity: 0.42,
    roughness: 0.42,
    metalness: 0.14,
    transparent: true,
    opacity: 1.0,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
  const jacketW = caseW - 0.14;
  const jacketH = caseH - 0.12;
  const jacketR = cornerR * 0.78;
  const jacketShape = createRoundedRectShape(jacketW, jacketH, jacketR);
  const jacketGeo = new THREE.ShapeGeometry(jacketShape, 14);
  const jUv = jacketGeo.attributes.uv;
  const jPos = jacketGeo.attributes.position;
  for (let i = 0; i < jPos.count; i++) {
    jUv.setXY(
      i,
      (jPos.getX(i) + jacketW / 2) / jacketW,
      (jPos.getY(i) + jacketH / 2) / jacketH
    );
  }
  jUv.needsUpdate = true;

  const jacketMesh = new THREE.Mesh(jacketGeo, jacketMat);
  jacketMesh.position.set(caseW / 2 - 0.015, 0, 0.010);
  jacketMesh.renderOrder = 3;
  lidPivot.add(jacketMesh);

  root.add(lidPivot);

  // 6. Invisible proxy hitbox for crisp low-overhead raycasting
  const hitGeo = new THREE.BoxGeometry(caseW + 0.12, caseH + 0.12, 0.45);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitBox = new THREE.Mesh(hitGeo, hitMat);
  hitBox.userData.discId = disc.id;
  hitBox.layers.enable(1);
  root.add(hitBox);

  const disposeTextures = () => {
    discTex.dispose();
    jacketTex.dispose();
  };

  return {
    disc,
    root,
    hitBox,
    lidPivot,
    trayGroup,
    discSpinGroup,
    discMat,
    glassMat,
    trayMat,
    jacketMat,
    spineMat,
    lidProgress: 0,
    discLift: 0,
    hoverAmount: 0,
    hoverVel: 0,
    discSpin: 0,
    discSpinVel: 0,
    entranceProgress: 0,
    disposeTextures,
  };
}

/**
 * Updates theme colors, procedural cover textures, glass tint, and metallic trims smoothly.
 */
export function rethemeDiscRig(rig: DiscRig, theme: ThemeMode, maxAnisotropy: number) {
  const accentHex = theme === 'asuka' ? rig.disc.accentHexAsuka : rig.disc.accentHexRei;
  const oldDiscMap = rig.discMat.uniforms.uMap.value as THREE.Texture;
  const oldJacketMap = rig.jacketMat.map;

  const newDiscTex = createDiscArtworkTexture(rig.disc, theme, maxAnisotropy);
  const newJacketTex = createCaseJacketTexture(rig.disc, theme, maxAnisotropy);

  rig.discMat.uniforms.uMap.value = newDiscTex;
  rig.discMat.uniforms.uAccent.value.set(accentHex);
  rig.discMat.uniforms.uThemeMix.value = theme === 'asuka' ? 0.0 : 1.0;

  rig.jacketMat.map = newJacketTex;
  rig.jacketMat.emissiveMap = newJacketTex;
  rig.jacketMat.needsUpdate = true;

  rig.glassMat.color.set(theme === 'asuka' ? 0x22080c : 0x08192e);
  rig.glassMat.sheenColor.set(theme === 'asuka' ? 0xff2a3a : 0x7dd3fc);
  rig.trayMat.color.set(theme === 'asuka' ? 0x160a0d : 0x091322);
  rig.spineMat.color.set(theme === 'asuka' ? 0x2e1217 : 0x112540);

  oldDiscMap.dispose();
  oldJacketMap?.dispose();
}

/**
 * Builds the 3D exploded-view hardware stack for DISC 01 — THE MACHINE.
 * Contains ONLY the 6 confirmed components: CPU, GPU, Motherboard, RAM, Storage, PSU.
 */
export function buildMachineExplodedStack(theme: ThemeMode): {
  group: THREE.Group;
  layers: THREE.Group[];
  retheme: (t: ThemeMode) => void;
} {
  const group = new THREE.Group();
  const layers: THREE.Group[] = [];
  const accent = theme === 'asuka' ? 0xe11d2e : 0x38bdf8;

  const metalDark = new THREE.MeshStandardMaterial({ color: 0x181517, metalness: 0.82, roughness: 0.26 });
  const metalSilver = new THREE.MeshStandardMaterial({ color: 0xe2e5ea, metalness: 0.95, roughness: 0.14 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.45,
    metalness: 0.48,
    roughness: 0.28,
  });

  const addPart = (parent: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    parent.add(m);
  };

  // Layer 0: CPU — AMD Ryzen 5 8500G
  const cpu = new THREE.Group();
  addPart(cpu, new THREE.BoxGeometry(0.95, 0.08, 0.95), metalDark, [0, 0, 0]);
  addPart(cpu, new THREE.BoxGeometry(0.72, 0.06, 0.72), metalSilver, [0, 0.06, 0]);
  layers.push(cpu);

  // Layer 1: GPU — PowerColor Radeon RX 6650 XT 12GB
  const gpu = new THREE.Group();
  addPart(gpu, new THREE.BoxGeometry(2.6, 0.24, 1.05), metalDark, [0, 0, 0]);
  addPart(gpu, new THREE.CylinderGeometry(0.36, 0.36, 0.08, 24), metalSilver, [-0.62, 0.12, 0]);
  addPart(gpu, new THREE.CylinderGeometry(0.36, 0.36, 0.08, 24), metalSilver, [0.62, 0.12, 0]);
  addPart(gpu, new THREE.BoxGeometry(2.4, 0.04, 0.06), accentMat, [0, 0.08, 0.54]);
  layers.push(gpu);

  // Layer 2: Motherboard — Gigabyte B650 series
  const mobo = new THREE.Group();
  addPart(mobo, new THREE.BoxGeometry(2.85, 0.09, 2.55), metalDark, [0, 0, 0]);
  addPart(mobo, new THREE.BoxGeometry(0.55, 0.22, 1.65), metalSilver, [-1.02, 0.14, -0.3]);
  addPart(mobo, new THREE.BoxGeometry(0.85, 0.12, 0.62), accentMat, [0.85, 0.08, 0.72]);
  layers.push(mobo);

  // Layer 3: Memory — 32GB DDR5 6000MHz (2 × 16GB)
  const ram = new THREE.Group();
  addPart(ram, new THREE.BoxGeometry(0.12, 0.38, 1.45), metalDark, [-0.22, 0, 0]);
  addPart(ram, new THREE.BoxGeometry(0.12, 0.38, 1.45), metalDark, [0.22, 0, 0]);
  addPart(ram, new THREE.BoxGeometry(0.08, 0.06, 1.38), accentMat, [-0.22, 0.2, 0]);
  addPart(ram, new THREE.BoxGeometry(0.08, 0.06, 1.38), accentMat, [0.22, 0.2, 0]);
  layers.push(ram);

  // Layer 4: Storage — 1TB + 1TB Gen 4 NVMe SSD
  const storage = new THREE.Group();
  addPart(storage, new THREE.BoxGeometry(0.32, 0.06, 1.15), metalDark, [-0.42, 0, 0]);
  addPart(storage, new THREE.BoxGeometry(0.32, 0.06, 1.15), metalDark, [0.42, 0, 0]);
  addPart(storage, new THREE.BoxGeometry(0.28, 0.02, 0.7), metalSilver, [-0.42, 0.04, 0]);
  addPart(storage, new THREE.BoxGeometry(0.28, 0.02, 0.7), metalSilver, [0.42, 0.04, 0]);
  layers.push(storage);

  // Layer 5: PSU — MSI MAG A750BN
  const psu = new THREE.Group();
  addPart(psu, new THREE.BoxGeometry(1.75, 0.78, 1.5), metalDark, [0, 0, 0]);
  addPart(psu, new THREE.CylinderGeometry(0.5, 0.5, 0.05, 24), metalSilver, [0, 0.4, 0]);
  layers.push(psu);

  layers.forEach((l) => group.add(l));

  const retheme = (t: ThemeMode) => {
    const col = t === 'asuka' ? 0xe11d2e : 0x38bdf8;
    accentMat.color.setHex(col);
    accentMat.emissive.setHex(col);
  };

  return { group, layers, retheme };
}
