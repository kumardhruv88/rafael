import * as THREE from 'three';

/** Shared world materials (created lazily, one instance each). */

let terrain: THREE.MeshStandardMaterial | null = null;
export function getTerrainMaterial() {
  terrain ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
  return terrain;
}

// ───────────── Water: tileable procedural normal map, scrolled over time ─────────────
function makeWaterNormals(size = 256): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const waves: [number, number, number, number][] = [];
  const rnd = (() => {
    let s = 7;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  })();
  for (let k = 0; k < 14; k++) {
    const fx = Math.floor(rnd() * 12) - 6 || 1;
    const fy = Math.floor(rnd() * 12) - 6 || 2;
    waves.push([fx, fy, rnd() * Math.PI * 2, 1 / Math.hypot(fx, fy)]);
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let dx = 0;
      let dy = 0;
      for (const [fx, fy, ph, a] of waves) {
        const arg = ((fx * x + fy * y) / size) * Math.PI * 2 + ph;
        const c = Math.cos(arg) * a;
        dx += c * fx;
        dy += c * fy;
      }
      const nx = -dx * 0.08;
      const ny = -dy * 0.08;
      const l = Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      data[i] = ((nx / l) * 0.5 + 0.5) * 255;
      data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

let water: THREE.MeshStandardMaterial | null = null;
export function getWaterMaterial() {
  if (!water) {
    water = new THREE.MeshStandardMaterial({
      color: '#1d5571',
      roughness: 0.07,
      metalness: 0.05,
      normalMap: makeWaterNormals(),
      normalScale: new THREE.Vector2(0.45, 0.45),
      envMapIntensity: 1.5,
    });
  }
  return water;
}
export function tickWater(t: number) {
  if (water?.normalMap) water.normalMap.offset.set(t * 0.006, t * 0.0035);
}

// ───────────── Trees ─────────────
let tree: THREE.MeshStandardMaterial | null = null;
export function getTreeMaterial() {
  tree ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  return tree;
}

function colorize(geo: THREE.BufferGeometry, hex: string) {
  const c = new THREE.Color(hex);
  const n = geo.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function merge(parts: THREE.BufferGeometry[]) {
  const geos = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  let total = 0;
  for (const g of geos) total += g.getAttribute('position').count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  let o = 0;
  for (const g of geos) {
    g.computeVertexNormals();
    const n = g.getAttribute('position').count;
    pos.set(g.getAttribute('position').array as Float32Array, o * 3);
    nor.set(g.getAttribute('normal').array as Float32Array, o * 3);
    col.set(g.getAttribute('color').array as Float32Array, o * 3);
    o += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

let coniferGeo: THREE.BufferGeometry | null = null;
/** Unit-height conifer (base at y = 0). */
export function getConiferGeometry() {
  if (!coniferGeo) {
    const trunk = colorize(new THREE.CylinderGeometry(0.035, 0.05, 0.25, 5).translate(0, 0.125, 0), '#4a3626');
    const low = colorize(new THREE.ConeGeometry(0.3, 0.55, 7).translate(0, 0.42, 0), '#2e4a2a');
    const high = colorize(new THREE.ConeGeometry(0.22, 0.45, 7).translate(0, 0.76, 0), '#355531');
    coniferGeo = merge([trunk, low, high]);
  }
  return coniferGeo;
}

let broadGeo: THREE.BufferGeometry | null = null;
/** Unit-height broadleaf tree (base at y = 0). */
export function getBroadleafGeometry() {
  if (!broadGeo) {
    const trunk = colorize(new THREE.CylinderGeometry(0.04, 0.06, 0.4, 5).translate(0, 0.2, 0), '#4f3a28');
    const crown = colorize(new THREE.IcosahedronGeometry(0.36, 0).scale(1, 0.85, 1).translate(0, 0.62, 0), '#4a6a2e');
    broadGeo = merge([trunk, crown]);
  }
  return broadGeo;
}

// ───────────── Buildings: windows generated in the shader ─────────────
let walls: THREE.MeshStandardMaterial | null = null;
export function getWallMaterial() {
  if (!walls) {
    walls = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.0 });
    walls.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vWin; varying float vWall; varying float vSeed;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
            vSeed = fract(sin(instanceMatrix[3].x * 0.013 + instanceMatrix[3].z * 0.071) * 43758.5);
          #else
            vec3 sc = vec3(1.0); vSeed = 0.0;
          #endif
          vec3 lp = position * sc;
          vWall = 1.0 - step(0.5, abs(normal.y));
          vWin = vec2(abs(normal.x) > 0.5 ? lp.z : lp.x, lp.y);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vWin; varying float vWall; varying float vSeed;
          float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 cellW = vec2(3.2, 3.4);
          vec2 g = fract(vWin / cellW);
          float win = step(0.22, g.x) * step(g.x, 0.78) * step(0.3, g.y) * step(g.y, 0.82) * vWall * step(2.2, vWin.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.08, 0.1), win * 0.85);
          float lit = step(0.62, h21(floor(vWin / cellW) + vSeed * 17.0)) * win;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(1.0, 0.72, 0.38) * lit * 0.55;`,
        );
    };
  }
  return walls;
}

let roofs: THREE.MeshStandardMaterial | null = null;
export function getRoofMaterial() {
  roofs ??= new THREE.MeshStandardMaterial({ roughness: 0.8, flatShading: true });
  return roofs;
}

let boxGeo: THREE.BufferGeometry | null = null;
export function getBuildingGeometry() {
  boxGeo ??= new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  return boxGeo;
}
let roofGeo: THREE.BufferGeometry | null = null;
export function getRoofGeometry() {
  roofGeo ??= new THREE.ConeGeometry(0.71, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0);
  return roofGeo;
}
