# 07 — Roadmap, Compliance and Risks

## 1. Phased roadmap (assumes 1–2 developers; adjust to team size)

| Phase | Duration | Goal | Exit criteria |
|-------|----------|------|---------------|
| **0. Foundations** | 1–2 wks | Repo, tooling, design tokens, CI, Vercel previews | `pnpm dev` shows the token-styled shell; preview deploys work on PRs |
| **1. Flight prototype** | 3 wks | One aircraft flying over procedural terrain, chase cam, arcade + realistic flight model, keyboard/mouse/gamepad | Flying is *fun* for 5 minutes on a mid-range laptop at 60 fps |
| **2. Combat core** | 4 wks | Guns, IR and radar missiles, flares, damage zones, AI dogfighter (behaviour tree), HUD v1 | Win a 1v1 against Veteran AI; Instant Action mode playable |
| **3. Mission engine** | 3 wks | Mission DSL, triggers, objectives, finish evaluator, scoring, debrief, profile saves | T1–T4 and Ring Course playable end to end |
| **4. Content pipeline** | 2 wks | Asset optimisation scripts, Zod content validation, terrain baking (DEM → tiles) for 4 regions | `pnpm content:check` and `pnpm assets:build` run green in CI |
| **5. Content production** | 6–8 wks | 12–22 aircraft, Campaigns A, B, D, E, J + 2 modern scenarios, encyclopedia articles (EN and HI) | Content review sign-off (historian + language reviewer) |
| **6. Front-end and polish** | 4 wks | Main menu, hangar, globe, encyclopedia, settings, a11y, audio, post-FX, graphics presets | WCAG AA audit passes for menus; Lighthouse performance ≥ 85 on the menu |
| **7. Hardening and launch** | 3 wks | Cross-browser QA, performance tuning, security audit, legal and licence review, soft launch | Launch checklist (§4) complete |
| **Post-launch** | ongoing | V1: wingmen, carrier ops, photo mode, replays, comparison, timeline, more jets fortnightly. V2: leaderboards, weekly challenge, multiplayer | — |

**Total to MVP: about 6–8 months** for a small team. The biggest variable is 3D aircraft asset quality and quantity (see doc 08).

### Milestone demos
- **M1 (end of Phase 1):** "First Flight": fly a Tejas over Ladakh terrain.
- **M2 (end of Phase 3):** "Vertical slice": Mission E2 Longewala fully playable with final-quality Hunter, terrain, audio and debrief. **Use this to secure stakeholder sign-off before scaling content.**
- **M3:** Content complete
- **M4:** Public launch

---

## 2. Compliance notes

> **Update:** VAYU is a personal portfolio project, not an official government website. The requirements below (NIC hosting, GIGW, CERT-In audit, MoD clearance) **do not apply**, and Vercel Hobby is fine. They are kept for reference only. The rules that still apply are asset licensing, citing sources, the official map of India, and accessibility as good practice.

### 2a. If this ever became an official government site

Because this is commissioned for the Government of India, these are **likely** requirements. Confirm each with your project officer or the NIC contact. They can change hosting and architecture decisions.

| Area | Likely requirement | Impact on the plan |
|------|--------------------|--------------------|
| **Hosting** | Government websites are typically expected on **NIC infrastructure or MeitY-empanelled cloud providers**, often with a `.gov.in` / `.nic.in` domain | ⚠ **Vercel may not be acceptable for the production government site.** The app is a static build (`dist/`), so it can move to NIC or an empanelled host with no code changes. Use Vercel for development and previews unless the department approves it for production. |
| **Vercel plan terms** | Vercel's free **Hobby plan is for personal, non-commercial use** | Official government work likely needs **Vercel Pro (paid)** or a different host. Check Vercel's current terms of service. |
| **Website guidelines** | **GIGW 3.0** (Guidelines for Indian Government Websites): accessibility, bilingual content, privacy policy, terms, contact, sitemap, last-updated dates | Add `/about`, `/privacy`, `/terms`, `/accessibility-statement`, `/sitemap` pages. English and Hindi in the MVP. |
| **Accessibility** | WCAG 2.1 AA (also referenced by GIGW) | Covered in doc 05 §5. Plan an external audit. |
| **Security audit** | Government sites usually need a **security audit by a CERT-In empanelled auditor** before going live | Budget 2–4 weeks in Phase 7. Keep the CSP strict and dependencies minimal. |
| **Data protection** | **Digital Personal Data Protection Act, 2023** | MVP collects no personal data (local saves only). Any leaderboard needs a consent and notice review. |
| **Content clearance** | Depictions of Indian armed forces operations, insignia and real personnel may need clearance from the **Ministry of Defence / Air HQ public relations (PR) directorate** | Get historical missions and liveries signed off at the M2 vertical slice. Treat recent operations as fictionalised unless approved. |
| **Open-source and licensing** | Track attribution for all CC-BY assets; check the department's policy on open-source licences | Doc 08's asset register + automated `/about/credits` page |

---

## 3. Risk register

| # | Risk | Likelihood | Impact | Mitigation |
|---|------|-----------|--------|-----------|
| R1 | Not enough high-quality **free** 3D models of exact aircraft variants | High | High | Ship 12 jets first; commission or self-model (Blender) the Indian aircraft; accept lower-poly "stylised realism" with great materials and lighting |
| R2 | Performance on low-end laptops and school PCs | High | High | Graphics presets, adaptive DPR, LODs, impostors, a strict budget enforced by a CI perf test |
| R3 | Flight model feels "floaty" or unrealistic | Medium | High | Prototype early (Phase 1); playtest with aviation enthusiasts; leva live tuning |
| R4 | Historical inaccuracy or sensitivity complaints | Medium | High | Source register, historian review, fictionalised modern ops, a respectful tone guide |
| R5 | Trademark or licence issues (manufacturer names, logos, assets) | Medium | Medium | No manufacturer logos; asset licence register; legal review (doc 08) |
| R6 | Hosting not approved (Vercel) | Medium | Medium | Static build, portable to any host |
| R7 | Bandwidth and asset size | Medium | Medium | Aggressive compression, lazy loading, R2 CDN fallback |
| R8 | Scope creep (multiplayer, VR, 100 jets) | High | Medium | Strict MVP / V1 / V2 tags in doc 01; data-driven content so post-launch additions are cheap |
| R9 | Safari / WebGL quirks (iOS memory limits) | Medium | Medium | Test on real devices; lower texture limits on iOS; Lite mode |

---

## 4. Launch checklist
- [ ] 60 fps on the Medium preset on the reference laptop; 30+ fps on Low on integrated graphics
- [ ] Every aircraft and mission passes Zod validation and has sources
- [ ] Asset licence register complete; credits page generated
- [ ] EN and HI strings complete; no hard-coded strings (lint rule)
- [ ] Accessibility audit passed (menus and encyclopedia)
- [ ] Security audit passed; CSP and headers verified
- [ ] Privacy policy, terms and accessibility statement pages live
- [ ] Content clearance from the commissioning authority (written)
- [ ] Error tracking and uptime monitoring configured (if approved)
- [ ] Production host and domain approved
