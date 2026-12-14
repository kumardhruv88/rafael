# 05 — Design System: "Tactical Console"

**Aesthetic direction:** a dark operations-room console. It takes the dense, monospaced, data-rich mood of a situation-monitoring dashboard (near-black panels, hairline borders, small caps labels, status chips, a glowing map) and combines it with **cinematic 3D** and **restrained Indian identity accents**. Think *air-defence operations centre* rather than *arcade game*.

**Principles**
1. **Data is the decoration.** Specs, coordinates, timestamps and status chips give texture. Avoid ornamental glows and gradients.
2. **One accent at a time.** Phosphor green means *active or friendly*. Saffron means *highlight or Indian heritage*. Red is reserved for *danger and hostile*.
3. **3D is the hero.** UI panels are translucent and recede, so the aircraft and terrain carry the beauty.
4. **Legible in motion.** HUD elements are high-contrast and thick-stroked, and stay readable at 60 fps over bright sky and dark terrain.

---

## 1. Design tokens

Defined as CSS custom properties in `src/ui/tokens.css`, exposed to Tailwind v4 through `@theme`, and mirrored in `src/ui/tokens.ts` for use in three.js materials and HUD canvas.

### 1.1 Colour

**Surfaces (dark theme is the default; there is no light theme for in-game)**
| Token | Hex | Use |
|-------|-----|-----|
| `--bg-void` | `#07090B` | App background, behind the 3D canvas |
| `--bg-panel` | `#0E1216` | Panels, cards |
| `--bg-panel-raised` | `#141A1F` | Hover, raised panels, inputs |
| `--bg-glass` | `rgba(10,14,18,0.72)` + `backdrop-filter: blur(12px)` | Panels floating over 3D |
| `--line-subtle` | `#1E262D` | Hairline borders, dividers |
| `--line-strong` | `#2E3A44` | Focused borders, table rules |

**Text**
| Token | Hex | Contrast on `--bg-panel` |
|-------|-----|--------------------------|
| `--text-primary` | `#E6EDF3` | ~15:1 |
| `--text-secondary` | `#9AA7B2` | ~7:1 |
| `--text-muted` | `#5F6C77` | ~3.4:1 (large or non-essential text only) |

**Signal colours (semantic)**
| Token | Hex | Meaning |
|-------|-----|---------|
| `--signal-active` | `#3DFF8A` | Live, active, selected, friendly, HUD primary (phosphor green) |
| `--signal-active-dim` | `#1F7A47` | Active backgrounds, chips |
| `--signal-info` | `#4FB3FF` | Info, friendly IFF (alternate), links |
| `--signal-caution` | `#FFB020` | Warning, elevated, fuel low |
| `--signal-danger` | `#FF3B3B` | Hostile, critical, missile warning |
| `--signal-neutral` | `#C8D1D9` | Unknown contacts |

**Heritage accents (used sparingly)**
| Token | Hex | Use |
|-------|-----|-----|
| `--heritage-saffron` | `#FF9933` | "Indian Service" badges, featured content, Indian-heritage campaigns |
| `--heritage-green` | `#138808` | Paired with saffron in tricolour hairline dividers only |
| `--heritage-chakra` | `#1B3A8C` | Medal ribbons, rank insignia |

**Era colours (timeline, globe, filters)**
| Era | Token | Hex |
|-----|-------|-----|
| WWII | `--era-ww2` | `#B08D57` (brass) |
| Early jet | `--era-early` | `#8FA3B0` (aluminium) |
| Cold War | `--era-coldwar` | `#5FA88A` (sage) |
| 4th gen | `--era-gen4` | `#4FB3FF` |
| 4.5 gen | `--era-gen45` | `#7C8CFF` |
| 5th gen | `--era-gen5` | `#B07CFF` |
| Concept | `--era-concept` | `#E6EDF3` outlined, dashed |

> **Colour-blind safety:** IFF never relies on red versus green alone. Hostile contacts are **diamonds**, friendlies are **circles**, unknowns are **squares**, each with a text label. Check every palette in a CVD simulator (Chrome DevTools "Emulate vision deficiencies").

### 1.2 Typography (all free, OFL licence, self-hosted)
| Role | Font | Use |
|------|------|-----|
| Display | **Saira Condensed** (600–800, uppercase, +4% tracking) | Screen titles, aircraft names in the hangar, mission titles |
| Data / UI | **JetBrains Mono** (400–700) | Labels, chips, specs, HUD numerals, timestamps, tables |
| Body | **IBM Plex Sans** (400–600) | Encyclopedia prose, briefings, long text |
| Hindi | **Noto Sans Devanagari** (400–700) | All Hindi text; matched optical size |

**Type scale** (rem, base 16 px; UI uses compact sizes like the console reference)
| Token | Size / line-height | Example |
|-------|--------------------|---------|
| `--fs-hero` | 3.5 / 1.0 | Hangar aircraft name |
| `--fs-h1` | 2.0 / 1.1 | Screen title |
| `--fs-h2` | 1.25 / 1.2 | Panel title (mono, uppercase, letter-spacing 0.08em) |
| `--fs-body` | 1.0 / 1.6 | Encyclopedia |
| `--fs-ui` | 0.8125 / 1.4 | Buttons, list items |
| `--fs-label` | 0.6875 / 1.3 | Chips, small caps labels (uppercase mono) |
| `--fs-hud-lg` | 1.5 / 1 | Speed, altitude readouts |

### 1.3 Spacing, radius, elevation, motion
- **Spacing scale (4 px base):** 2, 4, 8, 12, 16, 24, 32, 48, 64
- **Radius:** `--r-none 0` (default: sharp, military), `--r-sm 2px` (chips), `--r-md 4px` (buttons, cards). No pill shapes except toggles.
- **Borders over shadows.** Elevation comes from a 1 px `--line-*` border plus surface step. One shadow is allowed for modals: `0 24px 64px rgba(0,0,0,.6)`.
- **Glow:** only on active elements, `0 0 0 1px var(--signal-active), 0 0 12px rgba(61,255,138,.25)`
- **Motion:** `--ease-out: cubic-bezier(.2,.8,.2,1)`. Durations: 120 ms (hover), 200 ms (panels), 400 ms (screen transitions), 800–1500 ms (camera moves in the 3D hangar). Honour `prefers-reduced-motion`: cross-fades only, no camera fly-throughs.

---

## 2. Component library (`src/ui/`)

| Component | Notes |
|-----------|-------|
| **Button** | Variants: `primary` (green fill, black text), `secondary` (outline), `ghost`, `danger`. Mono uppercase label. Optional key-hint `[ENTER]`. |
| **IconButton** | 32 × 32, square, outline on hover |
| **Chip / Tag** | Era, role, country, status (`IN SERVICE`, `RETIRED`, `CONCEPT`), `INDIAN SERVICE` (saffron outline). Like the reference's `ALERT` and `CRED 77` chips. |
| **Panel** | Header bar (mono title + status dot + actions) and body. Glass variant over 3D. |
| **Tabs** | Underline style, mono labels (e.g. `MAIN · FOCUS`) |
| **SegmentedControl** | Like the reference's `1h · 6h · 24h · 7d · ALL` time selector; used for era filters and graphics presets |
| **StatBar** | Label + value + horizontal bar, coloured by percentile vs the catalogue (as in the instability bars) |
| **SpecTable** | Two-column mono table with unit toggles (metric / imperial / knots) |
| **AircraftCard** | Thumbnail render, name, country flags, era chip, lock state, mastery stars |
| **MissionCard** | Map thumbnail, date, era chip, medal earned, difficulty pips |
| **Checklist / LayerToggle** | Checkbox list with info button (like the map's layer panel), used for map filters |
| **Slider** | Settings, throttle in the hangar demo |
| **Dialog / Drawer** | Radix-based, focus-trapped |
| **Toast / RadioMessage** | Bottom-left "radio" toasts in-game: callsign, message, waveform icon |
| **Tooltip** | Mono, 11 px, appears after 300 ms delay |
| **ProgressBar / Loader** | Segmented bar with percent and the asset being loaded ("LOADING TERRAIN · DRAS SECTOR 62%") |
| **MedalBadge** | Bronze, silver, gold, ace; ribbon in `--heritage-chakra` |
| **CountryFlag** | SVG flags (flag-icons, MIT) |
| **KeyHint** | Renders a key or gamepad glyph based on the active input device |
| **Ticker** | Scrolling status line (footer): "On this day in aviation history…" |

Each component documents: anatomy, states (default, hover, focus-visible, active, disabled, loading), keyboard behaviour, and an ARIA pattern. **Storybook** (free) or **Ladle** (lighter, free) hosts the component catalogue.

---

## 3. In-flight HUD spec

Drawn on a **single full-screen canvas 2D or SVG layer** over the R3F canvas, updated by refs (no React re-render).

```
 ┌──────────────────────────────────────────────────────────────────────┐
 │ [OBJ] Destroy armour 8/12 ▸ Protect post ✓          T+04:12  ◷ 06:00│
 │                         ┌── 350 000 010 020 ──┐  heading tape       │
 │                         └──────────▼──────────┘                      │
 │  SPD ┌───┐                                              ┌───┐ ALT    │
 │      │420│     ─ ─ 10 ─ ─        ◇ HOSTILE              │3 2│ 1,250m │
 │  KTS │   │          ⊕  ← flight-path marker   [ 1.8 km ]│ 0 │        │
 │  M.64│   │     ─ ─  0 ─ ─         ○ lead pipper         │   │  VS+12 │
 │      └───┘     ─ ─ -10 ─ ─  pitch ladder                └───┘        │
 │ G 4.2 / 9.0                                                          │
 │ ┌─RADAR─────┐                                   ┌─WEAPONS──────────┐ │
 │ │  ◇   ◇    │ RWR ⚠ SAM                         │ ▶ R-73  ×4       │ │
 │ │     ○ ▲   │                                   │   GUN   150      │ │
 │ └───────────┘                                   │ FLR 32  CHF 32   │ │
 │ FUEL ████████░░ 72%   THR ███████░ AB                               │ │
 │ ◉ RADIO  "Viper 2: Bandits, two o'clock high!"  └──────────────────┘ │
 └──────────────────────────────────────────────────────────────────────┘
```

| Element | Spec |
|---------|------|
| Colour | `--signal-active` with a 1 px dark outline (`#000` at 60%) so it reads over bright sky. User-selectable: green / amber / white. |
| Stroke | 2 px lines, JetBrains Mono 600 numerals |
| Warnings | Flash at 2 Hz in `--signal-danger` plus an audio tone. Never only colour: also text ("PULL UP"). |
| Era styling | WWII: a reflector gunsight ring and analogue gauges (cockpit-panel style). Cold War: a sparse HUD. Modern: the full HUD. |
| Scale | HUD scale slider 75–150%. Safe-area insets respected. |
| Readability | All numerals ≥ 14 px at 1080p |

---

## 4. 3D art direction

| Aspect | Direction |
|--------|-----------|
| Lighting | Physically based; ACES/AgX tone mapping; golden hour and dawn are preferred for hero shots |
| Hangar | Dark concrete hangar or a moody open apron at dusk. Single key light + rim light + HDRI reflections. Slow turntable. |
| Aircraft materials | PBR with roughness variation, panel-line normal maps, subtle weathering per era (WWII heavy, modern light) |
| Liveries | Historically accurate operator markings (national roundels, squadron codes). **No manufacturer logos.** See doc 08 for insignia rules. |
| Terrain palette | Natural, slightly desaturated. Atmospheric perspective (blue haze) sells scale. |
| FX | Afterburner shock diamonds, vapour cones at transonic speed, wingtip vortices at high G, heat haze |
| Camera feel | Spring-damped chase cam, FOV widening with speed, subtle shake on gunfire and nearby explosions |

---

## 5. Accessibility (target: WCAG 2.1 AA for all menus and encyclopedia)

- Text contrast ≥ 4.5:1 (body) and ≥ 3:1 (large text, UI components)
- Full keyboard navigation of menus with visible focus rings (`outline: 2px solid var(--signal-active); outline-offset: 2px`)
- Screen-reader labels on all controls; the encyclopedia is fully readable without WebGL (a static fallback image per aircraft)
- Remappable controls, toggle versus hold options, adjustable game speed in training, aim assist
- Subtitles for all radio and voice lines; separate volume sliders
- `prefers-reduced-motion` and a "reduce camera shake / flashing" setting
- No content flashes more than 3 times per second
- Language switch EN / हिन्दी is available on every screen

---

## 6. Tailwind v4 wiring (excerpt)

```css
/* src/ui/tokens.css */
@import "tailwindcss";

@theme {
  --color-void: #07090B;
  --color-panel: #0E1216;
  --color-panel-raised: #141A1F;
  --color-line: #1E262D;
  --color-line-strong: #2E3A44;
  --color-fg: #E6EDF3;
  --color-fg-2: #9AA7B2;
  --color-fg-3: #5F6C77;
  --color-active: #3DFF8A;
  --color-info: #4FB3FF;
  --color-caution: #FFB020;
  --color-danger: #FF3B3B;
  --color-saffron: #FF9933;

  --font-display: "Saira Condensed", sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
  --font-sans: "IBM Plex Sans", "Noto Sans Devanagari", system-ui, sans-serif;

  --radius-sm: 2px;
  --radius-md: 4px;
  --ease-out: cubic-bezier(.2,.8,.2,1);
}
```
