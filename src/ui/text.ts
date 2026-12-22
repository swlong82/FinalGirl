// Effects in plain words: Terror cards, Events, powers.
import { condName, nodeName, specialDef } from '../engine/rules';
import type { Content, Effect, ModKey } from '../engine/types';

const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
const some = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function modText(key: ModKey, n: number): string {
  switch (key) {
    case 'damage':
      return `your next attack deals ${signed(n)}`;
    case 'rollDice':
      return `${signed(n)} die on every roll`;
    case 'attackDice':
      return `${signed(n)} die when you attack`;
    case 'searchDice':
      return `searching shows ${Math.abs(n)} ${n > 0 ? 'more' : 'fewer'}`;
    case 'hideDice':
      return n > 0 ? 'hiding is safer' : 'hiding is riskier';
    case 'killerAttack':
      return `{he} hits ${signed(n)}`;
    case 'killerMove':
      return `{he} moves ${signed(n)}`;
  }
}

export function describeEffect(c: Content | null, e: Effect): string {
  const place = (n: string) => (c ? nodeName(c, n) : n);
  switch (e.op) {
    case 'spawn':
      return `${some(e.n, 'survivor')} ${e.n === 1 ? 'turns' : 'turn'} up${c?.location.nodes.some((x) => x.id === e.at) ? ` at ${place(e.at)}` : ''}`;
    case 'spawnSpecial':
      return c ? `${specialDef(c, e.id).name} turns up` : 'someone turns up';
    case 'spawnMinion':
      return `${c?.killer.minions ? (e.n > 1 ? c.killer.minions.plural : c.killer.minions.name) : 'a minion'} ${e.n > 1 ? 'appear' : 'appears'}`;
    case 'minionsAct':
    case 'enemiesAct':
      return 'they attack';
    case 'rally':
      return `${some(e.n, 'survivor')} next door ${e.n === 1 ? 'runs' : 'run'} to you`;
    case 'panic':
      return 'survivors panic';
    case 'steps':
      return some(e.n, 'free step');
    case 'horror':
      return `horror ${signed(e.n)}`;
    case 'heal':
      return `heal ${e.n}`;
    case 'wound':
      return `you lose ${e.n} health`;
    case 'nerve':
      return `${signed(e.n)} nerve`;
    case 'drawItem':
      return `you get ${e.n === 1 ? 'an item' : `${e.n} items`}`;
    case 'mod':
      return modText(e.key, e.n);
    case 'warm':
      return 'you warm up';
    case 'fuel':
      return 'the campfire burns higher';
    case 'trap':
      return 'a trap is set near you';
    case 'pose':
      return e.who === 'heroine' ? '{he} poses a mannequin where you stand' : '{he} poses a mannequin';
    case 'bloodlust':
      return `bloodlust ${signed(e.n)}`;
    case 'killerHeal':
      return `{he} heals ${e.n}`;
    case 'killerStun':
      return '{he} loses {his} next move';
    case 'killerMove':
      return e.toward === 'heroine' ? `{he} comes ${e.steps} closer` : `{he} goes ${e.steps} toward ${e.toward === 'lair' ? '{his} lair' : place(e.toward)}`;
    case 'killerTeleport':
      return e.to === 'heroine' ? '{he}’s suddenly beside you' : e.to === 'lair' ? '{he} goes back to {his} lair' : '{he}’s somewhere else now';
    case 'attack':
      return '{he} attacks';
    case 'event':
      return 'something changes for the night';
    case 'if':
      return `if ${condName(c, e.cond)}: ${describeEffects(c, e.then)}${e.else?.length ? `; if not: ${describeEffects(c, e.else)}` : ''}`;
    default:
      return '';
  }
}
export function describeEffects(c: Content | null, effs: Effect[]): string {
  return effs.map((e) => describeEffect(c, e)).filter(Boolean).join(', ');
}
