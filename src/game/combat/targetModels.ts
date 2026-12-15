import * as THREE from 'three';
import type { TargetKind } from './targets';

/** Procedural ground-target and obstacle models. Geometries and materials are shared. */

let shared: ReturnType<typeof makeShared> | null = null;
function makeShared() {
  const std = (color: string, rough = 0.85, metal = 0.1) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  return {
    olive: std('#4a5233'),
    oliveDark: std('#363c25'),
    sand: std('#8a7d5c'),
    concrete: std('#8f8c84', 0.95),
    steel: std('#9aa0a4', 0.5, 0.6),
    white: std('#d9dcdc', 0.6, 0.2),
    red: std('#b32a22', 0.7),
    dark: std('#1d1f1f', 0.9),
    wreck: std('#141210', 1),
    glass: new THREE.MeshStandardMaterial({ color: '#1a2430', roughness: 0.2 }),
    lamp: new THREE.MeshBasicMaterial({ color: '#ff2a1a', toneMapped: false }),
    balloon: std('#b9bcb4', 0.7),
    cable: new THREE.MeshBasicMaterial({ color: '#2a2a2a' }),
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 16),
    cylLow: new THREE.CylinderGeometry(1, 1, 1, 8),
    sphere: new THREE.SphereGeometry(1, 20, 14),
    dish: new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 3.2),
  };
}
export function targetShared() {
  return (shared ??= makeShared());
}

function part(g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, pos: [number, number, number], scale: [number, number, number], rot?: [number, number, number]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.scale.set(...scale);
  if (rot) m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

export interface TargetModel {
  group: THREE.Group;
  /** Spinning part (radar dish), if any. */
  spinner?: THREE.Object3D;
}

export function buildTargetModel(kind: TargetKind): TargetModel {
  const S = targetShared();
  const g = new THREE.Group();
  let spinner: THREE.Object3D | undefined;
  switch (kind) {
    case 'tank': {
      part(g, S.box, S.olive, [0, 1.1, 0], [3.6, 1.3, 7.2]);
      part(g, S.box, S.oliveDark, [1.95, 0.6, 0], [0.7, 1.0, 7.4]);
      part(g, S.box, S.oliveDark, [-1.95, 0.6, 0], [0.7, 1.0, 7.4]);
      part(g, S.cyl, S.olive, [0, 2.15, 0.4], [1.5, 0.8, 1.5]);
      part(g, S.cylLow, S.oliveDark, [0, 2.2, -2.6], [0.14, 4.4, 0.14], [Math.PI / 2, 0, 0]);
      break;
    }
    case 'truck': {
      part(g, S.box, S.oliveDark, [0, 1.5, -2.2], [2.4, 2.0, 1.9]);
      part(g, S.box, S.glass, [0, 1.95, -3.17], [2.1, 0.8, 0.05]);
      part(g, S.box, S.sand, [0, 1.8, 1.0], [2.5, 2.2, 4.6]);
      part(g, S.box, S.dark, [0, 0.45, 0], [2.3, 0.9, 6.6]);
      break;
    }
    case 'sam': {
      part(g, S.box, S.olive, [0, 1.0, 0], [3.0, 1.6, 7.0]);
      const rack = new THREE.Group();
      rack.position.set(0, 2.1, 0.8);
      rack.rotation.x = 0.7;
      for (const x of [-0.8, 0.8]) part(rack, S.cyl, S.white, [x, 0, -2.2], [0.35, 5.2, 0.35], [Math.PI / 2, 0, 0]);
      g.add(rack);
      break;
    }
    case 'radar': {
      part(g, S.box, S.sand, [0, 1.4, 0], [4.5, 2.8, 3.0]);
      part(g, S.cylLow, S.steel, [0, 4.2, 0], [0.2, 3.0, 0.2]);
      const head = new THREE.Group();
      head.position.set(0, 5.6, 0);
      part(head, S.dish, S.white, [0, 0, 0], [3.2, 1.2, 3.2], [Math.PI / 2, 0, 0]);
      g.add(head);
      spinner = head;
      break;
    }
    case 'fuel': {
      part(g, S.cyl, S.white, [0, 4, 0], [7, 8, 7]);
      part(g, S.cyl, S.steel, [0, 8.1, 0], [7.1, 0.25, 7.1]);
      part(g, S.box, S.red, [0, 6, -7], [1.5, 1.5, 0.1]);
      break;
    }
    case 'bunker': {
      part(g, S.box, S.concrete, [0, 2.2, 0], [16, 4.4, 11]);
      part(g, S.box, S.dark, [0, 1.4, -5.55], [6, 2.6, 0.2]);
      part(g, S.box, S.concrete, [0, 4.6, 0], [12, 0.6, 8]);
      break;
    }
  }
  return { group: g, spinner };
}

/** Destroyed look: charred, flattened, tilted. */
export function wreckModel(model: TargetModel) {
  const S = targetShared();
  model.group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.material = S.wreck;
  });
  model.group.scale.set(1.05, 0.45, 1.05);
  model.group.rotation.z = 0.12;
}

/** Barrage balloon with its tether cable. Origin at the ground anchor. */
export function buildBalloon(height: number): { group: THREE.Group; balloon: THREE.Object3D } {
  const S = targetShared();
  const g = new THREE.Group();
  const b = new THREE.Group();
  b.position.y = height;
  part(b, S.sphere, S.balloon, [0, 0, 0], [5, 5, 11]);
  // Three inflated tail fins
  part(b, S.sphere, S.balloon, [0, 3.2, 9], [0.6, 3, 3.2]);
  part(b, S.sphere, S.balloon, [2.9, -1.6, 9], [3, 0.6, 3.2]);
  part(b, S.sphere, S.balloon, [-2.9, -1.6, 9], [3, 0.6, 3.2]);
  g.add(b);
  part(g, S.cylLow, S.cable, [0, height / 2, 0], [0.12, height, 0.12]);
  return { group: g, balloon: b };
}

/** Lattice radio mast with red/white bands and a warning lamp. */
export function buildMast(height: number): THREE.Group {
  const S = targetShared();
  const g = new THREE.Group();
  const bands = 7;
  for (let i = 0; i < bands; i++) {
    const h = height / bands;
    const r0 = 2.2 * (1 - (i / bands) * 0.75);
    part(g, S.cylLow, i % 2 ? S.white : S.red, [0, h * (i + 0.5), 0], [r0, h, r0]);
  }
  part(g, S.sphere, S.lamp, [0, height + 0.6, 0], [0.9, 0.9, 0.9]);
  // Guy wires
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const reach = height * 0.45;
    const len = Math.hypot(reach, height * 0.8);
    const w = part(g, S.cylLow, S.cable, [Math.sin(a) * reach * 0.5, height * 0.4, Math.cos(a) * reach * 0.5], [0.05, len, 0.05]);
    w.rotation.set(0, 0, 0);
    w.lookAt(Math.sin(a) * reach, 0, Math.cos(a) * reach);
    w.rotateX(Math.PI / 2);
  }
  return g;
}
