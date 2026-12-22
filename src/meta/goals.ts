// Goals and what they unlock. Pure functions over the list of finished nights (kept in the
// browser), so there is nothing to sync and nothing to lose track of: what is unlocked is
// worked out from what has been done. Heroines, killers and maps are open from the start.
import { FEATURES, HEROINES, KILLERS, LOCATIONS } from '../content/registry';
import { perks } from '../content/perks';
import { KEEPSAKES, twists, type Keepsake } from '../content/twists';
import { DIFFICULTY } from '../engine/rules';
import type { Difficulty, TwistDef } from '../engine/types';

/** One finished night. Fields after `slain` are new in v2.0; older nights don't have them. */
export interface GameRecord {
  at: number;
  heroine: string;
  killer: string;
  location: string;
  difficulty: Difficulty;
  outcome: string;
  score: number;
  saved: number;
  slain: number;
  turns?: number;
  act?: number;
  perks?: string[];
  twist?: string;
  daily?: string;
  ms?: number; // time actually spent playing
  breaths?: number; // last breaths used
  clean1?: boolean;
  knock1?: boolean;
}

export interface GoalDef {
  id: string;
  name: string;
  text: string;
  /** How far along: done when it reaches `of`. */
  of: number;
  count: (all: GameRecord[]) => number;
}

const wins = (all: GameRecord[]) => all.filter((r) => r.outcome === 'slain');
const some = (all: GameRecord[], f: (r: GameRecord) => boolean) => (all.some(f) ? 1 : 0);
const best = (all: GameRecord[], f: (r: GameRecord) => number) => all.reduce((n, r) => Math.max(n, f(r)), 0);
const family = (r: GameRecord) => {
  const n: Record<string, number> = {};
  for (const id of r.perks ?? []) {
    const f = perks.find((p) => p.id === id)?.family;
    if (f) n[f] = (n[f] ?? 0) + 1;
  }
  return Math.max(0, ...Object.values(n));
};
/** Days in a row with a Daily Night, ending on the last one played. */
export function dailyStreak(all: GameRecord[]): number {
  const days = [...new Set(all.filter((r) => r.daily).map((r) => r.daily!))].sort().reverse();
  let n = days.length ? 1 : 0;
  while (n < days.length && Date.parse(days[n - 1]) - Date.parse(days[n]) === 86400000) n++;
  return n;
}

export const GOALS: GoalDef[] = [
  { id: 'save-5', name: 'Good Neighbor', text: 'Save 5 people in one night.', of: 5, count: (a) => best(a, (r) => r.saved) },
  { id: 'finale-3', name: 'Stay for the Ending', text: 'Reach the Finale 3 times.', of: 3, count: (a) => a.filter((r) => (r.act ?? 0) >= 3).length },
  { id: 'knockdown-early', name: 'Early Lead', text: 'Knock him down in Act One.', of: 1, count: (a) => some(a, (r) => !!r.knock1) },
  { id: 'unhurt-act', name: 'Not a Scratch', text: 'Finish Act One without losing any health.', of: 1, count: (a) => some(a, (r) => !!r.clean1) },
  { id: 'first-win', name: 'Roll Credits', text: 'Win a night.', of: 1, count: (a) => wins(a).length },
  { id: 'save-8', name: 'Everybody Out', text: 'Save 8 people in one night.', of: 8, count: (a) => best(a, (r) => r.saved) },
  { id: 'one-family', name: 'Specialist', text: 'End a night with 4 upgrades from one family.', of: 4, count: (a) => best(a, family) },
  { id: 'win-midnight', name: 'Midnight Movie', text: 'Win on Midnight Show.', of: 1, count: (a) => some(wins(a), (r) => r.difficulty !== 'story') },
  { id: 'save-10', name: 'No One Left Behind', text: 'Save 10 people in one night.', of: 10, count: (a) => best(a, (r) => r.saved) },
  { id: 'three-killers', name: 'Repeat Offender', text: 'Beat 3 different killers.', of: 3, count: (a) => new Set(wins(a).map((r) => r.killer)).size },
  { id: 'no-breath', name: 'Untouchable', text: 'Win without needing a last breath.', of: 1, count: (a) => some(wins(a), (r) => r.breaths === 0) },
  { id: 'daily-3', name: 'Regular', text: 'Play the Daily Night 3 days in a row.', of: 3, count: dailyStreak },
  { id: 'all-heroines', name: 'Ensemble Cast', text: 'Win with 6 different heroines.', of: 6, count: (a) => new Set(wins(a).map((r) => r.heroine)).size },
  { id: 'all-killers', name: 'Franchise', text: `Beat all ${KILLERS.length} killers.`, of: KILLERS.length, count: (a) => new Set(wins(a).map((r) => r.killer)).size },
  { id: 'win-nightmare', name: 'Last One Standing', text: 'Win on Nightmare.', of: 1, count: (a) => some(wins(a), (r) => r.difficulty === 'nightmare') },
];

export const goalDone = (g: GoalDef, all: GameRecord[]) => g.count(all) >= g.of;
export const doneIds = (all: GameRecord[]) => new Set(GOALS.filter((g) => goalDone(g, all)).map((g) => g.id));

/** What a goal unlocks, in words: "Twist: Bad Company". */
export function rewardsOf(id: string): string[] {
  return [...twists.filter((t) => t.unlock === id).map((t) => `Twist: ${t.name}`), ...KEEPSAKES.filter((k) => k.unlock === id).map((k) => `Keepsake: ${k.name}`)];
}
/** Twists in tonight's draw. */
export function openTwists(all: GameRecord[]): TwistDef[] {
  const done = doneIds(all);
  return twists.filter((t) => !t.unlock || done.has(t.unlock));
}
export function openKeepsakes(all: GameRecord[]): Keepsake[] {
  const done = doneIds(all);
  return KEEPSAKES.filter((k) => !k.unlock || done.has(k.unlock));
}
/** Goals the last night finished. */
export function newlyDone(all: GameRecord[]): GoalDef[] {
  const before = doneIds(all.slice(0, -1));
  return GOALS.filter((g) => !before.has(g.id) && goalDone(g, all));
}

// ── The Daily Night: the same night for everyone, worked out from the date ──
const hash = (str: string) => {
  let x = 2166136261;
  for (let i = 0; i < str.length; i++) x = Math.imul(x ^ str.charCodeAt(i), 16777619);
  return x >>> 0;
};
export interface Daily {
  date: string; // YYYY-MM-DD, the player's own day
  seed: number;
  killer: string;
  location: string;
  heroine: string;
  twist: string;
}
export function dailyNight(date: string): Daily {
  const at = <T>(what: string, xs: T[]) => xs[hash(`${date}|${what}`) % xs.length];
  const f = at('feature', FEATURES);
  // Half the days are a feature as billed, half are a mix nobody advertised.
  const mix = hash(`${date}|mix`) % 2 === 0;
  return { date, seed: hash(`${date}|seed`), killer: mix ? at('killer', KILLERS).id : f.killer, location: mix ? at('location', LOCATIONS).id : f.location, heroine: at('heroine', HEROINES).id, twist: at('twist', twists).id };
}
export function today(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
/** Same night, two ways to play it. Two, so a shared result still means something. */
export const DAILY_MODES: Difficulty[] = ['story', 'standard'];
/** The first finish of the day counts, on either; later tries are practice. */
export const dailyResult = (all: GameRecord[], date: string) => all.find((r) => r.daily === date);

export function shareText(r: GameRecord, stars: number): string {
  const killer = KILLERS.find((k) => k.id === r.killer)!;
  const heroine = HEROINES.find((h) => h.id === r.heroine)!;
  const acts = [1, 2, 3].map((n) => (r.outcome === 'slain' || (r.act ?? 1) > n ? '🟩' : (r.act ?? 1) === n ? '🟥' : '⬛')).join('');
  return [
    `LAST LIGHT · ${r.daily ? `Daily ${r.daily}` : 'My night'} · ${DIFFICULTY[r.difficulty].label}`,
    `${heroine.name.split(' ')[0]} vs ${killer.name}`,
    `${acts} ${r.outcome === 'slain' ? `survived in ${r.turns} turns` : `fell in Act ${['One', 'Two', 'Three'][(r.act ?? 1) - 1]}`}`,
    `${'★'.repeat(stars)}${'☆'.repeat(5 - stars)} · ${r.saved} saved`,
  ].join('\n');
}
