import type { CourseDef } from './types';

export const COURSES: CourseDef[] = [
  {
    id: 'valley-run',
    name: 'Valley Run',
    description: 'A gentle course along river valleys. A good first sortie for any aircraft.',
    seed: 7,
    gates: 10,
    start: [0, 0],
    clearanceM: [260, 420],
    spacingM: [1800, 2400],
    maxTurnDeg: 28,
    gateRadiusM: 90,
    difficulty: 1,
  },
  {
    id: 'ridge-line',
    name: 'Ridge Line',
    description: 'Tighter gates that hug the ridges. Watch your altitude.',
    seed: 23,
    gates: 14,
    start: [12000, -6000],
    clearanceM: [160, 320],
    spacingM: [1500, 2100],
    maxTurnDeg: 40,
    gateRadiusM: 65,
    difficulty: 2,
  },
  {
    id: 'himalayan-circuit',
    name: 'High Circuit',
    description: 'Fast, low and unforgiving, through the high peaks. Gold takes an ace.',
    seed: 91,
    gates: 18,
    start: [-18000, 9000],
    clearanceM: [110, 240],
    spacingM: [1300, 1900],
    maxTurnDeg: 52,
    gateRadiusM: 48,
    difficulty: 3,
  },
];

export const COURSE_BY_ID: Record<string, CourseDef> = Object.fromEntries(COURSES.map((c) => [c.id, c]));
