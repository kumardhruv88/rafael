import { Environment, Lightformer, Sky } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { getWaterMaterial, tickWater } from './materials';
import { WATER_UV_SCALE } from './chunkBuilder';

export const SUN_DIRECTION = new THREE.Vector3(-0.45, 0.42, -0.78).normalize();
const FOG_COLOR = '#b4c6d6';

interface Props {
  focus: MutableRefObject<THREE.Vector3>;
  viewDistance: number;
  shadows: boolean;
}

/** Sky dome, sun, fog, image-based lighting (generated locally) and sea. */
export function WorldEnvironment({ focus, viewDistance, shadows }: Props) {
  const scene = useThree((s) => s.scene);
  const sun = useRef<THREE.DirectionalLight>(null);
  const water = useRef<THREE.Mesh>(null);

  useEffect(() => {
    scene.fog = new THREE.Fog(FOG_COLOR, viewDistance * 0.12, viewDistance * 0.95);
    scene.background = new THREE.Color(FOG_COLOR);
    return () => {
      scene.fog = null;
      scene.background = null;
    };
  }, [scene, viewDistance]);

  const target = useMemo(() => new THREE.Object3D(), []);
  const oceanSize = Math.ceil((viewDistance * 2.6) / 1600) * 1600;
  const oceanGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(oceanSize, oceanSize, 1, 1);
    g.rotateX(-Math.PI / 2);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * oceanSize * WATER_UV_SCALE, uv.getY(i) * oceanSize * WATER_UV_SCALE);
    return g;
  }, [oceanSize]);
  useEffect(() => () => oceanGeo.dispose(), [oceanGeo]);

  useFrame(({ clock }) => {
    const f = focus.current;
    tickWater(clock.elapsedTime);
    if (sun.current) {
      sun.current.position.copy(f).addScaledVector(SUN_DIRECTION, 400);
      target.position.copy(f);
      target.updateMatrixWorld();
    }
    if (water.current) water.current.position.set(Math.round(f.x / 800) * 800, -0.5, Math.round(f.z / 800) * 800);
  });

  return (
    <>
      <Sky
        distance={450000}
        sunPosition={SUN_DIRECTION.clone().multiplyScalar(1000).toArray()}
        turbidity={6}
        rayleigh={1.4}
        mieCoefficient={0.006}
        mieDirectionalG={0.85}
      />
      <hemisphereLight args={['#d6e6ff', '#56663f', 0.95]} />
      <directionalLight
        ref={sun}
        target={target}
        color="#fff1dc"
        intensity={3.1}
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-camera-near={1}
        shadow-camera-far={900}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      <primitive object={target} />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={1.4} color="#9fc4ff" scale={[40, 12, 1]} position={[0, 12, -30]} />
        <Lightformer form="rect" intensity={0.8} color="#c6d8ee" scale={[60, 20, 1]} position={[0, 25, 0]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={0.35} color="#55643f" scale={[60, 20, 1]} position={[0, -20, 0]} rotation-x={-Math.PI / 2} />
        <Lightformer form="circle" intensity={6} color="#fff2d6" scale={6} position={SUN_DIRECTION.clone().multiplyScalar(30).toArray()} />
      </Environment>
      <mesh ref={water} geometry={oceanGeo} material={getWaterMaterial()} position-y={-0.5} />
    </>
  );
}
