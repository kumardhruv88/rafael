import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { mulberry32 } from './terrainHeight';

function makeCloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const rnd = mulberry32(42);
  // Several soft puffs make a lumpy cloud sprite
  for (let i = 0; i < 26; i++) {
    const x = size * (0.25 + rnd() * 0.5);
    const y = size * (0.3 + rnd() * 0.4);
    const r = size * (0.1 + rnd() * 0.2);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    const shade = 235 + rnd() * 20;
    grad.addColorStop(0, `rgba(${shade},${shade},${shade + 5},0.55)`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface Props {
  focus: MutableRefObject<THREE.Vector3>;
  count?: number;
  radius?: number;
}

/** Billboard cloud clusters that wrap around the player. */
export function CloudField({ focus, count = 70, radius = 16000 }: Props) {
  const group = useRef<THREE.Group>(null);
  const clusters = useMemo(() => {
    const tex = makeCloudTexture();
    const rnd = mulberry32(7);
    const out: THREE.Group[] = [];
    for (let i = 0; i < count; i++) {
      const cluster = new THREE.Group();
      const puffs = 5 + Math.floor(rnd() * 6);
      const base = 1700 + rnd() * 1900;
      const width = 500 + rnd() * 900;
      for (let p = 0; p < puffs; p++) {
        const mat = new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          opacity: 0.75 + rnd() * 0.25,
          color: new THREE.Color().setHSL(0.6, 0.12, 0.92 + rnd() * 0.08),
          fog: true,
        });
        const s = new THREE.Sprite(mat);
        const size = 500 + rnd() * 700;
        s.scale.set(size * 1.6, size, 1);
        s.position.set((rnd() - 0.5) * width, base + (rnd() - 0.3) * 160, (rnd() - 0.5) * width * 0.7);
        cluster.add(s);
      }
      cluster.position.set((rnd() * 2 - 1) * radius, 0, (rnd() * 2 - 1) * radius);
      out.push(cluster);
    }
    return out;
  }, [count, radius]);

  useFrame(() => {
    const f = focus.current;
    const span = radius * 2;
    for (const c of clusters) {
      // Wrap clusters so the field stays centred on the player
      if (c.position.x - f.x > radius) c.position.x -= span;
      if (c.position.x - f.x < -radius) c.position.x += span;
      if (c.position.z - f.z > radius) c.position.z -= span;
      if (c.position.z - f.z < -radius) c.position.z += span;
    }
  });

  return (
    <group ref={group}>
      {clusters.map((c, i) => (
        <primitive key={i} object={c} />
      ))}
    </group>
  );
}
