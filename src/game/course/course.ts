import { Vector3 } from 'three';
import type { Aircraft, CourseDef } from '../../content/types';
import { mulberry32 } from '../world/terrainHeight';

export interface Gate {
  index: number;
  pos: Vector3;
  normal: Vector3;
  radius: number;
  finish: boolean;
}

export interface Course {
  def: CourseDef;
  gates: Gate[];
  spawn: { pos: Vector3; headingRad: number };
  lengthM: number;
}

const DEG = Math.PI / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** heading 0 = north (−Z), increasing clockwise. */
export const headingVector = (h: number) => new Vector3(Math.sin(h), 0, -Math.cos(h));

/**
 * Generate a gate course that follows low ground (valleys) and keeps every leg clear of terrain.
 */
export function generateCourse(def: CourseDef, heightAt: (x: number, z: number) => number): Course {
  const rnd = mulberry32(def.seed);
  let heading = rnd() * Math.PI * 2;
  const p = new Vector3(def.start[0], 0, def.start[1]);
  const clearance = () => lerp(def.clearanceM[0], def.clearanceM[1], rnd());
  const minAlt = 120;

  const legClearY = (a: Vector3, bx: number, bz: number) => {
    let m = -Infinity;
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      m = Math.max(m, heightAt(lerp(a.x, bx, t), lerp(a.z, bz, t)));
    }
    return m;
  };

  p.y = Math.max(minAlt, heightAt(p.x, p.z) + clearance());
  const spawnDir = headingVector(heading);
  const spawnPos = p.clone().addScaledVector(spawnDir, -2200);
  spawnPos.y = Math.max(p.y, legClearY(spawnPos, p.x, p.z) + 250);

  const gates: Gate[] = [];
  let prev = spawnPos.clone();
  let lengthM = 0;
  const cur = p.clone();

  for (let i = 0; i < def.gates; i++) {
    if (i > 0) {
      // Try a few headings and prefer the lowest ground: the course follows valleys
      let best: { h: number; x: number; z: number; ground: number } | null = null;
      const dist = lerp(def.spacingM[0], def.spacingM[1], rnd());
      for (let c = 0; c < 4; c++) {
        const h = heading + (rnd() * 2 - 1) * def.maxTurnDeg * DEG;
        const d = headingVector(h);
        const x = prev.x + d.x * dist;
        const z = prev.z + d.z * dist;
        const ground = Math.max(0, heightAt(x, z));
        if (!best || ground < best.ground) best = { h, x, z, ground };
      }
      heading = best!.h;
      cur.set(best!.x, 0, best!.z);
      cur.y = Math.max(minAlt, best!.ground + clearance());
    }
    // Keep the leg from the previous gate clear of terrain
    const legMax = legClearY(prev, cur.x, cur.z);
    if (cur.y < legMax + 90) cur.y = legMax + 90;

    const normal = cur.clone().sub(prev);
    normal.y *= 0.5;
    normal.normalize();
    lengthM += cur.distanceTo(prev);
    gates.push({ index: i, pos: cur.clone(), normal, radius: def.gateRadiusM, finish: i === def.gates - 1 });
    prev = cur.clone();
  }

  const firstDir = gates[0].pos.clone().sub(spawnPos);
  const headingRad = Math.atan2(firstDir.x, -firstDir.z);
  return { def, gates, spawn: { pos: spawnPos, headingRad }, lengthM };
}

export type GateEvent = { kind: 'pass'; accuracy: number } | { kind: 'miss'; offset: number } | null;

/** Detect whether the segment prev→cur crossed the gate plane, and where. */
export function checkGate(prev: Vector3, cur: Vector3, g: Gate): GateEvent {
  const d0 = prev.clone().sub(g.pos).dot(g.normal);
  const d1 = cur.clone().sub(g.pos).dot(g.normal);
  if (!(d0 < 0 && d1 >= 0)) return null;
  const t = -d0 / (d1 - d0);
  const hit = prev.clone().lerp(cur, t);
  const offset = hit.distanceTo(g.pos);
  if (offset <= g.radius) return { kind: 'pass', accuracy: 1 - offset / g.radius };
  if (offset <= 2500) return { kind: 'miss', offset };
  return null;
}

export type Medal = 'gold' | 'silver' | 'bronze' | null;

export interface CourseResult {
  mode: 'course' | 'free';
  courseId?: string;
  courseName?: string;
  aircraftId: string;
  assist: 'arcade' | 'realistic';
  finished: boolean;
  crashed: boolean;
  timeS: number;
  parS: number;
  gatesPassed: number;
  gatesMissed: number;
  gateCount: number;
  accuracy: number;
  maxG: number;
  topSpeedKts: number;
  score: number;
  medal: Medal;
  breakdown: { label: string; value: number }[];
  date: number;
}

/** Reference speed for par times, so every era can earn medals. */
export function referenceSpeed(a: Aircraft): number {
  switch (a.era) {
    case 'ww2':
      return 135;
    case 'early':
      return 200;
    case 'coldwar':
      return 220;
    default:
      return 230;
  }
}

export function parTime(course: Course, a: Aircraft): number {
  return Math.round(course.lengthM / referenceSpeed(a) + 8);
}

export function scoreCourse(input: {
  finished: boolean;
  timeS: number;
  parS: number;
  passed: number;
  missed: number;
  accuracySum: number;
  realistic: boolean;
}): { score: number; medal: Medal; breakdown: { label: string; value: number }[] } {
  const { finished, timeS, parS, passed, missed, accuracySum, realistic } = input;
  const breakdown: { label: string; value: number }[] = [];
  breakdown.push({ label: `Gates cleared (${passed})`, value: passed * 500 });
  if (missed) breakdown.push({ label: `Gates missed (${missed})`, value: -missed * 400 });
  breakdown.push({ label: 'Line accuracy', value: Math.round(accuracySum * 150) });
  if (finished) {
    breakdown.push({ label: 'Finish line', value: 1500 });
    breakdown.push({ label: 'Time bonus', value: Math.max(0, Math.round((parS - timeS) * 25)) });
  }
  let score = breakdown.reduce((s, b) => s + b.value, 0);
  if (realistic) {
    const bonus = Math.round(score * 0.5);
    breakdown.push({ label: 'Realistic flight model ×1.5', value: bonus });
    score += bonus;
  }
  score = Math.max(0, score);
  let medal: Medal = null;
  if (finished) {
    if (missed === 0 && timeS <= parS * 0.92) medal = 'gold';
    else if (missed <= 1 && timeS <= parS * 1.08) medal = 'silver';
    else medal = 'bronze';
  }
  return { score, medal, breakdown };
}
