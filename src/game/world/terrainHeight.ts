import { createNoise2D } from 'simplex-noise';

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

const rng = mulberry32(1947);
const nContinent = createNoise2D(rng);
const nRidge = createNoise2D(rng);
const nHills = createNoise2D(rng);
const nRiver = createNoise2D(rng);
const nDetail = createNoise2D(rng);

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export const SEA_LEVEL = 0;

/** Terrain elevation in metres at world (x, z). Deterministic, so the CPU and GPU see the same world. */
export function terrainHeight(x: number, z: number): number {
  // Continental shape
  const c =
    nContinent(x * 0.000028, z * 0.000028) * 0.7 + nContinent(x * 0.00007 + 31.7, z * 0.00007 - 12.1) * 0.3;

  // Ridged mountains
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

  // Carve river valleys
  const river = Math.abs(nRiver(x * 0.000055, z * 0.000055));
  const carve = smooth(0.0, 0.09, river);
  const valleyFloor = 30 + c * 160;
  h = valleyFloor + (h - valleyFloor) * (0.15 + 0.85 * carve);

  // Fine detail
  h += nDetail(x * 0.004, z * 0.004) * 6;
  return h;
}

/** Ground or sea surface, whichever is higher. */
export function groundHeight(x: number, z: number): number {
  return Math.max(SEA_LEVEL, terrainHeight(x, z));
}
