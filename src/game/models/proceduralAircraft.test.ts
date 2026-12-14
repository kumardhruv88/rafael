import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AIRCRAFT } from '../../content/aircraft';
import { buildAircraft } from './proceduralAircraft';

/**
 * Signed volume via the divergence theorem. Positive only if every triangle winds outward.
 * The open root edge lies on a plane through the origin, so it contributes nothing.
 */
function signedVolume(mesh: THREE.Mesh) {
  const g = mesh.geometry;
  const p = g.getAttribute('position');
  const idx = g.getIndex()!;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  let v = 0;
  for (let i = 0; i < idx.count; i += 3) {
    a.fromBufferAttribute(p, idx.getX(i));
    b.fromBufferAttribute(p, idx.getX(i + 1));
    c.fromBufferAttribute(p, idx.getX(i + 2));
    v += a.dot(b.clone().cross(c)) / 6;
  }
  return v;
}

describe('procedural aircraft', () => {
  for (const a of AIRCRAFT) {
    it(`${a.id}: builds valid geometry with outward-facing surfaces`, () => {
      const rig = buildAircraft(a);
      let meshes = 0;
      rig.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        meshes++;
        const p = m.geometry.getAttribute('position');
        for (let i = 0; i < p.count; i++) expect(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))).toBe(true);
      });
      expect(meshes).toBeGreaterThan(8);

      for (const name of ['wing_R', 'wing_L', 'hstab_R', 'hstab_L', 'canard_R', 'fin', 'fin_1', 'fin_-1']) {
        const m = rig.root.getObjectByName(name) as THREE.Mesh | undefined;
        if (m) expect(signedVolume(m), name).toBeGreaterThan(0);
      }
    });
  }
});
