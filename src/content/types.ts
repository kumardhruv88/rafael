export type CountryCode = 'IN' | 'UK' | 'US' | 'DE' | 'SU' | 'RU' | 'FR' | 'CN' | 'JP' | 'SE';

export type Era = 'ww2' | 'early' | 'coldwar' | 'gen4' | 'gen45' | 'gen5';

export type Role = 'fighter' | 'interceptor' | 'air-superiority' | 'multirole' | 'strike' | 'escort';

/** A lifting surface. Lengths in metres, angles in degrees. z is the root leading-edge distance aft of the nose. */
export interface SurfaceSpec {
  span: number;
  root: number;
  tip: number;
  sweep: number;
  z: number;
  y?: number;
  dihedral?: number;
  shape?: 'trapezoid' | 'elliptical';
}

export interface FinSpec {
  height: number;
  root: number;
  tip: number;
  sweep: number;
  z: number;
  y?: number;
  count: 1 | 2;
  spacing?: number;
  cant?: number;
}

/** Parameters for the procedural 3D model generator. Forward is −Z, up is +Y, 1 unit = 1 m. */
export interface ModelSpec {
  length: number;
  radius: number;
  widthScale?: number;
  heightScale?: number;
  /** Nose cone length as a fraction of total length. */
  nose: number;
  /** Fuselage radius at the tail as a fraction of max radius. */
  tailTaper: number;
  /** Lathe segments: low numbers give a faceted, stealthy look. */
  facets?: number;
  propulsion: 'prop' | 'jet';
  engines: 1 | 2;
  engineSpacing?: number;
  nozzleRadius?: number;
  propeller?: { blades: number; diameter: number };
  intake: 'none' | 'nose' | 'nose-cone' | 'side' | 'chin' | 'belly';
  canopy: { z: number; length: number; height: number; bubble?: boolean };
  wing: SurfaceSpec;
  hstab?: SurfaceSpec;
  canard?: SurfaceSpec;
  lerx?: { length: number; width: number };
  fin: FinSpec;
  wingtipMissiles?: boolean;
  paint: { base: string; accent: string; metalness?: number; roughness?: number };
}

/** Inputs for the flight model, in SI units. */
export interface FlightSpec {
  massKg: number;
  wingAreaM2: number;
  /** Total dry thrust (N) for jets. */
  thrustDryN?: number;
  /** Total afterburner thrust (N) for jets that have one. */
  thrustAbN?: number;
  /** Shaft power (W) for propeller aircraft. */
  powerW?: number;
  cd0: number;
  /** Lift-curve slope per radian. */
  clAlpha: number;
  clMax: number;
  machCrit: number;
  machDragPeak: number;
  rollRateDeg: number;
  pitchRateDeg: number;
  yawRateDeg: number;
  gLimit: number;
  /** Thrust vectoring: more pitch authority at low speed and high angle of attack. */
  tvc?: boolean;
}

export interface AircraftSpecs {
  lengthM: number;
  wingspanM: number;
  heightM: number;
  wingAreaM2: number;
  emptyKg: number;
  maxTakeoffKg: number;
  engines: string;
  maxSpeed: string;
  ceilingM: number;
  rangeKm: number;
  armament: string;
}

export interface Aircraft {
  id: string;
  name: string;
  nickname?: string;
  manufacturer: string;
  countries: CountryCode[];
  /** Whose national markings the model wears. */
  markings: CountryCode;
  era: Era;
  roles: Role[];
  firstFlight: number;
  status: 'in-service' | 'retired';
  indianService?: { branch: 'IAF' | 'RIAF' | 'Indian Navy'; serviceName?: string; from: number; to?: number };
  specs: AircraftSpecs;
  flight: FlightSpec;
  model: ModelSpec;
  summary: string;
  history: string[];
  trivia: string[];
  sources: string[];
}

export interface CourseDef {
  id: string;
  name: string;
  description: string;
  seed: number;
  gates: number;
  /** Starting map position (m). */
  start: [number, number];
  clearanceM: [number, number];
  spacingM: [number, number];
  maxTurnDeg: number;
  gateRadiusM: number;
  difficulty: 1 | 2 | 3;
}
