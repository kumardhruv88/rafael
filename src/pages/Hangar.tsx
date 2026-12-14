import { useMemo, useState } from 'react';
import { AIRCRAFT, AIRCRAFT_BY_ID, ERA_LABEL, ERA_ORDER } from '../content/aircraft';
import { COUNTRIES } from '../content/countries';
import type { Aircraft, Era } from '../content/types';
import { AircraftShowcase } from '../game/models/AircraftShowcase';
import { ratingsFor } from '../game/sim/performance';
import { useSettings } from '../stores/settings';
import { Button, ButtonLink, Chip, EraChip, Panel, Segmented, StatBar, cx } from '../ui/primitives';

type EraFilter = Era | 'all';

function AircraftRow({ a, selected, onSelect }: { a: Aircraft; selected: boolean; onSelect: () => void }) {
  return (
    <button
      onClick={onSelect}
      aria-pressed={selected}
      className={cx(
        'flex w-full items-center gap-3 border-l-2 px-3 py-2.5 text-left transition-colors',
        selected ? 'border-active bg-active/8' : 'border-transparent hover:bg-raised',
      )}
    >
      <span className="w-6 text-center text-base" aria-hidden>
        {COUNTRIES[a.countries[a.countries.length - 1]].flag}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx('block truncate font-mono text-xs font-semibold', selected ? 'text-active' : 'text-fg')}>
          {a.name}
        </span>
        <span className="block truncate text-[11px] text-fg-3">
          {a.firstFlight} · {a.roles.slice(0, 2).join(' / ')}
        </span>
      </span>
      {a.indianService && <span className="size-1.5 shrink-0 rounded-full bg-saffron" title="Indian service" />}
    </button>
  );
}

function SpecRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-line/70 py-1.5 font-mono text-[11px]">
      <dt className="text-fg-3 uppercase">{k}</dt>
      <dd className="text-right text-fg">{v}</dd>
    </div>
  );
}

export function Hangar() {
  const aircraftId = useSettings((s) => s.aircraftId);
  const setAircraft = useSettings((s) => s.setAircraft);
  const [era, setEra] = useState<EraFilter>('all');
  const [query, setQuery] = useState('');
  const [indiaOnly, setIndiaOnly] = useState(false);
  const [afterburner, setAfterburner] = useState(false);

  const a = AIRCRAFT_BY_ID[aircraftId] ?? AIRCRAFT[0];
  const r = ratingsFor(a);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AIRCRAFT.filter(
      (x) =>
        (era === 'all' || x.era === era) &&
        (!indiaOnly || x.indianService) &&
        (!q || `${x.name} ${x.nickname ?? ''} ${x.manufacturer}`.toLowerCase().includes(q)),
    );
  }, [era, query, indiaOnly]);

  const s = a.specs;

  return (
    <div className="grid h-full grid-cols-1 gap-px bg-line lg:grid-cols-[300px_1fr_360px]">
      {/* Roster */}
      <Panel title="Roster" status="live" className="!border-0 bg-void" bodyClassName="flex flex-col">
        <div className="space-y-2 border-b border-line p-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search aircraft…"
            aria-label="Search aircraft"
            className="w-full border border-line bg-panel px-3 py-2 font-mono text-xs text-fg placeholder:text-fg-3 focus:border-active focus:outline-none"
          />
          <Segmented<EraFilter>
            ariaLabel="Filter by era"
            value={era}
            onChange={setEra}
            options={[{ value: 'all', label: 'All' }, ...ERA_ORDER.map((e) => ({ value: e, label: ERA_LABEL[e] }))]}
          />
          <label className="flex cursor-pointer items-center gap-2 font-mono text-[11px] text-fg-2 uppercase">
            <input type="checkbox" checked={indiaOnly} onChange={(e) => setIndiaOnly(e.target.checked)} className="accent-saffron" />
            Indian service only
          </label>
        </div>
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
          {ERA_ORDER.map((e) => {
            const group = list.filter((x) => x.era === e);
            if (!group.length) return null;
            return (
              <div key={e}>
                <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-void/95 px-3 py-1.5">
                  <EraChip era={e} label={ERA_LABEL[e]} />
                  <span className="font-mono text-[10px] text-fg-3">{group.length}</span>
                </div>
                {group.map((x) => (
                  <AircraftRow key={x.id} a={x} selected={x.id === a.id} onSelect={() => setAircraft(x.id)} />
                ))}
              </div>
            );
          })}
          {!list.length && <p className="p-4 text-sm text-fg-3">No aircraft match these filters.</p>}
        </div>
      </Panel>

      {/* 3D viewer */}
      <div className="relative min-h-[360px] bg-void">
        <AircraftShowcase aircraft={a} mode="hangar" afterburner={afterburner} className="absolute inset-0" />
        <div className="pointer-events-none absolute top-4 left-5">
          <p className="label">{a.manufacturer}</p>
          <h1 className="font-display text-4xl leading-none font-extrabold tracking-wide uppercase xl:text-5xl">{a.name}</h1>
          {a.nickname && <p className="mt-1 font-mono text-xs text-saffron">“{a.nickname}”</p>}
        </div>
        <div className="absolute bottom-4 left-5 flex flex-wrap items-center gap-2">
          {a.model.propulsion === 'jet' && a.flight.thrustAbN ? (
            <Button variant={afterburner ? 'primary' : 'secondary'} onClick={() => setAfterburner((v) => !v)} aria-pressed={afterburner}>
              {afterburner ? 'Afterburner on' : 'Light afterburner'}
            </Button>
          ) : (
            <Button variant={afterburner ? 'primary' : 'secondary'} onClick={() => setAfterburner((v) => !v)} aria-pressed={afterburner}>
              {afterburner ? 'Engine at full power' : 'Run up engine'}
            </Button>
          )}
          <span className="font-mono text-[10px] text-fg-3 uppercase">Drag to orbit · Scroll to zoom</span>
        </div>
      </div>

      {/* Details */}
      <Panel title="Aircraft data" className="!border-0 bg-void" bodyClassName="scroll-thin overflow-y-auto p-4 space-y-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <EraChip era={a.era} label={ERA_LABEL[a.era]} />
          <Chip tone={a.status === 'in-service' ? 'active' : 'neutral'}>{a.status === 'in-service' ? 'In service' : 'Retired'}</Chip>
          {a.indianService && (
            <Chip tone="saffron">
              {a.indianService.branch}
              {a.indianService.serviceName ? ` · ${a.indianService.serviceName}` : ''}
            </Chip>
          )}
          <span className="text-sm">{a.countries.map((c) => COUNTRIES[c].flag).join(' ')}</span>
        </div>

        <p className="text-sm leading-relaxed text-fg-2">{a.summary}</p>

        <div className="space-y-3">
          <StatBar label="Top speed (est.)" value={r.speed} display={`Mach ${r.topMach.toFixed(2)}`} />
          <StatBar label="Agility" value={r.agility} />
          <StatBar
            label={a.flight.powerW ? 'Power-to-weight' : 'Thrust-to-weight'}
            value={r.power}
            display={a.flight.powerW ? `${Math.round(a.flight.powerW / 1000)} kW` : r.thrustToWeight.toFixed(2)}
          />
          <StatBar label="Range" value={r.range} display={`${s.rangeKm.toLocaleString()} km`} />
        </div>

        <dl>
          <SpecRow k="First flight" v={String(a.firstFlight)} />
          <SpecRow k="Length" v={`${s.lengthM} m`} />
          <SpecRow k="Wingspan" v={`${s.wingspanM} m`} />
          <SpecRow k="Max take-off" v={`${s.maxTakeoffKg.toLocaleString()} kg`} />
          <SpecRow k="Max speed" v={s.maxSpeed} />
          <SpecRow k="Ceiling" v={`${s.ceilingM.toLocaleString()} m`} />
          <SpecRow k="Engines" v={s.engines} />
          <SpecRow k="Armament" v={s.armament} />
        </dl>
        <p className="text-[10px] leading-snug text-fg-3">
          Approximate public figures. Ratings are estimated from VAYU’s flight model. Sources: {a.sources.join('; ')}.
        </p>

        <div className="grid gap-2">
          <ButtonLink to="/play" variant="primary" kbd="STEP 3">
            Fly this aircraft
          </ButtonLink>
          <ButtonLink to="/encyclopedia" kbd="STEP 5">
            Read full history
          </ButtonLink>
        </div>
      </Panel>
    </div>
  );
}
