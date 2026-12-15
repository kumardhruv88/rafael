import * as THREE from 'three';
import { COUNTRIES, type Marking } from '../../content/countries';
import type { Aircraft, FinSpec, ModelSpec, SurfaceSpec } from '../../content/types';

/**
 * Procedural aircraft generator.
 * Builds a recognisable low-to-mid-poly model of each aircraft from the parameters in its
 * content file: fuselage profile, wing planform, tails, canards, intakes, engines, canopy and
 * national markings. Forward is −Z, up is +Y, 1 unit = 1 m.
 * Any aircraft can later be swapped for a hand-made GLB with no game-code changes.
 */

export interface AircraftRig {
  root: THREE.Group;
  propeller?: THREE.Object3D;
  propDisc?: THREE.Mesh;
  flames: THREE.Mesh[];
  flameMaterials: THREE.MeshBasicMaterial[];
}

const DEG = Math.PI / 180;
const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

// ───────────────────────── Shared panel-line texture ─────────────────────────
let panelTexture: THREE.CanvasTexture | null = null;
function getPanelTexture(): THREE.CanvasTexture | null {
  if (panelTexture) return panelTexture;
  if (typeof document === 'undefined') return null;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, size, size);
  // Subtle weathering speckle
  for (let i = 0; i < 9000; i++) {
    const v = 225 + Math.random() * 30;
    g.fillStyle = `rgba(${v},${v},${v},0.5)`;
    g.fillRect(Math.random() * size, Math.random() * size, 2 + Math.random() * 4, 2 + Math.random() * 4);
  }
  // Panel lines
  g.strokeStyle = 'rgba(70,70,70,0.55)';
  g.lineWidth = 1.5;
  const step = size / 4;
  for (let i = 0; i <= 4; i++) {
    g.beginPath();
    g.moveTo(i * step + 0.5, 0);
    g.lineTo(i * step + 0.5, size);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i * step + (i % 2 ? step * 0.35 : 0));
    g.lineTo(size, i * step + (i % 2 ? step * 0.35 : 0));
    g.stroke();
  }
  // Rivets and fastener rows
  g.fillStyle = 'rgba(90,90,90,0.35)';
  for (let y = 0; y < size; y += step) for (let x = 0; x < size; x += 8) g.fillRect(x, y + 6, 1.5, 1.5);
  panelTexture = new THREE.CanvasTexture(c);
  panelTexture.wrapS = panelTexture.wrapT = THREE.RepeatWrapping;
  panelTexture.colorSpace = THREE.SRGBColorSpace;
  panelTexture.anisotropy = 8;
  return panelTexture;
}

function scaleUVs(geo: THREE.BufferGeometry, su: number, sv: number) {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
}

// ───────────────────────── Fuselage ─────────────────────────
function fuselageRadius(m: ModelSpec, t: number): number {
  // t: 0 = nose, 1 = tail. Returns a fraction of max radius.
  const open = m.intake === 'nose' || m.intake === 'nose-cone';
  const jet = m.propulsion === 'jet';
  const noseStart = open ? 0.62 : jet ? 0.0 : 0.42;
  // Jets get a longer, sharper ogive nose; props a blunt engine cowling
  const noseLen = open ? m.nose : jet ? Math.min(0.42, m.nose * 1.35) : m.nose;
  if (t < noseLen) {
    const k = t / noseLen;
    const exp = open ? 0.8 : jet ? 1.05 : 0.7;
    return noseStart + (1 - noseStart) * Math.pow(Math.sin((k * Math.PI) / 2), exp);
  }
  const taperStart = jet ? 0.6 : 0.42;
  return 1 + (m.tailTaper - 1) * smooth(taperStart, 1, t);
}

/** Fuselages read better slimmer than their max-radius parameter suggests. */
const radiusOf = (m: ModelSpec) => m.radius * (m.propulsion === 'jet' ? 0.84 : 0.92);

function buildFuselage(m: ModelSpec, from = 0, to = 1): THREE.BufferGeometry {
  const L = m.length;
  const pts: THREE.Vector2[] = [];
  const n = 40;
  for (let i = n; i >= 0; i--) {
    const t = from + ((to - from) * i) / n;
    pts.push(new THREE.Vector2(Math.max(0.005, fuselageRadius(m, t) * radiusOf(m)), L * (1 - t)));
  }
  const geo = new THREE.LatheGeometry(pts, m.facets ?? 36);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, L / 2);
  if (m.facets) geo.rotateZ(Math.PI / m.facets);
  geo.scale(m.widthScale ?? 1, m.heightScale ?? 1, 1);
  scaleUVs(geo, 6, L / 3);
  return geo;
}

// ───────────────────────── Lifting surfaces ─────────────────────────
interface Station {
  /** distance along the span (or height, for fins) */
  s: number;
  /** leading-edge offset aft of the root leading edge */
  le: number;
  chord: number;
  /** thickness-to-chord ratio */
  tc: number;
}

/** NACA 4-digit symmetric half-thickness, closed trailing edge. x in 0..1. */
const nacaHalf = (x: number, tc: number) =>
  5 * tc * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);

function surfaceStations(spanLen: number, root: number, tip: number, sweep: number, tcRoot: number, tcTip: number, elliptical = false): Station[] {
  const tanS = Math.tan(sweep * DEG);
  const n = elliptical ? 16 : 6;
  const out: Station[] = [];
  for (let i = 0; i <= n; i++) {
    const eta = i / n;
    let chord: number;
    let le: number;
    if (elliptical) {
      chord = Math.max(tip * 0.3, root * Math.sqrt(1 - eta * eta * 0.97));
      le = (root - chord) * 0.3 + tanS * eta * spanLen;
    } else {
      chord = root + (tip - root) * eta;
      le = tanS * eta * spanLen;
    }
    out.push({ s: eta * spanLen, le, chord, tc: tcRoot + (tcTip - tcRoot) * eta });
  }
  // Rounded tip cap: one extra station that closes the surface
  const last = out[out.length - 1];
  out.push({ s: last.s + Math.min(0.06, last.chord * 0.04), le: last.le + last.chord * 0.04, chord: last.chord * 0.9, tc: 0 });
  return out;
}

/**
 * Builds a thin, airfoil-section surface: rounded leading edge, sharp trailing edge.
 * 'h' = horizontal (span along ±X), 'v' = vertical (span along +Y).
 */
function airfoilSurface(stations: Station[], orientation: 'h' | 'v', side: 1 | -1, dihedralDeg = 0): THREE.BufferGeometry {
  const M = 18;
  const us: number[] = [];
  for (let j = 0; j <= M; j++) us.push((1 - Math.cos((Math.PI * j) / M)) / 2);
  const dih = Math.tan(dihedralDeg * DEG);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const cols = M + 1;

  for (const face of [1, -1]) {
    const base = pos.length / 3;
    for (const st of stations) {
      for (const u of us) {
        const t = face * nacaHalf(u, st.tc) * st.chord;
        const z = st.le + u * st.chord;
        if (orientation === 'h') pos.push(side * st.s, t + st.s * dih, z);
        else pos.push(t, st.s, z);
        uv.push(st.s * 0.35, z * 0.35);
      }
    }
    // Winding so that normals point outward on each face
    let flip = orientation === 'h' ? side < 0 : true;
    if (face < 0) flip = !flip;
    for (let i = 0; i < stations.length - 1; i++) {
      for (let j = 0; j < M; j++) {
        const a = base + i * cols + j;
        const b = a + cols;
        const c = a + 1;
        const d = b + 1;
        if (!flip) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** One half of a wing or tailplane. side = +1 right, −1 left. tcRoot = root thickness ratio. */
function buildHalfSurface(s: SurfaceSpec, side: 1 | -1, tcRoot: number): THREE.BufferGeometry {
  const st = surfaceStations(s.span / 2, s.root, s.tip, s.sweep, tcRoot, tcRoot * 0.7, s.shape === 'elliptical');
  return airfoilSurface(st, 'h', side, s.dihedral ?? 0);
}

function buildFin(f: FinSpec, tc: number): THREE.BufferGeometry {
  return airfoilSurface(surfaceStations(f.height, f.root, f.tip, f.sweep, tc, tc * 0.7), 'v', 1);
}

/** Half-thickness of a surface's upper skin at a span fraction, for placing markings. */
function surfaceTopAt(s: SurfaceSpec, tcRoot: number, eta: number) {
  const chord = s.root + (s.tip - s.root) * eta;
  return nacaHalf(0.45, tcRoot * (1 - 0.3 * eta)) * chord;
}

// ───────────────────────── Markings ─────────────────────────
function markingMesh(marking: Marking, diameter: number): THREE.Group {
  const g = new THREE.Group();
  const mat = (color: string, layer: number) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.6,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2 - layer,
      polygonOffsetUnits: -2 - layer,
    });
  if (marking.kind === 'rings') {
    marking.colors.forEach((c, i) => {
      const r = (diameter / 2) * (1 - i / marking.colors.length);
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), mat(c, i));
      m.position.z = i * 0.002;
      g.add(m);
    });
  } else if (marking.kind === 'star') {
    if (marking.ring) g.add(new THREE.Mesh(new THREE.CircleGeometry(diameter / 2, 32), mat(marking.ring, 0)));
    const outer = (diameter / 2) * (marking.ring ? 0.85 : 1);
    const inner = outer * 0.4;
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? inner : outer;
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      const v = new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
      if (i === 0) shape.moveTo(v.x, v.y);
      else shape.lineTo(v.x, v.y);
    }
    const star = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(marking.fill, 1));
    star.position.z = 0.002;
    g.add(star);
  } else {
    const w = diameter;
    const t = diameter * 0.3;
    const outline = mat(marking.outline, 0);
    const fill = mat(marking.fill, 1);
    for (const [sx, sy] of [
      [w, t],
      [t, w],
    ]) {
      g.add(new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), outline));
      const f = new THREE.Mesh(new THREE.PlaneGeometry(sx * 0.82, sy * 0.6), fill);
      f.position.z = 0.002;
      g.add(f);
    }
  }
  return g;
}

// ───────────────────────── Assembly ─────────────────────────
export function buildAircraft(a: Aircraft): AircraftRig {
  const m = a.model;
  const L = m.length;
  const R = radiusOf(m);
  const ws = m.widthScale ?? 1;
  const hs = m.heightScale ?? 1;
  const zAt = (fromNose: number) => -L / 2 + fromNose;
  const rAt = (fromNose: number) => fuselageRadius(m, Math.min(1, Math.max(0, fromNose / L))) * R;

  const tex = getPanelTexture();
  const skin = new THREE.MeshStandardMaterial({
    color: m.paint.base,
    metalness: m.paint.metalness ?? 0.35,
    roughness: m.paint.roughness ?? 0.55,
    map: tex,
  });
  const accent = new THREE.MeshStandardMaterial({ color: m.paint.accent, metalness: 0.3, roughness: 0.5, map: tex });
  const dark = new THREE.MeshStandardMaterial({ color: '#1c1f22', metalness: 0.6, roughness: 0.45 });
  const hole = new THREE.MeshBasicMaterial({ color: '#050607' });
  const nozzleMat = new THREE.MeshStandardMaterial({ color: '#3a3633', metalness: 0.9, roughness: 0.35 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#16242f',
    metalness: 0.1,
    roughness: 0.04,
    clearcoat: 1,
    transparent: true,
    opacity: m.canopy.bubble ? 0.78 : 0.88,
    envMapIntensity: 1.6,
  });

  const root = new THREE.Group();
  root.name = a.id;
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, name?: string) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (name) mesh.name = name;
    root.add(mesh);
    return mesh;
  };

  // Fuselage (+ darker radome on modern jets)
  add(buildFuselage(m), skin, 'fuselage');
  if (m.propulsion === 'jet' && (m.intake === 'side' || m.intake === 'chin' || m.intake === 'belly')) {
    const radome = buildFuselage(m, 0, m.nose * 0.55);
    radome.scale(1.004, 1.004, 1.0);
    add(radome, accent, 'radome');
  }

  // Canopy
  {
    // Teardrop canopy: steep windscreen at the front, long taper behind the pilot
    const halfW = Math.min(R * 0.5, 0.5);
    const len = m.canopy.length;
    const pts: THREE.Vector2[] = [];
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const t = i / n; // 0 = rear, 1 = front
      const u = 1 - t;
      const r = u < 0.36 ? Math.pow(Math.sin((u / 0.36) * (Math.PI / 2)), 0.65) : Math.pow(Math.cos(((u - 0.36) / 0.64) * (Math.PI / 2)), 0.85);
      pts.push(new THREE.Vector2(Math.max(0.002, r * halfW), t * len));
    }
    const geo = new THREE.LatheGeometry(pts, 28, -Math.PI / 2, Math.PI);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, len / 2);
    geo.scale(1, m.canopy.height / halfW, 1);
    const mesh = add(geo, glass, 'canopy');
    mesh.position.set(0, rAt(m.canopy.z) * hs * 0.8, zAt(m.canopy.z));
    mesh.castShadow = false;
  }

  // Wings, tailplanes, canards: thin airfoil sections
  const thickness = m.propulsion === 'prop' ? 0.13 : 0.055;
  const placeSurface = (s: SurfaceSpec, ratio: number, mat: THREE.Material, name: string) => {
    for (const side of [1, -1] as const) {
      const mesh = add(buildHalfSurface(s, side, ratio), mat, `${name}_${side > 0 ? 'R' : 'L'}`);
      mesh.position.set(0, (s.y ?? 0) * R, zAt(s.z));
    }
  };
  placeSurface(m.wing, thickness, skin, 'wing');
  if (m.hstab) placeSurface(m.hstab, thickness * 0.9, skin, 'hstab');
  if (m.canard) placeSurface(m.canard, thickness * 0.8, skin, 'canard');

  // Leading-edge root extensions
  if (m.lerx) {
    const fw = R * ws;
    const tanS = Math.tan(m.wing.sweep * DEG);
    for (const side of [1, -1] as const) {
      const outX = fw + m.lerx.width;
      const shape = new THREE.Shape([
        new THREE.Vector2(side * fw * 0.4, -m.lerx.length),
        new THREE.Vector2(side * outX, tanS * outX),
        new THREE.Vector2(0, tanS * outX),
      ]);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false });
      geo.rotateX(Math.PI / 2);
      geo.translate(0, 0.03, 0);
      const mesh = add(geo, skin, 'lerx');
      mesh.position.set(0, (m.wing.y ?? 0) * R, zAt(m.wing.z));
    }
  }

  // Fins
  {
    const f = m.fin;
    const topY = (z: number) => rAt(z) * hs * 0.72;
    const finTc = m.propulsion === 'prop' ? 0.1 : 0.055;
    if (f.count === 1) {
      const mesh = add(buildFin(f, finTc), skin, 'fin');
      mesh.position.set(0, topY(f.z) + (f.y ?? 0), zAt(f.z));
    } else {
      for (const side of [1, -1] as const) {
        const mesh = add(buildFin(f, finTc), skin, `fin_${side}`);
        mesh.rotation.z = -side * (f.cant ?? 0) * DEG;
        mesh.position.set((side * (f.spacing ?? 2)) / 2, topY(f.z) * 0.8 + (f.y ?? 0), zAt(f.z));
      }
    }
  }

  // Intakes
  /** Rounded, raked intake duct that tapers back into the fuselage. Front cap = dark mouth. */
  const intakeBox = (w: number, h: number, len: number, x: number, y: number, z: number, rake = 0.45) => {
    const r = Math.min(w, h) * 0.32;
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    shape.lineTo(w / 2, h / 2 - r);
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    shape.lineTo(-w / 2 + r, h / 2);
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    shape.lineTo(-w / 2, -h / 2 + r);
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false, curveSegments: 5, steps: 6 });
    const p = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const pz = p.getZ(i);
      const k = 1 - 0.55 * smooth(len * 0.35, len, pz);
      const py = p.getY(i);
      p.setX(i, p.getX(i) * k);
      p.setY(i, py * k);
      if (pz < 1e-4) p.setZ(i, -(py / h) * h * rake);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, [hole, skin]);
    mesh.castShadow = true;
    mesh.name = 'intake';
    mesh.position.set(x, y, z);
    root.add(mesh);
  };
  if (m.intake === 'nose' || m.intake === 'nose-cone') {
    const mouthR = fuselageRadius(m, 0) * R;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(mouthR * 0.92, 28), hole);
    disc.rotation.y = Math.PI;
    disc.scale.set(ws, hs, 1);
    disc.position.z = zAt(0.08);
    root.add(disc);
    if (m.intake === 'nose-cone') {
      const cone = new THREE.ConeGeometry(mouthR * 0.55, mouthR * 2.2, 24);
      cone.rotateX(-Math.PI / 2);
      add(cone, dark, 'shockcone').position.z = zAt(0.1);
    }
  } else if (m.intake === 'side') {
    const z0 = L * (m.propulsion === 'jet' ? 0.27 : 0.3);
    const len = L * 0.3;
    for (const side of [1, -1]) {
      intakeBox(R * 0.5, R * 0.95, len, side * (rAt(z0 + len * 0.3) * ws * 0.92 + R * 0.12), -R * 0.12 * hs, zAt(z0), 0.25);
    }
  } else if (m.intake === 'chin') {
    intakeBox(R * 1.0, R * 0.55, L * 0.26, 0, -rAt(L * 0.35) * hs * 0.82, zAt(L * 0.3), -0.35);
  } else if (m.intake === 'belly') {
    if (m.propulsion === 'prop') {
      intakeBox(R * 0.7, R * 0.5, L * 0.22, 0, -R * hs * 0.98, zAt(L * 0.42), -0.3);
    } else {
      const sp = (m.engineSpacing ?? R) / 2;
      for (const side of [1, -1]) intakeBox(R * 0.7, R * 0.62, L * 0.28, side * sp, -R * hs * 0.8, zAt(L * 0.33), -0.5);
    }
  }

  // Engines
  const flames: THREE.Mesh[] = [];
  const flameMaterials: THREE.MeshBasicMaterial[] = [];
  let propeller: THREE.Object3D | undefined;
  let propDisc: THREE.Mesh | undefined;
  if (m.propulsion === 'jet') {
    const nr = m.nozzleRadius ?? R * 0.5;
    const xs = m.engines === 2 ? [(m.engineSpacing ?? 1) / 2, -(m.engineSpacing ?? 1) / 2] : [0];
    const podded = m.engines === 2 && ws > 1.4;
    const outer = new THREE.MeshBasicMaterial({
      color: '#ff7a1a',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const inner = outer.clone();
    inner.color.set('#ffe7b0');
    const heat = new THREE.MeshBasicMaterial({ color: '#ff5a1a', toneMapped: false });
    flameMaterials.push(outer, inner, heat);
    for (const x of xs) {
      const y = podded ? -R * hs * 0.25 : 0;
      if (podded) {
        const nac = new THREE.CylinderGeometry(nr * 1.18, nr * 1.25, L * 0.5, 20);
        nac.rotateX(Math.PI / 2);
        add(nac, skin, 'nacelle').position.set(x, y, L / 2 - L * 0.25 - 0.3);
      }
      const nozzle = new THREE.CylinderGeometry(nr * 0.9, nr, 0.9, m.facets ? 8 : 20, 1, true);
      nozzle.rotateX(Math.PI / 2);
      const nm = add(nozzle, nozzleMat, 'nozzle');
      nm.material = nozzleMat;
      (nm.material as THREE.Material).side = THREE.DoubleSide;
      nm.position.set(x, y, L / 2 + 0.1);
      const back = new THREE.Mesh(new THREE.CircleGeometry(nr * 0.85, 20), heat);
      back.position.set(x, y, L / 2 - 0.1);
      root.add(back);
      for (const [mat, rr] of [
        [outer, 0.85],
        [inner, 0.45],
      ] as const) {
        const cone = new THREE.ConeGeometry(nr * rr, 1, 20, 1, true);
        cone.translate(0, 0.5, 0);
        cone.rotateX(Math.PI / 2);
        const fm = new THREE.Mesh(cone, mat);
        fm.position.set(x, y, L / 2 + 0.5);
        fm.scale.set(1, 1, 0.001);
        fm.name = 'flame';
        fm.renderOrder = 10;
        root.add(fm);
        flames.push(fm);
      }
    }
  } else if (m.propeller) {
    const spinner = new THREE.ConeGeometry(R * 0.42, R * 1.1, 20);
    spinner.rotateX(-Math.PI / 2);
    add(spinner, accent, 'spinner').position.z = zAt(-R * 0.45);
    propeller = new THREE.Group();
    propeller.name = 'propeller';
    propeller.position.z = zAt(-0.2);
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.6 });
    for (let i = 0; i < m.propeller.blades; i++) {
      const blade = new THREE.BoxGeometry(0.2, m.propeller.diameter / 2, 0.05);
      blade.translate(0, m.propeller.diameter / 4, 0);
      const bm = new THREE.Mesh(blade, bladeMat);
      bm.rotation.z = (i * Math.PI * 2) / m.propeller.blades;
      bm.rotation.y = 0.35;
      bm.castShadow = true;
      propeller.add(bm);
    }
    root.add(propeller);
    propDisc = new THREE.Mesh(
      new THREE.CircleGeometry(m.propeller.diameter / 2, 40),
      new THREE.MeshBasicMaterial({ color: '#202020', transparent: true, opacity: 0, depthWrite: false }),
    );
    propDisc.position.z = zAt(-0.22);
    root.add(propDisc);
  }

  // Wingtip missiles
  if (m.wingtipMissiles) {
    const w = m.wing;
    const half = w.span / 2;
    const tipZ = zAt(w.z + Math.tan(w.sweep * DEG) * half);
    const missileMat = new THREE.MeshStandardMaterial({ color: '#e9ebe6', roughness: 0.5 });
    for (const side of [1, -1]) {
      const body = new THREE.CylinderGeometry(0.065, 0.065, 2.9, 10);
      body.rotateX(Math.PI / 2);
      const mm = add(body, missileMat, 'missile');
      mm.position.set(side * (half + 0.08), (w.y ?? 0) * R + Math.tan((w.dihedral ?? 0) * DEG) * half, tipZ + w.tip * 0.5);
      const nose = new THREE.ConeGeometry(0.065, 0.3, 10);
      nose.rotateX(-Math.PI / 2);
      add(nose, missileMat).position.set(mm.position.x, mm.position.y, mm.position.z - 1.6);
    }
  }

  // National markings: upper wings + rear fuselage sides
  const marking = COUNTRIES[a.markings].marking;
  {
    const w = m.wing;
    const half = w.span / 2;
    const eta = 0.68;
    const tanS = Math.tan(w.sweep * DEG);
    const chord = w.root + (w.tip - w.root) * eta;
    const d = Math.min(Math.max(chord * 0.55, 0.55), 1.5, half * 0.45);
    const dih = Math.tan((w.dihedral ?? 0) * DEG);
    const topY = (w.y ?? 0) * R + surfaceTopAt(w, thickness, eta);
    for (const side of [1, -1]) {
      const g = markingMesh(marking, d);
      g.rotation.x = -Math.PI / 2;
      g.position.set(side * half * eta, topY + half * eta * dih + 0.01, zAt(w.z + tanS * half * eta + chord * 0.5));
      root.add(g);
    }
    const fz = L * 0.66;
    const fd = Math.min(rAt(fz) * hs * 1.1, 1.1);
    for (const side of [1, -1]) {
      const g = markingMesh(marking, fd);
      g.rotation.y = (side * Math.PI) / 2;
      g.position.set(side * (rAt(fz) * ws + 0.012), 0, zAt(fz));
      root.add(g);
    }
  }

  return { root, propeller, propDisc, flames, flameMaterials };
}

/** Update animated parts. throttle 0..1, ab 0..1, propAngle in radians. */
export function animateRig(rig: AircraftRig, throttle: number, ab: number, propAngle: number, time: number) {
  if (rig.propeller) {
    rig.propeller.rotation.z = propAngle * 6;
    if (rig.propDisc) (rig.propDisc.material as THREE.MeshBasicMaterial).opacity = 0.08 + throttle * 0.12;
  }
  if (rig.flames.length) {
    const flicker = 0.92 + Math.sin(time * 61) * 0.04 + Math.sin(time * 37) * 0.04;
    const dryGlow = Math.max(0, throttle - 0.6) * 0.6;
    const len = (0.4 + dryGlow * 1.2 + ab * 5.5) * flicker;
    const [outer, inner, heat] = rig.flameMaterials;
    outer.opacity = Math.min(1, 0.15 * dryGlow + ab * 0.75);
    inner.opacity = Math.min(1, 0.25 * dryGlow + ab * 0.95);
    outer.color.setHSL(0.07 - ab * 0.03, 1, 0.55);
    heat.color.setRGB(0.6 + throttle * 0.6 + ab * 2, 0.25 + ab * 0.8, 0.1 + ab * 0.3);
    rig.flames.forEach((f, i) => f.scale.set(1, 1, len * (i % 2 ? 0.7 : 1)));
  }
}

export interface CockpitAnchor {
  /** Pilot eye position in aircraft-local coordinates. */
  eye: THREE.Vector3;
  /** Canopy sill height relative to the eye (negative). */
  sill: number;
  /** Fuselage half-width at the cockpit. */
  halfWidth: number;
  /** Canopy half-width and height. */
  canopyHalfWidth: number;
  canopyHeight: number;
  canopyLength: number;
  /** Canopy centre z relative to the eye. */
  canopyCenter: number;
}

/** Where the pilot sits, derived from the same fuselage profile as the external model. */
export function cockpitAnchor(a: Aircraft): CockpitAnchor {
  const m = a.model;
  const L = m.length;
  const R = radiusOf(m);
  const hs = m.heightScale ?? 1;
  const ws = m.widthScale ?? 1;
  const r = fuselageRadius(m, Math.min(1, Math.max(0, m.canopy.z / L))) * R;
  const base = r * hs * 0.8;
  const center = -L / 2 + m.canopy.z;
  const eyeY = base + m.canopy.height * 0.55;
  const eyeZ = center + m.canopy.length * 0.08;
  return {
    eye: new THREE.Vector3(0, eyeY, eyeZ),
    sill: base - eyeY,
    halfWidth: Math.max(0.42, r * ws),
    canopyHalfWidth: Math.min(R * 0.5, 0.5),
    canopyHeight: m.canopy.height,
    canopyLength: m.canopy.length,
    canopyCenter: center - eyeZ,
  };
}
