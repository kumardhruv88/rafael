import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { FlightAudio } from '../audio/flightAudio';
import { ParticleSystem } from '../fx/particles';
import { AircraftModel, type EngineLive } from '../models/AircraftModel';
import type { FlightSession } from '../session';
import type { CombatSystem, Enemy } from './combat';
import { buildBalloon, buildMast, buildTargetModel, wreckModel, type TargetModel } from './targetModels';

const Z = new THREE.Vector3(0, 0, 1);
const TRACER_CAP = 700;
const MISSILE_CAP = 64;
const BOMB_CAP = 24;
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();

function EnemyAircraft({ enemy }: { enemy: Enemy }) {
  const group = useRef<THREE.Group>(null);
  const engine = useRef<EngineLive>({ throttle: 0.8, ab: 0, propAngle: 0 });
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    g.position.copy(enemy.pos);
    g.quaternion.copy(enemy.quat);
    engine.current.throttle = enemy.alive ? enemy.throttle : 0;
    engine.current.ab = enemy.alive ? enemy.ab : 0;
    engine.current.propAngle = enemy.propAngle;
  });
  return (
    <group ref={group}>
      <AircraftModel aircraft={enemy.aircraft} engine={engine} />
    </group>
  );
}

/** Static world objects for the strike range: targets, balloons, masts. */
function useRangeObjects(combat: CombatSystem) {
  const scene = useThree((s) => s.scene);
  const models = useMemo(() => combat.targets.map((t) => buildTargetModel(t.kind)), [combat]);
  const obstacles = useMemo(
    () => combat.obstacles.map((o) => (o.kind === 'balloon' ? buildBalloon(o.height) : { group: buildMast(o.height), balloon: null })),
    [combat],
  );
  useEffect(() => {
    const root = new THREE.Group();
    combat.targets.forEach((t, i) => {
      const g = models[i].group;
      g.position.copy(t.pos);
      g.rotation.y = t.yaw;
      root.add(g);
    });
    combat.obstacles.forEach((o, i) => {
      obstacles[i].group.position.copy(o.pos);
      root.add(obstacles[i].group);
    });
    scene.add(root);
    return () => {
      scene.remove(root);
    };
  }, [combat, models, obstacles, scene]);
  return { models, obstacles };
}

export function CombatLayer({ session, audio, shake }: { session: FlightSession; audio: FlightAudio; shake: MutableRefObject<number> }) {
  const combat = session.combat!;
  const { size, camera } = useThree();
  const { models, obstacles } = useRangeObjects(combat);
  const wrecked = useRef(new Set<number>());
  const [roster, setRoster] = useState<Enemy[]>([]);
  const rosterVersion = useRef(-1);

  const fx = useMemo(() => ({ fire: new ParticleSystem(2500, true), smoke: new ParticleSystem(3500, false) }), []);
  useEffect(() => () => {
    fx.fire.dispose();
    fx.smoke.dispose();
  }, [fx]);

  // Instanced projectiles
  const tracers = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), TRACER_CAP);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, new THREE.Color());
    m.frustumCulled = false;
    return m;
  }, []);
  const missiles = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.14, 0.14, 3.2, 10).rotateX(Math.PI / 2);
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#e6e6e0', roughness: 0.4, metalness: 0.3 }), MISSILE_CAP);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    return m;
  }, []);
  const bombs = useMemo(() => {
    const geo = new THREE.SphereGeometry(1, 12, 8).scale(0.25, 0.25, 1.3);
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#4a4d3a', roughness: 0.6, metalness: 0.4 }), BOMB_CAP);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    return m;
  }, []);
  useEffect(
    () => () => {
      for (const m of [tracers, missiles, bombs]) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    },
    [tracers, missiles, bombs],
  );

  const playerCol = useMemo(() => new THREE.Color(3, 2.1, 0.8), []);
  const enemyCol = useMemo(() => new THREE.Color(3, 0.6, 0.4), []);
  const smokeT = useRef(0);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const s = session.state;
    const running = session.status === 'running';

    if (rosterVersion.current !== combat.rosterVersion) {
      rosterVersion.current = combat.rosterVersion;
      setRoster([...combat.enemies]);
    }

    // ── Events → effects and sound ──
    for (const ev of combat.events) {
      const dist = 'pos' in ev ? ev.pos.distanceTo(camera.position) : 0;
      const vol = (k: number) => k / (1 + dist / 500);
      switch (ev.type) {
        case 'explosion': {
          const n = Math.round(14 + ev.size * 16);
          for (let i = 0; i < n; i++) {
            const sp = (8 + Math.random() * 30) * ev.size;
            _v.set(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).normalize().multiplyScalar(sp);
            fx.fire.emit(ev.pos.x, ev.pos.y, ev.pos.z, _v.x, _v.y, _v.z, 0.6 + Math.random() * 0.6, 6 * ev.size, 22 * ev.size, 1.6, 0.75 + Math.random() * 0.3, 0.25, 0.9, 2.5, 3);
          }
          for (let i = 0; i < n * 0.8; i++) {
            _v.set(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5).multiplyScalar(18 * ev.size);
            const c = 0.08 + Math.random() * 0.1;
            fx.smoke.emit(ev.pos.x, ev.pos.y, ev.pos.z, _v.x, _v.y, _v.z, 4 + Math.random() * 4, 10 * ev.size, 45 * ev.size, c, c, c, 0.8, 1.2, ev.air ? 1 : 3);
          }
          audio.burst({ volume: vol(0.9 * Math.min(1.5, ev.size)), duration: 1.2 + ev.size * 0.4, freq: 900, sweep: 80 });
          if (dist < 400) shake.current = Math.max(shake.current, (1 - dist / 400) * 0.8);
          break;
        }
        case 'impact':
          fx.smoke.emit(ev.pos.x, ev.pos.y + 0.5, ev.pos.z, 0, 6, 0, 1.2, 1.5, 7, 0.45, 0.4, 0.33, 0.7, 1, 0);
          if (Math.random() < 0.4) fx.fire.emit(ev.pos.x, ev.pos.y + 0.5, ev.pos.z, 0, 2, 0, 0.12, 2, 3, 2, 1.5, 0.6, 1, 1, 0);
          break;
        case 'flak':
          fx.fire.emit(ev.pos.x, ev.pos.y, ev.pos.z, 0, 0, 0, 0.18, 6, 14, 2, 1.3, 0.5, 1, 1, 0);
          for (let i = 0; i < 3; i++)
            fx.smoke.emit(ev.pos.x, ev.pos.y, ev.pos.z, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, 5, 8, 26, 0.06, 0.06, 0.06, 0.85, 0.6, 0);
          audio.burst({ volume: vol(0.5), duration: 0.5, freq: 600, sweep: 90 });
          if (dist < 80) shake.current = Math.max(shake.current, 0.35);
          break;
        case 'launch':
          for (let i = 0; i < 6; i++) fx.smoke.emit(ev.pos.x, ev.pos.y, ev.pos.z, (Math.random() - 0.5) * 10, Math.random() * 5, (Math.random() - 0.5) * 10, 2.5, 3, 14, 0.85, 0.85, 0.85, 0.7, 1, 0);
          audio.burst({ volume: vol(ev.enemy ? 0.5 : 0.7), duration: 1.4, freq: 2500, sweep: 300 });
          break;
        case 'bombDrop':
          audio.burst({ volume: 0.3, duration: 0.2, freq: 300, sweep: 80 });
          break;
        case 'flare':
          audio.burst({ volume: vol(0.35), duration: 0.35, freq: 3000, sweep: 600 });
          break;
        case 'playerHit':
          shake.current = Math.max(shake.current, ev.damage > 20 ? 1 : 0.3);
          audio.burst({ volume: ev.damage > 20 ? 0.9 : 0.35, duration: ev.damage > 20 ? 0.9 : 0.15, freq: 1800, sweep: 200 });
          break;
      }
    }
    combat.events.length = 0;

    // ── Range objects ──
    combat.targets.forEach((t, i) => {
      const m: TargetModel = models[i];
      if (!t.alive && !wrecked.current.has(t.id)) {
        wrecked.current.add(t.id);
        wreckModel(m);
      }
      if (t.alive && m.spinner) m.spinner.rotation.y += dt * 1.6;
    });
    combat.obstacles.forEach((o, i) => {
      const ob = obstacles[i];
      if (!o.alive && ob.group.visible) ob.group.visible = false;
      if (ob.balloon) ob.balloon.rotation.y = Math.sin(combat.time * 0.1 + i) * 0.4;
    });

    // ── Continuous smoke: burning wrecks, damaged and falling bandits, missiles, flares ──
    smokeT.current += dt;
    const puff = smokeT.current > 0.12;
    if (puff) smokeT.current = 0;
    if (puff) {
      for (const t of combat.targets) {
        if (t.alive || t.pos.distanceToSquared(s.pos) > 1.6e8) continue;
        const c = 0.07 + Math.random() * 0.06;
        fx.smoke.emit(t.pos.x + (Math.random() - 0.5) * 4, t.pos.y + 3, t.pos.z + (Math.random() - 0.5) * 4, 2, 6 + Math.random() * 4, 1, 9, 6, 40, c, c, c, 0.6, 0.3, 2);
        if (Math.random() < 0.5) fx.fire.emit(t.pos.x, t.pos.y + 2, t.pos.z, 0, 4, 0, 0.6, 5, 2, 1.6, 0.6, 0.15, 0.8, 1, 0);
      }
    }
    for (const e of combat.enemies) {
      const burning = !e.alive || e.hp < e.maxHp * 0.5;
      if (!burning) continue;
      _v.set(0, 0, 1).applyQuaternion(e.quat).multiplyScalar(e.aircraft.model.length * 0.5).add(e.pos);
      const c = e.alive ? 0.25 : 0.1;
      fx.smoke.emit(_v.x, _v.y, _v.z, 0, 0, 0, e.alive ? 2 : 4, 3, e.alive ? 12 : 22, c, c, c, 0.7, 1, 0);
      if (!e.alive) fx.fire.emit(_v.x, _v.y, _v.z, 0, 0, 0, 0.35, 5, 3, 1.8, 0.7, 0.2, 0.9, 1, 0);
    }

    let nt = 0;
    let nm = 0;
    let nb = 0;
    for (const p of combat.projectiles) {
      if (p.kind === 'bullet' || p.kind === 'ebullet') {
        if (nt >= TRACER_CAP) continue;
        const sp = p.vel.length();
        _v.copy(p.vel).divideScalar(sp);
        _q.setFromUnitVectors(Z, _v);
        _s.set(0.22, 0.22, Math.min(28, sp * 0.03));
        _m.compose(_v.multiplyScalar(-_s.z * 0.5).add(p.pos), _q, _s);
        tracers.setMatrixAt(nt, _m);
        tracers.setColorAt(nt, p.kind === 'bullet' ? playerCol : enemyCol);
        nt++;
      } else if (p.kind === 'bomb') {
        if (nb >= BOMB_CAP) continue;
        _v.copy(p.vel).normalize().negate();
        _q.setFromUnitVectors(Z, _v);
        _m.compose(p.pos, _q, _s.set(1, 1, 1));
        bombs.setMatrixAt(nb++, _m);
      } else {
        if (nm >= MISSILE_CAP) continue;
        _v.copy(p.vel).normalize();
        _q.setFromUnitVectors(Z, _v);
        _m.compose(p.pos, _q, _s.set(1, 1, 1));
        missiles.setMatrixAt(nm++, _m);
        // Motor flame and smoke trail
        const back = _v.multiplyScalar(-2);
        fx.fire.emit(p.pos.x + back.x, p.pos.y + back.y, p.pos.z + back.z, 0, 0, 0, 0.06, 2.6, 1, 2, 1.4, 0.7, 1, 1, 0);
        const c = p.kind === 'emissile' ? 0.75 : 0.85;
        fx.smoke.emit(p.pos.x + back.x, p.pos.y + back.y, p.pos.z + back.z, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 3.5, 1.5, 9, c, c, c, 0.55, 0.8, 0.5);
      }
    }
    tracers.count = nt;
    missiles.count = nm;
    bombs.count = nb;
    tracers.instanceMatrix.needsUpdate = true;
    if (tracers.instanceColor) tracers.instanceColor.needsUpdate = true;
    missiles.instanceMatrix.needsUpdate = true;
    bombs.instanceMatrix.needsUpdate = true;

    for (const f of combat.flares) {
      fx.fire.emit(f.pos.x, f.pos.y, f.pos.z, 0, 0, 0, 0.12, 6, 3, 3, 2.6, 1.8, 1, 1, 0);
      fx.smoke.emit(f.pos.x, f.pos.y, f.pos.z, 0, 0, 0, 2, 2, 8, 0.9, 0.9, 0.9, 0.45, 1, 0);
    }

    if (running || session.status === 'crashed') {
      fx.fire.update(dt, size.height, (camera as THREE.PerspectiveCamera).fov);
      fx.smoke.update(dt, size.height, (camera as THREE.PerspectiveCamera).fov);
    }
  });

  return (
    <>
      {roster.map((e) => (
        <EnemyAircraft key={e.id} enemy={e} />
      ))}
      <primitive object={tracers} />
      <primitive object={missiles} />
      <primitive object={bombs} />
      <primitive object={fx.smoke.points} />
      <primitive object={fx.fire.points} />
    </>
  );
}
