import { Vector3 } from 'three';
import { mulberry32 } from '../world/terrainHeight';

export type TargetKind = 'tank' | 'truck' | 'sam' | 'radar' | 'fuel' | 'bunker';

export interface GroundTarget {
  id: number;
  kind: TargetKind;
  name: string;
  pos: Vector3;
  /** Yaw in radians. */
  yaw: number;
  /** Hit sphere radius, m. */
  radius: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  points: number;
  cluster: number;
}

const KIND: Record<TargetKind, { name: string; radius: number; hp: number; points: number }> = {
  tank: { name: 'MBT', radius: 5, hp: 8, points: 150 },
  truck: { name: 'Supply truck', radius: 4.5, hp: 3, points: 60 },
  sam: { name: 'SAM launcher', radius: 6, hp: 6, points: 250 },
  radar: { name: 'Radar site', radius: 8, hp: 6, points: 200 },
  fuel: { name: 'Fuel tank', radius: 9, hp: 5, points: 120 },
  bunker: { name: 'Bunker', radius: 10, hp: 20, points: 300 },
};

const CLUSTERS: { name: string; kinds: TargetKind[] }[] = [
  { name: 'Armoured column', kinds: ['tank', 'tank', 'tank', 'truck', 'truck'] },
  { name: 'Air-defence site', kinds: ['radar', 'sam', 'sam', 'truck'] },
  { name: 'Fuel depot', kinds: ['fuel', 'fuel', 'fuel', 'truck', 'truck'] },
  { name: 'Command post', kinds: ['bunker', 'radar', 'tank', 'truck'] },
  { name: 'Forward base', kinds: ['bunker', 'sam', 'fuel', 'tank', 'tank'] },
];

export interface TargetCluster {
  name: string;
  center: Vector3;
}

/**
 * Deterministic strike range ahead of the spawn point: clusters of ground targets on dry land.
 * `ground(x, z)` returns surface height (sea level for water).
 */
export function generateTargets(
  spawn: Vector3,
  headingRad: number,
  ground: (x: number, z: number) => number,
  seed = 7,
): { targets: GroundTarget[]; clusters: TargetCluster[] } {
  const r = mulberry32(seed);
  const fwd = new Vector3(Math.sin(headingRad), 0, -Math.cos(headingRad));
  const right = new Vector3(Math.cos(headingRad), 0, Math.sin(headingRad));
  const targets: GroundTarget[] = [];
  const clusters: TargetCluster[] = [];
  let id = 0;
  const dists = [6000, 10500, 15000, 20000, 26000];
  CLUSTERS.forEach((c, ci) => {
    // Find dry land near the planned spot
    let cx = 0;
    let cz = 0;
    for (let attempt = 0; attempt < 24; attempt++) {
      const d = dists[ci] + (r() - 0.5) * 2500;
      const side = (r() - 0.5) * 7000;
      cx = spawn.x + fwd.x * d + right.x * side;
      cz = spawn.z + fwd.z * d + right.z * side;
      if (ground(cx, cz) > 6) break;
    }
    const center = new Vector3(cx, ground(cx, cz), cz);
    clusters.push({ name: c.name, center });
    const baseYaw = r() * Math.PI * 2;
    c.kinds.forEach((kind, i) => {
      const column = kind === 'tank' || kind === 'truck';
      const a = column ? baseYaw : r() * Math.PI * 2;
      const dist = column ? (i - c.kinds.length / 2) * 28 : 40 + r() * 110;
      const x = cx + Math.sin(a) * dist + (column ? (r() - 0.5) * 6 : 0);
      const z = cz - Math.cos(a) * dist + (column ? (r() - 0.5) * 6 : 0);
      const k = KIND[kind];
      targets.push({
        id: id++,
        kind,
        name: k.name,
        pos: new Vector3(x, ground(x, z), z),
        yaw: column ? baseYaw : r() * Math.PI * 2,
        radius: k.radius,
        hp: k.hp,
        maxHp: k.hp,
        alive: true,
        points: k.points,
        cluster: ci,
      });
    });
  });
  return { targets, clusters };
}
