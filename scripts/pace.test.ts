// Pace and forgiveness report: how long a night takes, and what happens to players who don't read.
// `SCRIPTS=1 npx vitest run pace`. PLAYER=all|coach|half|random, D=story|standard|nightmare,
// STRIDE=1 plays every pairing with every heroine (default: every 5th). HP=1.2 scales his health.
import { it } from 'vitest';
import { buildContent, HEROINES, KILLERS, LOCATIONS } from '../src/content/registry';
import { ACT_BLOODLUST, ACT_TURNS, BARS, DIFFICULTY, KNOCK_TOUGHER, PERK_AT, dispatch, legalActions, newGame } from '../src/engine/rules';
import { botAction } from '../src/engine/bot';
import type { Action, Difficulty } from '../src/engine/types';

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

/**
 * Seconds per click and per decision, for someone at an ordinary pace. A model, not a stopwatch:
 * the game records real play time too (Box Office), and that is the number to trust.
 */
const SECS: Record<string, number> = { step: 3, hit: 5, search: 3, playCard: 6, push: 4, resolveRoll: 3, keep: 6, react: 8, takeHit: 3, useItem: 6, useAbility: 4, ruleAct: 4, answer: 4, endTurn: 3 };
const TURN = 25; // looking at the map, making a plan
const HIS_TURN = 14; // the replay and the summary
const PICK = { card: 9, perk: 15 };

const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] ?? 0;

it('pace', () => {
  const N = Number(process.env.N ?? 1);
  const D = (process.env.D ?? 'standard') as Difficulty;
  const players = (process.env.PLAYER ?? 'all') === 'all' ? ['coach', 'half', 'random'] : [process.env.PLAYER!];
  const stride = Number(process.env.STRIDE ?? 5);
  const hp = Number(process.env.HP ?? 1);
  if (hp !== 1) for (const k of KILLERS) k.health = Math.round(k.health * hp);
  const set = (env: string, arr: number[]) => process.env[env] && arr.splice(0, arr.length, ...JSON.parse(process.env[env]!));
  set('BARS', BARS);
  set('TURNS', ACT_TURNS);
  set('PERKS', PERK_AT);
  set('BLOOD', ACT_BLOODLUST);
  set('KNOCK', KNOCK_TOUGHER);
  if (process.env.DM) Object.assign(DIFFICULTY[D], JSON.parse(process.env.DM));
  for (const who of players) {
    let ix = 0;
    const kd = [0, 0];
    let atk = 0, left = 0;
    const ends: Record<string, number> = {};
    let won = 0, games = 0, finale = 0, saved = 0, perks = 0, slain = 0, act2 = 0;
    const mins: number[] = [], turns: number[] = [], clicks: number[] = [], winMins: number[] = [];
    const kinds: Record<string, number> = {};
    const cards: Record<string, number> = {};
    for (const l of LOCATIONS)
      for (const k of KILLERS)
        for (const h of HEROINES)
          for (let i = 1; i <= N; i++) {
            if (ix++ % stride) continue;
            const c = buildContent(l.id, k.id, h.id);
            const seed = hash(`${l.id}|${k.id}|${h.id}|${i}`);
            const r = rng(seed ^ 0x5bd1e995);
            let s = newGame(c, seed, D);
            let secs = 60; // the pick, the intro, the first look at the map
            let n = 0;
            while (!s.outcome && n < 5000) {
              let a: Action = botAction(c, s);
              if (who === 'random' || (who === 'half' && r() < 0.5)) {
                const xs = legalActions(c, s);
                if (xs.length) a = xs[Math.floor(r() * xs.length)];
              }
              const next = dispatch(c, s, a);
              if (next === s) throw new Error(`stalled ${s.phase} ${s.pending?.kind} ${a?.type}`);
              const offer = s.pending?.kind === 'offer' ? s.pending : undefined;
              if (a.type === 'pick' && offer?.of === 'card' && offer.ids[a.i]) cards[offer.ids[a.i]] = (cards[offer.ids[a.i]] ?? 0) + 1;
              if (a.type === 'pick') secs += PICK[offer!.of];
              if (next.round > s.round) secs += TURN;
              if (next.fx.some((f) => f.t === 'knockdown')) kd[next.act - 1]++;
              atk += next.fx.filter((f) => f.t === 'kstrike').length;
              kinds[a.type] = (kinds[a.type] ?? 0) + 1;
              secs += (SECS[a.type] ?? 0) + (a.type === 'endTurn' ? HIS_TURN : 0);
              s = next;
              n++;
            }
            games++;
            if (s.outcome === 'slain') { won++; winMins.push(secs / 60); }
            if (s.outcome === 'died' && s.act === 3) left += (s.killer.health + s.killer.powerHealth) / s.killer.maxHealth;
            if (s.outcome === 'died') ends[`act${s.act}`] = (ends[`act${s.act}`] ?? 0) + 1;
            if (s.killer.finale) finale++;
            if (s.act >= 2) act2++;
            saved += s.saved;
            slain += s.slain;
            perks += s.heroine.perks.length;
            mins.push(secs / 60); turns.push(s.round); clicks.push(n);
          }
    const total = Object.values(cards).reduce((a, b) => a + b, 0);
    const top = Object.entries(cards).sort((a, b) => b[1] - a[1]).map(([id, v]) => `${id} ${Math.round((v / total) * 100)}`).join(' · ');
    console.log(`\n${who.toUpperCase()} (${D}, ${games} games): win ${Math.round((won / games) * 100)}% · act 2 ${Math.round((act2 / games) * 100)}% · finale ${Math.round((finale / games) * 100)}% · saved ${(saved / games).toFixed(1)} · slain ${(slain / games).toFixed(1)} · upgrades ${(perks / games).toFixed(1)}
turns p10/50/90 ${q(turns, 0.1)}/${q(turns, 0.5)}/${q(turns, 0.9)} · clicks ${q(clicks, 0.1)}/${q(clicks, 0.5)}/${q(clicks, 0.9)} · minutes ${q(mins, 0.1).toFixed(0)}/${q(mins, 0.5).toFixed(0)}/${q(mins, 0.9).toFixed(0)} · wins ${q(winMins, 0.5).toFixed(0)} min · died ${JSON.stringify(ends)} · knocked down I ${Math.round((kd[0] / games) * 100)}% II ${Math.round((kd[1] / games) * 100)}% · his attacks ${(atk / games).toFixed(1)} · bar left when she dies ${Math.round((left / Math.max(1, ends.act3 ?? 0)) * 100)}%
per game: ${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([t, v]) => `${t} ${(v / games).toFixed(1)}`).join(' · ')}
picks %: ${top}`);
  }
}, 1800000);
