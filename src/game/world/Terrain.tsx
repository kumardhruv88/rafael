import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { DetailData, InstanceSet, TerrainChunkData } from './chunkBuilder';
import type { ChunkJob } from './chunk.worker';
import {
  getBroadleafGeometry,
  getBuildingGeometry,
  getConiferGeometry,
  getRoofGeometry,
  getRoofMaterial,
  getTerrainMaterial,
  getTreeMaterial,
  getWallMaterial,
  getWaterMaterial,
} from './materials';
import { CHUNK } from './terrainHeight';

// ───────────────────────── Worker pool ─────────────────────────
type JobInput = { type: 'terrain'; cx: number; cz: number; seg: number } | { type: 'detail'; cx: number; cz: number };

class ChunkWorkers {
  private workers: Worker[] = [];
  private callbacks = new Map<number, (data: unknown) => void>();
  private nextId = 1;
  private rr = 0;
  constructor(count: number) {
    for (let i = 0; i < count; i++) {
      const w = new Worker(new URL('./chunk.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<{ id: number; data: unknown }>) => {
        const cb = this.callbacks.get(e.data.id);
        this.callbacks.delete(e.data.id);
        cb?.(e.data.data);
      };
      this.workers.push(w);
    }
  }
  get inFlight() {
    return this.callbacks.size;
  }
  get size() {
    return this.workers.length;
  }
  run<T>(job: JobInput, cb: (data: T) => void) {
    const id = this.nextId++;
    this.callbacks.set(id, cb as (d: unknown) => void);
    this.workers[this.rr++ % this.workers.length].postMessage({ ...job, id } as ChunkJob);
  }
  dispose() {
    this.workers.forEach((w) => w.terminate());
    this.callbacks.clear();
  }
}

// ───────────────────────── Chunk records ─────────────────────────
interface ChunkRec {
  cx: number;
  cz: number;
  group: THREE.Group;
  terrain?: THREE.Mesh;
  water?: THREE.Mesh;
  seg: number;
  requestedSeg: number;
  detailState: 'none' | 'pending' | 'ready';
  trees: THREE.InstancedMesh[];
  buildings: THREE.InstancedMesh[];
  alive: boolean;
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, set: InstanceSet) {
  const mesh = new THREE.InstancedMesh(geo, mat, set.count);
  mesh.instanceMatrix = new THREE.InstancedBufferAttribute(set.matrices, 16);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(set.colors, 3);
  mesh.computeBoundingSphere();
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export interface TerrainDetail {
  /** Chebyshev ring (in chunks) within which trees are shown. */
  treeRing: number;
  /** Ring within which buildings are shown. */
  buildingRing: number;
}

interface Props {
  focus: MutableRefObject<THREE.Vector3>;
  radius?: number;
  detail?: TerrainDetail;
  receiveShadow?: boolean;
}

const segForRing = (ring: number) => (ring <= 1 ? 64 : ring <= 3 ? 32 : 16);

/** Streams terrain, rivers, forests and settlements around a focus point. Generation runs in Web Workers. */
export function Terrain({ focus, radius = 4, detail = { treeRing: 1, buildingRing: 2 }, receiveShadow = false }: Props) {
  const root = useRef<THREE.Group>(null);
  const recs = useRef(new Map<string, ChunkRec>());
  const lastCenter = useRef('');
  const frame = useRef(0);
  const pool = useMemo(
    () => new ChunkWorkers(Math.max(1, Math.min(4, (typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 2) - 1))),
    [],
  );

  useEffect(() => {
    const map = recs.current;
    return () => {
      pool.dispose();
      for (const r of map.values()) disposeRec(r);
      map.clear();
      lastCenter.current = '';
    };
  }, [pool]);

  function disposeRec(r: ChunkRec) {
    r.alive = false;
    r.group.parent?.remove(r.group);
    r.terrain?.geometry.dispose();
    r.water?.geometry.dispose();
    // Instanced meshes share geometry/material; dispose only their instance buffers
    for (const m of [...r.trees, ...r.buildings]) m.dispose();
  }

  function applyTerrain(r: ChunkRec, d: TerrainChunkData) {
    if (!r.alive) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(d.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(d.normals, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(d.colors, 3));
    geo.setIndex(new THREE.BufferAttribute(d.index, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, getTerrainMaterial());
    mesh.receiveShadow = receiveShadow;
    mesh.matrixAutoUpdate = false;
    if (r.terrain) {
      r.group.remove(r.terrain);
      r.terrain.geometry.dispose();
    }
    r.terrain = mesh;
    r.group.add(mesh);
    r.seg = d.seg;

    if (r.water) {
      r.group.remove(r.water);
      r.water.geometry.dispose();
      r.water = undefined;
    }
    if (d.water) {
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.BufferAttribute(d.water.positions, 3));
      wg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(d.water.positions.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      wg.setAttribute('uv', new THREE.BufferAttribute(d.water.uvs, 2));
      wg.setIndex(new THREE.BufferAttribute(d.water.index, 1));
      wg.computeBoundingSphere();
      const wm = new THREE.Mesh(wg, getWaterMaterial());
      wm.matrixAutoUpdate = false;
      r.water = wm;
      r.group.add(wm);
    }
  }

  function applyDetail(r: ChunkRec, d: DetailData) {
    if (!r.alive) return;
    if (d.conifers.count) r.trees.push(instanced(getConiferGeometry(), getTreeMaterial(), d.conifers));
    if (d.broadleaf.count) r.trees.push(instanced(getBroadleafGeometry(), getTreeMaterial(), d.broadleaf));
    if (d.walls.count) r.buildings.push(instanced(getBuildingGeometry(), getWallMaterial(), d.walls));
    if (d.roofs.count) r.buildings.push(instanced(getRoofGeometry(), getRoofMaterial(), d.roofs));
    for (const m of [...r.trees, ...r.buildings]) r.group.add(m);
    r.detailState = 'ready';
  }

  function update() {
    const g = root.current;
    if (!g) return;
    const pcx = Math.floor(focus.current.x / CHUNK);
    const pcz = Math.floor(focus.current.z / CHUNK);
    const center = `${pcx},${pcz}`;
    const moved = center !== lastCenter.current;
    lastCenter.current = center;

    const wanted: { cx: number; cz: number; ring: number; d2: number }[] = [];
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        wanted.push({ cx: pcx + dx, cz: pcz + dz, ring: Math.max(Math.abs(dx), Math.abs(dz)), d2: dx * dx + dz * dz });
      }
    }
    wanted.sort((a, b) => a.d2 - b.d2);

    const keep = new Set<string>();
    const maxInFlight = pool.size * 3;
    for (const w of wanted) {
      const key = `${w.cx},${w.cz}`;
      keep.add(key);
      let r = recs.current.get(key);
      if (!r) {
        const group = new THREE.Group();
        group.position.set(w.cx * CHUNK, 0, w.cz * CHUNK);
        group.updateMatrixWorld();
        r = { cx: w.cx, cz: w.cz, group, seg: 0, requestedSeg: 0, detailState: 'none', trees: [], buildings: [], alive: true };
        recs.current.set(key, r);
        g.add(group);
      }
      const seg = segForRing(w.ring);
      if (r.seg !== seg && r.requestedSeg !== seg && pool.inFlight < maxInFlight) {
        r.requestedSeg = seg;
        const rec = r;
        pool.run<TerrainChunkData>({ type: 'terrain', cx: w.cx, cz: w.cz, seg }, (d) => applyTerrain(rec, d));
      }
      const needDetail = w.ring <= Math.max(detail.treeRing, detail.buildingRing);
      if (needDetail && r.detailState === 'none' && r.seg > 0 && pool.inFlight < maxInFlight) {
        r.detailState = 'pending';
        const rec = r;
        pool.run<DetailData>({ type: 'detail', cx: w.cx, cz: w.cz }, (d) => applyDetail(rec, d));
      }
      for (const m of r.trees) m.visible = w.ring <= detail.treeRing;
      for (const m of r.buildings) m.visible = w.ring <= detail.buildingRing;
    }

    if (moved) {
      for (const [key, r] of recs.current) {
        if (!keep.has(key)) {
          disposeRec(r);
          recs.current.delete(key);
        }
      }
    }
  }

  useFrame(() => {
    if (frame.current++ % 4 === 0) update();
  });

  return <group ref={root} />;
}

export const TERRAIN_VIEW_DISTANCE = (radius: number) => radius * CHUNK;
