import { ContactShadows, Environment, Float, Grid, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { Aircraft } from '../../content/types';
import { AircraftModel, type EngineLive } from './AircraftModel';

interface Props {
  aircraft: Aircraft;
  /** 'hangar' = user can orbit/zoom; 'menu' = slow cinematic turntable */
  mode?: 'hangar' | 'menu';
  afterburner?: boolean;
  className?: string;
}

const VIEW_DIR = new THREE.Vector3(-0.72, 0.28, -0.82).normalize();

function displayHeight(a: Aircraft) {
  return a.model.radius * (a.model.heightScale ?? 1) + 1.6;
}

/** Smoothly re-frames the camera when the aircraft changes. */
function CameraFramer({ aircraft, mode }: { aircraft: Aircraft; mode: 'hangar' | 'menu' }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const framing = useRef(0);
  const size = Math.max(aircraft.model.length, aircraft.model.wing.span);
  const desired = size * (mode === 'menu' ? 1.15 : 1.45);
  const h = displayHeight(aircraft);

  useEffect(() => {
    framing.current = 1.4;
    if (controls) controls.target.set(0, h * 0.85, mode === 'menu' ? size * 0.12 : 0);
  }, [aircraft.id, controls, h, mode, size]);

  useEffect(() => {
    camera.position.copy(VIEW_DIR).multiplyScalar(desired).add(new THREE.Vector3(0, h * 0.6, 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((_, dt) => {
    if (framing.current <= 0 || !controls) return;
    framing.current -= dt;
    const offset = camera.position.clone().sub(controls.target);
    const dist = offset.length();
    const next = THREE.MathUtils.damp(dist, desired, 4, dt);
    camera.position.copy(controls.target).add(offset.multiplyScalar(next / dist));
    controls.update();
  });
  return null;
}

function Engine({ aircraft, afterburner }: { aircraft: Aircraft; afterburner: boolean }) {
  const engine = useRef<EngineLive>({ throttle: 0.3, ab: 0, propAngle: 0 });
  useFrame((_, dt) => {
    const e = engine.current;
    const target = afterburner ? 1 : 0.3;
    e.throttle = THREE.MathUtils.damp(e.throttle, target, 2.5, dt);
    e.ab = THREE.MathUtils.damp(e.ab, afterburner && aircraft.flight.thrustAbN ? 1 : 0, 3, dt);
    e.propAngle = (e.propAngle + dt * (4 + e.throttle * 14)) % (Math.PI * 2);
  });
  return <AircraftModel aircraft={aircraft} engine={engine} />;
}

export function AircraftShowcase({ aircraft, mode = 'hangar', afterburner = false, className }: Props) {
  const h = displayHeight(aircraft);
  return (
    <div className={className}>
      <Canvas shadows dpr={[1, 2]} camera={{ fov: mode === 'menu' ? 30 : 35, near: 0.1, far: 400 }} gl={{ antialias: true }}>
        <color attach="background" args={['#07090b']} />
        <fog attach="fog" args={['#07090b', 35, 120]} />

        <ambientLight intensity={0.15} />
        <directionalLight
          position={[-12, 18, -10]}
          intensity={2.2}
          color="#fff3e2"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-20}
          shadow-camera-right={20}
          shadow-camera-top={20}
          shadow-camera-bottom={-20}
          shadow-bias={-0.0003}
        />
        <spotLight position={[10, 6, 16]} angle={0.6} penumbra={1} intensity={120} color="#4fb3ff" distance={60} />
        <spotLight position={[-14, 4, 12]} angle={0.5} penumbra={1} intensity={60} color="#ff9933" distance={50} />

        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={2} color="#dfe9f5" scale={[20, 6, 1]} position={[0, 10, -12]} />
          <Lightformer form="rect" intensity={1.2} color="#b9cde3" scale={[30, 10, 1]} position={[0, 16, 4]} rotation-x={Math.PI / 2} />
          <Lightformer form="ring" intensity={1.5} color="#4fb3ff" scale={8} position={[14, 4, 10]} />
          <Lightformer form="rect" intensity={0.6} color="#ff9933" scale={[10, 4, 1]} position={[-16, 3, 8]} />
        </Environment>

        <Float key={aircraft.id} speed={1.1} rotationIntensity={0.12} floatIntensity={0.35} floatingRange={[-0.15, 0.15]}>
          <group position-y={h}>
            <Engine aircraft={aircraft} afterburner={afterburner} />
          </group>
        </Float>

        <ContactShadows position-y={0.01} scale={60} blur={2.6} opacity={0.7} far={14} resolution={1024} color="#000000" />
        <Grid
          infiniteGrid
          cellSize={1}
          sectionSize={5}
          cellThickness={0.6}
          sectionThickness={1}
          cellColor="#121a20"
          sectionColor="#1d3a2c"
          fadeDistance={70}
          fadeStrength={1.5}
        />

        <OrbitControls
          makeDefault
          autoRotate
          autoRotateSpeed={mode === 'menu' ? 0.35 : 0.6}
          enablePan={false}
          enableZoom={mode === 'hangar'}
          enableRotate={mode === 'hangar'}
          minDistance={4}
          maxDistance={60}
          maxPolarAngle={Math.PI / 2 - 0.04}
          enableDamping
        />
        <CameraFramer aircraft={aircraft} mode={mode} />

        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur intensity={0.9} luminanceThreshold={0.85} luminanceSmoothing={0.2} />
          <Vignette offset={0.25} darkness={0.75} />
        </EffectComposer>
      </Canvas>
    </div>
  );
}
