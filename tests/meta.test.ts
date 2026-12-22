import { describe, expect, it } from 'vitest';
import { buildContent, HEROINES, KILLERS, LOCATIONS } from '../src/content/registry';
import { dispatch, legalActions, newGame } from '../src/engine/rules';
import { botAction, think } from '../src/engine/bot';
import { twists, KEEPSAKES } from '../src/content/twists';
import { DAILY_MODES, dailyNight, dailyResult, dailyStreak, GOALS, goalDone, newlyDone, openKeepsakes, openTwists, rewardsOf, shareText, today, type GameRecord } from '../src/meta/goals';
import { dueLesson, LESSONS } from '../src/ui/lessons';

const rec = (r: Partial<GameRecord> = {}): GameRecord => ({ at: 1, heroine: 'rosa', killer: 'the-projectionist', location: 'holloway-drive-in', difficulty: 'story', outcome: 'died', score: 0, saved: 0, slain: 0, turns: 12, act: 2, perks: [], ...r });

describe('goals and unlocks', () => {
  it('nothing is locked that a first night needs: 6 twists and a keepsake from the start', () => {
    expect(openTwists([]).length).toBe(6);
    expect(openKeepsakes([]).map((k) => k.id)).toEqual(['none', 'photo']);
  });
  it('every lock has a goal that opens it', () => {
    const ids = new Set(GOALS.map((g) => g.id));
    for (const x of [...twists, ...KEEPSAKES]) if (x.unlock) expect(ids.has(x.unlock), x.id).toBe(true);
    expect(GOALS.filter((g) => rewardsOf(g.id).length).length).toBeGreaterThanOrEqual(10);
  });
  it('a night that saves 5 opens its twist, once', () => {
    const all = [rec({ saved: 5 })];
    expect(newlyDone(all).map((g) => g.id)).toContain('save-5');
    expect(openTwists(all).length).toBe(7);
    expect(newlyDone([...all, rec({ saved: 6 })]).map((g) => g.id)).not.toContain('save-5');
  });
  it('everything can be done, and nights from before v2.0 still count', () => {
    const old = { at: 1, heroine: 'rosa', killer: 'the-projectionist', location: 'x', difficulty: 'standard', outcome: 'slain', score: 9, saved: 8, slain: 1 } as GameRecord;
    expect(newlyDone([old]).map((g) => g.id)).toEqual(expect.arrayContaining(['first-win', 'save-5', 'save-8', 'win-midnight']));
    const all = Array.from({ length: 12 }, (_, i) =>
      rec({ outcome: 'slain', difficulty: 'nightmare', saved: 10, act: 3, breaths: 0, clean1: true, knock1: true, heroine: HEROINES[i].id, killer: KILLERS[i % 10].id, perks: ['heavy-hands', 'one-two', 'payback', 'big-finish'], daily: `2026-12-${String(i + 1).padStart(2, '0')}` }),
    );
    for (const g of GOALS) expect(goalDone(g, all), g.id).toBe(true);
  });
});

describe('the Daily Night', () => {
  it('is the same for everyone on a date, and different the next day', () => {
    const a = dailyNight('2026-12-22');
    expect(dailyNight('2026-12-22')).toEqual(a);
    const week = new Set(Array.from({ length: 14 }, (_, i) => JSON.stringify({ ...dailyNight(`2026-12-${10 + i}`), date: '' })));
    expect(week.size).toBe(14);
    for (let i = 1; i < 28; i++) {
      const d = dailyNight(`2027-02-${String(i).padStart(2, '0')}`);
      expect(HEROINES.some((h) => h.id === d.heroine) && KILLERS.some((k) => k.id === d.killer) && LOCATIONS.some((l) => l.id === d.location) && twists.some((t) => t.id === d.twist)).toBe(true);
    }
    expect(today(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  it('counts the first try and the days in a row, across a month end', () => {
    const all = [rec({ daily: '2026-11-29' }), rec({ daily: '2026-11-30', saved: 1 }), rec({ daily: '2026-11-30', saved: 9 }), rec({ daily: '2026-12-01' })];
    expect(dailyStreak(all)).toBe(3);
    expect(dailyResult(all, '2026-11-30')?.saved).toBe(1);
    expect(dailyStreak([rec({ daily: '2026-12-01' }), rec({ daily: '2026-12-03' })])).toBe(1);
  });
  it('the share line names nothing private', () => {
    const t = shareText(rec({ daily: '2026-12-22', outcome: 'slain', turns: 17, saved: 9 }), 4);
    expect(t).toContain('Daily 2026-12-22');
    expect(t).toContain('★★★★☆');
    expect(t.split('\n').length).toBe(4);
  });
  it('the Daily Night comes in two difficulties, and one result a day counts', () => {
    expect(DAILY_MODES).toEqual(['story', 'standard']);
    const all = [rec({ daily: '2026-12-22', difficulty: 'story', saved: 4 }), rec({ daily: '2026-12-22', difficulty: 'standard', saved: 9 })];
    expect(dailyResult(all, '2026-12-22')?.difficulty).toBe('story');
    expect(shareText(all[0], 3)).toContain('Daily 2026-12-22 · Matinee');
    expect(shareText(all[1], 3)).toContain('Daily 2026-12-22 · Midnight Show');
  });
});

describe('lessons', () => {
  it('are 22 words or fewer, and every map rule and killer mechanic has one', () => {
    for (const l of LESSONS) expect(l.text.split(/\s+/).length, l.id).toBeLessThanOrEqual(22);
    for (const l of LOCATIONS) expect(LESSONS.some((x) => x.id === `rule-${l.rule.kind}`), l.rule.kind).toBe(true);
    for (const k of KILLERS) if (k.gimmick) expect(LESSONS.some((x) => x.id === `gim-${k.gimmick!.kind}`), k.gimmick.kind).toBe(true);
  });

  it('every lesson comes up in play, and never contradicts the glow', () => {
    const seen = new Set<string>();
    LOCATIONS.forEach((l, li) => {
      for (let n = 0; n < 2; n++) {
        const c = buildContent(l.id, KILLERS[(li + n * 5) % 10].id, HEROINES[(li + n) % 12].id);
        const met = new Set<string>();
        let s = newGame(c, 40 + li * 7 + n, 'story');
        let x = 5 + li;
        for (let i = 0; i < 400 && !s.outcome; i++) {
          const t = think(c, s);
          const due = dueLesson(c, s, met, t.action);
          if (due) {
            if (due.about) expect(due.about).toBe(t.action.type);
            met.add(due.id);
            seen.add(due.id);
          }
          // Mostly the guide, sometimes a random tap: a night a person might play.
          x = (x * 16807) % 2147483647;
          const lit = legalActions(c, s);
          s = dispatch(c, s, x % 5 === 0 ? lit[x % lit.length] : botAction(c, s));
        }
      }
    });
    expect(LESSONS.filter((l) => !seen.has(l.id)).map((l) => l.id)).toEqual([]);
  });
});
