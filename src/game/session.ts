import { Euler, Vector3 } from 'three';
import type { Aircraft } from '../content/types';
import {
  checkGate,
  generateCourse,
  parTime,
  scoreCourse,
  type Course,
  type CourseResult,
} from './course/course';
import { COURSE_BY_ID } from '../content/courses';
import { MS_TO_KTS } from './sim/atmosphere';
import { createControls, createFlightState, stepFlight, type FlightAssist, type FlightState } from './sim/flightModel';
import { groundHeight } from './world/terrainHeight';
import { CombatSystem, createWeaponInput } from './combat/combat';

export const FIXED_DT = 1 / 120;

export type SessionStatus = 'running' | 'paused' | 'finished' | 'crashed';

export interface Telemetry {
  speedKts: number;
  mach: number;
  altM: number;
  aglM: number;
  vsMs: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  g: number;
  alphaDeg: number;
  throttle: number;
  ab: number;
  stalled: boolean;
  pullUp: boolean;
  timeS: number;
  gateIndex: number;
  gateCount: number;
  gateDistM: number;
  gateScreen: { x: number; y: number; onScreen: boolean };
  lastGateEvent: { kind: 'pass' | 'miss'; at: number; accuracy?: number } | null;
}

const _euler = new Euler(0, 0, 0, 'YXZ');

/**
 * One flight: simulation state, course progress, scoring. Plain TS: the render layer reads from it.
 */
export class FlightSession {
  readonly aircraft: Aircraft;
  assist: FlightAssist;
  readonly mode: 'course' | 'free';
  readonly course: Course | null;
  readonly parS: number;
  readonly state: FlightState;
  readonly controls = createControls();
  readonly weaponInput = createWeaponInput();
  readonly combat: CombatSystem | null;
  /** Why the flight ended in a loss. */
  deathCause = '';
  status: SessionStatus = 'running';
  timeS = 0;
  nextGate = 0;
  gatesPassed = 0;
  gatesMissed = 0;
  accuracySum = 0;
  maxG = 1;
  topSpeed = 0;
  endedAt = 0;
  private accumulator = 0;
  private prevPos = new Vector3();

  telemetry: Telemetry = {
    speedKts: 0, mach: 0, altM: 0, aglM: 0, vsMs: 0, headingDeg: 0, pitchDeg: 0, rollDeg: 0, g: 1, alphaDeg: 0,
    throttle: 0, ab: 0, stalled: false, pullUp: false, timeS: 0, gateIndex: 0, gateCount: 0, gateDistM: 0,
    gateScreen: { x: 0, y: 0, onScreen: false }, lastGateEvent: null,
  };

  constructor(aircraft: Aircraft, opts: { mode: 'course' | 'free'; courseId?: string; assist: FlightAssist }) {
    this.aircraft = aircraft;
    this.assist = opts.assist;
    this.mode = opts.mode;
    const def = opts.courseId ? COURSE_BY_ID[opts.courseId] : undefined;
    this.course = opts.mode === 'course' && def ? generateCourse(def, groundHeight) : null;
    this.parS = this.course ? parTime(this.course, aircraft) : 0;

    const cruise = aircraft.era === 'ww2' ? 120 : 190;
    if (this.course) {
      this.state = createFlightState(this.course.spawn.pos, this.course.spawn.headingRad, cruise);
    } else {
      const y = groundHeight(0, 2000) + 900;
      this.state = createFlightState(new Vector3(0, y, 2000), 0, cruise);
    }
    this.combat = opts.mode === 'free' ? new CombatSystem(aircraft, this.state.pos, 0, groundHeight) : null;
    this.state.throttle = 0.8;
    this.telemetry.gateCount = this.course?.gates.length ?? 0;
    this.prevPos.copy(this.state.pos);
  }

  get running() {
    return this.status === 'running';
  }

  togglePause() {
    if (this.status === 'running') this.status = 'paused';
    else if (this.status === 'paused') this.status = 'running';
  }

  /** Advance by real frame time using a fixed timestep. Input is sampled once per sub-step by the caller. */
  update(frameDt: number, sampleInput: (dt: number) => void) {
    if (this.status !== 'running') return;
    this.accumulator += Math.min(frameDt, 0.1);
    while (this.accumulator >= FIXED_DT) {
      sampleInput(FIXED_DT);
      this.step(FIXED_DT);
      this.accumulator -= FIXED_DT;
      if (this.status !== 'running') break;
    }
    this.updateTelemetry();
  }

  private step(dt: number) {
    const s = this.state;
    this.prevPos.copy(s.pos);
    stepFlight(s, this.aircraft.flight, this.aircraft.model.wing.span, this.controls, dt, this.assist);
    this.timeS += dt;
    this.maxG = Math.max(this.maxG, s.gLoad);
    this.topSpeed = Math.max(this.topSpeed, s.speed);

    // Terrain or sea impact
    if (s.pos.y < groundHeight(s.pos.x, s.pos.z) + 1.2) {
      this.deathCause = s.pos.y < 2 ? 'Ditched in the water' : 'Flew into the ground';
      this.status = 'crashed';
      this.endedAt = this.timeS;
      return;
    }

    if (this.combat) {
      const death = this.combat.update(dt, s, this.weaponInput);
      if (death) {
        this.deathCause = death;
        this.status = 'crashed';
        this.endedAt = this.timeS;
        return;
      }
    }

    if (this.course && this.nextGate < this.course.gates.length) {
      const gate = this.course.gates[this.nextGate];
      const ev = checkGate(this.prevPos, s.pos, gate);
      if (ev?.kind === 'pass') {
        this.gatesPassed++;
        this.accuracySum += ev.accuracy;
        this.telemetry.lastGateEvent = { kind: 'pass', at: this.timeS, accuracy: ev.accuracy };
        this.nextGate++;
      } else if (ev?.kind === 'miss' && !gate.finish) {
        // A missed finish gate must be flown again; other gates are skipped with a penalty
        this.gatesMissed++;
        this.telemetry.lastGateEvent = { kind: 'miss', at: this.timeS };
        this.nextGate++;
      } else if (ev?.kind === 'miss') {
        this.telemetry.lastGateEvent = { kind: 'miss', at: this.timeS };
      }
      if (this.nextGate >= this.course.gates.length) {
        this.status = 'finished';
        this.endedAt = this.timeS;
      }
    }
  }

  private updateTelemetry() {
    const s = this.state;
    const t = this.telemetry;
    _euler.setFromQuaternion(s.quat, 'YXZ');
    t.speedKts = s.speed * MS_TO_KTS;
    t.mach = s.mach;
    t.altM = s.pos.y;
    t.aglM = s.pos.y - groundHeight(s.pos.x, s.pos.z);
    t.vsMs = s.vel.y;
    t.headingDeg = ((-_euler.y * 180) / Math.PI + 360) % 360;
    t.pitchDeg = (_euler.x * 180) / Math.PI;
    t.rollDeg = (-_euler.z * 180) / Math.PI;
    t.g = s.gLoad;
    t.alphaDeg = (s.alpha * 180) / Math.PI;
    t.throttle = s.throttle;
    t.ab = s.ab;
    t.stalled = s.stalled && s.speed > 5;
    const timeToImpact = s.vel.y < -1 ? t.aglM / -s.vel.y : Infinity;
    t.pullUp = t.aglM < 600 && timeToImpact < 5;
    t.timeS = this.timeS;
    t.gateIndex = this.nextGate;
    if (this.course && this.nextGate < this.course.gates.length) {
      t.gateDistM = this.course.gates[this.nextGate].pos.distanceTo(s.pos);
    }
  }

  result(): CourseResult {
    const finished = this.status === 'finished';
    const crashed = this.status === 'crashed';
    const gateCount = this.course?.gates.length ?? 0;
    const base = {
      mode: this.mode,
      courseId: this.course?.def.id,
      courseName: this.course?.def.name,
      aircraftId: this.aircraft.id,
      assist: this.assist,
      finished,
      crashed,
      timeS: this.timeS,
      parS: this.parS,
      gatesPassed: this.gatesPassed,
      gatesMissed: this.gatesMissed,
      gateCount,
      accuracy: this.gatesPassed ? this.accuracySum / this.gatesPassed : 0,
      maxG: this.maxG,
      topSpeedKts: this.topSpeed * MS_TO_KTS,
      date: Date.now(),
    };
    if (this.mode === 'free') return { ...base, score: 0, medal: null, breakdown: [] };
    const sc = scoreCourse({
      finished,
      timeS: this.timeS,
      parS: this.parS,
      passed: this.gatesPassed,
      missed: this.gatesMissed,
      accuracySum: this.accuracySum,
      realistic: this.assist === 'realistic',
    });
    return { ...base, ...sc };
  }
}
