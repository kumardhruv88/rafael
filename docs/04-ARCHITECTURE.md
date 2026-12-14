# 04 — Technical Architecture

## 1. Guiding decisions

| Decision | Choice | Why |
|----------|--------|-----|
| App type | **Static SPA** (client-only), deployed to Vercel | The game runs entirely in the browser. No server is needed for MVP: zero backend cost and simple scaling. |
| Framework | **Vite + React 19 + TypeScript** | Fastest dev loop for a game. R3F is React. Static output is ideal for Vercel. |
| 3D | **three.js + @react-three/fiber + @react-three/drei** | Declarative scene graph, a huge ecosystem, free |
| Simulation | **Plain TypeScript, outside React** | Game logic must not re-render React. R3F `useFrame` reads from the sim and writes transforms directly. |
| State | **Zustand** (+ `subscribeWithSelector`) | Tiny, works inside and outside React, used by R3F's own ecosystem |
| Content | **JSON/TS files in the repo + Zod validation** | Version-controlled, reviewable, no CMS cost |
| Persistence | **IndexedDB** (`idb-keyval`) | Saves, settings and replays. Works offline. No accounts needed. |
| Backend (optional, V2) | **Supabase free tier** (Postgres + Auth) *or* Vercel Functions + Upstash Redis free tier | Only for global leaderboards and weekly challenges |

> **Alternative considered:** Next.js, for SEO on encyclopedia pages. It was rejected for the MVP because static prerendering of encyclopedia routes with `vite-react-ssg` gives the SEO benefit without SSR complexity. Revisit if the encyclopedia grows into a standalone portal.

---

## 2. Free tech stack

### Core
| Purpose | Tool | Licence |
|---------|------|---------|
| Build | Vite 6+ | MIT |
| UI | React 19, TypeScript 5 | MIT, Apache-2.0 |
| 3D | three.js, @react-three/fiber, @react-three/drei | MIT |
| Post-processing | @react-three/postprocessing (pmndrs/postprocessing) | MIT / Zlib |
| Physics (collisions only) | @react-three/rapier *(optional; the flight model is custom)* | Apache-2.0 |
| State | zustand | MIT |
| Routing | TanStack Router *(type-safe)* or React Router 7 | MIT |
| Styling | Tailwind CSS v4 + CSS variables (design tokens) | MIT |
| UI primitives | Radix UI primitives (accessible dialogs, tabs, sliders) | MIT |
| Animation (UI) | Motion (`motion/react`) | MIT |
| Validation | Zod | MIT |
| i18n | i18next + react-i18next | MIT |
| Audio | Howler.js *(or raw Web Audio API for engine synthesis)* | MIT |
| Persistence | idb-keyval | Apache-2.0 |
| Input | Native Gamepad API + Pointer Lock API (no library) | — |
| Globe (mission map) | three-globe *or* custom R3F sphere + Natural Earth GeoJSON | MIT / public domain |
| PWA / offline | vite-plugin-pwa (Workbox) | MIT |

### Dev, quality and ops
| Purpose | Tool |
|---------|------|
| Package manager | pnpm |
| Lint and format | ESLint + Prettier *(or Biome)* |
| Unit tests | Vitest |
| E2E / smoke tests | Playwright |
| Debug UI | leva (live tweak of flight-model params), r3f-perf, three.js devtools |
| Model to JSX | gltfjsx |
| Asset optimisation | @gltf-transform/cli (Draco/meshopt, KTX2/WebP), toktx (KTX-Software) |
| 3D authoring | Blender |
| Images | Squoosh / sharp |
| Audio editing | Audacity |
| Design | Figma free tier *or* Penpot (open source) |
| Diagrams | Mermaid (in Markdown), Excalidraw |
| CI | GitHub Actions (free for public repos; free minutes for private) |
| Hosting | Vercel (see the plan caveat in doc 07) |
| Large-asset CDN (if needed) | Cloudflare R2 free tier (no egress fees) |
| Error tracking | Sentry free tier *(only if approved; see privacy notes)* |
| Analytics | Self-hosted Umami / Plausible CE, or none. Avoid third-party trackers on a government property. |

---

## 3. High-level architecture

```mermaid
flowchart TB
  subgraph Browser
    subgraph UI["React DOM layer"]
      Menus[Menus / Hangar UI / Encyclopedia]
      HUD[In-flight HUD overlay]
    end
    subgraph Render["R3F render layer"]
      Scene[Scene graph: aircraft, terrain, sky, FX]
      Post[Post-processing]
    end
    subgraph Sim["Simulation core (pure TS, fixed 120 Hz)"]
      Flight[Flight model]
      Weapons[Weapons & projectiles]
      AI[AI behaviour trees]
      Mission[Mission runtime: triggers, objectives, scoring]
      Collision[Collision & damage]
    end
    Input[Input manager: KB/Mouse/Gamepad/Touch]
    Stores[(Zustand stores)]
    Content[(Static content: aircraft, missions, i18n)]
    IDB[(IndexedDB: saves, settings, replays)]
    Audio[Audio engine]
  end
  CDN[(Vercel / R2 CDN: GLB, KTX2, audio, terrain tiles)]

  Input --> Sim
  Content --> Sim
  Sim -- "world state (read-only snapshot)" --> Render
  Sim -- "events" --> Stores
  Stores --> UI
  Sim -- "events" --> Audio
  Stores <--> IDB
  Render <-- "lazy load" --> CDN
```

### 3.1 The game loop (key pattern)

```
requestAnimationFrame (R3F useFrame, priority -1)
 └─ accumulator += frameDelta
    while accumulator >= FIXED_DT (1/120):
        input.sample()
        sim.step(FIXED_DT)          // flight, AI, weapons, collisions, mission
        accumulator -= FIXED_DT
    alpha = accumulator / FIXED_DT
    renderSync(alpha)               // interpolate transforms → three.js objects (no React setState)
    hudStore.setThrottled(...)      // ≤ 20 Hz to React HUD
```

**Rules:**
1. **Never** call `setState` in `useFrame`. Mutate refs and three.js objects directly.
2. The simulation owns **plain data** (`Float32Array`s / structs). Three.js objects are only *views*.
3. The HUD reads a throttled store (20 Hz). Fast-changing instruments (pitch ladder, gun pipper) are drawn in a **canvas or SVG layer updated via refs**, not React re-renders.
4. Deterministic sim plus recorded inputs gives **replays for free** and helps future multiplayer.

### 3.2 Entity model (lightweight ECS)
Use a minimal ECS (a hand-rolled one, or `miniplex`, MIT) to manage aircraft, missiles, bullets, ground units and FX:

| Component | Data |
|-----------|------|
| `Transform` | position (`Vector3`, float64 origin-relative), quaternion |
| `RigidBody` | velocity, angular velocity, mass |
| `Aero` | aircraft flight-model params |
| `Controls` | pitch, roll, yaw, throttle (from the player or AI) |
| `Health` | damage zones |
| `Weapon` / `Seeker` | ammo, lock state, guidance |
| `AIBrain` | behaviour-tree state |
| `Team`, `Renderable`, `AudioEmitter`, `Lifetime` | … |

Systems run in a fixed order: `input → ai → controls → aero → integrate → weapons → seekers → collision → damage → mission → cleanup`.

### 3.3 Large-world precision
Missions span roughly 100 km. To avoid float32 jitter, use a **floating origin**: re-centre the world on the player every 5 km, and keep simulation positions in float64 (JS numbers).

---

## 4. Rendering pipeline

| Element | Technique | Free source |
|---------|-----------|-------------|
| Terrain | Chunked quadtree LOD heightmap meshes, built in a **Web Worker**, with a splat-map shader (rock, grass, sand, snow by height and slope) | Elevation from **AWS Terrain Tiles (Terrarium PNG, public dataset)**, or offline SRTM/Copernicus DEM baked into tiles |
| Satellite-like colour | A stylised palette from height and slope (no paid imagery). Optional Sentinel-2 cloudless mosaic (CC-BY 4.0, EOX) for hero areas | EOX s2cloudless |
| Sky | Physical sky shader (drei `<Sky>`), sun position from mission time | — |
| Clouds | drei `<Clouds>` / impostor sprites. Volumetric raymarch on high settings only. | — |
| Water | three.js `Water` shader (reflections + normal map) | three examples |
| Aircraft | PBR glTF, KTX2 textures, 3 LODs, `Environment` HDRI for reflections | Poly Haven HDRIs (CC0) |
| Afterburner | Additive shader cone + flicker noise + bloom | — |
| Contrails / smoke | Instanced ribbon trails, GPU particles | — |
| Explosions | Flipbook sprite sheets + point lights + camera shake | — |
| Post FX | SMAA, Bloom, Vignette, ToneMapping (ACES/AgX), optional DOF (photo mode) | pmndrs/postprocessing |
| Shadows | One cascaded shadow map near the player only (drei `CascadedShadowMaps`) | — |

### Graphics presets
| Preset | Target | Settings |
|--------|--------|----------|
| Low | Integrated GPU, tablets | DPR 1, no shadows, LOD bias +1, no volumetric clouds, FXAA |
| Medium | Mid-range laptop (default) | DPR ≤ 1.5, shadows near only, bloom |
| High | Gaming GPU | DPR ≤ 2, shadows, volumetric clouds, SSAO |
| Auto | — | drei `<PerformanceMonitor>` + `<AdaptiveDpr>` step quality up or down |

**WebGPU:** keep shaders compatible with WebGLRenderer first. Adopt `WebGPURenderer` with TSL behind a flag once R3F support is stable in your target browsers.

---

## 5. Performance budgets (Medium preset, mid-range laptop)

| Metric | Budget |
|--------|--------|
| Frame rate | 60 fps sustained (16.6 ms) |
| Sim step | ≤ 2 ms per frame (incl. AI for 16 aircraft) |
| Draw calls | ≤ 300 |
| Triangles on screen | ≤ 1.5 M |
| Player aircraft GLB | ≤ 3 MB (LOD0, Draco/meshopt + KTX2) |
| AI aircraft LOD | ≤ 20k tris at mid distance; impostor sprites beyond 5 km |
| Initial JS (gzip) | ≤ 350 KB for the menu shell; the 3D engine is code-split |
| First menu interactive | ≤ 3 s on 4G |
| Mission load | ≤ 8 s (progress bar; preload during briefing) |
| GPU memory | ≤ 1 GB |

**Techniques:** instancing for bullets, debris and trees · object pools (no GC in the hot loop) · `frameloop="demand"` in menus · Suspense-based lazy loading of aircraft · `useGLTF.preload` during the briefing screen · texture atlases for HUD and FX.

---

## 6. Folder structure

```
aiproject/
├─ public/
│  ├─ models/aircraft/*.glb        # optimised GLBs (or served from R2)
│  ├─ models/units/*.glb
│  ├─ textures/ (ktx2, hdr)
│  ├─ audio/
│  ├─ terrain/<region>/z/x/y.png   # baked DEM tiles for mission regions
│  └─ draco/ basis/                # decoder binaries
├─ src/
│  ├─ app/                         # routes, providers, layout
│  ├─ ui/                          # design-system components (Button, Panel, StatBar…)
│  ├─ features/
│  │  ├─ hangar/
│  │  ├─ encyclopedia/
│  │  ├─ missions/                 # mission select, briefing, debrief
│  │  ├─ globe/
│  │  ├─ profile/
│  │  └─ settings/
│  ├─ game/
│  │  ├─ engine/                   # loop, ECS, floating origin, events
│  │  ├─ sim/                      # aero, weapons, seekers, damage, collision
│  │  ├─ ai/                       # behaviour trees, tactics
│  │  ├─ missions/                 # DSL, runtime, scoring
│  │  ├─ input/                    # keyboard, mouse, gamepad, touch, bindings
│  │  ├─ render/                   # R3F components: Aircraft, Terrain, Sky, FX, Cameras
│  │  ├─ hud/                      # HUD overlay (canvas/SVG)
│  │  └─ audio/
│  ├─ content/
│  │  ├─ aircraft/*.json
│  │  ├─ weapons/*.json
│  │  ├─ loadouts/*.json
│  │  ├─ missions/*.ts
│  │  ├─ campaigns/*.json
│  │  ├─ sources.json
│  │  └─ schema/                   # Zod schemas
│  ├─ i18n/en.json, hi.json
│  ├─ stores/                      # zustand: settings, profile, session, hud
│  ├─ lib/                         # math, units, utils
│  └─ main.tsx
├─ scripts/                        # asset optimisation, content validation, terrain baking
├─ tests/ (unit + e2e)
├─ docs/                           # ← these planning documents
├─ vercel.json
└─ package.json
```

---

## 7. Data flow for "Start Mission"

```mermaid
sequenceDiagram
  participant U as Player
  participant UI as Briefing UI
  participant L as Asset Loader
  participant S as Sim Core
  participant R as R3F Scene
  participant P as Profile Store/IDB
  U->>UI: Select mission + aircraft + loadout
  UI->>L: preload(aircraft GLB, enemy GLBs, terrain tiles, audio)
  L-->>UI: progress %
  UI->>S: init(missionDef, playerConfig)
  S->>R: spawn entities → render views
  loop 120 Hz
    S->>S: step()
    S-->>R: transforms (interpolated)
  end
  S-->>UI: MissionComplete{score, medal, stats}
  UI->>P: saveResult(), unlocks()
  UI-->>U: Debrief screen
```

---

## 8. Deployment (Vercel)

1. Push to GitHub, then **Import Project** in Vercel. Framework preset: *Vite*. Build: `pnpm build`. Output: `dist`.
2. `vercel.json`:
```json
{
  "rewrites": [{ "source": "/((?!assets|models|textures|audio|terrain|draco|basis).*)", "destination": "/index.html" }],
  "headers": [
    { "source": "/(models|textures|audio|terrain|assets)/(.*)",
      "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] },
    { "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()" },
        { "key": "Content-Security-Policy", "value": "default-src 'self'; img-src 'self' data: blob:; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'" }
      ] }
  ]
}
```
3. **Asset versioning:** content-hash asset filenames (`su-30mki.3f9a1c.glb`) so the immutable cache is safe.
4. **Preview deployments** on every PR, with a Playwright smoke test (does the menu load, does a mission start) running in GitHub Actions against the preview URL.
5. **Bandwidth watch:** each mission can download 20–60 MB of assets. Watch Vercel bandwidth usage. If it gets close to plan limits, move `/models`, `/terrain` and `/audio` to **Cloudflare R2** (free egress) and point `VITE_ASSET_BASE` at it.

---

## 9. Security and privacy
- No login for MVP, so **no personal data is collected**. Saves stay on the device.
- No third-party scripts or fonts from external CDNs; self-host everything (this is also required by the CSP).
- Dependency audit in CI (`pnpm audit`, GitHub Dependabot).
- If leaderboards are added later: anonymous nicknames, server-side score validation (replay verification or sanity bounds), rate limiting, and a privacy notice.
