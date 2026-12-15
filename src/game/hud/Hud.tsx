import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { bearingToLock, drawRadar } from '../cockpit/instruments';
import type { FlightSession } from '../session';
import { MAX_MARKERS, type HudFrame } from './hudFrame';

const SPD_PX = 3; // px per knot on the speed tape
const ALT_PX = 0.5; // px per metre on the altitude tape
const HDG_PX = 5; // px per degree on the heading tape
const RADAR_RANGE = 15000;

const fmtTime = (t: number) => `${Math.floor(t / 60).toString().padStart(2, '0')}:${Math.floor(t % 60).toString().padStart(2, '0')}`;

/**
 * Full flight HUD. Updated imperatively every animation frame from session telemetry and the
 * screen-space HudFrame, so React never re-renders during flight.
 */
export function Hud({ session, hud, cameraLabel }: { session: FlightSession; hud: HudFrame; cameraLabel: string }) {
  const r = {
    spd: useRef<HTMLSpanElement>(null),
    spdTape: useRef<HTMLDivElement>(null),
    mach: useRef<HTMLDivElement>(null),
    alt: useRef<HTMLSpanElement>(null),
    altTape: useRef<HTMLDivElement>(null),
    agl: useRef<HTMLDivElement>(null),
    vs: useRef<HTMLDivElement>(null),
    hdg: useRef<HTMLSpanElement>(null),
    tape: useRef<HTMLDivElement>(null),
    hdgBug: useRef<HTMLDivElement>(null),
    g: useRef<HTMLDivElement>(null),
    aoa: useRef<HTMLDivElement>(null),
    thrBar: useRef<HTMLDivElement>(null),
    thr: useRef<HTMLSpanElement>(null),
    ab: useRef<HTMLSpanElement>(null),
    warn: useRef<HTMLDivElement>(null),
    time: useRef<HTMLSpanElement>(null),
    ladder: useRef<HTMLDivElement>(null),
    fpm: useRef<HTMLDivElement>(null),
    gun: useRef<HTMLDivElement>(null),
    ccip: useRef<HTMLDivElement>(null),
    ccipLine: useRef<SVGLineElement>(null),
    lock: useRef<HTMLDivElement>(null),
    lockInfo: useRef<HTMLDivElement>(null),
    lockArrow: useRef<HTMLDivElement>(null),
    rose: useRef<SVGGElement>(null),
    brgPtr: useRef<SVGGElement>(null),
    brgText: useRef<HTMLDivElement>(null),
    radar: useRef<HTMLCanvasElement>(null),
    score: useRef<HTMLSpanElement>(null),
    kills: useRef<HTMLDivElement>(null),
    objective: useRef<HTMLDivElement>(null),
    hpBar: useRef<HTMLDivElement>(null),
    hpText: useRef<HTMLSpanElement>(null),
    gunCnt: useRef<HTMLSpanElement>(null),
    mslCnt: useRef<HTMLSpanElement>(null),
    bombCnt: useRef<HTMLSpanElement>(null),
    flrCnt: useRef<HTMLSpanElement>(null),
    lockState: useRef<HTMLDivElement>(null),
    stickDot: useRef<HTMLDivElement>(null),
    rudder: useRef<HTMLDivElement>(null),
    feed: useRef<HTMLDivElement>(null),
    flash: useRef<HTMLDivElement>(null),
    rwr: useRef<HTMLDivElement>(null),
  };
  const markerEls = useRef<(HTMLDivElement | null)[]>([]);
  const combat = session.combat;

  useEffect(() => {
    let raf = 0;
    let radarT = 0;
    let lastFeed = '';
    const set = (el: RefObject<HTMLElement | null>, v: string) => {
      if (el.current && el.current.textContent !== v) el.current.textContent = v;
    };
    const show = (el: { style: CSSStyleDeclaration } | null, on: boolean) => {
      if (el) el.style.display = on ? '' : 'none';
    };
    const place = (el: HTMLElement | null, x: number, y: number) => {
      if (el) el.style.transform = `translate(${x}px, ${y}px)`;
    };
    const radarCtx = r.radar.current?.getContext('2d') ?? null;

    const loop = (now: number) => {
      const t = session.telemetry;
      const c = session.combat;
      // Tapes
      set(r.spd, Math.round(t.speedKts).toString());
      if (r.spdTape.current) r.spdTape.current.style.transform = `translateY(${t.speedKts * SPD_PX}px)`;
      set(r.mach, `M ${t.mach.toFixed(2)}`);
      set(r.alt, Math.round(t.altM).toLocaleString());
      if (r.altTape.current) r.altTape.current.style.transform = `translateY(${Math.max(0, t.altM) * ALT_PX}px)`;
      set(r.agl, `R ${Math.max(0, Math.round(t.aglM)).toLocaleString()}`);
      set(r.vs, `${t.vsMs >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(t.vsMs))} m/s`);
      set(r.hdg, Math.round(t.headingDeg).toString().padStart(3, '0'));
      if (r.tape.current) r.tape.current.style.transform = `translateX(${-t.headingDeg * HDG_PX}px)`;
      const brg = bearingToLock(session);
      if (r.hdgBug.current) {
        if (brg === null) r.hdgBug.current.style.display = 'none';
        else {
          let d = brg - t.headingDeg;
          d = ((d + 540) % 360) - 180;
          r.hdgBug.current.style.display = '';
          r.hdgBug.current.style.transform = `translateX(${Math.max(-190, Math.min(190, d * HDG_PX))}px)`;
        }
      }
      // Compass rose
      r.rose.current?.setAttribute('transform', `rotate(${-t.headingDeg})`);
      if (r.brgPtr.current) {
        r.brgPtr.current.style.display = brg === null ? 'none' : '';
        if (brg !== null) r.brgPtr.current.setAttribute('transform', `rotate(${brg - t.headingDeg})`);
      }
      const objDist = c?.lock ? hud.lock?.dist : (() => {
        const cl = c?.clusters.find((_, ci) => c.targets.some((tg) => tg.cluster === ci && tg.alive));
        return cl ? cl.center.distanceTo(session.state.pos) : undefined;
      })();
      set(r.brgText, brg === null ? '' : `${c?.lock ? 'TGT' : 'OBJ'} ${Math.round(brg).toString().padStart(3, '0')}° · ${objDist !== undefined ? (objDist / 1000).toFixed(1) : '--'} km`);

      // Engine, G
      set(r.g, `${t.g.toFixed(1)} G`);
      set(r.aoa, `α ${t.alphaDeg.toFixed(1)}°`);
      set(r.thr, `${Math.round(t.throttle * 100)}%`);
      if (r.thrBar.current) r.thrBar.current.style.height = `${t.throttle * 100}%`;
      if (r.ab.current) r.ab.current.style.opacity = t.ab > 0.05 ? '1' : '0.15';
      // Stick / rudder indicator
      const ctl = session.controls;
      place(r.stickDot.current, ctl.roll * 26, -ctl.pitch * 26);
      if (r.rudder.current) r.rudder.current.style.transform = `translateX(${ctl.yaw * 26}px)`;

      // Pitch ladder and flight path marker (conformal in the cockpit)
      if (r.ladder.current) {
        r.ladder.current.style.transform = `rotate(${-t.rollDeg}deg) translateY(${t.pitchDeg * hud.pxPerDeg}px)`;
        r.ladder.current.style.opacity = hud.looking ? '0' : '1';
        r.ladder.current.style.setProperty('--ppd', `${hud.pxPerDeg}px`);
      }
      show(r.fpm.current, hud.fpm.on);
      place(r.fpm.current, hud.fpm.x, hud.fpm.y);

      if (c) {
        // Gun pipper
        show(r.gun.current, hud.gun.on && c.ammo.gun > 0);
        place(r.gun.current, hud.gun.x, hud.gun.y);
        // CCIP
        const ccipOn = hud.ccip.valid && hud.ccip.on && c.ammo.bombs > 0;
        show(r.ccip.current, ccipOn);
        place(r.ccip.current, hud.ccip.x, hud.ccip.y);
        if (r.ccipLine.current) {
          r.ccipLine.current.style.display = ccipOn && hud.fpm.on ? '' : 'none';
          r.ccipLine.current.setAttribute('x1', String(hud.fpm.x));
          r.ccipLine.current.setAttribute('y1', String(hud.fpm.y));
          r.ccipLine.current.setAttribute('x2', String(hud.ccip.x));
          r.ccipLine.current.setAttribute('y2', String(hud.ccip.y));
        }

        // Target markers
        for (let i = 0; i < MAX_MARKERS; i++) {
          const el = markerEls.current[i];
          if (!el) continue;
          const m = hud.markers[i];
          if (i >= hud.markerCount || m.locked) {
            el.style.display = 'none';
            continue;
          }
          el.style.display = '';
          if (m.on) {
            el.dataset.kind = m.kind;
            el.dataset.edge = '';
            place(el, m.x, m.y);
            const lbl = el.lastElementChild as HTMLElement;
            const txt = m.kind === 'air' ? `${(m.dist / 1000).toFixed(1)}` : m.dist < 4000 ? `${(m.dist / 1000).toFixed(1)}` : '';
            if (lbl.textContent !== txt) lbl.textContent = txt;
          } else if (m.kind === 'air') {
            // Off-screen bandit: arrow on the screen edge
            el.dataset.kind = 'air';
            el.dataset.edge = '1';
            const ex = hud.w / 2 + Math.sin(m.edgeAngle) * hud.w * 0.42;
            const ey = hud.h / 2 - Math.cos(m.edgeAngle) * hud.h * 0.4;
            el.style.transform = `translate(${ex}px, ${ey}px) rotate(${m.edgeAngle}rad)`;
            const lbl = el.lastElementChild as HTMLElement;
            const txt = `${(m.dist / 1000).toFixed(1)}`;
            if (lbl.textContent !== txt) lbl.textContent = txt;
          } else el.style.display = 'none';
        }

        // Lock box
        const L = hud.lock;
        show(r.lock.current, !!L && L.on);
        show(r.lockArrow.current, !!L && !L.on);
        if (L) {
          if (L.on) {
            place(r.lock.current, L.x, L.y);
            if (r.lock.current) {
              r.lock.current.dataset.locked = L.progress >= 1 ? '1' : '';
              const sz = 70 - Math.min(1, L.progress) * 34;
              r.lock.current.style.setProperty('--sz', `${sz}px`);
            }
          } else if (r.lockArrow.current) {
            const ex = hud.w / 2 + Math.sin(L.edgeAngle) * Math.min(hud.w, hud.h) * 0.22;
            const ey = hud.h / 2 - Math.cos(L.edgeAngle) * Math.min(hud.w, hud.h) * 0.22;
            r.lockArrow.current.style.transform = `translate(${ex}px, ${ey}px) rotate(${L.edgeAngle}rad)`;
          }
          set(r.lockInfo, `${L.progress >= 1 ? 'LOCKED' : c.loadout.missileGuided ? 'LOCKING' : 'TARGET'} ${L.name.toUpperCase()}  ${(L.dist / 1000).toFixed(2)} KM  Vc ${Math.round(L.closure * 1.944)} KT`);
        } else set(r.lockInfo, '');
        show(r.lockInfo.current, !!L);

        // Weapons
        set(r.gunCnt, String(c.ammo.gun));
        set(r.mslCnt, String(c.ammo.missiles));
        set(r.bombCnt, String(c.ammo.bombs));
        set(r.flrCnt, String(c.ammo.flares));
        set(r.lockState, !c.loadout.missileGuided ? 'UNGUIDED' : c.lock ? (c.lockProgress >= 1 ? 'SHOOT' : 'LOCKING') : 'NO LOCK  [T]');
        if (r.lockState.current) r.lockState.current.style.color = c.lock && c.lockProgress >= 1 ? '#ff4a3d' : '';

        // Score and objectives
        set(r.score, c.score.toLocaleString());
        set(r.kills, `AIR ${c.airKills} · GND ${c.groundKills} · HIT ${c.shotsFired ? Math.round((c.shotsHit / c.shotsFired) * 100) : 0}%`);
        const bandits = c.enemies.filter((e) => e.alive).length;
        set(r.objective, `TARGETS ${c.targetsLeft}/${c.targets.length} · BANDITS ${bandits}`);
        if (r.hpBar.current) {
          r.hpBar.current.style.width = `${c.hp}%`;
          r.hpBar.current.style.background = c.hp < 35 ? '#ff4a3d' : c.hp < 70 ? '#ffb020' : '#7dffb0';
        }
        set(r.hpText, `${Math.round(c.hp)}%`);

        // Message feed
        const feedKey = c.feed.map((f) => f.t + f.text).join('|');
        if (feedKey !== lastFeed && r.feed.current) {
          lastFeed = feedKey;
          r.feed.current.innerHTML = '';
          for (const f of c.feed.slice(-4)) {
            const d = document.createElement('div');
            d.textContent = f.text;
            d.className = f.tone === 'good' ? 'text-[#7dffb0]' : f.tone === 'bad' ? 'text-[#ff6a5a]' : 'text-[#cfe9ff]';
            d.dataset.t = String(f.t);
            r.feed.current.appendChild(d);
          }
        }
        if (r.feed.current) {
          for (const d of Array.from(r.feed.current.children) as HTMLElement[]) d.style.opacity = String(Math.max(0, Math.min(1, 1 - (c.time - Number(d.dataset.t) - 5) / 2)));
        }

        // Hit flash and RWR
        if (r.flash.current) r.flash.current.style.opacity = String(Math.max(0, 0.55 - (c.time - c.lastHitT) * 1.2));
        show(r.rwr.current, c.missileWarning > 0);
        if (r.rwr.current) r.rwr.current.style.transform = `rotate(${c.threatBearing}deg)`;

        // Radar at ~12 Hz
        if (radarCtx && now - radarT > 80) {
          radarT = now;
          const cv = radarCtx.canvas;
          radarCtx.clearRect(0, 0, cv.width, cv.height);
          drawRadar(radarCtx, cv.width / 2, cv.height / 2, cv.width / 2 - 4, session, RADAR_RANGE);
        }
      }

      // Time and warnings
      set(r.time, fmtTime(t.timeS));
      const w = c && c.missileWarning > 0 ? 'MISSILE' : t.pullUp ? 'PULL UP' : t.stalled ? 'STALL' : t.g > session.aircraft.flight.gLimit * 0.97 ? 'OVER-G' : c && c.hp < 30 ? 'DAMAGE' : '';
      if (r.warn.current) {
        set(r.warn, w);
        r.warn.current.style.display = w ? 'block' : 'none';
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, hud]);

  // Static tape ticks
  const hdgTicks = useMemo(() => {
    const out = [];
    for (let d = -180; d <= 540; d += 5) {
      const deg = ((d % 360) + 360) % 360;
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : deg % 30 === 0 ? String(deg / 10).padStart(2, '0') : '';
      out.push(
        <div key={d} className="absolute top-0 flex flex-col items-center" style={{ left: (d + 180) * HDG_PX, width: 0 }}>
          <div className={deg % 10 === 0 ? 'h-3 w-px bg-current' : 'h-1.5 w-px bg-current opacity-60'} />
          {label && <span className={`mt-0.5 -translate-x-1/2 text-[11px] ${label.length === 1 ? 'font-bold' : ''}`}>{label}</span>}
        </div>,
      );
    }
    return out;
  }, []);
  const spdTicks = useMemo(() => {
    const out = [];
    for (let v = 0; v <= 1800; v += 10) {
      out.push(
        <div key={v} className="absolute right-0 flex items-center gap-1" style={{ top: -v * SPD_PX, height: 0 }}>
          {v % 50 === 0 && <span className="text-[11px]">{v}</span>}
          <div className={v % 50 === 0 ? 'h-px w-3 bg-current' : 'h-px w-1.5 bg-current opacity-60'} />
        </div>,
      );
    }
    return out;
  }, []);
  const altTicks = useMemo(() => {
    const out = [];
    for (let v = 0; v <= 20000; v += 50) {
      out.push(
        <div key={v} className="absolute left-0 flex items-center gap-1" style={{ top: -v * ALT_PX, height: 0 }}>
          <div className={v % 250 === 0 ? 'h-px w-3 bg-current' : 'h-px w-1.5 bg-current opacity-60'} />
          {v % 250 === 0 && <span className="text-[11px]">{v}</span>}
        </div>,
      );
    }
    return out;
  }, []);
  const roseTicks = useMemo(() => {
    const out = [];
    for (let d = 0; d < 360; d += 5) {
      const major = d % 30 === 0;
      const lbl = d === 0 ? 'N' : d === 90 ? 'E' : d === 180 ? 'S' : d === 270 ? 'W' : major ? String(d / 10) : '';
      out.push(
        <g key={d} transform={`rotate(${d})`}>
          <line x1="0" y1="-78" x2="0" y2={major ? -68 : d % 10 === 0 ? -72 : -75} stroke="currentColor" strokeWidth={major ? 2 : 1} />
          {lbl && (
            <text x="0" y="-56" textAnchor="middle" dominantBaseline="middle" fontSize={lbl.length === 1 ? 13 : 10} fontWeight={lbl.length === 1 ? 700 : 400} fill={d === 0 ? '#ffb020' : 'currentColor'} stroke="none">
              {lbl}
            </text>
          )}
        </g>,
      );
    }
    return out;
  }, []);

  const hudText = 'font-mono text-[#7dffb0] [text-shadow:0_0_6px_rgba(0,0,0,.9),0_0_2px_rgba(0,0,0,1)]';
  const panel = 'border border-[#7dffb0]/40 bg-black/35 backdrop-blur-[2px]';

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${hudText}`} aria-hidden>
      {/* Hit flash */}
      <div ref={r.flash} className="absolute inset-0 opacity-0" style={{ background: 'radial-gradient(ellipse at center, transparent 40%, rgba(255,30,20,.85) 100%)' }} />

      {/* Heading tape */}
      <div className="absolute top-4 left-1/2 w-[440px] -translate-x-1/2">
        <div className="relative h-8 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_15%,black_85%,transparent)]">
          <div ref={r.tape} className="absolute top-0 left-[220px]" style={{ marginLeft: -180 * HDG_PX }}>
            {hdgTicks}
          </div>
          <div ref={r.hdgBug} className="absolute top-0 left-[220px] -ml-1.5 h-0 w-0 border-x-[6px] border-t-[9px] border-x-transparent border-t-[#ff5ad1]" />
        </div>
        <div className="mx-auto -mt-0.5 w-14 border border-current bg-black/50 text-center text-base font-bold">
          <span ref={r.hdg}>000</span>
        </div>
      </div>

      {/* Message feed */}
      <div ref={r.feed} className="absolute top-[86px] left-1/2 w-[520px] -translate-x-1/2 space-y-0.5 text-center text-sm font-bold" />

      {/* Pitch ladder (centred on the boresight) */}
      <div className="absolute top-1/2 left-1/2 h-0 w-0">
        <div className="absolute top-1/2 left-1/2 h-[70vh] w-[460px] -translate-x-1/2 -translate-y-1/2 overflow-hidden [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_68%)]">
          <div ref={r.ladder} className="absolute inset-0 origin-center">
            {[-80, -60, -45, -30, -20, -10, -5, 0, 5, 10, 20, 30, 45, 60, 80].map((p) => (
              <div key={p} className="absolute left-1/2 flex -translate-x-1/2 items-center gap-2" style={{ top: `calc(50% - var(--ppd, 10px) * ${p})` }}>
                <span className="w-6 text-right text-[10px]">{p !== 0 ? Math.abs(p) : ''}</span>
                <div
                  className={p === 0 ? 'h-px w-[380px] bg-current' : 'h-px w-[150px]'}
                  style={p < 0 ? { backgroundImage: 'linear-gradient(90deg,currentColor 55%,transparent 55%)', backgroundSize: '12px 1px' } : p > 0 ? { background: 'currentColor' } : undefined}
                />
                <span className="w-6 text-[10px]">{p !== 0 ? Math.abs(p) : ''}</span>
              </div>
            ))}
          </div>
        </div>
        {/* Boresight / waterline */}
        <svg className="absolute -top-3 -left-7 h-6 w-14" viewBox="0 0 56 24">
          <path d="M2 12 H18 L23 18 L28 12 L33 18 L38 12 H54" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
        {/* Missile warning direction (RWR) */}
        <div ref={r.rwr} className="absolute top-0 left-0 hidden">
          <div className="absolute -top-[150px] -left-3 h-0 w-0 border-x-[12px] border-b-[22px] border-x-transparent border-b-[#ff4a3d]" style={{ animation: 'pulse-dot .35s infinite' }} />
        </div>
      </div>

      {/* Screen-space symbols (absolute px from top-left) */}
      <div className="absolute top-0 left-0">
        <div ref={r.fpm} className="absolute top-0 left-0">
          <svg className="absolute -top-[11px] -left-[22px] h-[22px] w-[44px]" viewBox="0 0 44 22">
            <circle cx="22" cy="11" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M2 11 H16 M28 11 H42 M22 5 V0" stroke="currentColor" strokeWidth="2" />
          </svg>
        </div>
        <div ref={r.gun} className="absolute top-0 left-0">
          <svg className="absolute -top-[22px] -left-[22px] h-[44px] w-[44px]" viewBox="0 0 44 44">
            <circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="6 4" />
            <circle cx="22" cy="22" r="2" fill="currentColor" />
          </svg>
        </div>
        <svg className="absolute top-0 left-0 h-screen w-screen overflow-visible">
          <line ref={r.ccipLine} stroke="#7dffb0" strokeWidth="1.5" strokeDasharray="4 4" />
        </svg>
        <div ref={r.ccip} className="absolute top-0 left-0">
          <svg className="absolute -top-[16px] -left-[16px] h-[32px] w-[32px]" viewBox="0 0 32 32">
            <circle cx="16" cy="16" r="12" fill="none" stroke="#ffb020" strokeWidth="2" />
            <circle cx="16" cy="16" r="2.5" fill="#ffb020" />
          </svg>
          <span className="absolute top-4 left-4 text-[10px] text-[#ffb020]">CCIP</span>
        </div>
        {Array.from({ length: MAX_MARKERS }, (_, i) => (
          <div key={i} ref={(el) => void (markerEls.current[i] = el)} className="hud-marker absolute top-0 left-0" style={{ display: 'none' }}>
            <div className="hud-marker-shape" />
            <span className="absolute top-3 left-3 text-[10px]" />
          </div>
        ))}
        <div ref={r.lock} className="hud-lock absolute top-0 left-0" style={{ display: 'none' }}>
          <div className="hud-lock-box" />
        </div>
        <div ref={r.lockArrow} className="absolute top-0 left-0" style={{ display: 'none' }}>
          <div className="-mt-4 -ml-2.5 h-0 w-0 border-x-[10px] border-b-[18px] border-x-transparent border-b-[#ff5ad1]" />
        </div>
      </div>
      <div ref={r.lockInfo} className="absolute top-[64%] left-1/2 -translate-x-1/2 text-xs font-bold" />

      {/* Speed tape */}
      <div className="absolute top-1/2 left-[9%] -translate-y-1/2">
        <div className="mb-1 text-[10px] opacity-70">CAS KT</div>
        <div className="relative h-[300px] w-[92px] overflow-hidden border-r border-current/60 [mask-image:linear-gradient(transparent,black_15%,black_85%,transparent)]">
          <div ref={r.spdTape} className="absolute top-1/2 right-0 w-full">
            {spdTicks}
          </div>
        </div>
        <div className="absolute top-1/2 right-0 -translate-y-1/2 border border-current bg-black/70 px-2 py-0.5 text-xl font-bold">
          <span ref={r.spd}>0</span>
        </div>
        <div ref={r.mach} className="mt-1 text-sm" />
        <div ref={r.g} className="text-lg font-bold" />
        <div ref={r.aoa} className="text-xs" />
      </div>

      {/* Altitude tape */}
      <div className="absolute top-1/2 right-[9%] -translate-y-1/2">
        <div className="mb-1 text-[10px] opacity-70">ALT M</div>
        <div className="relative h-[300px] w-[100px] overflow-hidden border-l border-current/60 [mask-image:linear-gradient(transparent,black_15%,black_85%,transparent)]">
          <div ref={r.altTape} className="absolute top-1/2 left-0 w-full">
            {altTicks}
          </div>
        </div>
        <div className="absolute top-1/2 left-0 -translate-y-1/2 border border-current bg-black/70 px-2 py-0.5 text-xl font-bold">
          <span ref={r.alt}>0</span>
        </div>
        <div ref={r.vs} className="mt-1 text-sm" />
        <div ref={r.agl} className="text-xs" />
      </div>

      {/* Warnings */}
      <div ref={r.warn} className="absolute top-[30%] left-1/2 hidden -translate-x-1/2 border-2 border-[#ff3b3b] bg-black/50 px-5 py-1 text-3xl font-bold tracking-[0.3em] text-[#ff3b3b]" style={{ animation: 'pulse-dot .5s infinite' }} />

      {/* Compass rose / HSI */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 text-center">
        <svg width="190" height="190" viewBox="-95 -95 190 190" className="drop-shadow-[0_0_4px_rgba(0,0,0,.9)]">
          <circle r="80" fill="rgba(0,0,0,0.4)" stroke="currentColor" strokeOpacity="0.5" />
          <g ref={r.rose}>{roseTicks}</g>
          <g ref={r.brgPtr}>
            <line x1="0" y1="40" x2="0" y2="-44" stroke="#ff5ad1" strokeWidth="3" />
            <path d="M0 -50 L-7 -38 L7 -38 Z" fill="#ff5ad1" />
          </g>
          {/* Own aircraft */}
          <path d="M0 -14 L3 -4 L14 2 L14 5 L3 2 L2 10 L6 13 L6 15 L0 13 L-6 15 L-6 13 L-2 10 L-3 2 L-14 5 L-14 2 L-3 -4 Z" fill="#5fd8ff" />
          <path d="M0 -92 L-7 -82 L7 -82 Z" fill="#ffb020" />
        </svg>
        <div ref={r.brgText} className="-mt-1 text-[11px] text-[#ff9be6]" />
      </div>

      {/* Radar (bottom right) */}
      {combat && (
        <div className={`absolute right-4 bottom-4 p-2 ${panel}`}>
          <div className="mb-1 flex justify-between text-[10px]">
            <span>RADAR</span>
            <span className="opacity-70">HDG UP</span>
          </div>
          <canvas ref={r.radar} width={200} height={200} className="h-[200px] w-[200px]" />
        </div>
      )}

      {/* Weapons (right, above radar) */}
      {combat && (
        <div className={`absolute right-4 bottom-[262px] w-[216px] p-2 text-xs ${panel}`}>
          <div className="mb-1 flex justify-between text-[10px] opacity-70">
            <span>STORES</span>
            <span>A/G · A/A</span>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-x-2 gap-y-0.5">
            <span>GUN <span className="opacity-60">[LMB/J]</span></span>
            <span ref={r.gunCnt} className="text-right font-bold" />
            <span>{combat.loadout.missileGuided ? 'MSL' : 'RKT'} <span className="opacity-60">[X]</span></span>
            <span ref={r.mslCnt} className="text-right font-bold" />
            <span>BOMB <span className="opacity-60">[B]</span></span>
            <span ref={r.bombCnt} className="text-right font-bold" />
            <span>FLARE <span className="opacity-60">[V]</span></span>
            <span ref={r.flrCnt} className="text-right font-bold" />
          </div>
          <div ref={r.lockState} className="mt-1 border-t border-current/30 pt-1 font-bold" />
        </div>
      )}

      {/* Engine + flight controls (bottom left) */}
      <div className={`absolute bottom-4 left-4 flex items-end gap-4 p-3 ${panel}`}>
        <div className="flex flex-col items-center gap-1">
          <div className="relative h-24 w-3 border border-current">
            <div ref={r.thrBar} className="absolute bottom-0 w-full bg-current" />
            <div className="absolute top-[0%] -right-1.5 h-px w-6 bg-[#ffb020]" />
          </div>
          <span className="text-[10px]">THR</span>
        </div>
        <div className="space-y-1 text-sm">
          <div>
            <span ref={r.thr}>0%</span>{' '}
            <span ref={r.ab} className="ml-1 border border-[#ffb020] px-1 text-[10px] text-[#ffb020]">
              AB
            </span>
          </div>
          <div className="text-[10px] opacity-70">STICK</div>
          <div className="relative h-[60px] w-[60px] border border-current/60">
            <div className="absolute top-1/2 left-0 h-px w-full bg-current/30" />
            <div className="absolute top-0 left-1/2 h-full w-px bg-current/30" />
            <div ref={r.stickDot} className="absolute top-[26px] left-[26px] h-2 w-2 rounded-full bg-[#ffb020]" />
          </div>
          <div className="relative h-2 w-[60px] border border-current/60">
            <div ref={r.rudder} className="absolute top-0 left-[27px] h-full w-1.5 bg-[#ffb020]" />
          </div>
          <div className="text-[10px] opacity-70">RUDDER</div>
        </div>
      </div>

      {/* Mission / score (top left) */}
      <div className="absolute top-4 left-5 text-xs">
        <div className="font-bold">{session.aircraft.name.toUpperCase()}</div>
        <div className="opacity-70">{combat ? 'COMBAT SORTIE' : 'FREE FLIGHT'}</div>
        {combat && (
          <>
            <div ref={r.objective} className="mt-1" />
            <div className="mt-2 text-[10px] opacity-70">AIRFRAME</div>
            <div className="flex items-center gap-2">
              <div className="h-2 w-28 border border-current/60">
                <div ref={r.hpBar} className="h-full" />
              </div>
              <span ref={r.hpText} />
            </div>
          </>
        )}
      </div>

      {/* Time / score (top right) */}
      <div className="absolute top-4 right-5 text-right text-xs">
        {combat && (
          <div className="text-2xl font-bold">
            <span ref={r.score}>0</span> <span className="text-xs opacity-70">PTS</span>
          </div>
        )}
        <div ref={r.kills} className="opacity-80" />
        <div className="text-lg font-bold">
          <span ref={r.time}>00:00</span>
        </div>
        <div className="opacity-70">
          {session.assist.toUpperCase()} · CAM {cameraLabel.toUpperCase()}
        </div>
      </div>
    </div>
  );
}
