// Pace and forgiveness report: how long a night takes, and what happens to players who don't read.
// `SCRIPTS=1 N=1 npx vitest run pace`. PLAYER=all|coach|half|random, D=story|standard|nightmare.
import { it } from 'vitest';
import { buildContent, HEROINES, KILLERS, LOCATIONS } from '../src/content/registry';
import { check, dispatch, itemDef, newGame, walkNeighbors } from '../src/engine/rules';
import { botAction } from '../src/engine/bot';
import type { Action, Content, Difficulty, GameState } from '../src/engine/types';

const hash = (str: string) => {
  let x = 2166136261;
  for (let i = 0; i < str.length; i++) x = Math.imul(x ^ str.charCodeAt(i), 16777619);
  return x >>> 0;
};
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Everything that would be lit up on screen right now: what a thumb could land on. */
export function legal(c: Content, s: GameState): Action[] {
  const h = s.heroine;
  const p = s.pending;
  const out: Action[] = [];
  const add = (a: Action) => check(c, s, a).ok && out.push(a);
  if (p?.kind === 'move') {
    for (const to of walkNeighbors(c, s, h.loc)) add({ type: 'step', to });
    add({ type: 'stopMove' });
  } else if (p?.kind === 'roll') {
    add({ type: 'resolveRoll' });
    const r = s.rolling!;
    if (h.hand.length >= 2) r.dice.forEach((v, i) => v >= 3 && v <= 4 && !r.converted.includes(i) && add({ type: 'convert', die: i, discard: [h.hand[0].uid, h.hand[1].uid] }));
  } else if (p?.kind === 'search') add({ type: 'keep', picks: p.drawn.slice(0, p.keep).map((_, i) => i) });
  else if (p?.kind === 'reaction') {
    for (const x of h.hand) add({ type: 'react', uid: x.uid });
    add({ type: 'takeHit' });
  } else if (p?.kind === 'aim') {
    add({ type: 'aim', at: 'killer' });
    add({ type: 'aim', at: 'minions' });
  } else if (s.phase === 'action') {
    for (const x of h.hand) add({ type: 'playCard', uid: x.uid });
    for (const x of h.hand) add({ type: 'discardForNerve', uid: x.uid });
    for (const x of [...h.items, ...h.pack]) if (itemDef(c, x.id).use) add({ type: 'useItem', uid: x.uid });
    add({ type: 'useAbility' });
    add({ type: 'ruleAct' });
    add({ type: 'answer' });
    add({ type: 'endAction' });
  } else if (s.phase === 'planning') {
    for (const d of c.actions) add({ type: 'buy', id: d.id });
    add({ type: 'endPlanning' });
  } else add({ type: 'endUpkeep' });
  return out;
}

/** Seconds a person spends on each click (reading, deciding, the animation after). Rough, but the same before and after a change. */
const SECS: Record<string, number> = { playCard: 6, step: 2.5, stopMove: 1.5, resolveRoll: 4, convert: 5, keep: 5, react: 7, takeHit: 3, aim: 4, useItem: 5, useAbility: 4, ruleAct: 4, answer: 4, buy: 4.5, endAction: 2.5, endPlanning: 3, endUpkeep: 7, discardForNerve: 2.5, ready: 3, stow: 3 };
const HIS_TURN = 5; // the replay

const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] ?? 0;

it('pace', () => {
  const N = Number(process.env.N ?? 1);
  const D = (process.env.D ?? 'standard') as Difficulty;
  const players = (process.env.PLAYER ?? 'all') === 'all' ? ['coach', 'half', 'random'] : [process.env.PLAYER!];
  for (const who of players) {
    let won = 0, games = 0, finale = 0, saved = 0, dmg = 0, firstWound = 0;
    const mins: number[] = [], turns: number[] = [], clicks: number[] = [], winMins: number[] = [];
    const kinds: Record<string, number> = {};
    const cards: Record<string, number> = {};
    for (const l of LOCATIONS)
      for (const k of KILLERS)
        for (const h of HEROINES)
          for (let i = 1; i <= N; i++) {
            const c = buildContent(l.id, k.id, h.id);
            const seed = hash(`${l.id}|${k.id}|${h.id}|${i}`);
            const r = rng(seed ^ 0x5bd1e995);
            let s = newGame(c, seed, D);
            let secs = 25; // the pick, the intro
            let n = 0;
            while (!s.outcome && n < 5000) {
              let a: Action = botAction(c, s);
              if (who === 'random' || (who === 'half' && r() < 0.5)) {
                const xs = legal(c, s);
                if (xs.length) a = xs[Math.floor(r() * xs.length)];
              }
              let next = dispatch(c, s, a);
              if (next === s) {
                const xs = legal(c, s);
                a = xs[Math.floor(r() * xs.length)];
                next = dispatch(c, s, a);
                if (next === s) throw new Error(`stalled ${s.phase} ${s.pending?.kind} ${a?.type}`);
              }
              if (a.type === 'buy') cards[a.id] = (cards[a.id] ?? 0) + 1;
              kinds[a.type] = (kinds[a.type] ?? 0) + 1;
              secs += (SECS[a.type] ?? 3) + (a.type === 'endPlanning' ? HIS_TURN : 0);
              s = next;
              n++;
            }
            games++;
            if (s.outcome === 'slain') { won++; winMins.push(secs / 60); }
            if (s.killer.finale) finale++;
            saved += s.saved;
            dmg += s.killer.maxHealth - s.killer.health;
            mins.push(secs / 60); turns.push(s.round); clicks.push(n);
          }
    const total = Object.values(cards).reduce((a, b) => a + b, 0);
    const top = Object.entries(cards).sort((a, b) => b[1] - a[1]).map(([id, v]) => `${id.slice(3)} ${Math.round((v / total) * 100)}`).join(' · ');
    console.log(`\n${who.toUpperCase()} (${D}, ${games} games): win ${Math.round((won / games) * 100)}% · finale ${Math.round((finale / games) * 100)}% · saved ${(saved / games).toFixed(1)}
turns p10/50/90 ${q(turns, 0.1)}/${q(turns, 0.5)}/${q(turns, 0.9)} · clicks ${q(clicks, 0.1)}/${q(clicks, 0.5)}/${q(clicks, 0.9)} · minutes ${q(mins, 0.1).toFixed(0)}/${q(mins, 0.5).toFixed(0)}/${q(mins, 0.9).toFixed(0)} · wins ${q(winMins, 0.5).toFixed(0)} min
per game: ${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([t, v]) => `${t} ${(v / games).toFixed(1)}`).join(' · ')}
buys %: ${top}`);
  }
}, 1800000);
