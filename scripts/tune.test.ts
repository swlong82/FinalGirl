// Balance spread: win rate of the careful bot per killer, location, heroine, twist and upgrade.
// `SCRIPTS=1 PART=0 PARTS=4 npx vitest run tune` plays a quarter of the nights (run the parts side by side).
import { it } from 'vitest';
import { buildContent, HEROINES, KILLERS, LOCATIONS } from '../src/content/registry';
import { dispatch, newGame } from '../src/engine/rules';
import { simulate } from '../src/engine/bot';
import { twists } from '../src/content/twists';
import type { Difficulty } from '../src/engine/types';

/** FNV-1a: every (location, killer, heroine, run) gets its own independent seed. */
const hash = (str: string) => {
  let x = 2166136261;
  for (let i = 0; i < str.length; i++) x = Math.imul(x ^ str.charCodeAt(i), 16777619);
  return x >>> 0;
};

it('tune', () => {
  const N = Number(process.env.N ?? 1);
  const D = (process.env.D ?? 'standard') as Difficulty;
  const part = Number(process.env.PART ?? 0);
  const parts = Number(process.env.PARTS ?? 1);
  const off = Number(process.env.SEED ?? 0);
  const w: Record<string, [number, number]> = {};
  const add = (k: string, won: boolean) => {
    const r = (w[k] ??= [0, 0]);
    r[0] += won ? 1 : 0;
    r[1]++;
  };
  let ix = 0;
  for (let i = 1; i <= N; i++)
    for (const l of LOCATIONS)
      for (const k of KILLERS)
        for (const h of HEROINES) {
          if (ix++ % parts !== part) continue;
          const c = buildContent(l.id, k.id, h.id);
          const s = simulate(c, newGame(c, hash(`${l.id}|${k.id}|${h.id}|${i + off}`), D, 'adverse', { twists: twists.map((t) => t.id) }), dispatch);
          const won = s.outcome === 'slain';
          add('ALL', won);
          add(`K ${k.id.replace('the-', '')}`, won);
          add(`L ${l.id.split('-')[0]}`, won);
          add(`H ${h.id}`, won);
          add(`T ${s.twist}`, won);
          for (const p of s.heroine.perks) add(`P ${p}`, won);
        }
  console.log('RAW ' + JSON.stringify(w));
}, 1800000);
