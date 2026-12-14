import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { COURSES } from '../../content/courses';
import { groundHeight } from '../world/terrainHeight';
import { checkGate, generateCourse, scoreCourse, type Gate } from './course';

describe('course generation', () => {
  it('is deterministic and keeps every gate above the ground', () => {
    for (const def of COURSES) {
      const a = generateCourse(def, groundHeight);
      const b = generateCourse(def, groundHeight);
      expect(a.gates.length).toBe(def.gates);
      expect(a.gates[3].pos.equals(b.gates[3].pos)).toBe(true);
      for (const g of a.gates) {
        expect(g.pos.y - groundHeight(g.pos.x, g.pos.z), `${def.id} gate ${g.index}`).toBeGreaterThan(80);
      }
      expect(a.gates.at(-1)!.finish).toBe(true);
    }
  });
});

describe('gate crossing', () => {
  const gate: Gate = { index: 0, pos: new Vector3(0, 100, 0), normal: new Vector3(0, 0, -1), radius: 50, finish: false };

  it('detects a pass through the ring', () => {
    const ev = checkGate(new Vector3(10, 100, 5), new Vector3(10, 100, -5), gate);
    expect(ev?.kind).toBe('pass');
    if (ev?.kind === 'pass') expect(ev.accuracy).toBeCloseTo(0.8, 2);
  });

  it('detects a miss beside the ring', () => {
    expect(checkGate(new Vector3(80, 100, 5), new Vector3(80, 100, -5), gate)?.kind).toBe('miss');
  });

  it('ignores flight that does not cross the plane', () => {
    expect(checkGate(new Vector3(0, 100, 20), new Vector3(0, 100, 10), gate)).toBeNull();
  });
});

describe('scoring', () => {
  it('awards gold for a clean, fast run', () => {
    const r = scoreCourse({ finished: true, timeS: 80, parS: 100, passed: 10, missed: 0, accuracySum: 8, realistic: false });
    expect(r.medal).toBe('gold');
    expect(r.score).toBe(5000 + 1200 + 1500 + 500);
  });
  it('gives no medal when the run is not finished', () => {
    expect(scoreCourse({ finished: false, timeS: 50, parS: 100, passed: 3, missed: 0, accuracySum: 2, realistic: false }).medal).toBeNull();
  });
});
