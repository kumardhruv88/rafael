import { useFrame } from '@react-three/fiber';
import type { Mesh } from 'three';
import { useEffect, useMemo, type MutableRefObject } from 'react';
import type { Aircraft } from '../../content/types';
import { animateRig, buildAircraft } from './proceduralAircraft';

export interface EngineLive {
  throttle: number;
  ab: number;
  propAngle: number;
}

interface Props {
  aircraft: Aircraft;
  /** Live engine state (mutated by the simulation). When omitted, the model idles. */
  engine?: MutableRefObject<EngineLive>;
  idleThrottle?: number;
}

export function AircraftModel({ aircraft, engine, idleThrottle = 0.3 }: Props) {
  const rig = useMemo(() => buildAircraft(aircraft), [aircraft]);

  useEffect(
    () => () => {
      rig.root.traverse((o) => {
        const mesh = o as Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => m.dispose());
        }
      });
    },
    [rig],
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (engine) {
      const e = engine.current;
      animateRig(rig, e.throttle, e.ab, e.propAngle, t);
    } else {
      animateRig(rig, idleThrottle, 0, (t * 3) % (Math.PI * 2), t);
    }
  });

  return <primitive object={rig.root} />;
}
