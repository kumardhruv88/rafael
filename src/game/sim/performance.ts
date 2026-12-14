import type { Aircraft } from '../../content/types';
import { G0, airDensity, speedOfSound } from './atmosphere';
import { createFlightState, machDragFactor, thrust } from './flightModel';
import { Vector3 } from 'three';

/** Estimated level-flight top speed from the game's own flight model (max power, best altitude). */
export function estimateTopSpeed(a: Aircraft): { speed: number; mach: number; altitude: number } {
  const f = a.flight;
  const span = a.model.wing.span;
  const k = 1 / (Math.PI * 0.8 * ((span * span) / f.wingAreaM2));
  const s = createFlightState(new Vector3(), 0, 0);
  s.throttle = 1;
  s.ab = 1;
  let best = { speed: 0, mach: 0, altitude: 0 };
  for (const altitude of [0, 3000, 6000, 9000, 11000]) {
    const rho = airDensity(altitude);
    const a0 = speedOfSound(altitude);
    for (let v = 40; v < 900; v += 2) {
      s.speed = v;
      s.mach = v / a0;
      const q = 0.5 * rho * v * v;
      const cl = (f.massKg * G0) / (q * f.wingAreaM2);
      const drag = q * f.wingAreaM2 * (f.cd0 * machDragFactor(s.mach, f) + k * cl * cl);
      if (thrust(f, s, altitude) < drag) break;
      if (v > best.speed) best = { speed: v, mach: s.mach, altitude };
    }
  }
  return best;
}

export interface Ratings {
  speed: number;
  agility: number;
  power: number;
  range: number;
  topMach: number;
  thrustToWeight: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const cache = new Map<string, Ratings>();

/** 0..1 ratings for the hangar stat bars. */
export function ratingsFor(a: Aircraft): Ratings {
  const hit = cache.get(a.id);
  if (hit) return hit;
  const f = a.flight;
  const top = estimateTopSpeed(a);
  const tw = f.powerW
    ? (f.powerW * 0.8) / 100 / (f.massKg * G0)
    : (f.thrustAbN ?? f.thrustDryN ?? 0) / (f.massKg * G0);
  const r: Ratings = {
    speed: clamp01(top.mach / 2.3),
    agility: clamp01((f.rollRateDeg / 280) * 0.35 + (f.gLimit / 9) * 0.35 + (f.pitchRateDeg / 32) * 0.2 + (f.tvc ? 0.12 : 0)),
    power: clamp01(tw / 1.25),
    range: clamp01(a.specs.rangeKm / 4500),
    topMach: top.mach,
    thrustToWeight: tw,
  };
  cache.set(a.id, r);
  return r;
}
