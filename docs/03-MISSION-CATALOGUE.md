# 03 — Mission Catalogue

Missions are **data files** (`src/content/missions/<id>.ts`). Adding a mission needs no engine code. See the scripting format in §5.

Each mission lists: location (a real terrain tile), time of day and weather, the **player aircraft allowed**, enemy and friendly forces, objectives, the **finish condition**, par time and medal thresholds.

> ⚠ Historical details (dates, units, pilots, results) must be checked against cited sources by a historian or reviewer before release. The summaries below describe the gameplay design, not authoritative history.

---

## 1. Training Academy (all MVP unless noted)

| # | Mission | Aircraft | Teaches | Finish line |
|---|---------|----------|---------|-------------|
| T1 | First Flight | HAL Tejas Mk1A / Hurricane | Throttle, pitch, roll, take-off | Fly through 5 rings, cross the finish gate |
| T2 | Circuit & Landing | Any | Pattern, flaps, gear, flare | Full-stop landing |
| T3 | Gunnery Range | Hunter / MiG-21 | Lead, convergence, ammo | Destroy 10 towed targets |
| T4 | Missile School | Mirage 2000 | Lock, IR vs radar, flares | Splash 3 drones, survive 2 missiles |
| T5 | Air-to-Ground | Jaguar / Su-30MKI | CCIP bombing, rockets | Destroy range targets [V1] |
| T6 | Carrier Qualification | MiG-29K / Sea Harrier | Carrier approach, arrestor hook | Trap on INS Vikrant (2022) [V1] |
| T7 | Night Flying | Any modern | NVG and instrument flying | Night ring course [V1] |
| T8 | Aerial Refuelling | Su-30MKI / Rafale | Formation, probe-and-drogue | Take on 5,000 kg of fuel [V2+] |

---

## 2. Historic campaigns

### Campaign A — "Wings Over Burma" (WWII, RIAF) **[MVP]**
| # | Mission | Player | Enemy | Objectives |
|---|---------|--------|-------|-----------|
| A1 | Tactical Recce | Hurricane Mk IIC | AAA, Ki-43-class fighters | Photograph 3 targets, return |
| A2 | Imphal Defence (1944) | Hurricane / Spitfire | Bomber raid + escorts | Protect the airfield; down the bombers |
| A3 | River Crossing Strike | Hurricane IIC | Convoy, AAA | Destroy the boats and bridge |
| A4 | Spitfires Arrive | Spitfire Mk VIII/IX | Fighter sweep | Win air superiority |

### Campaign B — "Battle of Britain" (1940) **[MVP]**
| # | Mission | Player | Objectives |
|---|---------|--------|-----------|
| B1 | Scramble! | Spitfire / Hurricane | Intercept a bomber stream before the coast |
| B2 | Channel Convoy | Spitfire | Defend shipping |
| B3 | The Hardest Day | Hurricane | Defend the sector airfield from a low-level raid |
| B4 | Other Side of the Hill *(perspective mission)* | Bf 109 | Escort a bomber formation, with fuel limits |

### Campaign C — "MiG Alley" (Korea, 1951–53) [V1]
F-86 vs MiG-15 sweeps along the Yalu, with a playable MiG-15 perspective.

### Campaign D — "1965: The Sabre Slayers" (Indo-Pak war) **[MVP]**
| # | Mission | Player | Enemy | Objectives |
|---|---------|--------|-------|-----------|
| D1 | Battle of Chhamb Air Support | Vampire / Mystère IVA | Armour, AAA | Close air support, then exit |
| D2 | First Sabre Kill | Folland Gnat | F-86 Sabres | Low-level ambush; out-turn the Sabres |
| D3 | Halwara Defence | Hunter | Sabre raid | Defend the airbase |
| D4 | Counter-air Strike | Mystère IVA | Airfield, AAA | Crater the runway |

### Campaign E — "1971: Lightning Campaign" (Bangladesh Liberation War) **[MVP]**
| # | Mission | Player | Objectives |
|---|---------|--------|-----------|
| E1 | Battle of Boyra | Folland Gnat | Intercept Sabres attacking ground forces |
| E2 | Longewala | Hawker Hunter | Daylight attack on an armoured column in the Thar desert |
| E3 | Vikrant Strikes | Sea Hawk (from INS Vikrant) | Strike harbour targets, then carrier recovery |
| E4 | Precision Strike, Dhaka | MiG-21FL | Rocket attack on a designated building, minimal collateral |
| E5 | Western Front CAP | MiG-21 / Su-7 | Interdiction and air defence |

### Campaign F — "Vietnam: Operation Bolo" (1967) [V1]
F-4C Phantom II formation impersonating bombers to draw out MiG-21s.

### Campaign G — "Six-Day War: Operation Focus" (1967) [V2+]
Mirage IIIC low-level airfield strikes.

### Campaign H — "Falklands" (1982) [V1]
Sea Harrier CAP from a carrier against low-level strike aircraft; fuel and recovery management.

### Campaign I — "Desert Storm" (1991) [V2+]
Opening-night CAP and strike escort, F-15C / F-16 / Tornado.

### Campaign J — "Kargil: Operation Safed Sagar" (1999) **[MVP]**
| # | Mission | Player | Objectives |
|---|---------|--------|-----------|
| J1 | High-Altitude Recce | MiG-25 / Jaguar | Photograph positions; manage thin air at 5,000 m+ ridgelines |
| J2 | Into the Valleys | MiG-27ML / MiG-21 | Rocket attacks in narrow valleys, avoiding MANPADS |
| J3 | Tiger Hill / Muntho Dhalo | Mirage 2000H | Laser-guided bomb strike on a supply camp |
| J4 | Hold the LoC | MiG-29 | Escort and CAP, without crossing the LoC (an out-of-bounds rule) |

*Gameplay note: the Kargil terrain uses real SRTM elevation of the Dras and Batalik sectors. High density altitude reduces engine and wing performance, which teaches why high-altitude air ops are hard.*

---

## 3. Modern scenarios (fictionalised, training-style) **[MVP: 2, V1: rest]**

Set in realistic locations with **fictional adversaries** ("Red Force"), modelled on exercises such as *Red Flag*, *Cope India*, *Garuda* and *Tarang Shakti*.

| # | Mission | Player | Description |
|---|---------|--------|-------------|
| M1 | Himalayan Shield | Su-30MKI | Intercept intruding aircraft over Ladakh in bad weather |
| M2 | Blue Water | Rafale M / MiG-29K | Fleet air defence from a carrier in the Arabian Sea |
| M3 | Desert Thunder | Rafale / Tejas | SEAD + strike package vs SAM network (Thar terrain) |
| M4 | Red Flag Alaska | F-16 / Su-30MKI | Large-force exercise, 8v8 |
| M5 | Brahmos Run | Su-30MKI | Maritime strike, sea-skimming profile |
| M6 | Stealth Hunt | F-22 / Su-57 vs AMCA (What-If) | Low-observable vs low-observable [V2+] |

---

## 4. Challenges and other modes

| Type | Examples | Finish line |
|------|----------|-------------|
| **Ring Courses** | "Dal Lake Run", "Ladakh Canyon", "Western Ghats Monsoon", "Thames Low Pass" | Finish gate; time and gate accuracy |
| **Dogfight Arena** | 1v1, 1v2, 2v4; any matchup; any era | Last aircraft standing |
| **Survival** | Defend the airbase against waves (score until shot down) | Endless |
| **Aerobatic Display** | Loop, barrel roll, Cuban 8, formation hold | Sequence complete; judged score |
| **What-If** | Gnat vs F-22, Spitfire vs Me 262, Tejas vs MiG-15 swarm | Mission objectives |

---

## 5. Mission scripting format

Missions are **typed TypeScript objects** with a small trigger/action DSL, so content authors get autocomplete and type checking.

```ts
// src/content/missions/e2-longewala.ts
import { defineMission } from '@/game/missions/dsl';

export default defineMission({
  id: 'e2-longewala',
  campaign: 'campaign-1971',
  title: { en: 'Longewala', hi: 'लोंगेवाला' },
  era: 'cold-war',
  date: '1971-12-05',
  location: { terrain: 'thar-longewala', lat: 27.53, lon: 70.15, startAltM: 300 },
  environment: { timeOfDay: 'dawn', weather: 'clear', wind: { dirDeg: 270, kts: 8 } },

  player: {
    allowedAircraft: ['hawker-hunter'],
    defaultLoadout: 'hunter-rockets',
    spawn: { pos: [0, 300, -8000], headingDeg: 260, speedKts: 350 },
  },

  units: [
    { id: 'armour', type: 'ground.tank-column', side: 'red', count: 20, path: 'road-1', spawn: 'start' },
    { id: 'aaa', type: 'ground.aaa-light', side: 'red', count: 4, near: 'armour' },
    { id: 'post', type: 'ground.outpost', side: 'blue', pos: [1200, 0, 3000], protected: true },
  ],

  objectives: [
    { id: 'stop-armour', kind: 'destroy', target: 'armour', min: 12, primary: true, points: 4000 },
    { id: 'save-post', kind: 'protect', target: 'post', primary: true, points: 2000 },
    { id: 'no-loss', kind: 'condition', when: 'player.damage < 0.25', primary: false, points: 1000 },
  ],

  triggers: [
    { when: 'mission.time > 5',        do: [{ radio: 'brief-01' }] },
    { when: 'unit.armour.alive < 15', do: [{ spawn: 'reinforcements' }, { radio: 'armour-scatter' }] },
  ],

  finish: {
    success: { allPrimary: true, then: { reachZone: 'rtb-jaisalmer', radiusM: 1500 } },
    failure: ['player.dead', 'unit.post.dead', 'mission.time > 900'],
  },

  scoring: { parTimeS: 600, medals: { silver: 8000, gold: 11000 } },
  sources: ['src-bharat-rakshak-longewala', 'src-iaf-history-1971'],
});
```

**Engine responsibilities:** spawn units, run AI, check triggers every simulation tick (cheap conditions; the expression strings compile once at load into predicate functions), track objectives, run the finish evaluator, and emit `MissionComplete { score, medal, stats }`.
