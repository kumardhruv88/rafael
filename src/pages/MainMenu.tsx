import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AIRCRAFT, AIRCRAFT_BY_ID, ERA_LABEL, ERA_ORDER } from '../content/aircraft';
import { COURSES } from '../content/courses';
import type { Era } from '../content/types';
import { CinematicFlyby } from '../game/scenes/CinematicFlyby';
import { useSettings } from '../stores/settings';
import { Flags } from '../ui/Flag';
import { ButtonLink, Chip, ERA_CLASS, EraChip, cx } from '../ui/primitives';

// ─────────────────────────── data ───────────────────────────
const ERA_INFO: Record<Era, { years: string; blurb: string }> = {
  ww2: { years: '1936 – 1945', blurb: 'Piston engines, propellers and guns. Turn fights decided by energy and nerve.' },
  early: { years: '1945 – 1960', blurb: 'The jet age arrives. Swept wings, transonic dives and the first jet-vs-jet battles.' },
  coldwar: { years: '1955 – 1975', blurb: 'Mach 2 interceptors and the first missiles. Speed above everything.' },
  gen4: { years: '1970 – 1995', blurb: 'Fly-by-wire, 9 g dogfighters and look-down radar.' },
  gen45: { years: '1995 – today', blurb: 'Canards, thrust vectoring, AESA radar and long-range missiles.' },
  gen5: { years: '2005 – today', blurb: 'Stealth, supercruise and sensor fusion.' },
};

const MODES = [
  { title: 'Quick Flight', desc: 'Take any aircraft up over procedural mountains, valleys and sea. No objectives, just flying.', to: '/play', status: 'Playable', tone: 'active' as const },
  { title: 'Time Trials', desc: 'Thread gates through valleys against the clock, cross the finish line, and earn bronze, silver or gold.', to: '/missions', status: 'Next update', tone: 'caution' as const },
  { title: 'Historic Campaigns', desc: 'Relive Burma 1944, the 1965 and 1971 air wars, and Kargil 1999, with briefings and real context.', to: '/missions', status: 'Planned', tone: 'neutral' as const },
  { title: 'Dogfight Arena', desc: 'Guns and missiles against AI pilots, from rookie to ace, in any era matchup you can imagine.', to: '/missions', status: 'Planned', tone: 'neutral' as const },
];

const KEYS: [string, string, string][] = [
  ['Pitch up / down', 'S / W  (↓ / ↑)', 'Left stick ↕'],
  ['Roll left / right', 'A / D  (← / →)', 'Left stick ↔'],
  ['Rudder (yaw)', 'Q / E', 'LB / RB'],
  ['Throttle up / down', 'R / F', 'RT / LT'],
  ['Afterburner', 'Hold Space', 'RT fully in at max throttle'],
  ['Change camera', 'C', 'Y'],
  ['Pause', 'Esc', 'Start'],
];

// ─────────────────────────── helpers ───────────────────────────
function useInView<T extends Element>(rootMargin = '0px') {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [rootMargin]);
  return [ref, inView] as const;
}

function Section({ id, eyebrow, title, children, className }: { id: string; eyebrow: string; title: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={cx('mx-auto w-full max-w-6xl px-6 py-20', className)} aria-labelledby={`${id}-title`}>
      <p className="label text-active">{eyebrow}</p>
      <h2 id={`${id}-title`} className="mt-1 font-display text-4xl font-extrabold tracking-wide uppercase md:text-5xl">
        {title}
      </h2>
      <div className="tricolor-rule mt-3 mb-10 w-16" />
      {children}
    </section>
  );
}

// ─────────────────────────── hero ───────────────────────────
function Hero() {
  const aircraftId = useSettings((s) => s.aircraftId);
  const a = AIRCRAFT_BY_ID[aircraftId] ?? AIRCRAFT_BY_ID['su30mki'];
  const [ref, inView] = useInView<HTMLDivElement>('-80px');
  const [ready, setReady] = useState(false);
  const indian = AIRCRAFT.filter((x) => x.indianService).length;

  useEffect(() => {
    // Terrain generation blocks the first frames; reveal once the scene has settled
    const id = setTimeout(() => setReady(true), 900);
    return () => clearTimeout(id);
  }, []);

  return (
    <div ref={ref} className="relative h-[calc(100vh-76px)] min-h-[560px] overflow-hidden">
      {inView && <CinematicFlyby aircraft={a} className="absolute inset-0" />}

      {/* Loading veil */}
      <div className={cx('absolute inset-0 grid place-items-center bg-void transition-opacity duration-1000', ready ? 'pointer-events-none opacity-0' : 'opacity-100')}>
        <div className="w-64 space-y-2 text-center">
          <p className="label">Generating terrain · spooling engines</p>
          <div className="h-0.5 overflow-hidden bg-line">
            <div className="h-full w-1/3 bg-active" style={{ animation: 'loader-slide 1.1s ease-in-out infinite' }} />
          </div>
        </div>
      </div>

      {/* Readability gradient: content on the left, aircraft on the right */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-void/95 via-void/55 to-transparent md:via-void/30" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-void to-transparent" />

      <div className="relative flex h-full max-w-6xl flex-col justify-center px-6 md:px-12">
        <p className="label text-active">Combat Flight Heritage · Live 3D</p>
        <h1 className="mt-2 font-display text-7xl leading-[0.85] font-extrabold tracking-[0.06em] md:text-8xl">VAYU</h1>
        <p className="mt-1 font-display text-2xl font-semibold tracking-[0.2em] text-fg-2 uppercase">वायु · Master of the air</p>
        <div className="tricolor-rule mt-4 w-28" />
        <p className="mt-5 max-w-md text-base leading-relaxed text-fg-2">
          Fly {AIRCRAFT.length} legendary fighters across 85 years of air power, from the Spitfire to the Su-30MKI.
          Every aircraft is modelled from its real geometry and flies on real physics.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <ButtonLink to="/play" variant="primary" kbd="▶">
            Start flying
          </ButtonLink>
          <ButtonLink to="/hangar">Explore the hangar</ButtonLink>
        </div>
        <dl className="mt-10 flex gap-8 font-mono">
          {[
            [AIRCRAFT.length, 'Aircraft'],
            [6, 'Eras'],
            [indian, 'Indian service'],
            [COURSES.length, 'Courses'],
          ].map(([v, k]) => (
            <div key={k}>
              <dd className="text-2xl font-bold text-fg">{v}</dd>
              <dt className="text-[10px] tracking-wider text-fg-3 uppercase">{k}</dt>
            </div>
          ))}
        </dl>
      </div>

      {/* Now-flying strip, bottom-left so it never covers the aircraft */}
      <div className="absolute bottom-6 left-6 flex items-center gap-3 md:left-12">
        <span className="size-1.5 rounded-full bg-active" style={{ animation: 'pulse-dot 2s infinite' }} />
        <span className="font-mono text-[11px] tracking-wider text-fg-2 uppercase">Now flying</span>
        <span className="font-mono text-xs font-semibold text-fg">{a.name}</span>
        <Flags codes={a.countries} />
        <Link to="/hangar" className="font-mono text-[11px] tracking-wider text-active uppercase hover:underline">
          Change ▸
        </Link>
      </div>

      <a href="#eras" className="absolute right-6 bottom-6 font-mono text-[10px] tracking-[0.2em] text-fg-3 uppercase hover:text-fg md:right-12">
        Scroll ↓
      </a>
    </div>
  );
}

// ─────────────────────────── sections ───────────────────────────
function Eras() {
  const setAircraft = useSettings((s) => s.setAircraft);
  const navigate = useNavigate();
  return (
    <Section id="eras" eyebrow="85 years of air power" title="Six eras of fighters">
      <div className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">
        {ERA_ORDER.map((era) => {
          const list = AIRCRAFT.filter((x) => x.era === era);
          return (
            <button
              key={era}
              onClick={() => {
                setAircraft(list[0].id);
                navigate('/hangar');
              }}
              className="group flex flex-col gap-3 bg-void p-6 text-left transition-colors hover:bg-panel"
            >
              <div className="flex items-center justify-between">
                <EraChip era={era} label={ERA_LABEL[era]} />
                <span className="font-mono text-[11px] text-fg-3">{ERA_INFO[era].years}</span>
              </div>
              <p className="text-sm leading-relaxed text-fg-2">{ERA_INFO[era].blurb}</p>
              <ul className="mt-auto space-y-1">
                {list.map((x) => (
                  <li key={x.id} className="flex items-center gap-2 font-mono text-xs text-fg">
                    <span className={cx('h-px w-3 border-t', ERA_CLASS[era])} />
                    {x.name}
                    {x.indianService && <span className="size-1.5 rounded-full bg-saffron" title="Indian service" />}
                  </li>
                ))}
              </ul>
              <span className="font-mono text-[11px] tracking-wider text-fg-3 uppercase group-hover:text-active">Inspect in hangar ▸</span>
            </button>
          );
        })}
      </div>
    </Section>
  );
}

function Modes() {
  return (
    <Section id="modes" eyebrow="What you can do" title="Game modes">
      <div className="grid gap-4 md:grid-cols-2">
        {MODES.map((m, i) => (
          <Link key={m.title} to={m.to} className="glass group flex gap-5 p-6 transition-colors hover:border-active/60">
            <span className="font-display text-5xl leading-none font-extrabold text-line-strong group-hover:text-active">0{i + 1}</span>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <h3 className="font-mono text-sm font-bold tracking-[0.1em] uppercase">{m.title}</h3>
                <Chip tone={m.tone}>{m.status}</Chip>
              </div>
              <p className="text-sm leading-relaxed text-fg-2">{m.desc}</p>
            </div>
          </Link>
        ))}
      </div>
    </Section>
  );
}

function HowToPlay() {
  return (
    <Section id="how-to-play" eyebrow="Pre-flight briefing" title="How to play">
      <div className="grid gap-8 lg:grid-cols-[1.3fr_1fr]">
        <div className="glass overflow-x-auto">
          <table className="w-full font-mono text-xs">
            <caption className="sr-only">Flight controls</caption>
            <thead>
              <tr className="border-b border-line text-left text-[10px] tracking-wider text-fg-3 uppercase">
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Keyboard</th>
                <th className="px-4 py-3 font-semibold">Gamepad</th>
              </tr>
            </thead>
            <tbody>
              {KEYS.map(([action, kb, pad]) => (
                <tr key={action} className="border-b border-line/60 last:border-0">
                  <td className="px-4 py-2.5 text-fg-2">{action}</td>
                  <td className="px-4 py-2.5 text-active">{kb}</td>
                  <td className="px-4 py-2.5 text-fg">{pad}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ol className="space-y-5">
          {[
            ['Pick your aircraft', 'Open the Hangar, compare speed, agility and thrust, and select a jet. Your choice is remembered.'],
            ['Manage your energy', 'Speed is life. Hard pulls bleed speed, and slow aircraft respond sluggishly. Use throttle and afterburner to stay fast.'],
            ['Arcade or realistic', 'Arcade protects you from stalls. Realistic lets you stall, spin and over-stress the airframe, and scores ×1.5.'],
            ['Cross the finish line', 'In time trials, fly through every gate in order. Accuracy and a fast time earn silver or gold.'],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-4">
              <span className="grid size-7 shrink-0 place-items-center border border-active/50 font-mono text-xs text-active">{i + 1}</span>
              <div>
                <h3 className="font-mono text-sm font-semibold tracking-wider uppercase">{t}</h3>
                <p className="mt-1 text-sm leading-relaxed text-fg-2">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-8 grid gap-px bg-line sm:grid-cols-4">
        {[
          ['Gate cleared', '+500'],
          ['Finish line', '+1,500'],
          ['Time under par', '+25 / s'],
          ['Missed gate', '−400'],
        ].map(([k, v]) => (
          <div key={k} className="bg-void p-4">
            <p className="label">{k}</p>
            <p className="mt-1 font-mono text-xl font-bold text-fg">{v}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

function About() {
  return (
    <Section id="about" eyebrow="The project" title="About VAYU">
      <div className="grid gap-10 md:grid-cols-2">
        <div className="space-y-4 text-sm leading-relaxed text-fg-2">
          <p>
            VAYU is a browser-based combat flight game and aircraft encyclopedia, built as a portfolio project by an aviation and defence enthusiast. It
            celebrates the aircraft and aviators of many nations, with a special focus on the history of the Indian Air Force, Indian Navy and HAL.
          </p>
          <p>
            Every aircraft is <span className="text-fg">generated procedurally in code</span> from its real dimensions: fuselage profile, wing planform and
            sweep, airfoil thickness, tails, canards, intakes and engines. The flight model computes real lift, drag, thrust and gravity, so a Spitfire
            turns tight and slow while an F-16 holds 9 g at Mach 0.9.
          </p>
          <p>
            Specifications are approximate public figures with cited sources, and every description is written in original words. VAYU is not affiliated
            with any manufacturer, air force or government.
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-px self-start bg-line">
          {[
            ['Engine', 'React Three Fiber + three.js'],
            ['Physics', 'Custom flight model, 120 Hz'],
            ['World', 'Procedural terrain and sky'],
            ['Models', 'Procedural, airfoil sections'],
            ['Stack', 'Vite · TypeScript · Tailwind'],
            ['Cost', '100% free and open source'],
          ].map(([k, v]) => (
            <div key={k} className="bg-void p-4">
              <dt className="label">{k}</dt>
              <dd className="mt-1 font-mono text-xs text-fg">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Section>
  );
}

function CallToAction() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-6 py-16 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="font-display text-4xl font-extrabold tracking-wide uppercase">Cleared for take-off.</p>
          <p className="mt-1 text-sm text-fg-2">Pick a jet and get airborne in seconds. No install, no sign-up.</p>
        </div>
        <div className="flex gap-3">
          <ButtonLink to="/play" variant="primary" kbd="▶">
            Start flying
          </ButtonLink>
          <ButtonLink to="/hangar">Hangar</ButtonLink>
        </div>
      </div>
    </section>
  );
}

export function MainMenu() {
  return (
    <div className="scroll-thin h-full overflow-y-auto scroll-smooth">
      <Hero />
      <Eras />
      <Modes />
      <HowToPlay />
      <About />
      <CallToAction />
    </div>
  );
}
