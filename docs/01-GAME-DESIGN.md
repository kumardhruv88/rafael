# 01 — Game Design Document (GDD)

## 1. Vision

> *"Fly every legend. Relive every battle. Learn every machine."*

The player is a pilot who can step into any cockpit in history, from a Hawker Hurricane over the Imphal plain in 1944 to a Su-30MKI over the Himalaya. The game blends **arcade-accessible combat flight** with **museum-grade aircraft knowledge**.

**Target audience**
- Aviation and defence enthusiasts (13+)
- Students and NCC cadets interested in the armed forces
- Casual players who want a beautiful 3D flying game with no install

**Platforms:** desktop browsers (Chrome, Edge, Firefox, Safari) are the primary target. Tablets are secondary. Phones get Encyclopedia and Hangar only, plus a "lite" flight mode.

---

## 2. Expanded scope: full feature list

Features are tagged **[MVP]** (first public release), **[V1]** (first major update) or **[V2+]** (later).

### 2.1 Game modes
| Mode | Description | Tag |
|------|-------------|-----|
| **Training Academy** | Guided tutorials: take-off, basic flight, landing, gunnery, missiles, carrier landing, air-to-ground, aerial refuelling | [MVP] (first 4), [V1] rest |
| **Historic Campaigns** | Chained missions per conflict (WWII, 1965, 1971, Kargil, and others) with narrative briefings | [MVP] 2 campaigns |
| **Single Mission** | Play any unlocked mission with any eligible aircraft | [MVP] |
| **Instant Action / Dogfight** | Pick aircraft vs aircraft, location, time of day, AI skill. Fight. | [MVP] |
| **Free Flight** | No enemies. Explore real terrain such as Ladakh, the Western Ghats or the English Channel. Photo mode. | [MVP] |
| **Time Trial / Ring Course** | Fly through gates to a **finish line** against the clock. Ghost replays. | [MVP] |
| **What-If Scenarios** | Cross-era matchups, e.g. Gnat vs F-86 in a modern setting, or Rafale vs MiG-21 | [V1] |
| **Aerobatic Display** | Score loops, rolls and formation holds on a display line, inspired by display teams | [V1] |
| **Survival / Wave Defence** | Defend an airbase against escalating waves | [V1] |
| **Weekly Challenge** | Rotating seeded mission with a global leaderboard | [V2] |
| **Co-op / PvP Multiplayer** | 2–4 players over WebRTC (peer-to-peer, free) | [V2] |

### 2.2 Non-combat features
| Feature | Description | Tag |
|---------|-------------|-----|
| **Hangar** | Orbit, zoom and inspect each aircraft in 3D. Toggle gear, open canopy, show weapons. Switch liveries. | [MVP] |
| **Encyclopedia** | A page per aircraft: history, specs, variants, operators, combat record, trivia, sources | [MVP] |
| **Aircraft Comparison** | Two or three jets side by side, with spec bars and silhouettes to scale | [V1] |
| **Timeline** | A scrolling timeline of aviation from 1935 to today, with aircraft on it | [V1] |
| **World Map / Globe** | A 3D globe of mission locations, with conflict zones coloured by era | [MVP] |
| **Pilot Profile** | Rank, medals, flight hours, kills, aircraft mastery | [MVP] |
| **Photo Mode** | Free camera, depth of field, filters, PNG export | [V1] |
| **Replay System** | Record inputs and play back from any camera | [V1] |
| **Quiz / Knowledge Check** | Unlock aircraft by answering trivia about them | [V1] |
| **Bilingual UI** | English and Hindi from day one. More Indian languages later. | [MVP] |

---

## 3. Core gameplay loop

```
 ┌──────────┐   ┌──────────┐   ┌──────────┐   ┌──────────┐   ┌──────────┐
 │  CHOOSE  │──▶│  BRIEF & │──▶│   FLY    │──▶│ DEBRIEF  │──▶│ PROGRESS │
 │ mission/ │   │ LOADOUT  │   │ objectives│  │ score,   │   │ unlock   │
 │ aircraft │   │          │   │ to finish │  │ medals   │   │ jets/miss│
 └──────────┘   └──────────┘   └──────────┘   └──────────┘   └────┬─────┘
       ▲                                                          │
       └──────────────────────────────────────────────────────────┘
```

**Session length:** 5–15 minutes per mission.

---

## 4. Flight model

Two models share one simulation core. They differ in assists and coefficients.

| Aspect | **Arcade** (default) | **Realistic** |
|--------|----------------------|---------------|
| Control | Mouse-aim (the aircraft follows the cursor) or simple stick | Direct stick: pitch, roll, yaw |
| Stall | Auto-recovery | Real stall and spin behaviour by angle of attack |
| G-forces | Visual only | Blackout and redout, G-LOC |
| Fuel | Infinite | Burn rate per aircraft; bingo fuel |
| Landing | Auto-flare assist | Full manual |
| Weapons | Lead indicator, generous lock | Real lock cones, ammo counts |

**Simulation core (6-DOF, simplified):**
- Forces: thrust (with afterburner), lift `L = ½ρv²·S·Cl(α)`, drag `D = ½ρv²·S·Cd(α, M)`, and gravity
- Air density ρ falls with altitude (ISA model)
- Per-aircraft coefficients come from the data files: wing area, mass, thrust, `Cl` and `Cd` curves, roll, pitch and yaw rates, G limits, and the Mach drag rise
- Fixed timestep of 120 Hz, decoupled from the render frame rate
- Era feel comes from the data, not separate code. A Spitfire turns tight and slow. An F-104 is fast and turns badly. A Su-30MKI has thrust-vectoring super-agility, which is a flag that enables post-stall manoeuvres.

---

## 5. Combat systems

### 5.1 Weapons
| Category | Examples | Behaviour |
|----------|----------|-----------|
| Guns and cannons | .303 Browning, Hispano 20 mm, M61 Vulcan, GSh-30-1 | Pooled projectiles, tracer every Nth round, convergence |
| Rockets | RP-3, Hydra 70, S-8 | Unguided ballistic |
| Bombs | 500 lb GP, Mk 82, laser-guided bombs | Ballistic or guided; CCIP pipper |
| IR missiles | AIM-9 Sidewinder, R-73, Magic II, ASRAAM | Proportional navigation; can be decoyed by flares |
| Radar missiles | AIM-120, R-77, Meteor, **Astra Mk1** | Beyond-visual-range; chaff; radar lock |
| Anti-ship | Exocet, **BrahMos-A** | Sea-skimming, terminal pop-up |

Weapon availability follows the aircraft's **era and real-world loadouts**: no AIM-120 on a Spitfire, except in What-If mode.

### 5.2 Countermeasures and defence
Flares, chaff, radar warning receiver (RWR) audio and visual cues, a missile-approach warning, and break-turn defence.

### 5.3 Damage model
Zone-based hit points: engine, wings (left and right), tail, cockpit and fuel. Damage reduces performance, for example a damaged wing adds roll asymmetry. Shows smoke, fire and debris. Ejection is possible.

### 5.4 Enemy AI
- **Behaviour tree** for each AI pilot: patrol → detect → engage (BFM: lag, lead and pure pursuit) → defend (break, notch) → disengage (fuel or damage) → RTB
- **Skill levels:** Rookie, Veteran, Ace. These vary reaction time, aim error, G tolerance and tactics.
- **Ground units:** AAA, SAMs, tanks, ships, convoys and static targets, each with a simple state machine

### 5.5 Wingmen [V1]
Simple commands: *Attack my target · Cover me · Engage at will · Form up · RTB*

---

## 6. Scoring, finish line and medals

### 6.1 Mission completion ("finish line")
Every mission defines an explicit **end condition**:
- **Combat missions:** all primary objectives complete, **then** cross the RTB finish gate or land at the friendly base. Landing gives a bonus.
- **Ring courses and time trials:** cross the **finish line gate**.
- **Failure:** the player is killed, a protected asset is lost, time runs out, or the player leaves the mission area for more than 15 seconds.

### 6.2 Score formula
```
MissionScore = ( Σ ObjectivePoints
               + Σ KillPoints(target type × weapon type)
               + TimeBonus      (par time − actual, floor 0) × 10
               + AccuracyBonus  (hits / shots) × 2000
               + LandingBonus   (0 / 500 / 1000 by touchdown quality)
               − DamagePenalty  (hull % lost × 20)
               − CollateralPenalty )
             × DifficultyMultiplier (Arcade 1.0 · Realistic 1.5 · Ace AI +0.25)
```
- **Gun kill** ×1.5 kill points. **Era-handicap** bonus when the player wins with an older aircraft against a newer one.

### 6.3 Medals (per mission)
| Medal | Requirement |
|-------|-------------|
| Bronze | Mission completed |
| Silver | Score ≥ silver threshold, all secondary objectives done |
| Gold | Score ≥ gold threshold, no damage over 25% |
| ★ Ace | Gold on Realistic with Ace AI |

### 6.4 Progression
- **Pilot rank:** Pilot Officer → Flying Officer → Flight Lieutenant → Squadron Leader → Wing Commander → Group Captain → Air Commodore, from total XP. These are IAF rank names, with optional RAF or USAF equivalents.
- **Unlocks:** aircraft unlock through campaign progress and medal counts. Eras unlock roughly in order, but players can **skip ahead** with a quiz pass.
- **Aircraft mastery** (levels 1 to 5 per jet): unlocks liveries and encyclopedia "pilot notes".
- **No pay-to-win and no monetisation.** It is a free public-interest game.

---

## 7. Camera and controls

**Cameras:** chase (default), cockpit (V1, simplified), padlock and target, cinematic flyby, weapon cam, free camera in Photo Mode.

| Action | Keyboard + Mouse | Gamepad (standard mapping) |
|--------|------------------|----------------------------|
| Pitch / Roll | Mouse aim or W/S, A/D | Left stick |
| Yaw | Q / E | LB / RB |
| Throttle | Shift / Ctrl | RT / LT |
| Afterburner | Throttle to max + Tab | Click left stick |
| Fire guns | Left mouse | A |
| Fire missile | Right mouse | B |
| Switch weapon | R | Y |
| Target lock / cycle | T | X |
| Flares / chaff | F | D-pad down |
| Camera | C / mouse wheel | Right stick / click right stick |
| Gear / Flaps | G / L | D-pad |
| Pause | Esc | Start |

Every control is rebindable. Touch gets a virtual stick and buttons (lite mode).

---

## 8. Audio

- Engine audio per engine type, such as Merlin V12, radial, early turbojet and modern turbofan. It changes with RPM and the Doppler effect.
- Gun, missile and explosion one-shots; wind noise that rises with speed
- Cockpit warnings: "Bingo fuel", "Pull up", missile warning tones, in English and Hindi voice
- Adaptive music: calm in the menus, tension when detected, a combat layer during a dogfight

---

## 9. Content principles

- **Historically respectful.** Missions recreate air battles for education and remembrance. Briefings name real units and pilots only with verified public sources and respectful framing.
- **No graphic gore.** Aircraft are destroyed; pilots eject.
- **Recent and sensitive operations** (roughly post-2000) appear only as **fictionalised or abstracted scenarios** unless the commissioning authority approves them in writing. See [07](07-ROADMAP-AND-COMPLIANCE.md).
- **Open data only.** Specs come from public sources and are cited. No restricted or classified performance data.
