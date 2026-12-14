import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, SMAA, Vignette } from '@react-three/postprocessing';
import { useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { Quality } from '../stores/settings';
import type { InputManager } from './input/input';
import { AircraftModel, type EngineLive } from './models/AircraftModel';
import type { FlightSession } from './session';
import { CloudField } from './world/CloudField';
import { Terrain, TERRAIN_VIEW_DISTANCE } from './world/Terrain';
import { WorldEnvironment } from './world/WorldEnvironment';
import { groundHeight } from './world/terrainHeight';

export type CameraMode = 'chase' | 'far' | 'cockpit';
export const CAMERA_MODES: CameraMode[] = ['chase', 'far', 'cockpit'];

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

function PlayerRig({ session, input, cameraMode, onStatusChange, onCycleCamera, onTogglePause, focus }: Props & { focus: MutableRefObject<THREE.Vector3> }) {
  const group = useRef<THREE.Group>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const engine = useRef<EngineLive>({ throttle: 0.8, ab: 0, propAngle: 0 });
  const lastStatus = useRef(session.status);
  const crashAt = useRef<THREE.Vector3 | null>(null);
  const a = session.aircraft;
  const size = Math.max(a.model.length, a.model.wing.span);

  const tmp = useMemo(
    () => ({
      qs: session.state.quat.clone(),
      off: new THREE.Vector3(),
      fwd: new THREE.Vector3(),
      up: new THREE.Vector3(),
      look: new THREE.Vector3(),
      m: new THREE.Matrix4(),
    }),
    [session],
  );

  useFrame((_, dt) => {
    // Edge-triggered buttons that work in any state
    if (input.consume('KeyC') || input.consumePad(3)) onCycleCamera();
    if (input.consumePad(9)) onTogglePause();

    session.update(dt, (fdt) => input.sample(fdt, session.controls));
    const s = session.state;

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

    if (session.status === 'crashed') return; // camera holds its last position, watching the impact

    // ── Camera ──
    const mode = cameraMode.current;
    const k = 1 - Math.exp(-dt * (mode === 'cockpit' ? 30 : 6));
    tmp.qs.slerp(s.quat, k);
    if (mode === 'cockpit') {
      tmp.off.set(0, a.model.canopy.height * 0.9 + a.model.radius * 0.6, -a.model.length / 2 + a.model.canopy.z + 0.2);
      camera.position.copy(s.pos).add(tmp.off.applyQuaternion(s.quat));
      camera.quaternion.copy(s.quat);
    } else {
      const dist = mode === 'far' ? size * 3.6 : size * 1.55;
      tmp.off.set(0, size * (mode === 'far' ? 0.6 : 0.3), dist).applyQuaternion(tmp.qs);
      camera.position.copy(s.pos).add(tmp.off);
      const minY = groundHeight(camera.position.x, camera.position.z) + 3;
      if (camera.position.y < minY) camera.position.y = minY;
      tmp.fwd.set(0, 0, -1).applyQuaternion(tmp.qs);
      tmp.up.set(0, 1, 0).applyQuaternion(tmp.qs);
      tmp.look.copy(s.pos).addScaledVector(tmp.fwd, size * 3);
      tmp.m.lookAt(camera.position, tmp.look, tmp.up);
      camera.quaternion.setFromRotationMatrix(tmp.m);
    }
    const targetFov = mode === 'cockpit' ? 70 : 58 + Math.min(14, s.speed / 30);
    camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 3, dt);
    camera.updateProjectionMatrix();
  });

  return (
    <>
      <group ref={group}>
        <AircraftModel aircraft={a} engine={engine} />
      </group>
      {crashAt.current && <Explosion at={crashAt.current} />}
    </>
  );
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
