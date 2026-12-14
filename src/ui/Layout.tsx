import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { AIRCRAFT, AIRCRAFT_BY_ID, SHORT_NAME } from '../content/aircraft';
import { COURSES } from '../content/courses';
import { useSettings } from '../stores/settings';
import { cx } from './primitives';

const NAV = [
  { to: '/hangar', label: 'Hangar' },
  { to: '/missions', label: 'Missions' },
  { to: '/encyclopedia', label: 'Encyclopedia' },
];

function UtcClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const d = now.toUTCString().slice(0, 25).toUpperCase();
  return <span className="font-mono text-[11px] tracking-wider text-fg-2 tabular-nums">{d} UTC</span>;
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M16 2 L19 13 L30 20 L30 23 L19 20 L18 26 L22 29 L22 31 L16 29.5 L10 31 L10 29 L14 26 L13 20 L2 23 L2 20 L13 13 Z" fill="currentColor" />
    </svg>
  );
}

function TopBar() {
  const aircraftId = useSettings((s) => s.aircraftId);
  const a = AIRCRAFT_BY_ID[aircraftId];
  return (
    <header className="relative z-20 flex h-12 shrink-0 items-center gap-6 border-b border-line bg-void/90 px-5">
      <Link to="/" className="flex items-center gap-2 text-fg">
        <LogoMark className="size-5 text-active" />
        <span className="font-display text-xl font-extrabold tracking-[0.18em]">VAYU</span>
      </Link>
      <nav className="flex items-center gap-1" aria-label="Primary">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            className={({ isActive }) =>
              cx(
                'border-b-2 px-3 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors',
                isActive ? 'border-active text-active' : 'border-transparent text-fg-2 hover:text-fg',
              )
            }
          >
            {n.label}
          </NavLink>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-4">
        <span className="hidden items-center gap-1.5 font-mono text-[11px] text-fg-2 md:flex">
          <span className="size-1.5 rounded-full bg-active" style={{ animation: 'pulse-dot 2s infinite' }} />
          SIM READY
        </span>
        <span className="hidden lg:inline">
          <UtcClock />
        </span>
        {a && (
          <Link
            to="/hangar"
            className="border border-line-strong px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-fg hover:border-active hover:text-active"
            title="Selected aircraft"
          >
            ✈ {SHORT_NAME[a.id] ?? a.name}
          </Link>
        )}
      </div>
    </header>
  );
}

function StatusLine() {
  const [i, setI] = useState(0);
  const facts = AIRCRAFT.flatMap((a) => a.trivia.map((t) => `${a.name}: ${t}`));
  useEffect(() => {
    const id = setInterval(() => setI((v) => (v + 1) % facts.length), 9000);
    return () => clearInterval(id);
  }, [facts.length]);
  return (
    <footer className="relative z-20 flex h-7 shrink-0 items-center gap-4 border-t border-line bg-void/90 px-5 font-mono text-[10px] text-fg-3">
      <span>v0.2.0</span>
      <span className="hidden sm:inline">
        {AIRCRAFT.length} aircraft · 6 eras · {COURSES.length} courses · procedural models
      </span>
      <span className="ml-auto min-w-0 truncate text-fg-2">
        <span className="text-saffron">DID YOU KNOW ▸ </span>
        {facts[i]}
      </span>
    </footer>
  );
}

export function Layout() {
  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <main className="relative min-h-0 flex-1">
        <Outlet />
      </main>
      <StatusLine />
    </div>
  );
}
