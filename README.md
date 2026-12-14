# Project VAYU — 3D Combat Flight & Aircraft Heritage Experience

> Working title. *Vayu* (वायु) — "wind / air". Rename freely.

A browser-based 3D combat flight game and a fighter aircraft encyclopedia. Players pick from a catalogue of real fighter aircraft from many countries, from WWII piston fighters to 5th-generation stealth jets. They fly historical and training missions in real-time 3D, get scored, earn medals, and learn about every aircraft along the way.

- **Engine:** React + Three.js via React Three Fiber
- **Hosting:** Vercel (static build)
- **Project type:** personal portfolio project
- **3D models:** procedural, generated in code from each aircraft's parameters (see doc 08)
- **Cost:** every tool, library and asset source in this plan is free or open source.

## Planning documents

| # | Document | What it answers |
|---|----------|-----------------|
| 01 | [Game Design Document](docs/01-GAME-DESIGN.md) | Scope, game modes, flight model, combat, scoring, progression |
| 02 | [Aircraft Catalogue](docs/02-AIRCRAFT-CATALOGUE.md) | Every flyable jet by era and country, the data schema, and what ships when |
| 03 | [Mission Catalogue](docs/03-MISSION-CATALOGUE.md) | Historic campaigns, training missions, challenges, and the mission scripting format |
| 04 | [Technical Architecture](docs/04-ARCHITECTURE.md) | Tech stack, system design, folder structure, performance budgets, deployment |
| 05 | [Design System](docs/05-DESIGN-SYSTEM.md) | Tokens, typography, colour, components, the in-flight HUD, accessibility |
| 06 | [Frontend Design](docs/06-FRONTEND-DESIGN.md) | Sitemap, user flows, and wireframes for every screen |
| 07 | [Roadmap & Compliance](docs/07-ROADMAP-AND-COMPLIANCE.md) | Phases, milestones, government website requirements, risks |
| 08 | [Asset Pipeline & Licensing](docs/08-ASSET-PIPELINE-AND-LICENSING.md) | Where free 3D models, audio and terrain come from; how to optimise them; legal rules |

## Core pillars

1. **Authentic.** The real aircraft names, variants, liveries of the operating air arms, and historically grounded missions. Every fact cites a public source.
2. **Beautiful.** A cinematic 3D render: real terrain, volumetric-looking clouds, HDR skies, and bloom on afterburners.
3. **Accessible.** It runs in a browser on a mid-range laptop. An arcade flight model sits alongside a realistic one, and it works with keyboard, gamepad or touch.
4. **Educational.** Every aircraft and mission teaches something, through the encyclopedia, briefings and debrief trivia.
5. **India-forward, world-wide.** The Indian Air Force, Indian Navy and HAL heritage is featured prominently, inside a global catalogue.
