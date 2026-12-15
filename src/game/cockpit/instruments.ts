import type { FlightSession } from '../session';

/**
 * 2D canvas drawing for instruments: shared by the 3D cockpit panel and the HUD radar.
 * Heading convention: north is −Z, east is +X.
 */

const TAU = Math.PI * 2;
const GREEN = '#6dff9c';
const AMBER = '#ffb020';
const RED = '#ff4a3d';
const CYAN = '#5fd8ff';

/** Heading-up radar scope: enemies, ground targets, missiles, obstacles, range rings. */
export function drawRadar(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, session: FlightSession, rangeM: number, opts: { mfd?: boolean } = {}) {
  const t = session.telemetry;
  const s = session.state;
  const c = session.combat;
  const hdg = (t.headingDeg * Math.PI) / 180;
  g.save();
  g.beginPath();
  g.arc(cx, cy, r, 0, TAU);
  g.fillStyle = opts.mfd ? '#020805' : 'rgba(2,10,6,0.72)';
  g.fill();
  g.clip();
  // Rings and cross
  g.strokeStyle = 'rgba(109,255,156,0.25)';
  g.lineWidth = 1;
  for (const k of [0.25, 0.5, 0.75]) {
    g.beginPath();
    g.arc(cx, cy, r * k, 0, TAU);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(cx - r, cy);
  g.lineTo(cx + r, cy);
  g.moveTo(cx, cy - r);
  g.lineTo(cx, cy + r);
  g.stroke();
  // Compass ticks (rotate with heading)
  g.fillStyle = GREEN;
  g.font = `bold ${Math.round(r * 0.11)}px monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let d = 0; d < 360; d += 30) {
    const a = ((d * Math.PI) / 180 - hdg) - Math.PI / 2;
    const lbl = d === 0 ? 'N' : d === 90 ? 'E' : d === 180 ? 'S' : d === 270 ? 'W' : '';
    if (lbl) g.fillText(lbl, cx + Math.cos(a) * r * 0.88, cy + Math.sin(a) * r * 0.88);
  }
  // Sweep
  const sweep = (performance.now() / 1000) * 2.2;
  const grad = g.createConicGradient ? g.createConicGradient(sweep - 0.6, cx, cy) : null;
  if (grad) {
    grad.addColorStop(0, 'rgba(109,255,156,0)');
    grad.addColorStop(0.09, 'rgba(109,255,156,0.22)');
    grad.addColorStop(0.1, 'rgba(109,255,156,0)');
    g.fillStyle = grad;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  const toScope = (x: number, z: number) => {
    const dx = x - s.pos.x;
    const dz = z - s.pos.z;
    // Rotate into heading-up frame: forward = (sin h, -cos h)
    const fwd = dx * Math.sin(hdg) - dz * Math.cos(hdg);
    const right = dx * Math.cos(hdg) + dz * Math.sin(hdg);
    return { x: cx + (right / rangeM) * r, y: cy - (fwd / rangeM) * r, d: Math.hypot(dx, dz) };
  };

  if (c) {
    // Cluster areas
    for (const [ci, cl] of c.clusters.entries()) {
      if (!c.targets.some((tg) => tg.cluster === ci && tg.alive)) continue;
      const p = toScope(cl.center.x, cl.center.z);
      g.strokeStyle = 'rgba(255,176,32,0.45)';
      g.setLineDash([3, 3]);
      g.beginPath();
      g.arc(p.x, p.y, Math.max(4, (300 / rangeM) * r), 0, TAU);
      g.stroke();
      g.setLineDash([]);
    }
    for (const tg of c.targets) {
      if (!tg.alive) continue;
      const p = toScope(tg.pos.x, tg.pos.z);
      if (p.d > rangeM * 1.05) continue;
      g.fillStyle = tg.kind === 'sam' ? RED : AMBER;
      const sz = Math.max(2.5, r * 0.025);
      g.fillRect(p.x - sz, p.y - sz, sz * 2, sz * 2);
    }
    for (const o of c.obstacles) {
      if (!o.alive) continue;
      const p = toScope(o.pos.x, o.pos.z);
      if (p.d > rangeM) continue;
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.beginPath();
      g.arc(p.x, p.y, Math.max(1.5, r * 0.012), 0, TAU);
      g.fill();
    }
    for (const e of c.enemies) {
      if (!e.alive) continue;
      const p = toScope(e.pos.x, e.pos.z);
      const clamped = p.d > rangeM;
      const k = clamped ? rangeM / p.d : 1;
      const x = cx + (p.x - cx) * k * 0.96;
      const y = cy + (p.y - cy) * k * 0.96;
      g.strokeStyle = RED;
      g.fillStyle = RED;
      g.lineWidth = 2;
      const sz = Math.max(4, r * 0.05);
      g.beginPath();
      g.moveTo(x, y - sz);
      g.lineTo(x + sz, y);
      g.lineTo(x, y + sz);
      g.lineTo(x - sz, y);
      g.closePath();
      if (clamped) g.stroke();
      else g.fill();
      // Velocity stick
      const ev = toScope(e.pos.x + e.vel.x * 6, e.pos.z + e.vel.z * 6);
      if (!clamped) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(ev.x, ev.y);
        g.stroke();
      }
    }
    for (const p of c.projectiles) {
      if (p.kind !== 'emissile' && p.kind !== 'missile') continue;
      const q = toScope(p.pos.x, p.pos.z);
      if (q.d > rangeM) continue;
      g.fillStyle = p.kind === 'emissile' ? '#ffffff' : CYAN;
      g.beginPath();
      g.arc(q.x, q.y, Math.max(2, r * 0.018), 0, TAU);
      g.fill();
    }
    // Lock
    if (c.lock) {
      const lp = c.lock.type === 'air' ? c.lock.enemy.pos : c.lock.target.pos;
      const p = toScope(lp.x, lp.z);
      if (p.d < rangeM) {
        g.strokeStyle = c.lockProgress >= 1 ? RED : GREEN;
        g.lineWidth = 2;
        const sz = Math.max(7, r * 0.08);
        g.strokeRect(p.x - sz, p.y - sz, sz * 2, sz * 2);
      }
    }
  }
  // Own ship
  g.strokeStyle = CYAN;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(cx, cy - r * 0.06);
  g.lineTo(cx, cy + r * 0.05);
  g.moveTo(cx - r * 0.05, cy);
  g.lineTo(cx + r * 0.05, cy);
  g.moveTo(cx - r * 0.025, cy + r * 0.05);
  g.lineTo(cx + r * 0.025, cy + r * 0.05);
  g.stroke();
  g.restore();
  // Bezel
  g.strokeStyle = opts.mfd ? 'rgba(109,255,156,0.5)' : 'rgba(109,255,156,0.7)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(cx, cy, r, 0, TAU);
  g.stroke();
  g.fillStyle = GREEN;
  g.font = `${Math.round(r * 0.1)}px monospace`;
  g.textAlign = 'left';
  g.fillText(`${(rangeM / 1000).toFixed(0)} KM`, cx - r + 4, cy + r - r * 0.08);
}

// ───────── Cockpit panel ─────────

function bezel(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.fillStyle = '#16181a';
  g.fillRect(x - 14, y - 14, w + 28, h + 28);
  g.fillStyle = '#2a2d30';
  for (let i = 0; i < 5; i++) {
    const bx = x + (w / 5) * (i + 0.5) - 9;
    g.fillRect(bx, y - 12, 18, 9);
    g.fillRect(bx, y + h + 3, 18, 9);
    const by = y + (h / 5) * (i + 0.5) - 9;
    g.fillRect(x - 12, by, 9, 18);
    g.fillRect(x + w + 3, by, 9, 18);
  }
  g.fillStyle = '#020604';
  g.fillRect(x, y, w, h);
}

function drawAdi(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, pitch: number, roll: number) {
  g.save();
  g.beginPath();
  g.arc(cx, cy, r, 0, TAU);
  g.clip();
  g.translate(cx, cy);
  g.rotate((-roll * Math.PI) / 180);
  const off = pitch * (r / 40);
  g.fillStyle = '#2f6db3';
  g.fillRect(-r * 2, -r * 3 + off, r * 4, r * 3);
  g.fillStyle = '#6b4a2b';
  g.fillRect(-r * 2, off, r * 4, r * 3);
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-r * 2, off);
  g.lineTo(r * 2, off);
  g.stroke();
  g.lineWidth = 1.5;
  g.fillStyle = '#fff';
  g.font = `${Math.round(r * 0.13)}px monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let p = -30; p <= 30; p += 10) {
    if (!p) continue;
    const y = off - p * (r / 40);
    g.beginPath();
    g.moveTo(-r * 0.25, y);
    g.lineTo(r * 0.25, y);
    g.stroke();
    g.fillText(String(Math.abs(p)), r * 0.38, y);
  }
  g.restore();
  // Aircraft symbol
  g.strokeStyle = AMBER;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(cx - r * 0.55, cy);
  g.lineTo(cx - r * 0.18, cy);
  g.lineTo(cx - r * 0.1, cy + r * 0.1);
  g.moveTo(cx + r * 0.55, cy);
  g.lineTo(cx + r * 0.18, cy);
  g.lineTo(cx + r * 0.1, cy + r * 0.1);
  g.stroke();
  g.fillStyle = AMBER;
  g.fillRect(cx - 3, cy - 3, 6, 6);
}

function drawCompassRose(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, hdgDeg: number, bearingDeg: number | null) {
  g.save();
  g.translate(cx, cy);
  g.strokeStyle = GREEN;
  g.fillStyle = GREEN;
  g.lineWidth = 2;
  g.font = `bold ${Math.round(r * 0.16)}px monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let d = 0; d < 360; d += 5) {
    const a = ((d - hdgDeg) * Math.PI) / 180 - Math.PI / 2;
    const len = d % 30 === 0 ? 0.14 : d % 10 === 0 ? 0.09 : 0.05;
    g.beginPath();
    g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    g.lineTo(Math.cos(a) * r * (1 - len), Math.sin(a) * r * (1 - len));
    g.stroke();
    if (d % 30 === 0) {
      const lbl = d === 0 ? 'N' : d === 90 ? 'E' : d === 180 ? 'S' : d === 270 ? 'W' : String(d / 10);
      g.fillText(lbl, Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
    }
  }
  if (bearingDeg !== null) {
    const a = ((bearingDeg - hdgDeg) * Math.PI) / 180 - Math.PI / 2;
    g.strokeStyle = '#ff5ad1';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-Math.cos(a) * r * 0.55, -Math.sin(a) * r * 0.55);
    g.lineTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55);
    g.stroke();
    g.fillStyle = '#ff5ad1';
    g.beginPath();
    g.arc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 6, 0, TAU);
    g.fill();
  }
  // Lubber line
  g.fillStyle = AMBER;
  g.beginPath();
  g.moveTo(0, -r - 2);
  g.lineTo(-8, -r - 16);
  g.lineTo(8, -r - 16);
  g.fill();
  g.restore();
}

function dial(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, label: string, value: number, max: number, majors: number, valueText: string, sweep = 300) {
  g.fillStyle = '#0c0d0e';
  g.beginPath();
  g.arc(cx, cy, r + 8, 0, TAU);
  g.fill();
  g.fillStyle = '#121416';
  g.beginPath();
  g.arc(cx, cy, r, 0, TAU);
  g.fill();
  g.strokeStyle = '#e8e4d8';
  g.fillStyle = '#e8e4d8';
  g.lineWidth = 2;
  const start = (-sweep / 2 - 90) * (Math.PI / 180);
  const span = sweep * (Math.PI / 180);
  g.font = `${Math.round(r * 0.17)}px monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i <= majors * 5; i++) {
    const a = start + (i / (majors * 5)) * span;
    const major = i % 5 === 0;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
    g.lineTo(cx + Math.cos(a) * r * (major ? 0.76 : 0.85), cy + Math.sin(a) * r * (major ? 0.76 : 0.85));
    g.stroke();
    if (major) g.fillText(String(Math.round(((i / 5) * max) / majors / (max >= 1000 ? 100 : 1))), cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6);
  }
  g.font = `${Math.round(r * 0.15)}px monospace`;
  g.fillText(label, cx, cy - r * 0.32);
  g.fillStyle = AMBER;
  g.fillText(valueText, cx, cy + r * 0.42);
  const a = start + Math.max(0, Math.min(1, value / max)) * span;
  g.strokeStyle = '#ffffff';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
  g.stroke();
  g.fillStyle = '#333';
  g.beginPath();
  g.arc(cx, cy, r * 0.08, 0, TAU);
  g.fill();
}

function bearingToLock(session: FlightSession): number | null {
  const c = session.combat;
  if (!c) return null;
  const target = c.lock ? (c.lock.type === 'air' ? c.lock.enemy.pos : c.lock.target.pos) : c.clusters.find((_, ci) => c.targets.some((t) => t.cluster === ci && t.alive))?.center;
  if (!target) return null;
  const dx = target.x - session.state.pos.x;
  const dz = target.z - session.state.pos.z;
  return ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
}
export { bearingToLock };

function storesPage(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, session: FlightSession) {
  const t = session.telemetry;
  const c = session.combat;
  g.fillStyle = GREEN;
  g.font = 'bold 22px monospace';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillText('SMS / ENG', x + 14, y + 10);
  g.font = '19px monospace';
  const rows: [string, string, string][] = [];
  if (c) {
    rows.push(['GUN', String(c.ammo.gun), c.gunFiring ? AMBER : GREEN]);
    rows.push([c.loadout.missileGuided ? 'MSL' : 'RKT', String(c.ammo.missiles), GREEN]);
    rows.push(['BOMB', String(c.ammo.bombs), GREEN]);
    rows.push(['FLARE', String(c.ammo.flares), GREEN]);
    rows.push(['DMG', `${Math.round(100 - c.hp)}%`, c.hp < 40 ? RED : c.hp < 75 ? AMBER : GREEN]);
  }
  rows.push(['THR', `${Math.round(t.throttle * 100)}%${t.ab > 0.05 ? ' AB' : ''}`, t.ab > 0.05 ? AMBER : GREEN]);
  rows.push(['MACH', t.mach.toFixed(2), GREEN]);
  rows.push(['G', t.g.toFixed(1), t.g > session.aircraft.flight.gLimit * 0.9 ? RED : GREEN]);
  rows.forEach(([k, v, col], i) => {
    g.fillStyle = 'rgba(109,255,156,0.7)';
    g.fillText(k, x + 14, y + 48 + i * 27);
    g.fillStyle = col;
    g.textAlign = 'right';
    g.fillText(v, x + w - 14, y + 48 + i * 27);
    g.textAlign = 'left';
  });
  // Throttle bar
  g.strokeStyle = GREEN;
  g.strokeRect(x + w - 30, y + h - 110, 14, 96);
  g.fillStyle = t.ab > 0.05 ? AMBER : GREEN;
  g.fillRect(x + w - 28, y + h - 16 - 92 * t.throttle, 10, 92 * t.throttle);
}

/** Draw the whole instrument panel face. Canvas is 1024 × 400. */
export function drawPanel(g: CanvasRenderingContext2D, session: FlightSession) {
  const W = g.canvas.width;
  const H = g.canvas.height;
  const t = session.telemetry;
  const era = session.aircraft.era;
  // Panel base
  g.fillStyle = '#25282a';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#1d2022';
  for (let i = 0; i < 40; i++) g.fillRect(((i * 97) % W) + 2, ((i * 53) % H) + 2, 3, 3);

  const brg = bearingToLock(session);
  if (era === 'ww2' || era === 'early') {
    const r = 74;
    const xs = [W * 0.2, W * 0.4, W * 0.6, W * 0.8];
    dial(g, xs[0], H * 0.3, r, 'KNOTS', t.speedKts, era === 'ww2' ? 500 : 700, 5, `${Math.round(t.speedKts)}`);
    g.fillStyle = '#0c0d0e';
    g.beginPath();
    g.arc(xs[1], H * 0.3, r + 8, 0, TAU);
    g.fill();
    drawAdi(g, xs[1], H * 0.3, r, t.pitchDeg, t.rollDeg);
    dial(g, xs[2], H * 0.3, r, 'ALT ×100', t.altM % 10000, 10000, 10, `${Math.round(t.altM)} m`, 360);
    dial(g, xs[3], H * 0.3, r, 'RPM %', t.throttle * 100, 110, 11, `${Math.round(t.throttle * 100)}%`);
    g.fillStyle = '#0c0d0e';
    g.beginPath();
    g.arc(xs[1], H * 0.74, r + 8, 0, TAU);
    g.fill();
    drawCompassRose(g, xs[1], H * 0.74, r, t.headingDeg, brg);
    dial(g, xs[2], H * 0.74, r, 'CLIMB m/s', t.vsMs + 100, 200, 4, `${t.vsMs >= 0 ? '+' : ''}${Math.round(t.vsMs)}`);
    dial(g, xs[0], H * 0.74, r, 'G', t.g + 3, 15, 5, `${t.g.toFixed(1)} G`);
    // Ammo counter
    const c = session.combat;
    g.fillStyle = '#0a0a0a';
    g.fillRect(xs[3] - 80, H * 0.74 - 50, 160, 100);
    g.fillStyle = AMBER;
    g.font = '18px monospace';
    g.textAlign = 'left';
    g.textBaseline = 'top';
    if (c) {
      g.fillText(`GUN  ${c.ammo.gun}`, xs[3] - 70, H * 0.74 - 42);
      g.fillText(`RKT  ${c.ammo.missiles}`, xs[3] - 70, H * 0.74 - 18);
      g.fillText(`BOMB ${c.ammo.bombs}`, xs[3] - 70, H * 0.74 + 6);
      g.fillStyle = c.hp < 40 ? RED : GREEN;
      g.fillText(`DMG  ${Math.round(100 - c.hp)}%`, xs[3] - 70, H * 0.74 + 30);
    }
    return;
  }

  // Modern glass cockpit: three MFDs
  const size = 300;
  const y = (H - size) / 2 + 6;
  const xs = [W * 0.17 - size / 2, W * 0.5 - size / 2, W * 0.83 - size / 2];
  for (const x of xs) bezel(g, x, y, size, size);
  // Left: radar
  drawRadar(g, xs[0] + size / 2, y + size / 2 + 8, size / 2 - 22, session, 20000, { mfd: true });
  g.fillStyle = GREEN;
  g.font = 'bold 18px monospace';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillText('RDR', xs[0] + 10, y + 6);
  if (session.combat?.lock) {
    g.textAlign = 'right';
    g.fillStyle = session.combat.lockProgress >= 1 ? RED : GREEN;
    g.fillText(session.combat.lockProgress >= 1 ? 'LOCK' : 'TRK', xs[0] + size - 10, y + 6);
  }
  // Centre: ADI + HSI
  drawAdi(g, xs[1] + size / 2, y + size * 0.3, size * 0.25, t.pitchDeg, t.rollDeg);
  drawCompassRose(g, xs[1] + size / 2, y + size * 0.77, size * 0.19, t.headingDeg, brg);
  g.fillStyle = GREEN;
  g.font = 'bold 18px monospace';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillText(`${Math.round(t.speedKts)}KT`, xs[1] + 8, y + size * 0.6);
  g.textAlign = 'right';
  g.fillText(`${Math.round(t.altM)}M`, xs[1] + size - 8, y + size * 0.6);
  g.fillText(`${Math.round(t.headingDeg).toString().padStart(3, '0')}°`, xs[1] + size - 8, y + 6);
  // Right: stores / engine
  storesPage(g, xs[2], y, size, size, session);
  // Warning lights strip
  const c = session.combat;
  const lights: [string, boolean, string][] = [
    ['MSL', !!c && c.missileWarning > 0, RED],
    ['PULL UP', t.pullUp, RED],
    ['STALL', t.stalled, AMBER],
    ['DAMAGE', !!c && c.hp < 50, AMBER],
    ['AB', t.ab > 0.05, AMBER],
  ];
  lights.forEach(([label, on, col], i) => {
    const lx = W * 0.5 - 250 + i * 100;
    const ly = 4;
    g.fillStyle = on ? col : '#2b2b2b';
    g.fillRect(lx, ly, 92, 22);
    g.fillStyle = on ? '#000' : '#555';
    g.font = 'bold 14px monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, lx + 46, ly + 11);
  });
}
