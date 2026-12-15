/** Screen-space HUD data computed in the render loop (where the camera is known) and read by the HTML HUD. */
export interface ScreenPoint {
  x: number;
  y: number;
  on: boolean;
}

export interface HudMarker extends ScreenPoint {
  /** Direction to an off-screen marker, radians (0 = up, clockwise). */
  edgeAngle: number;
  kind: 'air' | 'ground' | 'sam';
  dist: number;
  locked: boolean;
  label: string;
}

export interface HudFrame {
  w: number;
  h: number;
  pxPerDeg: number;
  fpm: ScreenPoint;
  gun: ScreenPoint;
  ccip: ScreenPoint & { valid: boolean; timeS: number };
  lock: (ScreenPoint & { edgeAngle: number; progress: number; dist: number; name: string; closure: number }) | null;
  markers: HudMarker[];
  markerCount: number;
  cockpit: boolean;
  /** Head look is off-centre (hide the conformal ladder). */
  looking: boolean;
}

export const MAX_MARKERS = 32;

export function createHudFrame(): HudFrame {
  return {
    w: 1,
    h: 1,
    pxPerDeg: 10,
    fpm: { x: 0, y: 0, on: false },
    gun: { x: 0, y: 0, on: false },
    ccip: { x: 0, y: 0, on: false, valid: false, timeS: 0 },
    lock: null,
    markers: Array.from({ length: MAX_MARKERS }, () => ({ x: 0, y: 0, on: false, edgeAngle: 0, kind: 'ground' as const, dist: 0, locked: false, label: '' })),
    markerCount: 0,
    cockpit: true,
    looking: false,
  };
}
