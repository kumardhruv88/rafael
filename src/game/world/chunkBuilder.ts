import {
  CHUNK,
  coniferBias,
  forestDensity,
  hash2,
  mulberry32,
  nearestSettlement,
  newRaw,
  rawSample,
  SETTLE_CELL,
  settlementInCell,
  smooth,
  terrainColor,
  terrainHeight,
  type Settlement,
} from './terrainHeight';

/** Pure chunk generation. Runs inside Web Workers and returns transferable typed arrays. */

export interface TerrainChunkData {
  cx: number;
  cz: number;
  seg: number;
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  index: Uint32Array;
  water: { positions: Float32Array; uvs: Float32Array; index: Uint32Array } | null;
}

const SKIRT = 70;
export const WATER_UV_SCALE = 1 / 80;

export function buildTerrainChunk(cx: number, cz: number, seg: number): TerrainChunkData {
  const n = seg + 1;
  const step = CHUNK / seg;
  const x0 = cx * CHUNK;
  const z0 = cz * CHUNK;
  const W = n + 2;
  const hs = new Float32Array(W * W);
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) hs[(j + 1) * W + (i + 1)] = terrainHeight(x0 + i * step, z0 + j * step);
  const H = (i: number, j: number) => hs[(j + 1) * W + (i + 1)];

  const vCount = n * n + 4 * n;
  const positions = new Float32Array(vCount * 3);
  const normals = new Float32Array(vCount * 3);
  const colors = new Float32Array(vCount * 3);
  const channel = new Float32Array(n * n);
  const floor = new Float32Array(n * n);
  const raw = newRaw();
  const rgb: [number, number, number] = [0, 0, 0];

  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const v = j * n + i;
      const k = v * 3;
      const h = H(i, j);
      const wx = x0 + i * step;
      const wz = z0 + j * step;
      positions[k] = i * step;
      positions[k + 1] = h;
      positions[k + 2] = j * step;
      let nx = H(i - 1, j) - H(i + 1, j);
      let ny = 2 * step;
      let nz = H(i, j - 1) - H(i, j + 1);
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      normals[k] = nx;
      normals[k + 1] = ny;
      normals[k + 2] = nz;
      rawSample(wx, wz, raw);
      channel[v] = raw.channel;
      floor[v] = raw.floor;
      terrainColor(wx, wz, h, 1 - ny, raw, rgb);
      colors[k] = rgb[0];
      colors[k + 1] = rgb[1];
      colors[k + 2] = rgb[2];
    }
  }

  // Grid triangles + skirts (hide cracks between chunks at different detail levels)
  const idx: number[] = [];
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * n + i;
      const b = a + 1;
      const d = a + n;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const edges: number[][] = [[], [], [], []];
  for (let t = 0; t < n; t++) {
    edges[0].push(t); // z = 0
    edges[1].push((n - 1) * n + t); // z = max
    edges[2].push(t * n); // x = 0
    edges[3].push(t * n + n - 1); // x = max
  }
  let sv = n * n;
  for (const edge of edges) {
    const start = sv;
    for (const v of edge) {
      positions.set([positions[v * 3], positions[v * 3 + 1] - SKIRT, positions[v * 3 + 2]], sv * 3);
      normals.set(normals.subarray(v * 3, v * 3 + 3), sv * 3);
      colors.set(colors.subarray(v * 3, v * 3 + 3), sv * 3);
      sv++;
    }
    for (let t = 0; t < edge.length - 1; t++) {
      const a = edge[t];
      const b = edge[t + 1];
      const a2 = start + t;
      const b2 = start + t + 1;
      // both windings, so the skirt shows from either side
      idx.push(a, a2, b, b, a2, b2, a, b, a2, b, b2, a2);
    }
  }

  // River water surface
  let water: TerrainChunkData['water'] = null;
  const wIdx: number[] = [];
  for (let j = 0; j < seg; j++) {
    for (let i = 0; i < seg; i++) {
      const a = j * n + i;
      const b = a + 1;
      const d = a + n;
      const e = d + 1;
      const ch = Math.max(channel[a], channel[b], channel[d], channel[e]);
      const fl = Math.min(floor[a], floor[b], floor[d], floor[e]);
      if (ch > 0.3 && fl - 3 > 1.5) wIdx.push(a, d, b, b, d, e);
    }
  }
  if (wIdx.length) {
    const wp = new Float32Array(n * n * 3);
    const wuv = new Float32Array(n * n * 2);
    for (let v = 0; v < n * n; v++) {
      wp[v * 3] = positions[v * 3];
      wp[v * 3 + 1] = floor[v] - 3;
      wp[v * 3 + 2] = positions[v * 3 + 2];
      wuv[v * 2] = (x0 + positions[v * 3]) * WATER_UV_SCALE;
      wuv[v * 2 + 1] = (z0 + positions[v * 3 + 2]) * WATER_UV_SCALE;
    }
    water = { positions: wp, uvs: wuv, index: new Uint32Array(wIdx) };
  }

  return { cx, cz, seg, positions, normals, colors, index: new Uint32Array(idx), water };
}

// ───────────────────────── Detail: trees and buildings ─────────────────────────
export interface InstanceSet {
  matrices: Float32Array;
  colors: Float32Array;
  count: number;
}

export interface DetailData {
  cx: number;
  cz: number;
  conifers: InstanceSet;
  broadleaf: InstanceSet;
  walls: InstanceSet;
  roofs: InstanceSet;
}

class Builder {
  m: number[] = [];
  c: number[] = [];
  count = 0;
  constructor(private max: number) {}
  /** Column-major matrix: rotation about Y, then scale, then translation. */
  push(x: number, y: number, z: number, rotY: number, sx: number, sy: number, sz: number, rgb: [number, number, number]) {
    if (this.count >= this.max) return;
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    this.m.push(c * sx, 0, -s * sx, 0, 0, sy, 0, 0, s * sz, 0, c * sz, 0, x, y, z, 1);
    this.c.push(rgb[0], rgb[1], rgb[2]);
    this.count++;
  }
  done(): InstanceSet {
    return { matrices: new Float32Array(this.m), colors: new Float32Array(this.c), count: this.count };
  }
}

const hexRgb = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  const f = (v: number) => Math.pow(v / 255, 2.2);
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
};
const PAL = {
  village: ['#e2d6bd', '#eee6d4', '#d2bd98', '#f1ede4', '#c4ab84', '#ddcaa6', '#e9d7b0', '#d6b48e'].map(hexRgb),
  town: ['#e3d6bd', '#d4cdc2', '#dfbf9f', '#c6ccd0', '#ece5d8', '#c9bba2', '#b2bcc1', '#e8cfa8'].map(hexRgb),
  city: ['#a3acb4', '#c0c6cc', '#8a95a0', '#d0cbc1', '#98a4b1', '#b2bec9', '#7c8894', '#d8d4cc'].map(hexRgb),
  roof: ['#9a5236', '#ad6140', '#7a4330', '#8a7a68', '#666666', '#b0703f'].map(hexRgb),
};

function addSettlement(s: Settlement, walls: Builder, roofs: Builder) {
  const r = mulberry32(s.seed);
  const block = s.kind === 'village' ? 46 : s.kind === 'town' ? 70 : 96;
  const road = s.kind === 'city' ? 16 : 10;
  const lot = (block - road) / 2;
  const ca = Math.cos(s.angle);
  const sa = Math.sin(s.angle);
  const N = Math.ceil(s.r / block);
  const palette = PAL[s.kind];
  for (let bi = -N; bi <= N; bi++) {
    for (let bj = -N; bj <= N; bj++) {
      for (let li = 0; li < 2; li++) {
        for (let lj = 0; lj < 2; lj++) {
          const lx = bi * block - block / 2 + road / 2 + (li + 0.5) * lot;
          const lz = bj * block - block / 2 + road / 2 + (lj + 0.5) * lot;
          const d = Math.hypot(lx, lz) / s.r;
          if (d > 1) continue;
          if (r() > (1 - smooth(0.5, 1, d)) * 0.95) continue;
          const x = s.x + lx * ca - lz * sa;
          const z = s.z + lx * sa + lz * ca;
          const y = terrainHeight(x, z);
          if (y < 1.5) continue;
          const col = palette[Math.floor(r() * palette.length)];
          const rot = -s.angle;
          if (s.kind === 'village') {
            const w = 7 + r() * 6;
            const dd = 8 + r() * 7;
            const h = 3.5 + r() * 3.5;
            walls.push(x, y - 1.5, z, rot, w, h + 1.5, dd, col);
            roofs.push(x, y + h, z, rot, w * 1.08, 2.2 + r() * 1.6, dd * 1.08, PAL.roof[Math.floor(r() * PAL.roof.length)]);
          } else if (s.kind === 'town') {
            const w = Math.min(lot - 4, 10 + r() * 16);
            const dd = Math.min(lot - 4, 10 + r() * 16);
            const tall = d < 0.3 && r() < 0.35;
            const h = tall ? 18 + r() * 22 : 6 + r() * 12;
            walls.push(x, y - 1.5, z, rot, w, h + 1.5, dd, col);
            if (!tall && r() < 0.35) roofs.push(x, y + h, z, rot, w * 1.06, 3 + r() * 2, dd * 1.06, PAL.roof[Math.floor(r() * PAL.roof.length)]);
          } else {
            const core = 1 - d;
            const w = Math.min(lot - 4, 16 + r() * 22);
            const dd = Math.min(lot - 4, 16 + r() * 22);
            const h = 10 + r() * 14 + Math.pow(core, 2.2) * r() * 200;
            walls.push(x, y - 1.5, z, rot, w, h + 1.5, dd, col);
          }
        }
      }
    }
  }
}

const raw2 = newRaw();
export function buildDetail(cx: number, cz: number): DetailData {
  const x0 = cx * CHUNK;
  const z0 = cz * CHUNK;
  const rnd = mulberry32(hash2(cx, cz) ^ 0x51ed27);
  const conifers = new Builder(7000);
  const broadleaf = new Builder(7000);

  const step = 34;
  const cells = CHUNK / step;
  for (let gz = 0; gz < cells; gz++) {
    for (let gx = 0; gx < cells; gx++) {
      const x = x0 + (gx + rnd()) * step;
      const z = z0 + (gz + rnd()) * step;
      const f = forestDensity(x, z);
      if (f < 0.1 || rnd() > smooth(0.1, 0.45, f) * 0.92) continue;
      if (rawSample(x, z, raw2).channel > 0.15) continue;
      const h = terrainHeight(x, z);
      if (h < 6 || h > 2350) continue;
      const slope = Math.max(Math.abs(terrainHeight(x + 6, z) - h), Math.abs(terrainHeight(x, z + 6) - h)) / 6;
      if (slope > 0.85) continue;
      const near = nearestSettlement(x, z, 3);
      if (near && (near.d < near.s.r * 1.1 || rnd() < 0.8)) continue;
      const conifer = h > 900 || coniferBias(x, z) > 0.15;
      const g = 0.75 + rnd() * 0.5;
      const tint: [number, number, number] = conifer ? [0.55 * g, 0.75 * g, 0.55 * g] : [0.7 * g, 0.85 * g, 0.5 * g];
      const s = conifer ? 12 + rnd() * 14 : 9 + rnd() * 9;
      (conifer ? conifers : broadleaf).push(x - x0, h - 0.5, z - z0, rnd() * Math.PI * 2, s * (0.8 + rnd() * 0.3), s, s * (0.8 + rnd() * 0.3), tint);
    }
  }

  const walls = new Builder(9000);
  const roofs = new Builder(6000);
  const ci0 = Math.floor(x0 / SETTLE_CELL) - 1;
  const ci1 = Math.floor((x0 + CHUNK) / SETTLE_CELL) + 1;
  const cj0 = Math.floor(z0 / SETTLE_CELL) - 1;
  const cj1 = Math.floor((z0 + CHUNK) / SETTLE_CELL) + 1;
  for (let i = ci0; i <= ci1; i++) {
    for (let j = cj0; j <= cj1; j++) {
      const s = settlementInCell(i, j);
      if (s && Math.floor(s.x / CHUNK) === cx && Math.floor(s.z / CHUNK) === cz) addSettlement(s, walls, roofs);
    }
  }
  // Buildings were placed in world space; convert to chunk-local
  for (const b of [walls, roofs]) {
    for (let k = 0; k < b.count; k++) {
      b.m[k * 16 + 12] -= x0;
      b.m[k * 16 + 14] -= z0;
    }
  }

  return { cx, cz, conifers: conifers.done(), broadleaf: broadleaf.done(), walls: walls.done(), roofs: roofs.done() };
}
