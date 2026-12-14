# 08 — Asset Pipeline and Licensing (free sources only)

## 1. Free asset sources

| Asset type | Source | Licence notes |
|------------|--------|---------------|
| Aircraft 3D models | **Sketchfab** (filter: *Downloadable* + licence CC0 / CC-BY) | CC-BY needs attribution. **Avoid CC-BY-NC** if the department counts the project as non-personal or commercial, and avoid CC-BY-ND (you will modify models). Check every model's licence individually. |
| Aircraft 3D models | **NASA 3D Resources** | Generally free to use; check per-item notes. Few fighters. |
| Low-poly props | **Poly Pizza**, **Kenney** | CC0 / CC-BY |
| Self-made models | **Blender** (free), from public three-view drawings | You own them. Best option for Indian aircraft (Tejas, Marut, Gnat), which are rarely available free. |
| HDRIs, textures | **Poly Haven**, **ambientCG** | CC0 |
| Elevation (terrain) | **AWS Terrain Tiles** (Terrarium), **Copernicus DEM GLO-30**, **SRTM** | Open data; follow the attribution requirements |
| Satellite colour (optional) | **EOX Sentinel-2 cloudless** | CC-BY 4.0 (the 2016 mosaic); check the year-specific licence |
| Coastlines, borders | **Natural Earth** | Public domain. ⚠ For India, **use the official Survey of India boundary depiction**; showing India's borders differently can be a legal issue. Ask your department for approved boundary data. |
| Sound effects | **Freesound.org** (CC0 filter), **Sonniss GDC Game Audio Bundles** (royalty-free) | Attribution varies per file |
| Music | **Free Music Archive** (check licence), **Incompetech** (CC-BY), or commissioned | — |
| Voice lines (EN and HI) | Recorded in-house, or browser TTS for placeholders | Get signed releases from voice actors |
| Fonts | Google Fonts (Saira Condensed, JetBrains Mono, IBM Plex Sans, Noto Sans Devanagari) | SIL OFL, self-hosted |
| Flags | `flag-icons` | MIT |
| Icons | **Lucide**, **Tabler Icons** | ISC / MIT |

## 2. Model quality targets

| LOD | Use | Triangles | Textures |
|-----|-----|-----------|----------|
| LOD0 | Player aircraft, hangar | 40k–120k | 2048² KTX2 (BaseColor, ORM, Normal) |
| LOD1 | AI aircraft < 1.5 km | 10k–25k | 1024² |
| LOD2 | 1.5–5 km | 2k–5k | 512² |
| Impostor | > 5 km | sprite | atlas |

**Required rig and node names** (so code can animate any aircraft generically):
`root`, `canopy`, `gear_nose`, `gear_main_L`, `gear_main_R`, `aileron_L/R`, `elevator_L/R` (or `stabilator_L/R`), `rudder`, `flap_L/R`, `airbrake`, `nozzle_L/R` (TVC), `pylon_01…n`, `muzzle_gun_01`, `afterburner_L/R` (empties). Forward is **−Z**, up is **+Y**, and 1 unit = 1 m.

## 3. Pipeline

```
source (.blend / .fbx / .glb)
  → Blender: scale, orient, rename nodes, bake AO, set up liveries as material variants
  → export glTF 2.0 (.glb)
  → scripts/optimize-model.ts  (@gltf-transform/cli):
       dedup → prune → weld → simplify (LOD1/LOD2) → meshopt or draco
       → textures: resize + KTX2 (UASTC for normals, ETC1S for colour)
  → gltf-transform validate
  → gltfjsx --types  (generates typed R3F component, optional)
  → public/models/aircraft/<id>[_lodN].<hash>.glb
  → asset-register.json entry (author, licence, source URL, changes made)
```

Example:
```bash
npx @gltf-transform/cli optimize su-30mki.glb su-30mki.opt.glb \
  --compress meshopt --texture-compress ktx2 --texture-size 2048
npx @gltf-transform/cli validate su-30mki.opt.glb
```

**Terrain baking:** `scripts/bake-terrain.ts <region> <bbox>` downloads the DEM tiles once, crops them, and writes Terrarium-encoded PNG tiles (z10–z14) to `public/terrain/<region>/`. Runtime never calls external tile servers, which keeps the strict CSP.

## 4. Legal and content rules

1. **Aircraft names and designations** (F-16, Su-30MKI, Rafale) are used as **factual references**. Do **not** use manufacturer **logos, wordmarks or branding** (Lockheed Martin, Boeing, Dassault, Sukhoi, HAL logos) on menus, store pages or marketing. Some manufacturers license their aircraft for games commercially. **Get a short legal review**, especially since this is an official government product.
2. **National insignia and squadron markings** on historical liveries are acceptable for historical accuracy. Show the IAF roundel and fin flash correctly and respectfully.
3. **WWII German aircraft:** use the Balkenkreuz cross only. **Do not show the swastika on tail fins.** This is standard practice in games and avoids legal problems in several countries.
4. **Real people:** name historical pilots only with verified public sources and respectful framing. Consider consulting the families or service records offices for featured individuals.
5. **Maps:** India's external boundaries must follow the official Survey of India depiction.
6. **Performance data:** public figures only, each with a citation. Never use restricted, leaked or classified documents, even if they are online.
7. **Asset register** (`src/content/asset-register.json`): every third-party file with author, licence, URL and modifications. CI fails if a file in `public/` is missing from the register. The `/about/credits` page is generated from it.
