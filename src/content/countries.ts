import type { CountryCode } from './types';

export type Marking =
  | { kind: 'rings'; colors: string[] } // outer → inner
  | { kind: 'star'; fill: string; ring?: string }
  | { kind: 'cross'; fill: string; outline: string };

export const COUNTRIES: Record<CountryCode, { name: string; flag: string; marking: Marking }> = {
  IN: { name: 'India', flag: '🇮🇳', marking: { kind: 'rings', colors: ['#FF9933', '#FFFFFF', '#138808'] } },
  UK: { name: 'United Kingdom', flag: '🇬🇧', marking: { kind: 'rings', colors: ['#1f3b73', '#ffffff', '#c8102e'] } },
  US: { name: 'United States', flag: '🇺🇸', marking: { kind: 'star', fill: '#ffffff', ring: '#1f3b73' } },
  DE: { name: 'Germany', flag: '🇩🇪', marking: { kind: 'cross', fill: '#111111', outline: '#ffffff' } },
  SU: { name: 'Soviet Union', flag: '☭', marking: { kind: 'star', fill: '#c8102e' } },
  RU: { name: 'Russia', flag: '🇷🇺', marking: { kind: 'star', fill: '#c8102e', ring: '#1f3b73' } },
  FR: { name: 'France', flag: '🇫🇷', marking: { kind: 'rings', colors: ['#c8102e', '#ffffff', '#1f3b73'] } },
  CN: { name: 'China', flag: '🇨🇳', marking: { kind: 'star', fill: '#c8102e', ring: '#f5d000' } },
  JP: { name: 'Japan', flag: '🇯🇵', marking: { kind: 'rings', colors: ['#ffffff', '#bc002d'] } },
  SE: { name: 'Sweden', flag: '🇸🇪', marking: { kind: 'rings', colors: ['#005293', '#fecb00'] } },
};
