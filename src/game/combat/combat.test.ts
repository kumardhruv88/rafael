import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { AIRCRAFT, AIRCRAFT_BY_ID } from '../../content/aircraft';
import { createFlightState } from '../sim/flightModel';
import { CombatSystem, createWeaponInput, enemyTypesFor } from './combat';
import { generateTargets } from './targets';

// Flat test world at 100 m so results do not depend on the terrain generator
const flat = () => 100;

function setup(id = 'f16') {
  const a = AIRCRAFT_BY_ID[id];
  const s = createFlightState(new Vector3(0, 1200, 0), 0, 220);
  const c = new CombatSystem(a, s.pos, 0, flat, 3);
  return { a, s, c, input: createWeaponInput() };
}

/** Point the aircraft (and its velocity) at a world position. */
function aimAt(s: ReturnType<typeof createFlightState>, p: Vector3) {
  const dir = p.clone().sub(s.pos).normalize();
  s.quat.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 0, -1), dir));
  s.vel.copy(dir).multiplyScalar(220);
}

describe('targets', () => {
  it('generates the same range every time, on the ground, ahead of the spawn', () => {
    const a = generateTargets(new Vector3(0, 0, 0), 0, flat, 5);
    const b = generateTargets(new Vector3(0, 0, 0), 0, flat, 5);
    expect(a.targets.length).toBeGreaterThan(15);
    expect(a.targets.map((t) => t.pos.toArray())).toEqual(b.targets.map((t) => t.pos.toArray()));
    for (const t of a.targets) {
      expect(t.pos.y).toBe(100);
      expect(t.pos.z).toBeLessThan(-2000); // ahead = −Z at heading 0
    }
  });
});

describe('combat', () => {
  it('every aircraft has an opposing type to fight', () => {
    for (const a of AIRCRAFT) {
      const pool = enemyTypesFor(a);
      expect(pool.length).toBeGreaterThan(0);
      expect(pool.some((e) => e.id === a.id)).toBe(false);
    }
  });

  it('gun fire destroys a ground target and scores points', () => {
    const { s, c, input } = setup();
    const t = c.targets[0];
    // Put the aircraft 600 m from the target, nose on it
    s.pos.copy(t.pos).add(new Vector3(0, 250, 550));
    aimAt(s, t.pos);
    input.gun = true;
    for (let i = 0; i < 240 && t.alive; i++) {
      aimAt(s, t.pos);
      c.update(1 / 60, s, input);
    }
    expect(t.alive).toBe(false);
    expect(c.score).toBeGreaterThanOrEqual(t.points);
    expect(c.ammo.gun).toBeLessThan(c.loadout.gunRounds);
  });

  it('locks a target and a guided missile kills it', () => {
    const { s, c, input } = setup();
    const t = c.targets.find((x) => x.kind === 'tank')!;
    s.pos.copy(t.pos).add(new Vector3(0, 1500, 4000));
    aimAt(s, t.pos);
    input.lock = true;
    c.update(1 / 60, s, input);
    input.lock = false;
    // Lock may pick another target in the same cluster first; cycle until this one
    for (let n = 0; n < 30 && !(c.lock?.type === 'ground' && c.lock.target === t); n++) {
      input.lock = true;
      c.update(1 / 60, s, input);
      input.lock = false;
      c.update(1 / 60, s, input);
    }
    expect(c.lock?.type === 'ground' && c.lock.target === t).toBe(true);
    for (let i = 0; i < 120; i++) c.update(1 / 60, s, input);
    expect(c.lockProgress).toBe(1);
    input.missile = true;
    c.update(1 / 60, s, input);
    input.missile = false;
    expect(c.projectiles.some((p) => p.kind === 'missile')).toBe(true);
    for (let i = 0; i < 60 * 12 && t.alive; i++) c.update(1 / 60, s, input);
    expect(t.alive).toBe(false);
  });

  it('bandits spawn, attack, and can shoot the player down', () => {
    const { s, c, input } = setup('mig29');
    for (const t of c.targets) if (t.kind === 'sam') t.alive = false;
    s.pos.x = 40000; // well away from the flak and obstacles at the target clusters
    let death: string | null = null;
    let spawned = false;
    // Fly straight and level, never fighting back
    for (let i = 0; i < 60 * 240 && !death; i++) {
      s.pos.addScaledVector(s.vel, 1 / 60);
      death = c.update(1 / 60, s, input);
      if (c.enemies.length) spawned = true;
      for (const e of c.enemies) {
        expect(Number.isFinite(e.pos.x) && Number.isFinite(e.pos.y) && Number.isFinite(e.pos.z)).toBe(true);
      }
    }
    expect(spawned).toBe(true);
    expect(c.hp).toBeLessThan(100);
  });

  it('flares decoy an incoming missile', () => {
    const { s, c, input } = setup();
    // A missile 1.5 km behind, chasing the player
    c.projectiles.push({ kind: 'emissile', pos: s.pos.clone().add(new Vector3(0, 0, 1500)), prev: new Vector3(), vel: new Vector3(0, 0, -400), life: 15, target: null, decoy: null, alive: true });
    let decoyed = false;
    for (let attempt = 0; attempt < 8 && !decoyed; attempt++) {
      input.flare = true;
      c.update(1 / 60, s, input);
      input.flare = false;
      c.update(1 / 60, s, input);
      decoyed = c.projectiles.some((p) => p.kind === 'emissile' && p.decoy !== null) || !c.projectiles.some((p) => p.kind === 'emissile');
    }
    expect(decoyed).toBe(true);
  });
});
