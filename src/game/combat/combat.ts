import { Matrix4, Quaternion, Vector3 } from 'three';
import { AIRCRAFT } from '../../content/aircraft';
import type { Aircraft } from '../../content/types';
import type { FlightState } from '../sim/flightModel';
import { mulberry32 } from '../world/terrainHeight';
import { loadoutFor, type Loadout } from './loadout';
import { generateTargets, type GroundTarget, type TargetCluster } from './targets';

/**
 * Combat systems for one flight: player weapons, lock-on, enemy fighters (AI), SAM sites, flak,
 * obstacles, damage and scoring. Plain TypeScript; the render layer reads the public arrays.
 */

export interface WeaponInput {
  gun: boolean;
  missile: boolean;
  bomb: boolean;
  lock: boolean;
  flare: boolean;
}
export const createWeaponInput = (): WeaponInput => ({ gun: false, missile: false, bomb: false, lock: false, flare: false });

export type ProjectileKind = 'bullet' | 'ebullet' | 'missile' | 'rocket' | 'emissile' | 'bomb';

export interface Projectile {
  kind: ProjectileKind;
  pos: Vector3;
  prev: Vector3;
  vel: Vector3;
  life: number;
  /** Guidance target. */
  target: LockTarget | null;
  /** Position of a decoy flare the missile is chasing instead. */
  decoy: Vector3 | null;
  alive: boolean;
}

export interface Enemy {
  id: number;
  aircraft: Aircraft;
  pos: Vector3;
  vel: Vector3;
  quat: Quaternion;
  speed: number;
  bank: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  /** Seconds since death (falls burning), or −1. */
  deathT: number;
  diedAt: number;
  mode: 'attack' | 'extend' | 'evade';
  modeT: number;
  gunCd: number;
  missileCd: number;
  missiles: number;
  radius: number;
  throttle: number;
  ab: number;
  propAngle: number;
  points: number;
}

export interface Obstacle {
  kind: 'balloon' | 'mast';
  pos: Vector3; // base (ground) position
  height: number; // balloon altitude above base or mast height
  radius: number; // hit radius of the balloon / mast width
  alive: boolean;
}

export interface Flare {
  pos: Vector3;
  vel: Vector3;
  life: number;
}

export type LockTarget = { type: 'air'; enemy: Enemy } | { type: 'ground'; target: GroundTarget };

export type CombatEvent =
  | { type: 'explosion'; pos: Vector3; size: number; air: boolean }
  | { type: 'impact'; pos: Vector3 }
  | { type: 'flak'; pos: Vector3 }
  | { type: 'launch'; pos: Vector3; enemy: boolean }
  | { type: 'bombDrop' }
  | { type: 'playerHit'; damage: number }
  | { type: 'flare'; pos: Vector3 };

export interface FeedItem {
  text: string;
  tone: 'good' | 'bad' | 'info';
  t: number;
}

const G = 9.81;
const STEP = 1 / 60;
const LOCK_CONE = (32 * Math.PI) / 180;
const SELECT_CONE = (60 * Math.PI) / 180;
const LOCK_RANGE_AIR = 9000;
const LOCK_RANGE_GROUND = 12000;

const _v = new Vector3();
const _w = new Vector3();
const _fwd = new Vector3();
const _m = new Matrix4();
const _up = new Vector3();
const _q = new Quaternion();
const UP = new Vector3(0, 1, 0);

/** Distance from point p to segment ab. */
const _sa = new Vector3();
const _sb = new Vector3();
function segDist(a: Vector3, b: Vector3, p: Vector3): number {
  _sa.subVectors(b, a);
  const len2 = _sa.lengthSq();
  let t = len2 > 0 ? _sb.subVectors(p, a).dot(_sa) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return _sb.copy(a).addScaledVector(_sa, t).distanceTo(p);
}

/** Pick an opposing aircraft type from the player's era (or the nearest era). */
export function enemyTypesFor(player: Aircraft): Aircraft[] {
  const order = ['ww2', 'early', 'coldwar', 'gen4', 'gen45', 'gen5'];
  const idx = order.indexOf(player.era);
  for (const delta of [0, -1, 1, -2, 2]) {
    const era = order[idx + delta];
    if (!era) continue;
    const pool = AIRCRAFT.filter((a) => a.era === era && a.id !== player.id && !a.countries.some((c) => player.countries.includes(c)));
    if (pool.length) return pool;
  }
  return AIRCRAFT.filter((a) => a.id !== player.id);
}

export class CombatSystem {
  readonly player: Aircraft;
  readonly loadout: Loadout;
  readonly targets: GroundTarget[];
  readonly clusters: TargetCluster[];
  readonly obstacles: Obstacle[] = [];
  readonly enemies: Enemy[] = [];
  readonly projectiles: Projectile[] = [];
  readonly flares: Flare[] = [];
  readonly events: CombatEvent[] = [];
  readonly feed: FeedItem[] = [];
  /** Bumped when enemies are added so the renderer can mount models. */
  rosterVersion = 0;

  ammo: { gun: number; missiles: number; bombs: number; flares: number };
  hp = 100;
  score = 0;
  airKills = 0;
  groundKills = 0;
  shotsFired = 0;
  shotsHit = 0;
  lock: LockTarget | null = null;
  lockProgress = 0;
  /** Seconds until the next missile warning clears; > 0 while an enemy missile is tracking. */
  missileWarning = 0;
  /** Bearing (deg, relative to nose) of the most threatening missile. */
  threatBearing = 0;
  gunFiring = false;
  killedBy: string | null = null;

  private ground: (x: number, z: number) => number;
  private rand: () => number;
  /** Combat clock, seconds. */
  time = 0;
  /** Combat time of the last hit on the player (for HUD flash and camera shake). */
  lastHitT = -10;
  private acc = 0;
  private gunAcc = 0;
  private nextEnemyId = 0;
  private spawnTimer = 25;
  private waves = 0;
  private samCd = new Map<number, number>();
  private flakCd = 0;
  private enemyTypes: Aircraft[];
  private prevInput = createWeaponInput();

  constructor(player: Aircraft, spawn: Vector3, headingRad: number, ground: (x: number, z: number) => number, seed = 11) {
    this.player = player;
    this.loadout = loadoutFor(player);
    this.ground = ground;
    this.rand = mulberry32(seed);
    const { targets, clusters } = generateTargets(spawn, headingRad, ground, seed);
    this.targets = targets;
    this.clusters = clusters;
    this.ammo = {
      gun: this.loadout.gunRounds,
      missiles: this.loadout.missiles,
      bombs: this.loadout.bombs,
      flares: this.loadout.flares,
    };
    this.enemyTypes = enemyTypesFor(player);
    for (const t of targets) if (t.kind === 'sam') this.samCd.set(t.id, 20 + this.rand() * 12);
    this.placeObstacles();
    this.say('Strike package: destroy ground targets. Bandits expected.', 'info');
  }

  private placeObstacles() {
    // Barrage balloons and radio masts guard each target cluster
    for (const c of this.clusters) {
      for (let i = 0; i < 4; i++) {
        const a = this.rand() * Math.PI * 2;
        const d = 350 + this.rand() * 500;
        const x = c.center.x + Math.sin(a) * d;
        const z = c.center.z + Math.cos(a) * d;
        this.obstacles.push({ kind: 'balloon', pos: new Vector3(x, this.ground(x, z), z), height: 220 + this.rand() * 260, radius: 9, alive: true });
      }
      for (let i = 0; i < 2; i++) {
        const a = this.rand() * Math.PI * 2;
        const d = 600 + this.rand() * 700;
        const x = c.center.x + Math.sin(a) * d;
        const z = c.center.z + Math.cos(a) * d;
        this.obstacles.push({ kind: 'mast', pos: new Vector3(x, this.ground(x, z), z), height: 160 + this.rand() * 120, radius: 3, alive: true });
      }
    }
  }

  get targetsLeft() {
    return this.targets.reduce((n, t) => n + (t.alive ? 1 : 0), 0);
  }

  say(text: string, tone: FeedItem['tone']) {
    this.feed.push({ text, tone, t: this.time });
    if (this.feed.length > 6) this.feed.shift();
  }

  /** Advance with frame time; runs on a fixed 60 Hz sub-step. Returns a death reason if the player died. */
  update(dt: number, s: FlightState, input: WeaponInput): string | null {
    this.acc += dt;
    let death: string | null = null;
    while (this.acc >= STEP && !death) {
      this.acc -= STEP;
      death = this.step(STEP, s, input);
    }
    return death;
  }

  private step(dt: number, s: FlightState, input: WeaponInput): string | null {
    this.time += dt;
    const fwd = _fwd.set(0, 0, -1).applyQuaternion(s.quat).clone();
    const pressed = (k: keyof WeaponInput) => input[k] && !this.prevInput[k];

    // ── Lock-on ──
    if (pressed('lock')) this.cycleLock(s, fwd);
    this.updateLock(dt, s, fwd);

    // ── Player weapons ──
    this.gunFiring = input.gun && this.ammo.gun > 0;
    if (this.gunFiring) {
      this.gunAcc += dt * this.loadout.gunRate;
      while (this.gunAcc >= 1 && this.ammo.gun > 0) {
        this.gunAcc -= 1;
        this.ammo.gun--;
        this.shotsFired++;
        const spread = 0.0025;
        const dir = _v.copy(fwd).add(_w.set((this.rand() - 0.5) * spread, (this.rand() - 0.5) * spread, (this.rand() - 0.5) * spread)).normalize();
        const pos = s.pos.clone().addScaledVector(fwd, this.player.model.length * 0.5);
        this.fire('bullet', pos, s.vel.clone().addScaledVector(dir, this.loadout.gunVelocity), 2.4, null);
      }
    } else this.gunAcc = Math.min(this.gunAcc, 0.99);

    if (pressed('missile')) {
      if (this.ammo.missiles > 0) {
        this.ammo.missiles--;
        const guided = this.loadout.missileGuided && this.lock && this.lockProgress >= 1;
        const side = this.ammo.missiles % 2 ? 1 : -1;
        const right = _w.set(1, 0, 0).applyQuaternion(s.quat);
        const pos = s.pos.clone().addScaledVector(right, side * this.player.model.wing.span * 0.25).addScaledVector(UP, -1);
        this.fire(guided ? 'missile' : 'rocket', pos, s.vel.clone().addScaledVector(fwd, 30), guided ? 18 : 8, guided ? this.lock : null);
        this.events.push({ type: 'launch', pos: pos.clone(), enemy: false });
        this.say(guided ? `${this.lock!.type === 'air' ? 'Fox 2' : 'Rifle'}: missile away` : `${this.loadout.missileName} away`, 'info');
      } else this.say('Missiles empty', 'bad');
    }
    if (pressed('bomb')) {
      if (this.ammo.bombs > 0) {
        this.ammo.bombs--;
        this.fire('bomb', s.pos.clone().addScaledVector(UP, -1.5), s.vel.clone(), 60, null);
        this.events.push({ type: 'bombDrop' });
        this.say('Bomb away', 'info');
      } else this.say('Bombs empty', 'bad');
    }
    if (pressed('flare')) {
      if (this.ammo.flares > 0) {
        this.ammo.flares = Math.max(0, this.ammo.flares - 2);
        for (const side of [-1, 1]) {
          const v = s.vel.clone().multiplyScalar(0.7).add(_w.set(side * 25, -8, 0).applyQuaternion(s.quat));
          this.flares.push({ pos: s.pos.clone(), vel: v, life: 4 });
        }
        this.events.push({ type: 'flare', pos: s.pos.clone() });
        // Decoy incoming missiles
        for (const p of this.projectiles) {
          if (p.alive && p.kind === 'emissile' && !p.decoy && this.rand() < 0.7) p.decoy = this.flares[this.flares.length - 1].pos;
        }
      } else if (this.loadout.flares === 0) this.say('No countermeasures on this aircraft', 'bad');
    }
    Object.assign(this.prevInput, input);

    // ── Flares ──
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.vel.y -= G * 0.3 * dt;
      f.vel.multiplyScalar(1 - dt * 0.8);
      f.pos.addScaledVector(f.vel, dt);
      f.life -= dt;
      if (f.life <= 0) this.flares.splice(i, 1);
    }

    // ── Enemies, SAMs, flak ──
    let death = this.updateEnemies(dt, s);
    if (!death) death = this.updateSams(dt, s);
    if (!death) death = this.updateFlak(dt, s);

    // ── Projectiles ──
    if (!death) death = this.updateProjectiles(dt, s);

    // ── Obstacles (collision) ──
    if (!death) {
      for (const o of this.obstacles) {
        if (!o.alive) continue;
        const dx = s.pos.x - o.pos.x;
        const dz = s.pos.z - o.pos.z;
        const horiz = Math.hypot(dx, dz);
        if (o.kind === 'mast') {
          if (horiz < o.radius + 4 && s.pos.y < o.pos.y + o.height) return 'Hit a radio mast';
        } else {
          const top = o.pos.y + o.height;
          if (horiz < o.radius + 3 && Math.abs(s.pos.y - top) < o.radius + 3) return 'Hit a barrage balloon';
          if (horiz < 3.5 && s.pos.y < top) return 'Caught a balloon cable';
        }
      }
    }

    this.missileWarning = Math.max(0, this.missileWarning - dt);
    return death;
  }

  private fire(kind: ProjectileKind, pos: Vector3, vel: Vector3, life: number, target: LockTarget | null) {
    this.projectiles.push({ kind, pos, prev: pos.clone(), vel, life, target, decoy: null, alive: true });
  }

  // ───────── Lock ─────────
  private candidates(s: FlightState, fwd: Vector3, cone: number) {
    const out: { t: LockTarget; angle: number; dist: number }[] = [];
    for (const e of this.enemies) {
      if (!e.alive) continue;
      _v.subVectors(e.pos, s.pos);
      const dist = _v.length();
      const angle = fwd.angleTo(_v);
      if (dist < LOCK_RANGE_AIR * 1.4 && angle < cone) out.push({ t: { type: 'air', enemy: e }, angle, dist });
    }
    for (const t of this.targets) {
      if (!t.alive) continue;
      _v.subVectors(t.pos, s.pos);
      const dist = _v.length();
      const angle = fwd.angleTo(_v);
      if (dist < LOCK_RANGE_GROUND * 1.2 && angle < cone) out.push({ t: { type: 'ground', target: t }, angle, dist });
    }
    // Air threats first, then by angle off the nose
    out.sort((a, b) => (a.t.type === b.t.type ? a.angle - b.angle : a.t.type === 'air' ? -1 : 1));
    return out;
  }

  private cycleLock(s: FlightState, fwd: Vector3) {
    const list = this.candidates(s, fwd, SELECT_CONE);
    if (!list.length) {
      this.lock = null;
      this.say('No targets in front', 'bad');
      return;
    }
    const cur = this.lock ? list.findIndex((c) => sameTarget(c.t, this.lock!)) : -1;
    this.lock = list[(cur + 1) % list.length].t;
    this.lockProgress = 0;
  }

  private updateLock(dt: number, s: FlightState, fwd: Vector3) {
    if (this.lock && !lockAlive(this.lock)) {
      this.lock = null;
      this.lockProgress = 0;
    }
    // Auto-select bandits that fly into the nose
    if (!this.lock) {
      const near = this.candidates(s, fwd, (12 * Math.PI) / 180).find((c) => c.t.type === 'air');
      if (near) this.lock = near.t;
    }
    if (!this.lock) return;
    const p = lockPos(this.lock);
    _v.subVectors(p, s.pos);
    const dist = _v.length();
    const angle = fwd.angleTo(_v);
    const range = this.lock.type === 'air' ? LOCK_RANGE_AIR : LOCK_RANGE_GROUND;
    if (dist > range * 1.5 || angle > SELECT_CONE * 1.3) {
      this.lock = null;
      this.lockProgress = 0;
      return;
    }
    const inSeeker = angle < LOCK_CONE && dist < range && this.loadout.missileGuided && this.ammo.missiles > 0;
    const was = this.lockProgress;
    this.lockProgress = inSeeker ? Math.min(1, this.lockProgress + dt / 1.3) : Math.max(0, this.lockProgress - dt * 1.5);
    if (was < 1 && this.lockProgress >= 1) this.say('LOCK', 'good');
  }

  // ───────── Enemies ─────────
  private spawnEnemy(s: FlightState) {
    const type = this.enemyTypes[Math.floor(this.rand() * this.enemyTypes.length)];
    const headingFwd = _v.set(s.vel.x, 0, s.vel.z).normalize();
    const ang = (this.rand() - 0.5) * 2.2;
    const dir = headingFwd.clone().applyAxisAngle(UP, ang);
    const dist = 7000 + this.rand() * 2500;
    const pos = s.pos.clone().addScaledVector(dir, dist);
    pos.y = Math.max(this.ground(pos.x, pos.z) + 700, s.pos.y + (this.rand() - 0.3) * 800);
    const speed = type.era === 'ww2' ? 140 : type.era === 'early' ? 220 : 250;
    const toPlayer = _w.subVectors(s.pos, pos).normalize();
    const quat = new Quaternion();
    _m.lookAt(pos, pos.clone().add(toPlayer), UP);
    quat.setFromRotationMatrix(_m);
    const hp = type.era === 'ww2' ? 10 : 14;
    const enemy: Enemy = {
      id: this.nextEnemyId++,
      aircraft: type,
      pos,
      vel: toPlayer.clone().multiplyScalar(speed),
      quat,
      speed,
      bank: 0,
      hp,
      maxHp: hp,
      alive: true,
      deathT: -1,
      diedAt: 0,
      mode: 'attack',
      modeT: 0,
      gunCd: 2,
      missileCd: 10 + this.rand() * 8,
      missiles: type.era === 'ww2' || type.era === 'early' ? 0 : 2,
      radius: Math.max(type.model.length, type.model.wing.span) * 0.42,
      throttle: 0.85,
      ab: 0,
      propAngle: 0,
      points: 500,
    };
    this.enemies.push(enemy);
    this.rosterVersion++;
  }

  private updateEnemies(dt: number, s: FlightState): string | null {
    const alive = this.enemies.filter((e) => e.alive).length;
    const maxAlive = this.airKills >= 4 ? 3 : 2;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && alive < maxAlive) {
      const n = Math.min(maxAlive - alive, this.waves === 0 ? 2 : 1);
      for (let i = 0; i < n; i++) this.spawnEnemy(s);
      this.say(n > 1 ? `${n} bandits inbound` : 'Bandit inbound', 'bad');
      this.waves++;
      this.spawnTimer = 30 + this.rand() * 20;
    }

    for (const e of this.enemies) {
      e.propAngle = (e.propAngle + dt * 60) % (Math.PI * 2);
      if (!e.alive) {
        // Falls burning, then removed after impact
        if (e.deathT >= 0) {
          e.deathT += dt;
          e.vel.y -= G * dt;
          e.pos.addScaledVector(e.vel, dt);
          _q.setFromAxisAngle(_fwd.set(0, 0, -1), dt * 2.5);
          e.quat.multiply(_q);
          if (e.pos.y < this.ground(e.pos.x, e.pos.z) + 2) {
            this.events.push({ type: 'explosion', pos: e.pos.clone(), size: 1.6, air: false });
            e.deathT = -1;
          }
        }
        continue;
      }
      _fwd.set(0, 0, -1).applyQuaternion(e.quat);
      const fwd = _fwd.clone();
      const toP = _v.subVectors(s.pos, e.pos);
      const dist = toP.length();
      toP.normalize();
      const angleToPlayer = fwd.angleTo(toP);

      // Behaviour
      e.modeT -= dt;
      if (e.mode === 'attack' && dist < 350) {
        e.mode = 'extend';
        e.modeT = 4 + this.rand() * 2;
      } else if (e.mode !== 'attack' && e.modeT <= 0) e.mode = 'attack';
      const tracked = this.projectiles.some((p) => p.alive && p.target?.type === 'air' && p.target.enemy === e && !p.decoy);
      if (tracked && e.mode !== 'evade') {
        e.mode = 'evade';
        e.modeT = 3;
      }

      const desired = new Vector3();
      let aimErr = 9;
      if (e.mode === 'attack') {
        const tLead = Math.min(3, dist / 900);
        desired.copy(s.pos).addScaledVector(s.vel, tLead).sub(e.pos).normalize();
        aimErr = fwd.angleTo(desired);
      } else if (e.mode === 'extend') {
        desired.copy(fwd).addScaledVector(toP, -0.6).setY(0.15).normalize();
      } else {
        // Break turn across the missile's path
        desired.crossVectors(fwd, UP).multiplyScalar(e.id % 2 ? 1 : -1).add(fwd).setY(-0.1).normalize();
        if (e.modeT > 2.9 && this.rand() < 0.35) {
          // Enemy flare: chance to spoof the missile
          for (const p of this.projectiles) if (p.alive && p.target?.type === 'air' && p.target.enemy === e) p.decoy = e.pos.clone().addScaledVector(fwd, -60);
          this.events.push({ type: 'flare', pos: e.pos.clone() });
        }
      }

      // Terrain avoidance: look ahead
      const lookX = e.pos.x + e.vel.x * 2.5;
      const lookZ = e.pos.z + e.vel.z * 2.5;
      const floor = Math.max(this.ground(e.pos.x, e.pos.z), this.ground(lookX, lookZ)) + 280;
      if (e.pos.y < floor) desired.y = Math.max(desired.y, 0.6 + (floor - e.pos.y) / 300);
      desired.normalize();

      // Turn towards desired direction at a limited rate
      const maxTurn = (e.aircraft.era === 'ww2' ? 0.55 : 0.5) * dt;
      const ang = fwd.angleTo(desired);
      const newFwd = ang > 1e-4 ? fwd.clone().lerp(desired, Math.min(1, maxTurn / ang)).normalize() : fwd.clone();
      // Bank into the turn
      const yawRate = _w.crossVectors(fwd, newFwd).dot(UP) / dt;
      const targetBank = Math.max(-1.35, Math.min(1.35, -yawRate * 3.2));
      e.bank += (targetBank - e.bank) * Math.min(1, dt * 3);
      _up.copy(UP).applyAxisAngle(newFwd, e.bank);
      _m.lookAt(e.pos, _w.copy(e.pos).add(newFwd), _up);
      e.quat.setFromRotationMatrix(_m);

      const cruise = e.aircraft.era === 'ww2' ? 150 : e.aircraft.era === 'early' ? 230 : 260;
      const wanted = e.mode === 'evade' ? cruise * 1.25 : e.mode === 'extend' ? cruise * 1.15 : dist > 3000 ? cruise * 1.2 : cruise;
      e.speed += (wanted - e.speed) * dt * 0.4 - G * newFwd.y * dt * 0.6;
      e.speed = Math.max(110, e.speed);
      e.throttle = Math.min(1, wanted / cruise * 0.8);
      e.ab = e.speed < wanted - 15 && e.aircraft.model.propulsion === 'jet' ? 1 : 0;
      e.vel.copy(newFwd).multiplyScalar(e.speed);
      e.pos.addScaledVector(e.vel, dt);

      if (e.pos.y < this.ground(e.pos.x, e.pos.z) + 3) {
        this.killEnemy(e, 'Bandit crashed', false);
        continue;
      }

      // Guns
      e.gunCd -= dt;
      if (e.mode === 'attack' && dist < 1100 && aimErr < 0.06 && e.gunCd <= 0) {
        e.gunCd = 0.09;
        const dir = fwd.clone().add(_w.set(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(0.035)).normalize();
        this.fire('ebullet', e.pos.clone().addScaledVector(fwd, e.aircraft.model.length * 0.5), e.vel.clone().addScaledVector(dir, 900), 2, null);
      }
      // Missiles
      e.missileCd -= dt;
      if (e.missiles > 0 && e.missileCd <= 0 && dist > 1200 && dist < 5000 && angleToPlayer < 0.35) {
        e.missiles--;
        e.missileCd = 14 + this.rand() * 8;
        this.fire('emissile', e.pos.clone(), e.vel.clone(), 15, null);
        this.events.push({ type: 'launch', pos: e.pos.clone(), enemy: true });
        this.say('MISSILE LAUNCH — deploy flares, break turn', 'bad');
      }

      // Mid-air collision
      if (dist < e.radius + 4) {
        this.killEnemy(e, 'Mid-air collision', false);
        return 'Mid-air collision';
      }
    }
    // Drop wrecks that have finished falling
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive && ((e.deathT < 0 && this.time - e.diedAt > 1) || e.deathT > 30)) {
        this.enemies.splice(i, 1);
        this.rosterVersion++;
      }
    }
    return null;
  }

  private killEnemy(e: Enemy, msg: string, byPlayer: boolean) {
    e.alive = false;
    e.deathT = 0;
    e.diedAt = this.time;
    this.events.push({ type: 'explosion', pos: e.pos.clone(), size: 1.2, air: true });
    if (this.lock?.type === 'air' && this.lock.enemy === e) this.lock = null;
    if (byPlayer) {
      this.airKills++;
      this.score += e.points;
      this.say(`Splash one — ${e.aircraft.name.split(' ').slice(-2).join(' ')} destroyed  +${e.points}`, 'good');
    } else this.say(msg, 'info');
  }

  private damageTarget(t: GroundTarget, dmg: number) {
    if (!t.alive) return;
    t.hp -= dmg;
    if (t.hp <= 0) {
      t.alive = false;
      this.groundKills++;
      this.score += t.points;
      this.events.push({ type: 'explosion', pos: t.pos.clone().setY(t.pos.y + 3), size: t.kind === 'fuel' ? 2.2 : 1.1, air: false });
      this.say(`${t.name} destroyed  +${t.points}`, 'good');
      if (this.lock?.type === 'ground' && this.lock.target === t) this.lock = null;
      if (this.targetsLeft === 0) {
        this.score += 2000;
        this.say('All ground targets destroyed  +2000', 'good');
      }
    }
  }

  private damageEnemy(e: Enemy, dmg: number) {
    if (!e.alive) return;
    e.hp -= dmg;
    if (e.hp <= 0) this.killEnemy(e, '', true);
  }

  private damagePlayer(dmg: number, by: string): string | null {
    this.hp -= dmg;
    this.lastHitT = this.time;
    this.events.push({ type: 'playerHit', damage: dmg });
    if (this.hp <= 0) {
      this.hp = 0;
      this.killedBy = by;
      return by;
    }
    return null;
  }

  private blast(pos: Vector3, radius: number, dmg: number) {
    for (const t of this.targets) {
      if (!t.alive) continue;
      const d = t.pos.distanceTo(pos) - t.radius;
      if (d < radius) this.damageTarget(t, dmg * (1 - Math.max(0, d) / radius));
    }
    for (const o of this.obstacles) {
      if (o.alive && o.kind === 'balloon' && pos.distanceTo(_w.copy(o.pos).setY(o.pos.y + o.height)) < radius + o.radius) this.popBalloon(o);
    }
  }

  private popBalloon(o: Obstacle) {
    o.alive = false;
    this.score += 50;
    this.events.push({ type: 'explosion', pos: o.pos.clone().setY(o.pos.y + o.height), size: 0.7, air: true });
    this.say('Balloon down  +50', 'good');
  }

  // ───────── SAMs and flak ─────────
  private updateSams(dt: number, s: FlightState): string | null {
    for (const t of this.targets) {
      if (t.kind !== 'sam' || !t.alive) continue;
      let cd = (this.samCd.get(t.id) ?? 10) - dt;
      const dist = t.pos.distanceTo(s.pos);
      const agl = s.pos.y - this.ground(s.pos.x, s.pos.z);
      if (cd <= 0 && dist < 7000 && agl > 80) {
        cd = 16 + this.rand() * 10;
        const p = t.pos.clone().setY(t.pos.y + 4);
        this.fire('emissile', p, new Vector3(0, 120, 0).addScaledVector(_v.subVectors(s.pos, p).normalize(), 80), 16, null);
        this.events.push({ type: 'launch', pos: p.clone(), enemy: true });
        this.say('SAM LAUNCH — deploy flares, go low', 'bad');
      }
      this.samCd.set(t.id, cd);
    }
    return null;
  }

  private updateFlak(dt: number, s: FlightState): string | null {
    // Anti-aircraft fire around live clusters when flying low and slow over them
    this.flakCd -= dt;
    if (this.flakCd > 0) return null;
    this.flakCd = 0.35;
    for (const [ci, c] of this.clusters.entries()) {
      if (!this.targets.some((t) => t.cluster === ci && t.alive)) continue;
      const dx = s.pos.x - c.center.x;
      const dz = s.pos.z - c.center.z;
      const horiz = Math.hypot(dx, dz);
      const alt = s.pos.y - c.center.y;
      if (horiz > 3500 || alt > 3000 || alt < 0) continue;
      const scatter = 60 + horiz * 0.05 + s.speed * 0.25;
      const burst = s.pos.clone().addScaledVector(s.vel, 0.6).add(_w.set(this.rand() - 0.5, this.rand() - 0.5, this.rand() - 0.5).multiplyScalar(scatter * 2));
      this.events.push({ type: 'flak', pos: burst });
      const d = burst.distanceTo(s.pos);
      if (d < 22) return this.damagePlayer(Math.round(14 * (1 - d / 22)) + 2, 'Flak');
    }
    return null;
  }

  // ───────── Projectiles ─────────
  private updateProjectiles(dt: number, s: FlightState): string | null {
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      p.prev.copy(p.pos);
      p.life -= dt;
      if (p.life <= 0) {
        if (p.kind === 'missile' || p.kind === 'emissile' || p.kind === 'rocket') this.events.push({ type: 'explosion', pos: p.pos.clone(), size: 0.4, air: true });
        p.alive = false;
        continue;
      }
      switch (p.kind) {
        case 'bullet':
        case 'ebullet':
          p.vel.y -= G * dt;
          break;
        case 'bomb':
          p.vel.y -= G * dt;
          p.vel.multiplyScalar(1 - dt * 0.015);
          break;
        case 'rocket': {
          const sp = p.vel.length();
          p.vel.multiplyScalar(Math.min(sp + 300 * dt, 650) / sp);
          p.vel.y -= G * dt * 0.3;
          break;
        }
        case 'missile':
        case 'emissile': {
          const enemyMsl = p.kind === 'emissile';
          const aim = p.decoy ?? (enemyMsl ? s.pos : p.target ? lockPos(p.target) : null);
          const sp = p.vel.length();
          const maxSp = enemyMsl ? 620 : 780;
          const newSp = Math.min(sp + 280 * dt, maxSp);
          if (aim) {
            // Lead pursuit with limited turn rate (beatable with a hard break turn)
            const tgtVel = p.decoy ? null : enemyMsl ? s.vel : p.target?.type === 'air' ? p.target.enemy.vel : null;
            const tgo = Math.min(4, aim.distanceTo(p.pos) / Math.max(1, newSp));
            const lead = _w.copy(aim);
            if (tgtVel) lead.addScaledVector(tgtVel, tgo);
            const want = lead.sub(p.pos).normalize();
            const cur = _v.copy(p.vel).normalize();
            const ang = cur.angleTo(want);
            const turn = (enemyMsl ? 0.42 : 0.6) * dt;
            if (ang > 1e-4) cur.lerp(want, Math.min(1, turn / ang)).normalize();
            p.vel.copy(cur).multiplyScalar(newSp);
            if (enemyMsl && !p.decoy) {
              this.missileWarning = 1.2;
              const rel = _w.subVectors(p.pos, s.pos);
              const nose = _fwd.set(0, 0, -1).applyQuaternion(s.quat);
              const right = _up.set(1, 0, 0).applyQuaternion(s.quat);
              this.threatBearing = (Math.atan2(rel.dot(right), rel.dot(nose)) * 180) / Math.PI;
            }
            if (p.decoy && p.pos.distanceTo(p.decoy) < 25) {
              this.events.push({ type: 'explosion', pos: p.pos.clone(), size: 0.4, air: true });
              p.alive = false;
              continue;
            }
          } else p.vel.multiplyScalar(newSp / sp);
          break;
        }
      }
      p.pos.addScaledVector(p.vel, dt);

      // Ground / sea impact
      const gh = this.ground(p.pos.x, p.pos.z);
      if (p.pos.y <= gh) {
        p.pos.y = gh;
        p.alive = false;
        if (p.kind === 'bullet' || p.kind === 'ebullet') {
          if (p.kind === 'bullet') this.events.push({ type: 'impact', pos: p.pos.clone() });
          this.bulletVsGround(p);
        } else {
          const big = p.kind === 'bomb';
          this.events.push({ type: 'explosion', pos: p.pos.clone(), size: big ? 2 : 0.9, air: false });
          this.blast(p.pos, big ? 55 : p.kind === 'rocket' ? 18 : 26, big ? 40 : p.kind === 'rocket' ? 8 : 26);
        }
        continue;
      }

      // Hits
      if (p.kind === 'bullet') {
        for (const e of this.enemies) {
          if (e.alive && segDist(p.prev, p.pos, e.pos) < e.radius) {
            p.alive = false;
            this.shotsHit++;
            this.events.push({ type: 'impact', pos: p.pos.clone() });
            this.damageEnemy(e, 1);
            break;
          }
        }
        if (p.alive) this.bulletVsGround(p);
        if (p.alive) {
          for (const o of this.obstacles) {
            if (o.alive && o.kind === 'balloon' && segDist(p.prev, p.pos, _v.copy(o.pos).setY(o.pos.y + o.height)) < o.radius) {
              p.alive = false;
              this.popBalloon(o);
              break;
            }
          }
        }
      } else if (p.kind === 'ebullet') {
        if (segDist(p.prev, p.pos, s.pos) < 6) {
          p.alive = false;
          const death = this.damagePlayer(3, 'Shot down by enemy guns');
          if (death) return death;
        }
      } else if (p.kind === 'emissile') {
        if (!p.decoy && segDist(p.prev, p.pos, s.pos) < 14) {
          p.alive = false;
          this.events.push({ type: 'explosion', pos: p.pos.clone(), size: 0.8, air: true });
          const death = this.damagePlayer(45, 'Shot down by a missile');
          if (death) return death;
        }
      } else if (p.kind === 'missile' || p.kind === 'rocket') {
        for (const e of this.enemies) {
          if (e.alive && segDist(p.prev, p.pos, e.pos) < e.radius + (p.kind === 'missile' ? 10 : 2)) {
            p.alive = false;
            this.events.push({ type: 'explosion', pos: p.pos.clone(), size: 0.9, air: true });
            this.damageEnemy(e, p.kind === 'missile' ? 30 : 8);
            break;
          }
        }
        if (p.alive) {
          for (const t of this.targets) {
            if (t.alive && segDist(p.prev, p.pos, t.pos) < t.radius + 3) {
              p.alive = false;
              this.events.push({ type: 'explosion', pos: p.pos.clone(), size: 1, air: false });
              this.blast(p.pos, p.kind === 'missile' ? 26 : 18, p.kind === 'missile' ? 26 : 8);
              break;
            }
          }
        }
      }
    }
    // Compact the list
    let j = 0;
    for (let i = 0; i < this.projectiles.length; i++) if (this.projectiles[i].alive) this.projectiles[j++] = this.projectiles[i];
    this.projectiles.length = j;
    return null;
  }

  private bulletVsGround(p: Projectile) {
    for (const t of this.targets) {
      if (t.alive && segDist(p.prev, p.pos, t.pos) < t.radius) {
        p.alive = false;
        this.shotsHit++;
        this.damageTarget(t, 1);
        return;
      }
    }
  }
}

export function lockPos(t: LockTarget): Vector3 {
  return t.type === 'air' ? t.enemy.pos : t.target.pos;
}
function lockAlive(t: LockTarget): boolean {
  return t.type === 'air' ? t.enemy.alive : t.target.alive;
}
function sameTarget(a: LockTarget, b: LockTarget) {
  return a.type === 'air' ? b.type === 'air' && a.enemy === b.enemy : b.type === 'ground' && a.target === b.target;
}
export function lockName(t: LockTarget): string {
  return t.type === 'air' ? t.enemy.aircraft.name : t.target.name;
}
