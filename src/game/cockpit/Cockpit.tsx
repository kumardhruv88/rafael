import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { cockpitAnchor } from '../models/proceduralAircraft';
import type { FlightSession } from '../session';
import { drawPanel } from './instruments';

/** Switch-panel texture for the side consoles (static). */
function consoleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#26292b';
  g.fillRect(0, 0, 256, 512);
  for (let p = 0; p < 4; p++) {
    const y = 10 + p * 125;
    g.fillStyle = '#1b1d1f';
    g.fillRect(8, y, 240, 115);
    g.fillStyle = '#e6e2d6';
    g.font = '13px monospace';
    g.fillText(['FUEL', 'COMM', 'NAV', 'ECS'][p], 16, y + 18);
    for (let i = 0; i < 5; i++) {
      const x = 26 + i * 45;
      g.fillStyle = '#0d0e0f';
      g.beginPath();
      g.arc(x, y + 60, 12, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#b9b9b9';
      g.fillRect(x - 2, y + 44, 4, 16);
      g.fillStyle = i % 3 === 0 ? '#3dd66b' : '#8a1d1d';
      g.fillRect(x - 6, y + 86, 12, 6);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Props {
  session: FlightSession;
  visible: () => boolean;
}

/**
 * Procedural 3D cockpit, attached to the player aircraft. Instrument panel is a live canvas texture
 * redrawn ~15 times a second; the stick and throttle follow the pilot's inputs.
 */
export function Cockpit({ session, visible }: Props) {
  const a = session.aircraft;
  const anchor = useMemo(() => cockpitAnchor(a), [a]);
  const group = useRef<THREE.Group>(null);
  const stick = useRef<THREE.Group>(null);
  const throttle = useRef<THREE.Group>(null);
  const modern = a.era !== 'ww2' && a.era !== 'early';

  const built = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 400;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const panelMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    const cons = consoleTexture();
    return {
      canvas,
      ctx: canvas.getContext('2d')!,
      tex,
      panelMat,
      consoleMat: new THREE.MeshStandardMaterial({ map: cons, roughness: 0.8 }),
      consoleTex: cons,
      dark: new THREE.MeshStandardMaterial({ color: '#1b1d1f', roughness: 0.9 }),
      frame: new THREE.MeshStandardMaterial({ color: '#2a2c2e', roughness: 0.6, metalness: 0.4 }),
      grip: new THREE.MeshStandardMaterial({ color: '#0f0f10', roughness: 0.7 }),
      hudGlass: new THREE.MeshPhysicalMaterial({ color: '#7dffb0', transparent: true, opacity: 0.08, roughness: 0.05, depthWrite: false }),
      mirror: new THREE.MeshStandardMaterial({ color: '#c8d4dc', roughness: 0.05, metalness: 1 }),
      red: new THREE.MeshBasicMaterial({ color: '#b11' }),
    };
  }, []);
  useEffect(
    () => () => {
      built.tex.dispose();
      built.consoleTex.dispose();
      for (const m of [built.panelMat, built.consoleMat, built.dark, built.frame, built.grip, built.hudGlass, built.mirror, built.red]) m.dispose();
    },
    [built],
  );

  const W = Math.min(0.86, anchor.halfWidth * 2 * 0.95);
  const panelH = W * (400 / 1024);
  const hw = anchor.canopyHalfWidth;
  const ch = anchor.canopyHeight;
  const L = anchor.canopyLength;
  const sill = anchor.sill;

  // Canopy bows: half-ellipse arches following the canopy profile
  const arches = useMemo(() => {
    const zs = [anchor.canopyCenter - L * 0.3, anchor.canopyCenter - L * 0.12, anchor.canopyCenter + L * 0.15];
    return zs.map((z, i) => {
      const k = i === 0 ? 0.84 : 0.98;
      const geo = new THREE.TorusGeometry(1, 0.018 / Math.max(0.2, hw * k), 6, 28, Math.PI);
      return { geo, z, sx: hw * k, sy: ch * k };
    });
  }, [anchor, L, hw, ch]);
  useEffect(() => () => arches.forEach((a) => a.geo.dispose()), [arches]);

  const timer = useRef(0);
  useFrame((_, dt) => {
    const show = visible();
    if (group.current) group.current.visible = show;
    if (!show) return;
    const c = session.controls;
    if (stick.current) {
      stick.current.rotation.x = THREE.MathUtils.damp(stick.current.rotation.x, c.pitch * 0.32, 14, dt);
      stick.current.rotation.z = THREE.MathUtils.damp(stick.current.rotation.z, -c.roll * 0.32, 14, dt);
    }
    if (throttle.current) throttle.current.rotation.x = -0.5 + (1 - session.state.throttle) * 0.9;
    timer.current += dt;
    if (timer.current > 1 / 15) {
      timer.current = 0;
      drawPanel(built.ctx, session);
      built.tex.needsUpdate = true;
    }
  });

  const panelY = sill - 0.12;
  const panelZ = -0.68;
  return (
    <group ref={group} position={anchor.eye} visible={false}>
      {/* Instrument panel (tilted towards the pilot) */}
      <mesh position={[0, panelY, panelZ]} rotation={[-0.22, 0, 0]} material={built.panelMat}>
        <planeGeometry args={[W, panelH]} />
      </mesh>
      {/* Panel surround and lower tub */}
      <mesh position={[0, panelY - panelH * 0.5 - 0.12, panelZ + 0.02]} material={built.dark}>
        <boxGeometry args={[W + 0.04, 0.24, 0.06]} />
      </mesh>
      {/* Glare shield */}
      <mesh position={[0, panelY + panelH * 0.5 + 0.02, panelZ - 0.08]} rotation={[0.08, 0, 0]} material={built.dark}>
        <boxGeometry args={[W + 0.06, 0.04, 0.28]} />
      </mesh>
      <mesh position={[0, panelY + panelH * 0.5 + 0.03, panelZ + 0.065]} material={built.frame}>
        <boxGeometry args={[W + 0.06, 0.03, 0.02]} />
      </mesh>
      {modern ? (
        // HUD combiner glass on its frame
        <group position={[0, panelY + panelH * 0.5 + 0.05, panelZ - 0.02]}>
          <mesh position={[0, 0.07, 0]} rotation={[-0.25, 0, 0]} material={built.hudGlass}>
            <planeGeometry args={[0.17, 0.14]} />
          </mesh>
          <mesh position={[-0.09, 0.06, 0]} material={built.frame}>
            <boxGeometry args={[0.012, 0.14, 0.012]} />
          </mesh>
          <mesh position={[0.09, 0.06, 0]} material={built.frame}>
            <boxGeometry args={[0.012, 0.14, 0.012]} />
          </mesh>
          <mesh position={[0, -0.005, 0.02]} material={built.dark}>
            <boxGeometry args={[0.2, 0.03, 0.1]} />
          </mesh>
        </group>
      ) : (
        // Reflector gunsight
        <group position={[0, panelY + panelH * 0.5 + 0.06, panelZ + 0.0]}>
          <mesh material={built.dark}>
            <boxGeometry args={[0.08, 0.07, 0.14]} />
          </mesh>
          <mesh position={[0, 0.08, 0.01]} rotation={[-0.6, 0, 0]} material={built.hudGlass}>
            <planeGeometry args={[0.09, 0.08]} />
          </mesh>
        </group>
      )}
      {/* Side consoles and cockpit walls */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * (W / 2 + 0.07), sill - 0.2, -0.18]} rotation={[-Math.PI / 2, 0, 0]} material={built.consoleMat}>
            <planeGeometry args={[0.16, 0.62]} />
          </mesh>
          <mesh position={[side * (W / 2 + 0.07), sill - 0.26, -0.18]} material={built.dark}>
            <boxGeometry args={[0.16, 0.11, 0.62]} />
          </mesh>
          <mesh position={[side * (W / 2 + 0.17), sill - 0.1, -0.25]} material={built.dark}>
            <boxGeometry args={[0.03, 0.34, 1.1]} />
          </mesh>
          {/* Canopy rail */}
          <mesh position={[side * hw * 0.98, sill + 0.01, anchor.canopyCenter]} material={built.frame}>
            <boxGeometry args={[0.03, 0.03, L * 0.95]} />
          </mesh>
        </group>
      ))}
      {/* Canopy bows */}
      {arches.map((ar, i) => (
        <mesh key={i} geometry={ar.geo} material={built.frame} position={[0, sill, ar.z]} scale={[ar.sx, ar.sy, 1]} />
      ))}
      {/* Rear-view mirror on the windscreen bow */}
      <mesh position={[0, sill + ch * 0.84 - 0.04, arches[0].z + 0.02]} material={built.mirror}>
        <boxGeometry args={[0.16, 0.04, 0.01]} />
      </mesh>
      {/* Control stick */}
      <group ref={stick} position={[0, sill - 0.55, -0.3]}>
        <mesh position={[0, 0.17, 0]} material={built.frame}>
          <cylinderGeometry args={[0.012, 0.016, 0.34, 10]} />
        </mesh>
        <mesh position={[0, 0.37, 0]} rotation={[0.25, 0, 0]} material={built.grip}>
          <capsuleGeometry args={[0.022, 0.09, 4, 10]} />
        </mesh>
        <mesh position={[0, 0.43, -0.02]} material={built.red}>
          <boxGeometry args={[0.015, 0.012, 0.015]} />
        </mesh>
      </group>
      {/* Throttle lever on the left console */}
      <group ref={throttle} position={[-(W / 2 + 0.06), sill - 0.15, -0.12]}>
        <mesh position={[0, 0.08, 0]} material={built.frame}>
          <boxGeometry args={[0.02, 0.16, 0.02]} />
        </mesh>
        <mesh position={[0, 0.17, 0]} material={built.grip}>
          <boxGeometry args={[0.05, 0.05, 0.08]} />
        </mesh>
      </group>
    </group>
  );
}
