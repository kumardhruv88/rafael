import type { Aircraft } from '../../content/types';

export interface Loadout {
  /** Display name of the gun armament. */
  gunName: string;
  /** Rounds carried. */
  gunRounds: number;
  /** Rounds per second while the trigger is held. */
  gunRate: number;
  /** Muzzle velocity, m/s. */
  gunVelocity: number;
  /** Air-to-ground missiles or rockets. */
  missileName: string;
  missiles: number;
  /** Guided missiles home on the locked target; unguided rockets fly straight. */
  missileGuided: boolean;
  bombName: string;
  bombs: number;
  flares: number;
}

/**
 * Era-typical loadout. Names are generic store types, not a claim about any one airframe's
 * certified stores.
 */
export function loadoutFor(a: Aircraft): Loadout {
  switch (a.era) {
    case 'ww2':
      return {
        gunName: a.specs.armament.split(',')[0].trim(),
        gunRounds: 1200,
        gunRate: 40,
        gunVelocity: 850,
        missileName: 'RP-3 rocket',
        missiles: a.id === 'bf109g' ? 0 : 4,
        missileGuided: false,
        bombName: '250 kg bomb',
        bombs: 2,
        flares: 0,
      };
    case 'early':
      return {
        gunName: a.specs.armament.split(',')[0].trim(),
        gunRounds: 600,
        gunRate: 30,
        gunVelocity: 900,
        missileName: 'FFAR rocket',
        missiles: 8,
        missileGuided: false,
        bombName: '500 lb bomb',
        bombs: 2,
        flares: 0,
      };
    case 'coldwar':
      return {
        gunName: 'Cannon',
        gunRounds: 500,
        gunRate: 50,
        gunVelocity: 1000,
        missileName: 'AGM guided missile',
        missiles: 4,
        missileGuided: true,
        bombName: '500 kg bomb',
        bombs: 4,
        flares: 30,
      };
    default:
      return {
        gunName: 'Cannon',
        gunRounds: 500,
        gunRate: 60,
        gunVelocity: 1050,
        missileName: 'AGM guided missile',
        missiles: a.era === 'gen5' ? 4 : 6,
        missileGuided: true,
        bombName: 'Precision bomb',
        bombs: a.era === 'gen5' ? 4 : 6,
        flares: 60,
      };
  }
}
