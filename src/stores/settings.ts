import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { FlightAssist } from '../game/sim/flightModel';

export type Quality = 'low' | 'medium' | 'high';

interface SettingsState {
  aircraftId: string;
  assist: FlightAssist;
  quality: Quality;
  invertPitch: boolean;
  setAircraft: (id: string) => void;
  setAssist: (a: FlightAssist) => void;
  setQuality: (q: Quality) => void;
  setInvertPitch: (v: boolean) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      aircraftId: 'su30mki',
      assist: 'arcade',
      quality: 'medium',
      invertPitch: false,
      setAircraft: (aircraftId) => set({ aircraftId }),
      setAssist: (assist) => set({ assist }),
      setQuality: (quality) => set({ quality }),
      setInvertPitch: (invertPitch) => set({ invertPitch }),
    }),
    { name: 'vayu-settings', version: 1 },
  ),
);
