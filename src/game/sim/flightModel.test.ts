import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AIRCRAFT, AIRCRAFT_BY_ID } from '../../content/aircraft';
import { createControls, createFlightState, stepFlight } from './flightModel';

const DT = 1 / 120;

function fly(id: string, seconds: number, setup?: (c: ReturnType<typeof createControls>) => void) {
  const a = AIRCRAFT_BY_ID[id];
  const s = createFlightState(new Vector3(0, 6000, 0), 0, 150);
  const c = createControls();
  setup?.(c);
  // Simple autopilot: hold level by commanding pitch from vertical speed
  for (let i = 0; i < seconds / DT; i++) {
    c.pitch = Math.max(-1, Math.min(1, -s.vel.y * 0.05));
    stepFlight(s, a.flight, a.model.wing.span, c, DT, 'arcade');
  }
  return s;
}

describe('flight model', () => {
  it('stays numerically stable for every aircraft under random input', () => {
    for (const a of AIRCRAFT) {
      const s = createFlightState(new Vector3(0, 3000, 0), 0, 180);
      const c = createControls();
      let seed = 1;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
      for (let i = 0; i < 60 / DT; i++) {
        if (i % 60 === 0) {
          c.pitch = rnd();
          c.roll = rnd();
          c.yaw = rnd() * 0.5;
          c.throttle = (rnd() + 1) / 2;
          c.afterburner = rnd() > 0;
        }
        stepFlight(s, a.flight, a.model.wing.span, c, DT, 'arcade');
      }
      expect(Number.isFinite(s.pos.x + s.pos.y + s.pos.z), a.id).toBe(true);
      expect(s.speed, a.id).toBeLessThan(900);
    }
  });

  it('gives a jet with afterburner a supersonic top speed at altitude', () => {
    const s = fly('f16', 120, (c) => {
      c.throttle = 1;
      c.afterburner = true;
    });
    expect(s.mach).toBeGreaterThan(1.3);
    expect(s.mach).toBeLessThan(2.4);
  });

  it('keeps a WWII fighter subsonic and in a plausible speed range', () => {
    const s = fly('spitfire-mk9', 180, (c) => (c.throttle = 1));
    expect(s.speed).toBeGreaterThan(130);
    expect(s.speed).toBeLessThan(220);
  });

  it('respects the G limit in arcade mode', () => {
    const a = AIRCRAFT_BY_ID['f16'];
    const s = createFlightState(new Vector3(0, 3000, 0), 0, 280);
    const c = createControls();
    c.pitch = 1;
    let maxG = 0;
    for (let i = 0; i < 5 / DT; i++) {
      stepFlight(s, a.flight, a.model.wing.span, c, DT, 'arcade');
      maxG = Math.max(maxG, s.gLoad);
    }
    expect(maxG).toBeLessThan(a.flight.gLimit * 1.15);
    expect(maxG).toBeGreaterThan(5);
  });
});
