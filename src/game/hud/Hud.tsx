import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { FlightSession } from '../session';

/**
 * Basic flight HUD. Updated imperatively from session telemetry every animation frame,
 * so React never re-renders during flight.
 */
export function Hud({ session, cameraLabel }: { session: FlightSession; cameraLabel: string }) {
  const refs = {
    spd: useRef<HTMLSpanElement>(null),
    mach: useRef<HTMLSpanElement>(null),
    alt: useRef<HTMLSpanElement>(null),
    agl: useRef<HTMLDivElement>(null),
    vs: useRef<HTMLDivElement>(null),
    hdg: useRef<HTMLSpanElement>(null),
    tape: useRef<HTMLDivElement>(null),
    g: useRef<HTMLDivElement>(null),
    aoa: useRef<HTMLDivElement>(null),
    thrBar: useRef<HTMLDivElement>(null),
    thr: useRef<HTMLSpanElement>(null),
    ab: useRef<HTMLSpanElement>(null),
    warn: useRef<HTMLDivElement>(null),
    time: useRef<HTMLSpanElement>(null),
    ladder: useRef<HTMLDivElement>(null),
  };

  useEffect(() => {
    let raf = 0;
    const set = (r: RefObject<HTMLElement | null>, v: string) => {
      if (r.current && r.current.textContent !== v) r.current.textContent = v;
    };
    const loop = () => {
      const t = session.telemetry;
      set(refs.spd, Math.round(t.speedKts).toString());
      set(refs.mach, `M ${t.mach.toFixed(2)}`);
      set(refs.alt, Math.round(t.altM).toLocaleString());
      set(refs.agl, `AGL ${Math.max(0, Math.round(t.aglM)).toLocaleString()}`);
      set(refs.vs, `VS ${t.vsMs >= 0 ? '+' : ''}${Math.round(t.vsMs)}`);
      set(refs.hdg, Math.round(t.headingDeg).toString().padStart(3, '0'));
      if (refs.tape.current) refs.tape.current.style.transform = `translateX(${-t.headingDeg * 4}px)`;
      set(refs.g, `${t.g.toFixed(1)} G`);
      set(refs.aoa, `α ${t.alphaDeg.toFixed(1)}°`);
      set(refs.thr, `${Math.round(t.throttle * 100)}%`);
      if (refs.thrBar.current) refs.thrBar.current.style.height = `${t.throttle * 100}%`;
      if (refs.ab.current) refs.ab.current.style.opacity = t.ab > 0.05 ? '1' : '0.15';
      if (refs.ladder.current) {
        refs.ladder.current.style.transform = `rotate(${-t.rollDeg}deg) translateY(${t.pitchDeg * 6}px)`;
      }
      const m = Math.floor(t.timeS / 60);
      const s = Math.floor(t.timeS % 60);
      set(refs.time, `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`);
      const w = t.pullUp ? 'PULL UP' : t.stalled ? 'STALL' : t.g > session.aircraft.flight.gLimit * 0.97 ? 'OVER-G' : '';
      if (refs.warn.current) {
        set(refs.warn, w);
        refs.warn.current.style.display = w ? 'block' : 'none';
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // Heading tape ticks: 0..720 so the strip can scroll past north
  const ticks = [];
  for (let d = -180; d <= 540; d += 10) {
    const deg = ((d % 360) + 360) % 360;
    const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : deg % 30 === 0 ? String(deg / 10).padStart(2, '0') : '';
    ticks.push(
      <div key={d} className="absolute top-0 flex flex-col items-center" style={{ left: d * 4 + 720, width: 0 }}>
        <div className={label ? 'h-2.5 w-px bg-current' : 'h-1.5 w-px bg-current opacity-60'} />
        {label && <span className="mt-0.5 -translate-x-1/2 text-[10px]">{label}</span>}
      </div>,
    );
  }

  const hudText = 'font-mono text-[#7dffb0] [text-shadow:0_0_6px_rgba(0,0,0,.9),0_0_2px_rgba(0,0,0,1)]';

  return (
    <div className={`pointer-events-none absolute inset-0 select-none ${hudText}`} aria-hidden>
      {/* Heading tape */}
      <div className="absolute top-5 left-1/2 w-[360px] -translate-x-1/2">
        <div className="relative h-7 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_20%,black_80%,transparent)]">
          <div ref={refs.tape} className="absolute top-0 left-[180px]" style={{ marginLeft: -720 }}>
            {ticks}
          </div>
        </div>
        <div className="mx-auto -mt-1 w-12 border border-current bg-black/40 text-center text-sm font-bold">
          <span ref={refs.hdg}>000</span>
        </div>
      </div>

      {/* Pitch ladder */}
      <div className="absolute top-1/2 left-1/2 h-0 w-0">
        <div className="absolute top-1/2 left-1/2 h-[520px] w-[420px] -translate-x-1/2 -translate-y-1/2 overflow-hidden [mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_70%)]">
          <div ref={refs.ladder} className="absolute inset-0 origin-center">
            {[-60, -40, -30, -20, -10, 0, 10, 20, 30, 40, 60].map((p) => (
              <div key={p} className="absolute left-1/2 flex -translate-x-1/2 items-center gap-2" style={{ top: `calc(50% - ${p * 6}px)` }}>
                <span className="w-6 text-right text-[10px]">{p !== 0 ? Math.abs(p) : ''}</span>
                <div
                  className={p === 0 ? 'h-px w-[300px] bg-current' : 'h-px w-[150px]'}
                  style={p < 0 ? { backgroundImage: 'linear-gradient(90deg,currentColor 50%,transparent 50%)', backgroundSize: '10px 1px' } : p > 0 ? { background: 'currentColor' } : undefined}
                />
                <span className="w-6 text-[10px]">{p !== 0 ? Math.abs(p) : ''}</span>
              </div>
            ))}
          </div>
        </div>
        {/* Boresight */}
        <svg className="absolute -top-3 -left-6 h-6 w-12" viewBox="0 0 48 24">
          <path d="M2 12 H16 L20 18 L24 12 L28 18 L32 12 H46" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </div>

      {/* Speed */}
      <div className="absolute top-1/2 left-[14%] -translate-y-1/2 text-right">
        <div className="text-[10px] opacity-70">SPD KTS</div>
        <div className="min-w-24 border border-current bg-black/30 px-2 py-0.5 text-2xl font-bold">
          <span ref={refs.spd}>0</span>
        </div>
        <div className="mt-1 text-xs">
          <span ref={refs.mach} />
        </div>
      </div>

      {/* Altitude */}
      <div className="absolute top-1/2 right-[14%] -translate-y-1/2">
        <div className="text-[10px] opacity-70">ALT M</div>
        <div className="min-w-28 border border-current bg-black/30 px-2 py-0.5 text-2xl font-bold">
          <span ref={refs.alt}>0</span>
        </div>
        <div className="mt-1 space-y-0.5 text-xs">
          <div ref={refs.vs} />
          <div ref={refs.agl} />
        </div>
      </div>

      {/* Warnings */}
      <div ref={refs.warn} className="absolute top-[32%] left-1/2 hidden -translate-x-1/2 border-2 border-[#ff3b3b] bg-black/40 px-4 py-1 text-2xl font-bold tracking-[0.3em] text-[#ff3b3b]" style={{ animation: 'pulse-dot .5s infinite' }} />

      {/* Engine + G (bottom left) */}
      <div className="absolute bottom-8 left-8 flex items-end gap-4">
        <div className="flex flex-col items-center gap-1">
          <div className="relative h-28 w-3 border border-current">
            <div ref={refs.thrBar} className="absolute bottom-0 w-full bg-current" />
          </div>
          <span className="text-[10px]">THR</span>
        </div>
        <div className="space-y-1 text-sm">
          <div>
            <span ref={refs.thr}>0%</span>{' '}
            <span ref={refs.ab} className="ml-1 border border-[#ffb020] px-1 text-[10px] text-[#ffb020]">
              AB
            </span>
          </div>
          <div ref={refs.g} className="text-lg font-bold" />
          <div ref={refs.aoa} className="text-xs" />
        </div>
      </div>

      {/* Status (top right) */}
      <div className="absolute top-5 right-6 text-right text-xs">
        <div className="text-lg font-bold">
          <span ref={refs.time}>00:00</span>
        </div>
        <div className="opacity-70">
          {session.assist.toUpperCase()} · CAM {cameraLabel.toUpperCase()}
        </div>
      </div>
      <div className="absolute top-5 left-6 text-xs">
        <div className="font-bold">{session.aircraft.name.toUpperCase()}</div>
        <div className="opacity-70">FREE FLIGHT</div>
      </div>
    </div>
  );
}
