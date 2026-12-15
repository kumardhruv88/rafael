import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, SMAA, Vignette } from '@react-three/postprocessing';
import { useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { Quality } from '../stores/settings';
import type { FlightAudio } from './audio/flightAudio';
import { Cockpit } from './cockpit/Cockpit';
import { CombatLayer } from './combat/CombatLayer';
import { lockName, lockPos } from './combat/combat';
import type { HudFrame } from './hud/hudFrame';
import { MAX_MARKERS } from './hud/hudFrame';
import type { InputManager } from './input/input';
import { AircraftModel, type EngineLive } from './models/AircraftModel';
import { cockpitAnchor } from './models/proceduralAircraft';
import type { FlightSession } from './session';
import { CloudField } from './world/CloudField';
import { Terrain, TERRAIN_VIEW_DISTANCE } from './world/Terrain';
import { WorldEnvironment } from './world/WorldEnvironment';
import { groundHeight } from './world/terrainHeight';

export type CameraMode = 'chase' | 'far' | 'cockpit';
export const CAMERA_MODES: CameraMode[] = ['cockpit', 'chase', 'far'];

const QUALITY = {
  low: { terrainRadius: 3, clouds: 30, shadows: false, post: false, detail: { treeRing: 0, buildingRing: 1 } },
  medium: { terrainRadius: 5, clouds: 55, shadows: true, post: true, detail: { treeRing: 1, buildingRing: 2 } },
  high: { terrainRadius: 6, clouds: 80, shadows: true, post: true, detail: { treeRing: 1, buildingRing: 3 } },
} satisfies Record<Quality, { terrainRadius: number; clouds: number; shadows: boolean; post: boolean; detail: { treeRing: number; buildingRing: number } }>;

interface Props {
  session: FlightSession;
  input: InputManager;
  cameraMode: MutableRefObject<CameraMode>;
  quality: Quality;
  onStatusChange: () => void;
  onCycleCamera: () => void;
  onTogglePause: () => void;
  hud: HudFrame;
  audio: FlightAudio;
}

/** Fireball + smoke burst shown on impact. */
function Explosion({ at }: { at: THREE.Vector3 }) {
  const fire = useRef<THREE.Mesh>(null);
  const smoke = useRef<THREE.Mesh>(null);
  const t = useRef(0);
  useFrame((_, dt) => {
    t.current += dt;
    const k = t.current;
    if (fire.current) {
      fire.current.scale.setScalar(4 + k * 40);
      (fire.current.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k * 0.9);
    }
    if (smoke.current) {
      smoke.current.scale.setScalar(6 + k * 22);
      smoke.current.position.y = at.y + k * 12;
      (smoke.current.material as THREE.MeshStandardMaterial).opacity = Math.max(0, 0.8 - k * 0.12);
    }
  });
  return (
    <group position={at}>
      <mesh ref={fire}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshBasicMaterial color="#ffb04a" transparent toneMapped={false} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh ref={smoke}>
        <sphereGeometry args={[1, 20, 14]} />
        <meshStandardMaterial color="#2b2b2b" transparent depthWrite={false} roughness={1} />
      </mesh>
    </group>
  );
}

const _p = new THREE.Vector3();
const _c = new THREE.Vector3();
const _g = new THREE.Vector3();
const _fw = new THREE.Vector3();
const _bv = new THREE.Vector3();

/** Project a world point to HUD pixels. Returns false when behind the camera. */
function toScreen(world: THREE.Vector3, camera: THREE.Camera, w: number, h: number, out: { x: number; y: number; on: boolean }) {
  _p.copy(world).project(camera);
  const front = _p.z < 1;
  out.x = ((_p.x + 1) / 2) * w;
  out.y = ((1 - _p.y) / 2) * h;
  out.on = front && Math.abs(_p.x) <= 0.97 && Math.abs(_p.y) <= 0.95;
  return front;
}
/** Screen-space direction (0 = up, clockwise) to a world point, for off-screen arrows. */
function edgeAngle(world: THREE.Vector3, camera: THREE.Camera) {
  _c.copy(world).applyMatrix4(camera.matrixWorldInverse);
  return Math.atan2(_c.x, _c.y);
}

function PlayerRig({ session, input, cameraMode, onStatusChange, onCycleCamera, onTogglePause, focus, hud, audio }: Props & { focus: MutableRefObject<THREE.Vector3> }) {
  const group = useRef<THREE.Group>(null);
  const { camera, size } = useThree() as { camera: THREE.PerspectiveCamera; size: { width: number; height: number } };
  const engine = useRef<EngineLive>({ throttle: 0.8, ab: 0, propAngle: 0 });
  const lastStatus = useRef(session.status);
  const crashAt = useRef<THREE.Vector3 | null>(null);
  const shake = useRef(0);
  const ccipTick = useRef(0);
  const a = session.aircraft;
  const size3 = Math.max(a.model.length, a.model.wing.span);

  const tmp = useMemo(
    () => ({
      qs: session.state.quat.clone(),
      off: new THREE.Vector3(),
      fwd: new THREE.Vector3(),
      up: new THREE.Vector3(),
      look: new THREE.Vector3(),
      m: new THREE.Matrix4(),
      ql: new THREE.Quaternion(),
      e: new THREE.Euler(0, 0, 0, 'YXZ'),
      eye: new THREE.Vector3(),
    }),
    [session],
  );

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    // Edge-triggered buttons that work in any state
    if (input.consume('KeyC') || input.consumePad(3)) onCycleCamera();
    if (input.consumePad(9)) onTogglePause();
    if (input.consume('KeyM')) audio.setMuted(!audio.muted);

    session.update(dt, (fdt) => {
      input.sample(fdt, session.controls);
      input.sampleWeapons(session.weaponInput);
    });
    input.updateLook(dt);
    const s = session.state;
    const combat = session.combat;

    if (session.status !== lastStatus.current) {
      if (session.status === 'crashed') crashAt.current = s.pos.clone();
      lastStatus.current = session.status;
      onStatusChange();
    }

    const g = group.current;
    if (g) {
      g.visible = session.status !== 'crashed';
      g.position.copy(s.pos);
      g.quaternion.copy(s.quat);
    }
    engine.current.throttle = s.throttle;
    engine.current.ab = s.ab;
    engine.current.propAngle = s.propAngle;
    focus.current.copy(s.pos);

    audio.update(dt, {
      throttle: s.throttle,
      ab: s.ab,
      speed: s.speed,
      gun: !!combat?.gunFiring,
      lock: combat?.lockProgress ?? 0,
      hasLock: !!combat?.lock && !!combat?.loadout.missileGuided,
      warning: !!combat && combat.missileWarning > 0,
      running: session.status === 'running',
    });

    if (session.status === 'crashed') return; // camera holds its last position, watching the impact

    // ── Camera ──
    const mode = cameraMode.current;
    const look = input.look;
    const k = 1 - Math.exp(-dt * (mode === 'cockpit' ? 30 : 6));
    tmp.qs.slerp(s.quat, k);
    if (mode === 'cockpit') {
      // Pilot's eye, with head look and a little G-induced head movement
      tmp.off.copy(cockpitEye(a));
      tmp.off.y -= Math.max(-0.03, Math.min(0.06, (s.gLoad - 1) * 0.008));
      camera.position.copy(s.pos).add(tmp.off.applyQuaternion(s.quat));
      tmp.e.set(look.pitch, look.yaw, 0, 'YXZ');
      tmp.ql.setFromEuler(tmp.e);
      camera.quaternion.copy(s.quat).multiply(tmp.ql);
      camera.near = 0.12;
    } else {
      const dist = mode === 'far' ? size3 * 3.6 : size3 * 1.55;
      tmp.off.set(0, size3 * (mode === 'far' ? 0.6 : 0.3), dist);
      tmp.e.set(-look.pitch * 0.8, look.yaw, 0, 'YXZ');
      tmp.ql.setFromEuler(tmp.e);
      tmp.off.applyQuaternion(tmp.ql).applyQuaternion(tmp.qs);
      camera.position.copy(s.pos).add(tmp.off);
      const minY = groundHeight(camera.position.x, camera.position.z) + 3;
      if (camera.position.y < minY) camera.position.y = minY;
      tmp.up.set(0, 1, 0).applyQuaternion(tmp.qs);
      if (look.active || Math.abs(look.yaw) > 0.05) tmp.look.copy(s.pos);
      else tmp.look.copy(s.pos).addScaledVector(tmp.fwd.set(0, 0, -1).applyQuaternion(tmp.qs), size3 * 3);
      tmp.m.lookAt(camera.position, tmp.look, tmp.up);
      camera.quaternion.setFromRotationMatrix(tmp.m);
      camera.near = 0.3;
    }
    // Camera shake: hits, nearby explosions, guns, high G
    if (combat?.gunFiring) shake.current = Math.max(shake.current, 0.08);
    if (shake.current > 0.001) {
      const amp = shake.current * 0.012;
      tmp.e.set((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp);
      camera.quaternion.multiply(tmp.ql.setFromEuler(tmp.e));
      shake.current *= Math.exp(-dt * 5);
    }
    const targetFov = mode === 'cockpit' ? 72 : 58 + Math.min(14, s.speed / 30);
    camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 3, dt);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // ── HUD projection ──
    const W = size.width;
    const H = size.height;
    hud.w = W;
    hud.h = H;
    hud.cockpit = mode === 'cockpit';
    hud.looking = Math.abs(look.yaw) > 0.05 || Math.abs(look.pitch) > 0.05;
    hud.pxPerDeg = H / 2 / Math.tan(((camera.fov / 2) * Math.PI) / 180) * (Math.PI / 180);
    if (s.speed > 20) {
      _g.copy(s.vel).normalize().multiplyScalar(2000).add(camera.position);
      toScreen(_g, camera, W, H, hud.fpm);
    } else hud.fpm.on = false;
    if (combat) {
      // Gun pipper at 700 m
      _fw.set(0, 0, -1).applyQuaternion(s.quat);
      const mv = combat.loadout.gunVelocity;
      _bv.copy(s.vel).addScaledVector(_fw, mv);
      const tof = 700 / _bv.length();
      _g.copy(s.pos).addScaledVector(_bv, tof);
      _g.y -= 0.5 * 9.81 * tof * tof;
      toScreen(_g, camera, W, H, hud.gun);

      // CCIP: where a bomb released now would land
      ccipTick.current++;
      if (combat.ammo.bombs > 0 && ccipTick.current % 2 === 0) {
        _g.copy(s.pos);
        _bv.copy(s.vel);
        let t = 0;
        let valid = false;
        for (let i = 0; i < 160; i++) {
          const step = 0.25;
          _bv.y -= 9.81 * step;
          _bv.multiplyScalar(1 - step * 0.015);
          _g.addScaledVector(_bv, step);
          t += step;
          if (_g.y <= groundHeight(_g.x, _g.z)) {
            valid = true;
            break;
          }
        }
        hud.ccip.valid = valid;
        hud.ccip.timeS = t;
        if (valid) toScreen(_g, camera, W, H, hud.ccip);
        else hud.ccip.on = false;
      } else if (combat.ammo.bombs <= 0) hud.ccip.valid = hud.ccip.on = false;

      // Target markers
      let n = 0;
      const push = (pos: THREE.Vector3, kind: 'air' | 'ground' | 'sam', locked: boolean, label: string) => {
        if (n >= MAX_MARKERS) return;
        const m = hud.markers[n++];
        toScreen(pos, camera, W, H, m);
        m.edgeAngle = edgeAngle(pos, camera);
        m.kind = kind;
        m.dist = pos.distanceTo(s.pos);
        m.locked = locked;
        m.label = label;
      };
      for (const e of combat.enemies) {
        if (e.alive) push(e.pos, 'air', combat.lock?.type === 'air' && combat.lock.enemy === e, e.aircraft.name.split(' ').slice(-2).join(' '));
      }
      for (const t of combat.targets) {
        if (!t.alive) continue;
        const d2 = t.pos.distanceToSquared(s.pos);
        if (d2 > 14000 * 14000) continue;
        push(t.pos, t.kind === 'sam' ? 'sam' : 'ground', combat.lock?.type === 'ground' && combat.lock.target === t, t.name);
      }
      hud.markerCount = n;
      if (combat.lock) {
        const lp = lockPos(combat.lock);
        const L = hud.lock ?? { x: 0, y: 0, on: false, edgeAngle: 0, progress: 0, dist: 0, name: '', closure: 0 };
        toScreen(lp, camera, W, H, L);
        L.edgeAngle = edgeAngle(lp, camera);
        L.progress = combat.lockProgress;
        const prevDist = L.dist;
        L.dist = lp.distanceTo(s.pos);
        L.closure = dt > 0 && prevDist > 0 ? (prevDist - L.dist) / dt : 0;
        L.name = lockName(combat.lock);
        hud.lock = L;
      } else hud.lock = null;
    }
  });

  return (
    <>
      <group ref={group}>
        <AircraftModel aircraft={a} engine={engine} />
        <Cockpit session={session} visible={() => cameraMode.current === 'cockpit' && session.status !== 'crashed'} />
      </group>
      {session.combat && <CombatLayer session={session} audio={audio} shake={shake} />}
      {crashAt.current && <Explosion at={crashAt.current} />}
    </>
  );
}

const eyeCache = new Map<string, THREE.Vector3>();
function cockpitEye(a: FlightSession['aircraft']) {
  let e = eyeCache.get(a.id);
  if (!e) {
    e = cockpitAnchor(a).eye;
    eyeCache.set(a.id, e);
  }
  return e;
}

export function FlightScene(props: Props) {
  const focus = useRef(props.session.state.pos.clone());
  const q = QUALITY[props.quality];
  const view = TERRAIN_VIEW_DISTANCE(q.terrainRadius);
  return (
    <>
      <WorldEnvironment focus={focus} viewDistance={view} shadows={q.shadows} />
      <Terrain focus={focus} radius={q.terrainRadius} detail={q.detail} receiveShadow={q.shadows} />
      <CloudField focus={focus} count={q.clouds} radius={view} />
      <PlayerRig {...props} focus={focus} />
      {q.post && (
        <EffectComposer multisampling={0}>
          <SMAA />
          <Bloom mipmapBlur intensity={0.6} luminanceThreshold={0.92} />
          <Vignette offset={0.3} darkness={0.55} />
        </EffectComposer>
      )}
    </>
  );
}
