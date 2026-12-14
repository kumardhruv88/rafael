import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { terrainHeight } from './terrainHeight';

const CHUNK = 4000;
const SEG = 48;

const cSand = new THREE.Color('#bfae86');
const cGrassLow = new THREE.Color('#5d7a3c');
const cGrassHigh = new THREE.Color('#3f5a2c');
const cForest = new THREE.Color('#2f4527');
const cRock = new THREE.Color('#6f6860');
const cRockDark = new THREE.Color('#4d4844');
const cSnow = new THREE.Color('#eef2f5');
const tmp = new THREE.Color();

function hash(x: number, z: number) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function colorFor(h: number, slope: number, x: number, z: number, out: THREE.Color) {
  const n = hash(Math.floor(x / 90), Math.floor(z / 90));
  if (h < 14) return out.copy(cSand);
  out.copy(cGrassLow).lerp(cGrassHigh, Math.min(1, h / 900));
  if (n > 0.55 && h < 1500) out.lerp(cForest, 0.55);
  const rockiness = Math.min(1, Math.max(0, (slope - 0.45) * 2.2) + Math.max(0, (h - 1500) / 700));
  if (rockiness > 0) out.lerp(tmp.copy(cRock).lerp(cRockDark, n), rockiness);
  const snowLine = 2300 + n * 250;
  if (h > snowLine && slope < 0.75) out.lerp(cSnow, Math.min(1, (h - snowLine) / 250) * (1 - slope * 0.6));
  if (h < 40) out.lerp(cSand, 1 - (h - 14) / 26);
  return out;
}

function buildChunk(cx: number, cz: number): THREE.BufferGeometry {
  const n = SEG + 1;
  const step = CHUNK / SEG;
  const x0 = cx * CHUNK;
  const z0 = cz * CHUNK;
  // Heights with a 1-sample border, so normals are seamless across chunks
  const hs = new Float32Array((n + 2) * (n + 2));
  for (let j = -1; j <= n; j++) {
    for (let i = -1; i <= n; i++) hs[(j + 1) * (n + 2) + (i + 1)] = terrainHeight(x0 + i * step, z0 + j * step);
  }
  const H = (i: number, j: number) => hs[(j + 1) * (n + 2) + (i + 1)];

  const pos = new Float32Array(n * n * 3);
  const nor = new Float32Array(n * n * 3);
  const col = new Float32Array(n * n * 3);
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 3;
      const h = H(i, j);
      const x = i * step;
      const z = j * step;
      pos[k] = x;
      pos[k + 1] = h;
      pos[k + 2] = z;
      v.set(H(i - 1, j) - H(i + 1, j), 2 * step, H(i, j - 1) - H(i, j + 1)).normalize();
      nor[k] = v.x;
      nor[k + 1] = v.y;
      nor[k + 2] = v.z;
      colorFor(h, 1 - v.y, x0 + x, z0 + z, c);
      col[k] = c.r;
      col[k + 1] = c.g;
      col[k + 2] = c.b;
    }
  }
  const idx = new Uint32Array(SEG * SEG * 6);
  let p = 0;
  for (let j = 0; j < SEG; j++) {
    for (let i = 0; i < SEG; i++) {
      const a = j * n + i;
      const b = a + 1;
      const d = a + n;
      const e = d + 1;
      idx[p++] = a;
      idx[p++] = d;
      idx[p++] = b;
      idx[p++] = b;
      idx[p++] = d;
      idx[p++] = e;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  return geo;
}

interface Props {
  focus: MutableRefObject<THREE.Vector3>;
  radius?: number;
  /** Max chunks to build per frame after the initial load (spreads the CPU cost). */
  budget?: number;
  receiveShadow?: boolean;
}

/** Streams terrain chunks around a focus point. Imperative, with no React state per frame. */
export function Terrain({ focus, radius = 4, budget = 2, receiveShadow = false }: Props) {
  const group = useRef<THREE.Group>(null);
  const chunks = useRef(new Map<string, THREE.Mesh>());
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
    [],
  );

  const ensure = (maxBuilds: number) => {
    const g = group.current;
    if (!g) return;
    const pcx = Math.floor(focus.current.x / CHUNK);
    const pcz = Math.floor(focus.current.z / CHUNK);
    const wanted: [number, number, number][] = [];
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) wanted.push([pcx + dx, pcz + dz, dx * dx + dz * dz]);
    }
    wanted.sort((a, b) => a[2] - b[2]);
    const keep = new Set<string>();
    let built = 0;
    for (const [cx, cz] of wanted) {
      const key = `${cx},${cz}`;
      keep.add(key);
      if (!chunks.current.has(key) && built < maxBuilds) {
        const mesh = new THREE.Mesh(buildChunk(cx, cz), material);
        mesh.position.set(cx * CHUNK, 0, cz * CHUNK);
        mesh.receiveShadow = receiveShadow;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        g.add(mesh);
        chunks.current.set(key, mesh);
        built++;
      }
    }
    for (const [key, mesh] of chunks.current) {
      if (!keep.has(key)) {
        g.remove(mesh);
        mesh.geometry.dispose();
        chunks.current.delete(key);
      }
    }
  };

  useEffect(() => {
    ensure(Infinity);
    const map = chunks.current;
    return () => {
      for (const m of map.values()) {
        m.parent?.remove(m);
        m.geometry.dispose();
      }
      map.clear();
      material.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame(() => ensure(budget));

  return <group ref={group} />;
}

export const TERRAIN_VIEW_DISTANCE = (radius: number) => radius * CHUNK;
