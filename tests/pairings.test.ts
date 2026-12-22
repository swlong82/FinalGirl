import { describe, expect, it } from 'vitest';
import { buildContent, HEROINES, KILLERS, LOCATIONS } from '../src/content/registry';
import { dispatch, newGame } from '../src/engine/rules';
import { simulate } from '../src/engine/bot';

// All 100 pairings, one whole night each. In its own file so it runs beside the others.
describe('mix and match', () => {
  it('a night ends, for every killer in every place', () => {
    LOCATIONS.forEach((l, li) =>
      KILLERS.forEach((k, ki) => {
        const h = HEROINES[(li * 7 + ki * 3) % HEROINES.length];
        const c = buildContent(l.id, k.id, h.id);
        expect(simulate(c, newGame(c, 104729 + li * 31 + ki), dispatch).outcome, `${l.id} × ${k.id} × ${h.id}`).toBeDefined();
      }),
    );
  });
});
