import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { mulberry32 } from './terrainHeight';

function makeCloudTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const rnd = mulberry32(42);
  for (let i = 0; i < 26; i++) {
    const x = size * (0.25 + rnd() * 0.5);
    const y = size * (0.3 + rnd() * 0.4);
    const r = size * (0.1 + rnd() * 0.2);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const vertexShader = /* glsl */ `
  attribute float aShade;
  attribute float aOpacity;
  uniform float uNearFade;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vShade;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec4 center = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec2 scale = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
    vec4 mv = center + vec4(position.xy * scale, 0.0, 0.0);
    float dist = -center.z;
    vAlpha = aOpacity * smoothstep(uNearFade * 0.25, uNearFade, dist);
    vShade = aShade;
    vDepth = dist;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform vec3 uSunTint;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vShade;
  varying float vDepth;
  void main() {
    vec4 t = texture2D(map, vUv);
    float a = t.a * vAlpha;
    if (a < 0.004) discard;
    vec3 col = mix(vec3(0.62, 0.66, 0.74), uSunTint, vShade) * (0.85 + 0.15 * vUv.y);
    float f = smoothstep(uFogNear, uFogFar, vDepth);
    col = mix(col, uFogColor, f * 0.85);
    gl_FragColor = vec4(col, a * (1.0 - f * 0.5));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

interface Props {
  focus: MutableRefObject<THREE.Vector3>;
  count?: number;
  radius?: number;
}

/** All cloud puffs in ONE instanced draw call, billboarded in the vertex shader, wrapping around the player. */
export function CloudField({ focus, count = 60, radius = 16000 }: Props) {
  const scene = useThree((s) => s.scene);
  const { mesh, clusters, material } = useMemo(() => {
    const rnd = mulberry32(7);
    type Puff = { ox: number; oy: number; oz: number; sx: number; sy: number };
    const clusters: { x: number; z: number; base: number; puffs: Puff[]; first: number }[] = [];
    let total = 0;
    for (let i = 0; i < count; i++) {
      const n = 6 + Math.floor(rnd() * 7);
      const base = 1800 + rnd() * 1800;
      const width = 600 + rnd() * 1000;
      const puffs: Puff[] = [];
      for (let p = 0; p < n; p++) {
        const size = 450 + rnd() * 650;
        puffs.push({ ox: (rnd() - 0.5) * width, oy: (rnd() - 0.3) * 180, oz: (rnd() - 0.5) * width * 0.7, sx: size * 1.6, sy: size });
      }
      clusters.push({ x: (rnd() * 2 - 1) * radius, z: (rnd() * 2 - 1) * radius, base, puffs, first: total });
      total += n;
    }
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      uniforms: {
        map: { value: makeCloudTexture() },
        uFogColor: { value: new THREE.Color('#b4c6d6') },
        uFogNear: { value: 2000 },
        uFogFar: { value: radius },
        uNearFade: { value: 420 },
        uSunTint: { value: new THREE.Color('#fff4e6') },
      },
    });
    const geo = new THREE.PlaneGeometry(1, 1);
    const shade = new Float32Array(total);
    const opacity = new Float32Array(total);
    const mesh = new THREE.InstancedMesh(geo, material, total);
    mesh.frustumCulled = false;
    const m = new THREE.Matrix4();
    for (const c of clusters) {
      c.puffs.forEach((p, k) => {
        const id = c.first + k;
        m.makeScale(p.sx, p.sy, 1).setPosition(c.x + p.ox, c.base + p.oy, c.z + p.oz);
        mesh.setMatrixAt(id, m);
        shade[id] = THREE.MathUtils.clamp(0.55 + p.oy / 220, 0.2, 1);
        opacity[id] = 0.7 + rnd() * 0.3;
      });
    }
    geo.setAttribute('aShade', new THREE.InstancedBufferAttribute(shade, 1));
    geo.setAttribute('aOpacity', new THREE.InstancedBufferAttribute(opacity, 1));
    return { mesh, clusters, material };
  }, [count, radius]);

  useEffect(
    () => () => {
      mesh.geometry.dispose();
      material.dispose();
      (material.uniforms.map.value as THREE.Texture).dispose();
    },
    [mesh, material],
  );

  const m = useMemo(() => new THREE.Matrix4(), []);
  useFrame(() => {
    const f = focus.current;
    const span = radius * 2;
    const fog = scene.fog as THREE.Fog | null;
    if (fog) {
      material.uniforms.uFogColor.value.copy(fog.color);
      material.uniforms.uFogNear.value = fog.near;
      material.uniforms.uFogFar.value = fog.far;
    }
    let dirty = false;
    for (const c of clusters) {
      let moved = false;
      if (c.x - f.x > radius) (c.x -= span), (moved = true);
      else if (c.x - f.x < -radius) (c.x += span), (moved = true);
      if (c.z - f.z > radius) (c.z -= span), (moved = true);
      else if (c.z - f.z < -radius) (c.z += span), (moved = true);
      if (moved) {
        c.puffs.forEach((p, k) => {
          m.makeScale(p.sx, p.sy, 1).setPosition(c.x + p.ox, c.base + p.oy, c.z + p.oz);
          mesh.setMatrixAt(c.first + k, m);
        });
        dirty = true;
      }
    }
    if (dirty) mesh.instanceMatrix.needsUpdate = true;
  });

  return <primitive object={mesh} />;
}
