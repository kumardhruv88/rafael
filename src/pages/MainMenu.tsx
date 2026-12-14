import { Link } from 'react-router-dom';
import { AIRCRAFT_BY_ID, ERA_LABEL } from '../content/aircraft';
import { COUNTRIES } from '../content/countries';
import { AircraftShowcase } from '../game/models/AircraftShowcase';
import { useSettings } from '../stores/settings';
import { Chip, EraChip } from '../ui/primitives';

const MENU = [
  { to: '/play', label: 'Quick Flight', hint: 'Free flight over procedural terrain', step: 3 },
  { to: '/missions', label: 'Time Trials', hint: 'Gate courses to the finish line', step: 4 },
  { to: '/hangar', label: 'Hangar', hint: 'Choose and inspect your aircraft' },
  { to: '/encyclopedia', label: 'Encyclopedia', hint: 'History, specs and sources', step: 5 },
];

export function MainMenu() {
  const aircraftId = useSettings((s) => s.aircraftId);
  const a = AIRCRAFT_BY_ID[aircraftId] ?? AIRCRAFT_BY_ID['su30mki'];

  return (
    <div className="relative h-full">
      <AircraftShowcase aircraft={a} mode="menu" className="absolute inset-0" />

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-void/90 via-void/30 to-transparent" />

      <div className="absolute top-1/2 left-8 w-[min(380px,calc(100%-4rem))] -translate-y-1/2 space-y-6">
        <div>
          <p className="label text-active">Combat Flight Heritage</p>
          <h1 className="font-display text-6xl leading-none font-extrabold tracking-[0.08em] text-fg">VAYU</h1>
          <div className="tricolor-rule mt-3 w-24" />
          <p className="mt-3 max-w-xs text-sm text-fg-2">
            Fly the legends, from the Spitfire to the Su-30MKI, and learn the story behind every one.
          </p>
        </div>

        <nav className="glass divide-y divide-line" aria-label="Main menu">
          {MENU.map((m, i) => (
            <Link key={m.to} to={m.to} className="group flex items-center gap-4 px-4 py-3 transition-colors hover:bg-raised">
              <span className="font-mono text-[10px] text-fg-3">0{i + 1}</span>
              <span className="flex-1">
                <span className="block font-mono text-sm font-semibold tracking-[0.1em] text-fg uppercase group-hover:text-active">
                  {m.label}
                </span>
                <span className="block text-xs text-fg-3">{m.hint}</span>
              </span>
              {m.step ? <Chip>Step {m.step}</Chip> : <span className="text-active opacity-0 group-hover:opacity-100">▸</span>}
            </Link>
          ))}
        </nav>
      </div>

      <div className="glass absolute right-8 bottom-8 w-72 p-4">
        <p className="label">Selected aircraft</p>
        <p className="mt-1 font-display text-2xl leading-tight font-bold tracking-wide uppercase">{a.name}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <EraChip era={a.era} label={ERA_LABEL[a.era]} />
          {a.indianService && <Chip tone="saffron">Indian service</Chip>}
          <span className="text-sm" title={a.countries.map((c) => COUNTRIES[c].name).join(' / ')}>
            {a.countries.map((c) => COUNTRIES[c].flag).join(' ')}
          </span>
        </div>
        <Link to="/hangar" className="mt-3 inline-block font-mono text-[11px] tracking-wider text-active uppercase hover:underline">
          Change aircraft ▸
        </Link>
      </div>
    </div>
  );
}
