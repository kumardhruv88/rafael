import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Bloom, EffectComposer, SMAA, Vignette } from '@react-three/postprocessing';
import { useMemo, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { Aircraft } from '../../content/types';
import { AircraftModel, type EngineLive } from '../models/AircraftModel';
import { CloudField } from '../world/CloudField';
import { Terrain, TERRAIN_VIEW_DISTANCE } from '../world/Terrain';
import { WorldEnvironment } from '../world/WorldEnvironment';
import { groundHeight } from '../world/terrainHeight';

const TERRAIN_RADIUS = 4;

/** The aircraft cruises over the terrain while the camera slowly orbits it, framed off-centre. */
function Flyby({ aircraft, focus, framing }: { aircraft: Aircraft; focus: MutableRefObject<THREE.Vector3>; framing: number }) {
  const group = useRef<THREE.Group>(null);
  const camera = useThree((s) => s.camera);
  const engine = useRef<EngineLive>({ throttle: 0.85, ab: 0, propAngle: 0 });
  const st = useMemo(() => ({ pos: new THREE.Vector3(0, groundHeight(0, 0) + 450, 0), t: 0, heading: 0 }), []);
  const speed = aircraft.era === 'ww2' ? 110 : 170;
  const size = Math.max(aircraft.model.length, aircraft.model.wing.span);
  const euler = useMemo(() => new THREE.Euler(0, 0, 0, 'YXZ'), []);
  const tmp = useMemo(() => ({ dir: new THREE.Vector3(), right: new THREE.Vector3(), look: new THREE.Vector3(), off: new THREE.Vector3() }), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    st.t += dt;
    const t = st.t;

    // Gentle S-turns and terrain-following altitude
    st.heading = Math.sin(t * 0.045) * 0.5;
    const fwdX = Math.sin(st.heading);
    const fwdZ = -Math.cos(st.heading);
    st.pos.x += fwdX * speed * dt;
    st.pos.z += fwdZ * speed * dt;
    let ahead = 0;
    for (const d of [0, 700, 1500, 2500]) ahead = Math.max(ahead, groundHeight(st.pos.x + fwdX * d, st.pos.z + fwdZ * d));
    const targetY = ahead + 380;
    const climb = THREE.MathUtils.clamp((targetY - st.pos.y) * 0.4, -25, 35);
    st.pos.y += climb * dt;

    const bank = -Math.cos(t * 0.045) * 0.5 * 0.9;
    euler.set(Math.atan2(climb, speed) * 0.8, -st.heading, bank);
    const g = group.current;
    if (g) {
      g.position.copy(st.pos);
      g.quaternion.setFromEuler(euler);
    }
    focus.current.copy(st.pos);

    const e = engine.current;
    e.ab = aircraft.flight.thrustAbN ? 0.35 + 0.25 * Math.sin(t * 0.7) : 0;
    e.propAngle = (e.propAngle + dt * 18) % (Math.PI * 2);

    // Orbiting camera, framed so the aircraft sits right of centre
    const a = 2.3 + t * 0.06;
    const dist = size * 2.1;
    tmp.off.set(Math.sin(a) * dist, size * 0.28 + Math.sin(t * 0.21) * size * 0.12, Math.cos(a) * dist);
    camera.position.copy(st.pos).add(tmp.off);
    camera.lookAt(st.pos);
    camera.getWorldDirection(tmp.dir);
    tmp.right.crossVectors(tmp.dir, camera.up).normalize();
    tmp.look.copy(st.pos).addScaledVector(tmp.right, -size * framing);
    camera.lookAt(tmp.look);
  });

  return (
    <group ref={group}>
      <AircraftModel aircraft={aircraft} engine={engine} />
    </group>
  );
}

export function CinematicFlyby({ aircraft, className, framing = 0.55 }: { aircraft: Aircraft; className?: string; framing?: number }) {
  const focus = useRef(new THREE.Vector3());
  const view = TERRAIN_VIEW_DISTANCE(TERRAIN_RADIUS);
  const [dpr, setDpr] = useState(1.25);
  return (
    <div className={className}>
      <Canvas dpr={dpr} camera={{ fov: 38, near: 0.5, far: 60000 }} gl={{ antialias: true }}>
        <PerformanceMonitor onChange={({ factor }) => setDpr(Math.round((0.7 + 0.6 * factor) * 10) / 10)} />
        <WorldEnvironment focus={focus} viewDistance={view} shadows={false} />
        <Terrain focus={focus} radius={TERRAIN_RADIUS} detail={{ treeRing: 1, buildingRing: 2 }} />
        <CloudField focus={focus} count={55} radius={14000} />
        <Flyby key={aircraft.id} aircraft={aircraft} focus={focus} framing={framing} />
        <EffectComposer multisampling={0}>
          <SMAA />
          <Bloom mipmapBlur intensity={0.5} luminanceThreshold={0.92} />
          <Vignette offset={0.3} darkness={0.7} />
        </EffectComposer>
      </Canvas>
    </div>
  );
}
