import { Quaternion, Vector3 } from 'three';
import type { FlightSpec } from '../../content/types';
import { G0, RHO0, airDensity, speedOfSound } from './atmosphere';

export type FlightAssist = 'arcade' | 'realistic';

export interface Controls {
  /** −1..1, positive = nose up */
  pitch: number;
  /** −1..1, positive = roll right */
  roll: number;
  /** −1..1, positive = yaw right */
  yaw: number;
  /** 0..1 */
  throttle: number;
  afterburner: boolean;
}

export interface FlightState {
  pos: Vector3;
  vel: Vector3;
  quat: Quaternion;
  /** Body angular rates (rad/s): x = pitch, y = yaw, z = roll (right-hand about body axes). */
  rates: Vector3;
  throttle: number;
  ab: number;
  // Derived telemetry
  alpha: number;
  beta: number;
  gLoad: number;
  mach: number;
  speed: number;
  stalled: boolean;
  propAngle: number;
}

export const createControls = (): Controls => ({ pitch: 0, roll: 0, yaw: 0, throttle: 0.8, afterburner: false });

export function createFlightState(pos: Vector3, headingRad: number, speed: number): FlightState {
  const quat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -headingRad);
  const fwd = new Vector3(0, 0, -1).applyQuaternion(quat);
  return {
    pos: pos.clone(),
    vel: fwd.multiplyScalar(speed),
    quat,
    rates: new Vector3(),
    throttle: 0.8,
    ab: 0,
    alpha: 0,
    beta: 0,
    gLoad: 1,
    mach: 0,
    speed,
    stalled: false,
    propAngle: 0,
  };
}

/** Derived constants per aircraft, cached. */
interface Derived {
  inducedK: number;
  stallAlpha: number;
}
const derivedCache = new WeakMap<FlightSpec, Derived>();
function derive(spec: FlightSpec, span: number): Derived {
  let d = derivedCache.get(spec);
  if (!d) {
    const ar = (span * span) / spec.wingAreaM2;
    d = { inducedK: 1 / (Math.PI * 0.8 * ar), stallAlpha: spec.clMax / spec.clAlpha };
    derivedCache.set(spec, d);
  }
  return d;
}

const DEG = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

export function liftCoefficient(alpha: number, spec: FlightSpec, stallAlpha: number): number {
  const a = Math.abs(alpha);
  if (a <= stallAlpha) return spec.clAlpha * alpha;
  // Post-stall: lift collapses to ~60% then decays toward zero at 90°.
  const t = clamp((a - stallAlpha) / (Math.PI / 2 - stallAlpha), 0, 1);
  return Math.sign(alpha) * spec.clMax * (0.6 + 0.4 * (1 - smoothstep(0, 0.15, t))) * (1 - t);
}

export function machDragFactor(mach: number, spec: FlightSpec): number {
  if (mach < spec.machCrit) return 1;
  if (mach < 1.05) return 1 + (spec.machDragPeak - 1) * smoothstep(spec.machCrit, 1.05, mach);
  return spec.machDragPeak - (spec.machDragPeak - 1) * 0.3 * clamp((mach - 1.05) / 1, 0, 1);
}

export function thrust(spec: FlightSpec, s: FlightState, altitude: number): number {
  const sigma = airDensity(altitude) / RHO0;
  if (spec.powerW) {
    // Propeller: constant power, efficiency falls near the prop tip's sonic limit.
    const eta = 0.8 * (1 - smoothstep(0.55, 0.75, s.mach) * 0.6);
    return (spec.powerW * s.throttle * eta * Math.pow(sigma, 0.45)) / Math.max(s.speed, 55);
  }
  const dry = (spec.thrustDryN ?? 0) * s.throttle;
  const abExtra = spec.thrustAbN ? (spec.thrustAbN - (spec.thrustDryN ?? 0)) * s.ab : 0;
  return (dry + abExtra * (1 + 0.25 * Math.min(s.mach, 2))) * Math.pow(sigma, 0.75);
}

// Scratch objects (no allocation in the hot loop)
const _fwd = new Vector3();
const _up = new Vector3();
const _right = new Vector3();
const _vHat = new Vector3();
const _vLocal = new Vector3();
const _invQ = new Quaternion();
const _force = new Vector3();
const _aero = new Vector3();
const _tmp = new Vector3();
const _dq = new Quaternion();
const _target = new Vector3();

/**
 * Advance the aircraft by dt seconds.
 * A rate-command ("fly-by-wire") attitude model drives the rotation. Translation comes from
 * real aerodynamic forces (lift, drag, side force), thrust and gravity.
 */
export function stepFlight(
  s: FlightState,
  spec: FlightSpec,
  span: number,
  ctl: Controls,
  dt: number,
  assist: FlightAssist,
): void {
  const { inducedK, stallAlpha } = derive(spec, span);
  const altitude = s.pos.y;
  const rho = airDensity(altitude);

  // ── Engine spool ──
  const spoolRate = spec.powerW ? 1.2 : 0.55;
  s.throttle += clamp(ctl.throttle - s.throttle, -spoolRate * dt, spoolRate * dt);
  const abWanted = ctl.afterburner && spec.thrustAbN && ctl.throttle > 0.95 ? 1 : 0;
  s.ab += clamp(abWanted - s.ab, -2 * dt, 1.5 * dt);
  if (spec.powerW) s.propAngle = (s.propAngle + dt * (20 + 60 * s.throttle)) % (Math.PI * 2);

  // ── Body axes and air data ──
  _fwd.set(0, 0, -1).applyQuaternion(s.quat);
  _up.set(0, 1, 0).applyQuaternion(s.quat);
  _right.set(1, 0, 0).applyQuaternion(s.quat);

  s.speed = s.vel.length();
  if (s.speed > 0.5) _vHat.copy(s.vel).divideScalar(s.speed);
  else _vHat.copy(_fwd);

  _invQ.copy(s.quat).invert();
  _vLocal.copy(s.vel).applyQuaternion(_invQ);
  const forward = Math.max(-_vLocal.z, 0.1);
  s.alpha = Math.atan2(-_vLocal.y, forward);
  s.beta = Math.atan2(_vLocal.x, forward);
  s.mach = s.speed / speedOfSound(altitude);
  const q = 0.5 * rho * s.speed * s.speed;
  const S = spec.wingAreaM2;

  // ── Aerodynamic forces ──
  const cl = liftCoefficient(s.alpha, spec, stallAlpha);
  s.stalled = Math.abs(s.alpha) > stallAlpha;
  const highAlphaDrag = 1.3 * Math.pow(Math.sin(s.alpha), 2);
  const cd = spec.cd0 * machDragFactor(s.mach, spec) + inducedK * cl * cl + highAlphaDrag;

  _aero.set(0, 0, 0);
  // Lift: perpendicular to velocity, in the aircraft's symmetry plane
  _tmp.crossVectors(_right, _vHat);
  if (_tmp.lengthSq() > 1e-6) _aero.addScaledVector(_tmp.normalize(), q * S * cl);
  // Drag
  _aero.addScaledVector(_vHat, -q * S * cd);
  // Side force from fuselage and fin, opposing sideslip
  _aero.addScaledVector(_right, -s.beta * q * S * 0.9);

  s.gLoad = _aero.dot(_up) / (spec.massKg * G0);

  _force.copy(_aero);
  _force.addScaledVector(_fwd, thrust(spec, s, altitude));
  _force.y -= spec.massKg * G0;

  s.vel.addScaledVector(_force, dt / spec.massKg);
  s.pos.addScaledVector(s.vel, dt);

  // ── Rotation (rate command) ──
  const qRef = 0.5 * RHO0 * 110 * 110;
  const minAuthority = spec.tvc ? 0.55 : 0.12;
  const authority = clamp(q / qRef, minAuthority, 1);

  let pitchCmd = ctl.pitch * spec.pitchRateDeg * DEG * authority * (spec.tvc ? 1.15 : 1);

  // Alpha limiter from the G limit (and from stall in arcade mode)
  const alphaG = (spec.gLimit * spec.massKg * G0) / Math.max(q * S * spec.clAlpha, 1);
  const alphaLimit =
    assist === 'arcade' ? Math.min(alphaG, stallAlpha * 0.92) : Math.min(alphaG * 1.1, spec.tvc ? 1.4 : 2);
  const negLimit = -alphaLimit * 0.45;
  if (s.alpha > alphaLimit && pitchCmd > -0.2) pitchCmd = Math.min(pitchCmd, (alphaLimit - s.alpha) * 6);
  if (s.alpha < negLimit && pitchCmd < 0.2) pitchCmd = Math.max(pitchCmd, (negLimit - s.alpha) * 6);

  // Weathervane: post-stall, the nose drops back toward the airflow
  if (s.stalled && Math.abs(ctl.pitch) < 0.9) pitchCmd -= (s.alpha - Math.sign(s.alpha) * stallAlpha) * 2.5;

  // Directional stability: the nose follows the velocity vector
  const yawCmd = -ctl.yaw * spec.yawRateDeg * DEG * authority - s.beta * 3 * Math.max(authority, 0.3);
  const rollCmd = -ctl.roll * spec.rollRateDeg * DEG * authority;

  _target.set(pitchCmd, yawCmd, rollCmd);
  const k = 1 - Math.exp(-dt / 0.13);
  s.rates.lerp(_target, k);

  const angle = s.rates.length() * dt;
  if (angle > 1e-9) {
    _tmp.copy(s.rates).normalize();
    _dq.setFromAxisAngle(_tmp, angle);
    s.quat.multiply(_dq).normalize();
  }
}
