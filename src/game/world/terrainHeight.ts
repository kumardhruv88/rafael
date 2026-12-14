import { createNoise2D } from 'simplex-noise';

/**
 * World generation: elevation, rivers, settlements, biome colours.
 * Pure and deterministic. It runs on the main thread (collision) and in workers (meshes),
 * and both see exactly the same world.
 */

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(i: number, j: number) {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

const rng = mulberry32(1947);
const nContinent = createNoise2D(rng);
const nRidge = createNoise2D(rng);
const nHills = createNoise2D(rng);
const nRiver = createNoise2D(rng);
const nDetail = createNoise2D(rng);
const nForest = createNoise2D(rng);
const nForest2 = createNoise2D(rng);

export const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export const SEA_LEVEL = 0;
export const CHUNK = 4000;

export interface RawSample {
  h: number;
  c: number;
  /** |river noise|: 0 at the river centre line */
  river: number;
  /** 0..1, 1 = in the river channel */
  channel: number;
  /** valley floor elevation (river water sits just below it) */
  floor: number;
}

export const newRaw = (): RawSample => ({ h: 0, c: 0, river: 1, channel: 0, floor: 0 });

/** Natural terrain before settlement flattening. */
export function rawSample(x: number, z: number, out: RawSample): RawSample {
  const c = nContinent(x * 0.000028, z * 0.000028) * 0.7 + nContinent(x * 0.00007 + 31.7, z * 0.00007 - 12.1) * 0.3;

  let ridge = 0;
  let amp = 1;
  let freq = 0.00011;
  let norm = 0;
  for (let i = 0; i < 5; i++) {
    const v = 1 - Math.abs(nRidge(x * freq, z * freq));
    ridge += v * v * amp;
    norm += amp;
    amp *= 0.48;
    freq *= 2.07;
  }
  ridge /= norm;

  const mountainMask = smooth(-0.1, 0.55, c);
  const hills = nHills(x * 0.00045, z * 0.00045) * 70 + nHills(x * 0.0012, z * 0.0012) * 22;
  let h = 90 + c * 420 + mountainMask * Math.pow(ridge, 1.6) * 3400 + hills * (0.4 + mountainMask);

  const river = Math.abs(nRiver(x * 0.000055, z * 0.000055));
  const carve = smooth(0.0, 0.09, river);
  const floor = 30 + c * 160;
  h = floor + (h - floor) * (0.15 + 0.85 * carve);
  const channel = 1 - smooth(0.007, 0.024, river);
  h -= 16 * channel;
  h += nDetail(x * 0.004, z * 0.004) * 6;

  out.h = h;
  out.c = c;
  out.river = river;
  out.channel = channel;
  out.floor = floor;
  return out;
}

// ───────────────────────── Settlements ─────────────────────────
export type SettlementKind = 'village' | 'town' | 'city';
export interface Settlement {
  x: number;
  z: number;
  y: number;
  r: number;
  kind: SettlementKind;
  angle: number;
  seed: number;
}

export const SETTLE_CELL = 7000;
const settleCache = new Map<number, Settlement | null>();
const sA = newRaw();
const sB = newRaw();

/** At most one settlement per 7 km cell, on flat land above water, off the river channel. */
export function settlementInCell(i: number, j: number): Settlement | null {
  const key = (i + 50000) * 100000 + (j + 50000);
  const hit = settleCache.get(key);
  if (hit !== undefined) return hit;
  const r = mulberry32(hash2(i, j) ^ 0x9e3779b9);
  let result: Settlement | null = null;
  if (r() < 0.82) {
    for (let attempt = 0; attempt < 6 && !result; attempt++) {
      const x = (i + 0.2 + 0.6 * r()) * SETTLE_CELL;
      const z = (j + 0.2 + 0.6 * r()) * SETTLE_CELL;
      const p = rawSample(x, z, sA);
      if (p.h < 14 || p.h > 800 || p.channel > 0.05) continue;
      const h0 = p.h;
      const hx = rawSample(x + 90, z, sB).h;
      const hz = rawSample(x, z + 90, sB).h;
      if (Math.max(Math.abs(hx - h0), Math.abs(hz - h0)) / 90 > 0.09) continue;
      const roll = r();
      const kind: SettlementKind = roll < 0.55 ? 'village' : roll < 0.88 ? 'town' : 'city';
      const radius = kind === 'village' ? 260 + r() * 160 : kind === 'town' ? 650 + r() * 350 : 1500 + r() * 700;
      result = { x, z, y: h0 + 0.5, r: radius, kind, angle: r() * Math.PI, seed: Math.floor(r() * 1e9) };
    }
  }
  settleCache.set(key, result);
  return result;
}

/** Nearest settlement within `factor × radius`, or null. */
export function nearestSettlement(x: number, z: number, factor = 4): { s: Settlement; d: number } | null {
  const ci = Math.floor(x / SETTLE_CELL);
  const cj = Math.floor(z / SETTLE_CELL);
  let best: { s: Settlement; d: number } | null = null;
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const s = settlementInCell(ci + di, cj + dj);
      if (!s) continue;
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < s.r * factor && (!best || d / s.r < best.d / best.s.r)) best = { s, d };
    }
  }
  return best;
}

const tA = newRaw();
/** Terrain elevation in metres, including flattened ground under settlements. */
export function terrainHeight(x: number, z: number): number {
  let h = rawSample(x, z, tA).h;
  const ci = Math.floor(x / SETTLE_CELL);
  const cj = Math.floor(z / SETTLE_CELL);
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const s = settlementInCell(ci + di, cj + dj);
      if (!s) continue;
      const dx = x - s.x;
      const dz = z - s.z;
      const R = s.r * 1.6;
      const d2 = dx * dx + dz * dz;
      if (d2 > R * R) continue;
      const w = 1 - smooth(s.r * 0.8, R, Math.sqrt(d2));
      h += (s.y - h) * w;
    }
  }
  return h;
}

/** Ground or sea surface, whichever is higher. */
export function groundHeight(x: number, z: number): number {
  return Math.max(SEA_LEVEL, terrainHeight(x, z));
}

/** 0..1 forest density. */
export function forestDensity(x: number, z: number) {
  return nForest(x * 0.00025, z * 0.00025) * 0.7 + nForest(x * 0.0011 + 5.3, z * 0.0011) * 0.3;
}
export function coniferBias(x: number, z: number) {
  return nForest2(x * 0.0008, z * 0.0008);
}

// ───────────────────────── Biome colours ─────────────────────────
type RGB = [number, number, number];
const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  // sRGB → linear, since vertex colours are treated as linear
  const f = (v: number) => Math.pow(v / 255, 2.2);
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
};
const C = {
  sand: hex('#c9b78f'),
  wetSand: hex('#9c8a68'),
  riverBank: hex('#5f5a44'),
  grassLow: hex('#6d8a45'),
  grassHigh: hex('#4d6a33'),
  forest: hex('#2f4a28'),
  rock: hex('#7a736b'),
  rockDark: hex('#57514c'),
  snow: hex('#f1f4f7'),
  paved: hex('#8c847a'),
  dusty: hex('#a8987c'),
  fields: [hex('#b4a860'), hex('#7e9a44'), hex('#8a7048'), hex('#c9b452'), hex('#5f7d38'), hex('#a39a74')],
};

const cell = (x: number, z: number, size: number) => {
  const s = Math.sin(Math.floor(x / size) * 12.9898 + Math.floor(z / size) * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

const lerp3 = (out: RGB, b: RGB, t: number) => {
  out[0] += (b[0] - out[0]) * t;
  out[1] += (b[1] - out[1]) * t;
  out[2] += (b[2] - out[2]) * t;
};

/** Biome colour at a point (linear RGB written into out). */
export function terrainColor(x: number, z: number, h: number, slope: number, raw: RawSample, out: RGB): RGB {
  const n = cell(x, z, 90);
  if (h < 3) {
    out[0] = C.wetSand[0];
    out[1] = C.wetSand[1];
    out[2] = C.wetSand[2];
    return out;
  }
  out[0] = C.grassLow[0];
  out[1] = C.grassLow[1];
  out[2] = C.grassLow[2];
  lerp3(out, C.grassHigh, Math.min(1, h / 1100));

  // Settlements: paved centres and patchwork farmland around them
  const near = h < 1000 ? nearestSettlement(x, z, 4) : null;
  if (near) {
    const k = near.d / near.s.r;
    if (k < 1.05) {
      lerp3(out, near.s.kind === 'village' ? C.dusty : C.paved, (1 - smooth(0.75, 1.05, k)) * (0.75 + n * 0.25));
    } else if (slope < 0.2) {
      const ca = Math.cos(near.s.angle);
      const sa = Math.sin(near.s.angle);
      const fx = x * ca + z * sa;
      const fz = -x * sa + z * ca;
      const f = cell(fx, fz * 1.7, 160);
      lerp3(out, C.fields[Math.floor(f * C.fields.length)], (1 - smooth(2.2, 4, k)) * 0.85);
    }
  }

  const forest = forestDensity(x, z);
  if (forest > 0.1 && h < 2300 && (!near || near.d > near.s.r * 1.1)) lerp3(out, C.forest, smooth(0.1, 0.4, forest) * 0.85);

  const rockiness = Math.min(1, Math.max(0, (slope - 0.5) * 2.2) + Math.max(0, (h - 1700) / 700));
  if (rockiness > 0) {
    const rk: RGB = [C.rock[0], C.rock[1], C.rock[2]];
    lerp3(rk, C.rockDark, n);
    lerp3(out, rk, rockiness);
  }
  const snowLine = 2200 + n * 250;
  if (h > snowLine && slope < 0.85) lerp3(out, C.snow, Math.min(1, (h - snowLine) / 220) * (1 - slope * 0.5));

  if (raw.channel > 0.05) lerp3(out, C.riverBank, smooth(0.05, 0.5, raw.channel));
  if (h < 22) lerp3(out, C.sand, 1 - smooth(3, 22, h));
  return out;
}
