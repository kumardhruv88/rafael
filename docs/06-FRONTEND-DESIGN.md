# 06 — Frontend Design: Screens, Flows and Wireframes

## 1. Sitemap / routes

```
/                         Boot → Main Menu (3D hangar backdrop)
/hangar                   Aircraft selection carousel (3D)
/hangar/:aircraftId       Inspect aircraft in 3D (liveries, loadouts, gear/canopy)
/encyclopedia             Searchable grid of all aircraft (prerendered for SEO)
/encyclopedia/:aircraftId Full article: history, specs, variants, sources
/compare?ids=a,b,c        Side-by-side comparison                         [V1]
/timeline                 Aviation timeline 1935 → today                  [V1]
/missions                 3D globe / world map of missions + campaign list
/missions/campaign/:id    Campaign overview (mission chain)
/missions/:missionId      Briefing → Aircraft & Loadout → Launch
/play/:sessionId          In-flight (full-screen canvas + HUD)
/debrief/:sessionId       Score, medals, stats, replay, next mission
/academy                  Training Academy
/arena                    Instant Action / Dogfight setup
/free-flight              Free Flight setup
/challenges               Ring courses, time trials, survival
/profile                  Pilot rank, medals, mastery, statistics
/settings                 Graphics, controls, audio, language, accessibility
/about                    Credits, asset licences, sources, disclaimer
```

## 2. Primary user flows

### 2.1 First-time player
```mermaid
flowchart LR
  A[Boot / loading] --> B[Language pick EN/हिन्दी]
  B --> C[Graphics auto-detect]
  C --> D[Main Menu]
  D --> E{"First time?"}
  E -- yes --> F[Training T1: First Flight]
  F --> G[Debrief: Bronze + unlock]
  G --> H[Missions globe]
  E -- no --> H
```

### 2.2 Play a historic mission
`Missions globe → click a 1971 marker → Campaign E → Mission E2 "Longewala" → Briefing (map, objectives, history card) → Aircraft (Hunter; locked alternatives greyed out) → Loadout → LAUNCH → In-flight → Finish gate → Debrief → Next mission / Retry / Hangar`

### 2.3 Learn about an aircraft
`Encyclopedia → filter by country "India" + era "Cold War" → HF-24 Marut → read the article → "View in Hangar" (3D) → "Fly it" → Free Flight or an eligible mission`

---

## 3. Layout system

- **Desktop (≥ 1280 px):** a 12-column grid with 24 px gutters. The 3D canvas fills the viewport behind the UI; panels dock left or right as glass panels.
- **Tablet (768–1279):** panels become bottom sheets; the 3D view stays dominant.
- **Mobile (< 768):** Encyclopedia, Hangar viewer and Profile only. Flight shows a "Lite mode" notice with touch controls (V1).
- **Persistent chrome:** a top bar (logo · primary nav · search · language · settings) and a footer status line (version · "content: 22 aircraft · 18 missions" · build date). This mirrors the dense console look of the reference dashboard.

---

## 4. Screen wireframes

### 4.1 Main Menu
```
┌──────────────────────────────────────────────────────────────────────────┐
│ ◉ VAYU   HANGAR  MISSIONS  ACADEMY  ARENA  ENCYCLOPEDIA   🔍 ⌘K  EN|हि ⚙ │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│   [ full-bleed 3D: Su-30MKI on a dusk apron, slow camera dolly,          │
│     heat shimmer, runway lights ]                                        │
│                                                                          │
│  ┌──────────────────────┐                                                │
│  │ PILOT  FLT LT  ★★☆   │                                                │
│  │ ▶ CONTINUE CAMPAIGN  │  "1971: Lightning Campaign · E3 Vikrant Strikes"│
│  │   MISSIONS           │                                                │
│  │   INSTANT ACTION     │                                                │
│  │   FREE FLIGHT        │                                                │
│  │   TRAINING ACADEMY   │                                                │
│  │   HANGAR             │                                                │
│  │   ENCYCLOPEDIA       │                                                │
│  └──────────────────────┘                                                │
│                                                                          │
├──────────────────────────────────────────────────────────────────────────┤
│ v0.1.0 · ON THIS DAY: 1971-12-14 — MiG-21s strike Dhaka…   ▸ ticker      │
└──────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Hangar: aircraft selection
```
┌──────────────────────────────────────────────────────────────────────────┐
│ ← BACK   HANGAR                         ERA [WW2|EARLY|COLD|G4|G4.5|G5|ALL]│
├────────────────┬─────────────────────────────────────────┬───────────────┤
│ FILTERS        │                                         │ SUKHOI        │
│ Search…        │                                         │ SU-30MKI      │
│ ☑ India        │     [ 3D aircraft, orbit/zoom,          │ 🇷🇺🇮🇳  GEN 4.5  │
│ ☐ USA          │       turntable, gear-down pose ]       │ [INDIAN SERV.]│
│ ☐ Russia       │                                         │───────────────│
│ ☐ UK  ☐ France │                                         │ SPEED  ██████▌│
│ ROLE           │                                         │ AGILITY ██████│
│ ☑ Air sup.     │                                         │ RANGE  ███████│
│ ☐ Strike       │                                         │ ARMAMENT █████│
│ STATUS         │                                         │───────────────│
│ ☐ Unlocked only│                                         │ LIVERY ◀ ▶    │
│                │  ◀ [Gnat][MiG-21][Su-30MKI][Rafale] ▶   │ [INSPECT]     │
│                │     carousel thumbnails (locked = 🔒)   │ [ENCYCLOPEDIA]│
│                │                                         │ [▶ FLY]       │
└────────────────┴─────────────────────────────────────────┴───────────────┘
```

### 4.3 Missions: globe and campaigns
```
┌──────────────────────────────────────────────────────────────────────────┐
│ MISSIONS          TIME [1940|1950|1960|1970|1980|1990|2000+|ALL]          │
├──────────────────────────┬───────────────────────────────────────────────┤
│ CAMPAIGNS                │                                               │
│ ▸ Wings Over Burma  ★2/4 │   [ 3D globe, dark, glowing coastlines;       │
│ ▸ Battle of Britain ★0/4 │     mission markers coloured by era;          │
│ ▾ 1971 Lightning    ★3/5 │     conflict regions shaded (like the         │
│    E1 Boyra       🥇     │     reference dashboard's conflict zones);    │
│    E2 Longewala   🥈     │     hover = tooltip card; click = fly-to ]    │
│    E3 Vikrant     🔓     │                                               │
│    E4 Dhaka       🔒     │                                               │
│ ▸ Kargil 1999       ★0/4 │                                               │
│ ─────────────            │  LEGEND ● WW2 ● Early ● Cold War ● Modern     │
│ TRAINING · CHALLENGES    │                                               │
└──────────────────────────┴───────────────────────────────────────────────┘
```

### 4.4 Briefing → Aircraft → Loadout (one screen, three steps)
```
┌──────────────────────────────────────────────────────────────────────────┐
│ E2 · LONGEWALA · 05 DEC 1971 · DAWN · CLEAR       ① BRIEF ② JET ③ LOADOUT│
├───────────────────────────────┬──────────────────────────────────────────┤
│ [ top-down tactical map:      │ SITUATION                                │
│   friendly post ○, enemy      │ An armoured column is advancing on a     │
│   column ◇, AAA △, RTB zone ⌂,│ border post in the Thar desert…          │
│   route line ]                │                                          │
│                               │ OBJECTIVES                               │
│                               │ ● Destroy ≥12 armoured vehicles  4000    │
│                               │ ● Protect the post               2000    │
│                               │ ○ Take <25% damage               1000    │
│                               │ FINISH: RTB to Jaisalmer                 │
│                               │ PAR 10:00 · 🥈 8,000 · 🥇 11,000           │
│                               │ 📖 HISTORY CARD  ·  SOURCES              │
├───────────────────────────────┴──────────────────────────────────────────┤
│ DIFFICULTY [ARCADE|REALISTIC]   AI [ROOKIE|VETERAN|ACE]      [ NEXT ▶ ]  │
└──────────────────────────────────────────────────────────────────────────┘
```
Asset preloading **starts when the briefing opens**, and a small progress chip shows in the corner.

### 4.5 In-flight
Full-screen canvas plus the HUD from [doc 05 §3](05-DESIGN-SYSTEM.md#3-in-flight-hud-spec). **Esc** opens the pause overlay: Resume · Restart · Controls · Settings · Abort mission.

### 4.6 Debrief
```
┌──────────────────────────────────────────────────────────────────────────┐
│ MISSION COMPLETE · E2 LONGEWALA                             🥇 GOLD       │
├──────────────────────────────┬───────────────────────────────────────────┤
│ SCORE            11,840      │ [ 3D replay preview: auto-cinematic of    │
│  Objectives       6,000      │   best kill / landing ]                   │
│  Kills (14)       3,900      │                                           │
│  Time bonus 7:42  1,380      │ DID YOU KNOW?                             │
│  Accuracy 61%     1,220      │ The Hawker Hunter served the IAF from     │
│  Landing          1,000      │ 1957 to the late 1990s…                   │
│  Damage −12%       −240      │                                           │
│  × Realistic 1.5             │ UNLOCKED: ✈ HAL HF-24 Marut               │
│ XP +1,184 ███████░ FLT LT    │                                           │
├──────────────────────────────┴───────────────────────────────────────────┤
│ [RETRY]  [WATCH REPLAY]  [HANGAR]                       [NEXT MISSION ▶] │
└──────────────────────────────────────────────────────────────────────────┘
```

### 4.7 Encyclopedia article
```
┌──────────────────────────────────────────────────────────────────────────┐
│ ENCYCLOPEDIA › COLD WAR › HAL HF-24 MARUT                      EN | हिन्दी │
├──────────────────────────────────────────┬───────────────────────────────┤
│ [ 3D viewer (or static render if no      │ SPECIFICATIONS   [METRIC|IMP] │
│   WebGL) ]                               │ Length ……………… m              │
│ [VIEW IN HANGAR] [FLY IT] [COMPARE]      │ Wingspan …………… m              │
│──────────────────────────────────────────│ Max speed ………… Mach           │
│ OVERVIEW                                 │ Engines …………… 2 × Orpheus 703 │
│ India's first indigenous jet fighter…    │ First flight … 1961           │
│ DESIGN & DEVELOPMENT                     │ Operators …… IAF              │
│ OPERATIONAL HISTORY                      │───────────────────────────────│
│ VARIANTS                                 │ MISSIONS FEATURING            │
│ TRIVIA                                   │ ▸ E5 Western Front            │
│ SOURCES [1][2][3]                        │ RELATED: Gnat · Hunter · Su-7 │
└──────────────────────────────────────────┴───────────────────────────────┘
```

### 4.8 Settings
Tabs: **Graphics** (preset, resolution scale, shadows, clouds, post-FX, FPS counter) · **Controls** (device, bindings, sensitivity, invert, mouse-aim vs stick) · **Audio** (master, engine, weapons, music, voice) · **Gameplay** (flight model, assists, HUD colour and scale, units) · **Accessibility** (reduced motion, camera shake, subtitles, colour-blind IFF shapes) · **Language**.

---

## 5. State and data on the frontend

| Store (zustand) | Holds | Persisted |
|-----------------|-------|-----------|
| `useSettings` | graphics, controls, audio, language, a11y | ✅ IndexedDB |
| `useProfile` | rank, XP, medals, unlocks, mastery, mission results | ✅ IndexedDB |
| `useSession` | current mission, aircraft, loadout, loading progress | ❌ |
| `useHud` | throttled flight data for React overlays (objectives, radio) | ❌ |
| `useUi` | modals, toasts, command palette | ❌ |

Content (aircraft and missions) is **imported statically and code-split per era**. A build-time index (`content-index.json`) powers search and filters without loading every file.

**Search (⌘K command palette):** fuzzy search across aircraft, missions and encyclopedia using **Fuse.js** (free) on the prebuilt index.

---

## 6. Loading and empty states
- **Boot:** a logo with a segmented loading bar that names the loading stage ("CALIBRATING INSTRUMENTS…" is flavour; the real asset name shows beneath it).
- **Locked aircraft:** a silhouette with "Unlock: earn 🥈 in Campaign D" or "Pass the Gnat knowledge check".
- **No WebGL / low-end device:** the Encyclopedia stays fully usable; 3D is replaced by images, with a banner explaining the requirement.
- **Errors:** "Mission failed to load", with a retry button and a copy-to-clipboard diagnostic code. No stack traces are shown to users.
