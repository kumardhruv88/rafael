export const G0 = 9.80665;
export const RHO0 = 1.225;

/** Air density (kg/m³) using an exponential approximation of the ISA. */
export function airDensity(altitudeM: number): number {
  return RHO0 * Math.exp(-Math.max(0, altitudeM) / 8500);
}

/** Speed of sound (m/s): linear lapse up to the tropopause, then constant. */
export function speedOfSound(altitudeM: number): number {
  return Math.max(295.1, 340.3 - 0.0041 * Math.max(0, altitudeM));
}

export const MS_TO_KTS = 1.943844;
