import { describe, expect, it } from 'vitest';
import { buildDetail, buildTerrainChunk } from './chunkBuilder';
import { SETTLE_CELL, settlementInCell, terrainHeight } from './terrainHeight';

const allFinite = (a: ArrayLike<number>) => {
  for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false;
  return true;
};

describe('terrain chunks', () => {
  it.each([64, 32, 16])('builds a finite, well-indexed mesh at %i segments', (seg) => {
    const c = buildTerrainChunk(1, -2, seg);
    expect(allFinite(c.positions)).toBe(true);
    expect(allFinite(c.normals)).toBe(true);
    expect(allFinite(c.colors)).toBe(true);
    const verts = c.positions.length / 3;
    expect(c.index.length % 3).toBe(0);
    for (const i of c.index) expect(i).toBeLessThan(verts);
  });

  it('is deterministic', () => {
    const a = buildTerrainChunk(3, 4, 32);
    const b = buildTerrainChunk(3, 4, 32);
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
  });
});

describe('detail', () => {
  it('produces finite instance matrices', () => {
    for (let cx = -2; cx <= 2; cx++) {
      const d = buildDetail(cx, 0);
      for (const set of [d.conifers, d.broadleaf, d.walls, d.roofs]) {
        expect(allFinite(set.matrices.subarray(0, set.count * 16))).toBe(true);
        expect(allFinite(set.colors.subarray(0, set.count * 3))).toBe(true);
      }
    }
  });

  it('places settlements on flattened ground', () => {
    let found = 0;
    for (let i = -6; i <= 6 && found < 5; i++) {
      for (let j = -6; j <= 6 && found < 5; j++) {
        const s = settlementInCell(i, j);
        if (!s) continue;
        found++;
        expect(Math.abs(terrainHeight(s.x, s.z) - s.y)).toBeLessThan(2);
        expect(Math.abs(s.x - (i + 0.5) * SETTLE_CELL)).toBeLessThan(SETTLE_CELL);
      }
    }
    expect(found).toBeGreaterThan(0);
  });
});
