import '@fontsource/oswald/latin-400.css';
import '@fontsource/oswald/latin-600.css';
import '@fontsource/special-elite/latin-400.css';
import '@fontsource/creepster/latin-400.css';
import './ui/style.css';
import './ui/game.css';
import { audio } from './audio/audio';
import { heroinePortrait, heroineToken, icon, killerPortrait, mapBackdrop, pip, victimIcon } from './art/art';
import { eventStill, itemIcon, posterFrame } from './art/scenes';
import { startParticles } from './ui/particles';
import { barLeft, currentGoal, think } from './engine/bot';
import { glyph } from './ui/glyphs';
import { dueLesson, LESSONS } from './ui/lessons';
import { describeEffects, modText } from './ui/text';
import { buildContent, FEATURES, FIRST_NIGHT, HEROINES, KILLERS, LOCATIONS, type Feature } from './content/registry';
import { FAMILY_NAME } from './content/perks';
import { twists } from './content/twists';
import { DAILY_MODES, dailyNight, dailyResult, GOALS, goalDone, newlyDone, openKeepsakes, openTwists, rewardsOf, shareText, today, type GameRecord } from './meta/goals';
import {
  ABILITY_AT,
  abilityUnlocked,
  ACT_TURNS,
  actionDef,
  attackParts,
  BASIC_HIT,
  bloodlustLevel,
  canReach,
  check,
  DIFFICULTY,
  dispatch,
  distances,
  escortCap,
  eventDef,
  exitOpen,
  followPlan,
  GATE_NAMES,
  gateDown,
  guardNow,
  hasTag,
  haven,
  horrorDice,
  isExit,
  isFlooded,
  isSearch,
  itemDef,
  killerAttack,
  killerMoveValue,
  killerHeard,
  killerSeen,
  killerShownAt,
  legalActions,
  loreBonus,
  minionsAt,
  neighbors,
  newGame,
  nodeName,
  npcAt,
  panicTable,
  PERK_AT,
  perkDef,
  foresee,
  rangeTo,
  rating,
  ruleAction,
  score,
  searchLook,
  song,
  SONGS,
  specialDef,
  specialsAt,
  stepCost,
  terrorDef,
  TIEBREAK,
  traits,
  twistDef,
} from './engine/rules';
import type { Action, ActionCardDef, Content, Difficulty, Fx, GameState, HeldItem, NodeId, PerkFamily, TieBreak } from './engine/types';
import { startGrain, setGrainIntensity } from './ui/grain';
import { fillPronouns } from './engine/pronoun';
import { sym } from './ui/symbols';

// ── App state ───────────────────────────────────────────────────────────────
type Screen = 'title' | 'feature' | 'heroine' | 'intro' | 'game' | 'stats';
const SAVE_KEY = 'lastlight.save.v3';
const PREFS_KEY = 'lastlight.prefs.v1';
const LESSONS_KEY = 'lastlight.lessons.v2';
const STATS_KEY = 'lastlight.stats.v1';
const FIRST_KEY = 'lastlight.tutorial.v2'; // set once the first night has been started

interface Prefs {
  sound: boolean;
  volume: number;
  music: number;
  grain: number;
  tiebreak: TieBreak;
  /** The next good tap glows, with its reason. Unset: on until three nights are finished. */
  guide?: boolean;
  /** End the turn on its own when nothing is left to do. */
  autoEnd: boolean;
  keepsake: string;
  difficulty: Difficulty;
  /** Matinee or Midnight for the Daily Night. Unset: Matinee, until she plays harder nights than that. */
  daily?: Difficulty;
}

/** What tonight will be: rolled when the intro opens, so the twist can be shown before it starts. */
interface Night {
  seed: number;
  twist: string;
  daily?: string;
  first?: boolean;
}

const app = document.getElementById('app')!;
const touchOnly = window.matchMedia('(hover: none)');
const phone = window.matchMedia('(max-width: 700px)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const prefs: Prefs = { sound: true, volume: 0.8, music: 0.7, grain: 0.6, tiebreak: 'adverse', autoEnd: true, keepsake: 'none', difficulty: 'story', ...load(PREFS_KEY, {}) };
const seenLessons = new Set<string>(load<string[] | null>(LESSONS_KEY, null) ?? (load<unknown[]>(STATS_KEY, []).length >= 3 ? LESSONS.filter((l) => !l.mechanic && !['cards', 'saved', 'down', 'acttwo', 'end'].includes(l.id)).map((l) => l.id) : []));

let screen: Screen = 'title';
let feature: Feature = FEATURES[0];
let pick = { location: FEATURES[0].location, killer: FEATURES[0].killer };
let difficulty: Difficulty = prefs.difficulty;
let heroineId = HEROINES[0].id;
let night: Night = { seed: 1, twist: 'none' };
let content: Content | null = null;
let game: GameState | null = null;
let history: GameState[] = [];
/** Where things stood when she ended her turn, and the cards flipped since: the turn summary reads both. */
interface TurnStart {
  log: number;
  slain: number;
  horror: number;
  attack: number;
  move: number;
  minions: number;
}
let turnStart: TurnStart | null = null;
let flipped: { kind: 'terror' | 'event' | 'power'; id?: string }[] = [];
let boardBuilt = false;
let recorded: GameRecord | null = null; // tonight, once it's over
let lastQuote = '';
let bagOpen = false;
let logOpen = false;
let kMoreOpen = false;
let sideOpen = { left: false, right: false }; // phone panels
let keepPicks: number[] = [];
let lessonNow = ''; // the lesson on the voice line; spent when the player acts
let playMs = 0; // time spent on this night (breaks over a minute don't count)
let lastTick = 0;
let endTimer = 0; // auto end turn
let lastHorror: number | null = null;

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function store(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* private mode: play on without saving */
  }
}
const savePrefs = () => store(PREFS_KEY, prefs);
const records = () => load<GameRecord[]>(STATS_KEY, []);
const guideOn = () => prefs.guide ?? records().length < 3;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const short = (name: string) => name.replace(/^The /, '');
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const ACT_NAME = ['', 'Act One', 'Act Two', 'The Finale'];

function bootAudio() {
  audio.enabled = prefs.sound;
  audio.volume = prefs.volume;
  audio.musicVolume = prefs.music;
  audio.start();
}
window.addEventListener('pointerdown', bootAudio, { once: true });
window.addEventListener('keydown', bootAudio, { once: true });

// ── Screens ─────────────────────────────────────────────────────────────────
/** Internal scroll positions on the pick screens survive re-renders (picking re-renders). */
let scrollMemo: { screen: Screen; pos: Record<string, [number, number]> } = { screen: 'title', pos: {} };
/** Lists whose pick changed from elsewhere (a feature, Spin the Reel): glide them to it after the next render. */
let revealLists: string[] = [];
function render() {
  if (screen !== 'game') boardBuilt = false;
  const same = scrollMemo.screen === screen;
  if (same) app.querySelectorAll<HTMLElement>('[data-scroll]').forEach((el) => (scrollMemo.pos[el.dataset.scroll!] = [el.scrollLeft, el.scrollTop]));
  else scrollMemo = { screen, pos: {} };
  renderScreen();
  app.querySelectorAll<HTMLElement>('[data-scroll]').forEach((el) => {
    const p = scrollMemo.pos[el.dataset.scroll!];
    if (p) [el.scrollLeft, el.scrollTop] = p;
    else {
      // First visit: bring the current pick into view inside its own list
      // (innermost lists only, so an outer scroller stays at the top).
      const sel = el.querySelector<HTMLElement>('.sel');
      if (!sel || el.querySelector('[data-scroll]')) return;
      const r = sel.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      if (r.bottom > box.bottom) el.scrollTop += r.bottom - box.bottom + 8;
      if (r.right > box.right) el.scrollLeft += r.right - box.right + 8;
    }
  });
  for (const name of revealLists) {
    const el = app.querySelector<HTMLElement>(`[data-scroll="${name}"]`);
    const sel = el?.querySelector<HTMLElement>('.sel');
    if (!el || !sel) continue;
    const r = sel.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const inView = r.top >= box.top && r.bottom <= box.bottom && r.left >= box.left && r.right <= box.right;
    if (inView) continue;
    // Centre the pick inside its own list only; the page itself doesn't move.
    const dy = el.scrollHeight > el.clientHeight ? r.top - box.top - (box.height - r.height) / 2 : 0;
    const dx = el.scrollWidth > el.clientWidth ? r.left - box.left - (box.width - r.width) / 2 : 0;
    el.scrollBy({ top: dy, left: dx, behavior: 'smooth' });
  }
  revealLists = [];
}
function renderScreen() {
  switch (screen) {
    case 'title':
      return renderTitle();
    case 'feature':
      return renderFeature();
    case 'heroine':
      return renderHeroine();
    case 'intro':
      return renderIntro();
    case 'game':
      return renderGame();
    case 'stats':
      return renderStats();
  }
}

function backdrop() {
  const loc = LOCATIONS.find((l) => l.id === pick.location) ?? LOCATIONS[0];
  return `<div class="backdrop-wrap">${mapBackdrop(loc, false)}</div>`;
}

function savedGame(): Saved | null {
  const saved = load<Saved | null>(SAVE_KEY, null);
  return saved && saved.state?.version === 3 && !saved.state.outcome ? saved : null;
}
interface Saved {
  ids: [string, string, string];
  state: GameState;
  night: Night;
  ts: TurnStart | null;
  flipped: typeof flipped;
  ms: number;
}

function renderTitle() {
  const saved = savedGame();
  const all = records();
  const first = !load(FIRST_KEY, false) && !all.length;
  setMood(0, false, false);
  const d = dailyNight(today());
  const done = dailyResult(all, d.date);
  const open = GOALS.filter((g) => !goalDone(g, all));
  const next = open.map((g) => ({ g, p: g.count(all) / g.of })).sort((a, b) => b.p - a.p)[0]?.g;
  app.innerHTML = `<div class="screen title-screen">${backdrop()}
    <h1 class="logo flicker">LAST <span>LIGHT</span></h1>
    <div class="tagline">save who you can. then put him down.</div>
    <div class="menu">
      ${saved ? `<button class="btn primary" data-go="continue">Continue <small>${esc(short(KILLERS.find((k) => k.id === saved.ids[1])!.name))} · ${ACT_NAME[saved.state.act]}</small></button>` : ''}
      ${first ? `<button class="btn ${saved ? '' : 'primary'}" data-go="first">First Night <small>start here</small></button>` : `<button class="btn ${saved ? '' : 'primary'}" data-go="surprise">${glyph('die')} Surprise Me <small>one tap, a random night</small></button>`}
      <button class="btn" data-go="feature">Pick a Night</button>
      <button class="btn" data-go="daily">${glyph('calendar')} Daily Night <small>${done ? `played: ${done.outcome === 'slain' ? 'you won' : `fell in ${ACT_NAME[done.act ?? 1]}`}` : `${esc(HEROINES.find((h) => h.id === d.heroine)!.name.split(' ')[0])} vs ${esc(short(KILLERS.find((k) => k.id === d.killer)!.name))}`}</small></button>
      <div class="menu-row"><button class="btn small" data-go="stats">Box Office</button><button class="btn small" data-go="rules">How to Play</button><button class="btn small" data-go="settings">Settings</button></div>
    </div>
    ${next && !first ? `<button class="next-goal" data-go="stats">${glyph('target')} <b>${esc(next.name)}</b> ${esc(next.text)}${next.of > 1 ? ` <i>${Math.min(next.count(all), next.of)}/${next.of}</i>` : ''}</button>` : ''}
    <div class="fineprint">Original game, characters, art &amp; audio. Painted art rendered with Flux; sound generated in code. Headphones recommended.</div>
  </div>`;
}

function comboPoster(locId: string, killerId: string, title?: string): string {
  const loc = LOCATIONS.find((l) => l.id === locId)!;
  const k = KILLERS.find((x) => x.id === killerId)!;
  const curated = FEATURES.find((f) => f.location === locId && f.killer === killerId);
  return posterFrame({
    backdrop: mapBackdrop(loc, false),
    killer: killerPortrait({ art: k.art }),
    title: esc(title ?? (curated ? curated.title.split(':')[1].trim() : `${k.name} at ${loc.name.replace(/^The /, 'the ')}`)),
    sub: esc(curated ? loc.tagline : `A custom double bill · ${loc.era.split(/[—,]/)[0].trim()}`),
    accent: loc.palette.accent,
  });
}

/** Pinned action bar for the pick screens: always on screen, whatever the list length. */
function selBar(back: string, mid: string, primary: string) {
  return `<footer class="sel-bar"><div class="sel-bar-l">${back}</div><div class="sel-bar-m">${mid}</div><div class="sel-bar-r">${primary}</div></footer>`;
}

function renderFeature() {
  const k = KILLERS.find((x) => x.id === pick.killer)!;
  const l = LOCATIONS.find((x) => x.id === pick.location)!;
  const curated = FEATURES.find((f) => f.location === pick.location && f.killer === pick.killer);
  // One horizontal reel, grouped by season: more seasons just extend it sideways.
  const seasons = [...new Set(FEATURES.map((f) => f.season ?? 1))].sort((a, b) => a - b);
  const reel = seasons
    .map(
      (n) => `<div class="season"><div class="season-l">Season ${n}</div><div class="season-row">${FEATURES.filter((f) => (f.season ?? 1) === n)
        .map(
          (f) => `<button class="shelf-item ${f === curated ? 'sel' : ''}" data-feature="${f.id}" ${f.available ? '' : 'disabled'} title="${esc(f.title)} · ${esc(f.subtitle)}">
          ${comboPoster(f.location, f.killer)}
          <span class="shelf-label">${esc(f.title.split(':')[0])}</span>${f === FEATURES[0] ? '<span class="start-here">Start here</span>' : ''}
        </button>`,
        )
        .join('')}</div></div>`,
    )
    .join('');
  app.innerHTML = `<div class="screen fit builder">${backdrop()}
    <header class="sel-head"><h2 class="section">Now Showing</h2><div class="tagline">pick a feature, or mix any killer with any place</div></header>
    <div class="reel" data-scroll="reel">${reel}</div>
    <div class="builder-grid sel-body" data-scroll="builder">
      <section class="col">
        <h3 class="col-h">Killer <small>${KILLERS.length}</small></h3>
        <div class="cards" data-scroll="killers">${KILLERS.map(
          (x) => `<button class="mini ${x.id === pick.killer ? 'sel' : ''}" data-killer="${x.id}" title="${esc(x.behavior.text)}">
            <span class="mini-art">${killerPortrait({ art: x.art })}</span>
            <b>${esc(x.name)}</b><small>${esc(x.epithet)}</small>
            <span class="mini-stats">${esc(x.gimmick?.name ?? x.power.name)}</span>
          </button>`,
        ).join('')}</div>
      </section>
      <section class="preview">
        <h3 class="col-h">${curated ? esc(curated.title.split(':')[0]) : 'Your Double Bill'}</h3>
        <div class="preview-poster">${comboPoster(pick.location, pick.killer)}</div>
        <p class="preview-txt"><b>${esc(k.name)}</b> at <b>${esc(l.name)}</b>. ${esc(k.lore[0])}</p>
      </section>
      <section class="col">
        <h3 class="col-h">Location <small>${LOCATIONS.length}</small></h3>
        <div class="cards" data-scroll="locations">${LOCATIONS.map(
          (x) => `<button class="mini loc ${x.id === pick.location ? 'sel' : ''}" data-location="${x.id}">
            <span class="mini-art wide">${mapBackdrop(x, false)}</span>
            <b>${esc(x.name)}</b><small>${esc(x.era)}</small>
            <span class="mini-stats">${x.nodes.length} locations · ${x.nodes.filter((n) => n.exit).length} exits · ${esc(x.rule.name)}</span>
          </button>`,
        ).join('')}</div>
      </section>
    </div>
    ${selBar(
      `<button class="btn" data-go="title">Back</button>`,
      `<button class="btn small" data-go="shuffle">${glyph('die')} Spin the Reel</button>`,
      `<button class="btn primary" data-go="heroine">Choose Heroine</button>`,
    )}
  </div>`;
}

const FAMILY_GLYPH: Record<PerkFamily, string> = { fighter: 'fist', runner: 'boot', protector: 'person', builder: 'hammer', nerve: 'bolt', finder: 'search' };

function renderHeroine() {
  const h = HEROINES.find((x) => x.id === heroineId) ?? HEROINES[0];
  const keeps = openKeepsakes(records());
  const cards = buildContent(pick.location, pick.killer, h.id).actions;
  app.innerHTML = `<div class="screen fit hero-screen">${backdrop()}
    <header class="sel-head"><h2 class="section">Who Survives?</h2><div class="tagline">choose your heroine</div></header>
    <div class="hero-body sel-body">
      <div class="roster" data-scroll="roster" role="listbox" aria-label="Heroines">
        ${HEROINES.map(
          (x) => `<button class="r-tile ${x.id === h.id ? 'sel' : ''}" data-heroine="${x.id}" role="option" aria-selected="${x.id === h.id}" title="${esc(x.name)}: ${esc(x.title)}">
            ${heroinePortrait(x)}
            <b>${esc(x.name.split(' ')[0])}</b>
            <small class="d-${x.difficulty.toLowerCase()}">${esc(x.difficulty)}</small>
          </button>`,
        ).join('')}
      </div>
      <article class="hero-detail" data-scroll="hero-detail">
        <div class="hd-art">${heroinePortrait(h)}</div>
        <div class="hd-txt">
          <h3>${esc(h.name)}</h3>
          <div class="sub">${esc(h.title)} <span class="tag">${esc(h.difficulty)}</span></div>
          <p class="hd-bio">${esc(h.bio)}</p>
          <ul class="hd-list">
            <li>${sym('health')}<span><b>${h.health}</b> health</span></li>
            <li>${glyph('star')}<span><b>${esc(h.passive.name)}.</b> ${esc(h.passive.text)}</span></li>
            <li>${glyph('bolt')}<span><b>${esc(h.ability.name)}</b> (at ${ABILITY_AT} saved, free every turn). ${esc(h.ability.text)}</span></li>
            <li>${glyph(FAMILY_GLYPH[h.loves])}<span>Starts with <b>${h.start.map((id) => esc(cards.find((x) => x.id === id)!.name)).join('</b> and <b>')}</b></span></li>
          </ul>
          ${keeps.length > 1 ? `<div class="keeps"><span>Bring along</span>${keeps.map((k) => `<button class="chip ${prefs.keepsake === k.id ? 'sel' : ''}" data-keepsake="${k.id}" title="${esc(k.text)}">${esc(k.name)}</button>`).join('')}<small>${esc(keeps.find((k) => k.id === prefs.keepsake)?.text ?? '')}</small></div>` : ''}
        </div>
      </article>
    </div>
    ${selBar(
      `<button class="btn" data-go="feature">Back</button>`,
      difficultyPicker(Object.keys(DIFFICULTY) as Difficulty[], difficulty, 'difficulty'),
      `<button class="btn primary" data-go="intro">Roll Film</button>`,
    )}
  </div>`;
}

function difficultyPicker(of: Difficulty[], now: Difficulty, attr: 'difficulty' | 'daily'): string {
  const tier = { story: 'easy', standard: 'normal', nightmare: 'hard' };
  return `<div class="diff">${of.map((d) => `<button class="chip ${d === now ? 'sel' : ''}" aria-pressed="${d === now}" data-${attr}="${d}" title="${esc(DIFFICULTY[d].text)}">${esc(DIFFICULTY[d].label)} <small class="tier">${tier[d]}</small></button>`).join('')}</div><p class="diff-note">${esc(DIFFICULTY[now].text)}</p>`;
}
const dailyMode = (): Difficulty => prefs.daily ?? (prefs.difficulty === 'story' ? 'story' : 'standard');

const RULE_GLYPH: Record<string, string> = { cold: 'snow', tide: 'wave', calls: 'phone', intermission: 'reel', power: 'bulb', campfire: 'fire', shutters: 'lock', bus: 'bus', dj: 'music', corn: 'corn' };
const GIMMICK_GLYPH: Record<string, string> = { traps: 'trap', pose: 'mannequin', captives: 'lock', fear: 'eye', stalk: 'corn' };

/** Roll tonight: a fresh seed and a twist from the ones she has unlocked. */
function rollNight() {
  const open = openTwists(records());
  night = { seed: (Math.random() * 2 ** 31) | 0, twist: open[(Math.random() * open.length) | 0].id };
}

function renderIntro() {
  const loc = LOCATIONS.find((l) => l.id === pick.location)!;
  const k = KILLERS.find((x) => x.id === pick.killer)!;
  const h = HEROINES.find((x) => x.id === heroineId)!;
  const tw = twists.find((t) => t.id === night.twist);
  const line = (g: string, name: string, text: string, cls = '') => `<li class="${cls}">${glyph(g)}<span><b>${esc(name)}</b> ${esc(text)}</span></li>`;
  app.innerHTML = `<div class="screen intro-screen">${backdrop()}
    <div class="intro-card">
      <div class="intro-poster">${comboPoster(loc.id, k.id)}</div>
      <div class="intro-txt">
        <p class="date">${night.daily ? `Daily Night · ${night.daily}` : esc(loc.era)}</p>
        <h2>${esc(h.name.split(' ')[0])} vs ${esc(k.name)}</h2>
        <p class="intro-lore">${esc(night.first ? 'Save people. Every few you save make you stronger. Then put him down before he does the same to you.' : k.lore[0])}</p>
        <ul class="hd-list">
          ${tw ? line('die', `Tonight: ${tw.name}.`, tw.text, 'twist') : ''}
          ${line(RULE_GLYPH[loc.rule.kind] ?? 'reel', `${loc.rule.name}.`, loc.rule.text)}
          ${k.gimmick ? line(GIMMICK_GLYPH[k.gimmick.kind], `${k.gimmick.name}.`, k.gimmick.text) : ''}
        </ul>
        ${night.daily ? `<div class="intro-diff">${difficultyPicker(DAILY_MODES, dailyMode(), 'daily')}</div>` : ''}
        <div class="intro-btns"><button class="btn primary" data-go="start">Begin the Night</button>${night.daily || night.first ? '<button class="btn small" data-go="title">Not now</button>' : '<button class="btn small" data-go="reroll">Different twist</button>'}</div>
        ${night.daily && dailyResult(records(), night.daily) ? '<p class="intro-note">You’ve already played today. This one’s for practice.</p>' : ''}
      </div>
    </div>
  </div>`;
}

function renderStats() {
  const all = records();
  const wins = all.filter((r) => r.outcome === 'slain');
  const best = all.reduce((m, r) => Math.max(m, r.score), 0);
  const timed = all.filter((r) => (r.ms ?? 0) > 60000).map((r) => r.ms! / 60000).sort((a, b) => a - b);
  const median = timed.length ? Math.round(timed[timed.length >> 1]) : 0;
  const goals = GOALS.map((g) => {
    const n = Math.min(g.count(all), g.of);
    const reward = rewardsOf(g.id);
    return `<li class="${n >= g.of ? 'done' : ''}"><i>${n >= g.of ? '✓' : g.of > 1 ? `${n}/${g.of}` : ''}</i><span><b>${esc(g.name)}</b> ${esc(g.text)}${reward.length ? `<em>${esc(reward.join(' · '))}</em>` : ''}</span></li>`;
  }).join('');
  const posters = KILLERS.map((k) => {
    const w = wins.filter((r) => r.killer === k.id);
    const top = w.some((r) => r.difficulty === 'nightmare') ? 'nightmare' : w.some((r) => r.difficulty === 'standard') ? 'standard' : w.length ? 'story' : '';
    return `<div class="stamp ${top || 'no'}" title="${esc(k.name)}${top ? `: beaten on ${DIFFICULTY[top as Difficulty].label}` : ': still out there'}">${killerPortrait({ art: k.art })}<b>${esc(short(k.name))}</b><small>${top ? esc(DIFFICULTY[top as Difficulty].label) : 'at large'}</small></div>`;
  }).join('');
  const recent = [...all]
    .slice(-8)
    .reverse()
    .map((r) => `<tr><td>${new Date(r.at).toLocaleDateString()}${r.daily ? ' ☼' : ''}</td><td>${esc(HEROINES.find((h) => h.id === r.heroine)?.name.split(' ')[0] ?? r.heroine)}</td><td>${esc(short(KILLERS.find((k) => k.id === r.killer)?.name ?? r.killer))}</td><td>${esc(DIFFICULTY[r.difficulty]?.label ?? '')}</td><td>${r.outcome === 'slain' ? 'won' : `fell${r.act ? ` in ${ACT_NAME[r.act]}` : ''}`}</td><td>${r.score}</td><td>${r.ms ? `${Math.round(r.ms / 60000)} min` : ''}</td></tr>`)
    .join('');
  app.innerHTML = `<div class="screen stats-screen">${backdrop()}
    <h2 class="section">Box Office</h2>
    <div class="tagline">${plural(all.length, 'night')} · ${wins.length} won · best score ${best}${median ? ` · a night takes you about ${median} min` : ''}</div>
    <div class="modal box-office" style="max-height:none">
      <h3>Goals</h3><ul class="goals">${goals}</ul>
      <h3>The wanted wall</h3><div class="stamps">${posters}</div>
      ${recent ? `<h3>Recent nights</h3><div class="tbl"><table><tr><th>Date</th><th>Heroine</th><th>Killer</th><th>Mode</th><th>Ending</th><th>Score</th><th>Time</th></tr>${recent}</table></div>` : ''}
    </div>
    <div class="menu" style="margin-top:16px"><button class="btn" data-go="title">Back</button></div>
  </div>`;
}

// ── A night: start, save, resume ────────────────────────────────────────────
function resetUi() {
  history = [];
  recorded = null;
  turnStart = null;
  flipped = [];
  lastQuote = '';
  bagOpen = false;
  kMoreOpen = false;
  keepPicks = [];
  lessonNow = '';
  lastHorror = null;
  playMs = 0;
  lastTick = performance.now();
  boardBuilt = false;
  clearTimeout(endTimer);
}

function startNight() {
  content = buildContent(pick.location, pick.killer, heroineId);
  const keep = night.first || night.daily ? undefined : openKeepsakes(records()).find((k) => k.id === prefs.keepsake);
  game = newGame(content, night.seed, night.daily ? dailyMode() : difficulty, prefs.tiebreak, {
    twist: night.twist,
    daily: night.daily,
    start: keep ? { effects: keep.effects, cards: keep.cards } : undefined,
  });
  if (night.first) game.staged = true;
  resetUi();
  store(FIRST_KEY, true);
  screen = 'game';
  persist();
  render();
}

/** The first night: the drive-in on Matinee, no twist, with the guide on. */
function firstNight() {
  feature = FIRST_NIGHT.feature;
  pick = { location: feature.location, killer: feature.killer };
  heroineId = FIRST_NIGHT.heroine;
  difficulty = FIRST_NIGHT.difficulty;
  prefs.guide = undefined;
  savePrefs();
  seenLessons.clear();
  store(LESSONS_KEY, []);
  night = { seed: FIRST_NIGHT.seed, twist: 'none', first: true };
  screen = 'intro';
  render();
}

function surprise() {
  feature = FEATURES[(Math.random() * FEATURES.length) | 0];
  // Usually a feature as billed; sometimes a mix.
  pick = Math.random() < 0.6 ? { location: feature.location, killer: feature.killer } : { location: LOCATIONS[(Math.random() * LOCATIONS.length) | 0].id, killer: KILLERS[(Math.random() * KILLERS.length) | 0].id };
  heroineId = HEROINES[(Math.random() * HEROINES.length) | 0].id;
  rollNight();
  screen = 'intro';
  render();
}

function daily() {
  const d = dailyNight(today());
  pick = { location: d.location, killer: d.killer };
  heroineId = d.heroine;
  night = { seed: d.seed, twist: d.twist, daily: d.date };
  screen = 'intro';
  render();
}

/** Count time spent, but not time away: a gap of over a minute counts as a minute. */
function tickClock() {
  const now = performance.now();
  playMs += Math.min(60000, now - lastTick);
  lastTick = now;
}

function persist() {
  if (!game || !content) return;
  if (!game.outcome) {
    store(SAVE_KEY, { ids: [pick.location, pick.killer, heroineId], state: { ...game, fx: [] }, night, ts: turnStart, flipped, ms: playMs } satisfies Saved);
    return;
  }
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
  if (recorded) return;
  recorded = {
    at: Date.now(),
    heroine: heroineId,
    killer: pick.killer,
    location: pick.location,
    difficulty: game.difficulty,
    outcome: game.outcome,
    score: score(game),
    saved: game.saved,
    slain: game.slain,
    turns: game.round,
    act: game.act,
    perks: game.heroine.perks,
    twist: game.twist,
    daily: game.daily,
    ms: Math.round(playMs),
    breaths: game.heroine.breathsUsed,
    clean1: game.marks.cleanActOne,
    knock1: game.marks.knockActOne,
  };
  store(STATS_KEY, [...records(), recorded].slice(-500));
}

function continueGame() {
  const saved = savedGame();
  if (!saved) return;
  const [l, k, h] = saved.ids;
  pick = { location: l, killer: k };
  heroineId = h;
  content = buildContent(l, k, h);
  resetUi();
  game = { ...saved.state, fx: [] };
  night = saved.night;
  turnStart = saved.ts;
  flipped = saved.flipped ?? [];
  playMs = saved.ms ?? 0;
  screen = 'game';
  render();
}

// ── Game screen ─────────────────────────────────────────────────────────────
function renderGame() {
  if (!game || !content) return;
  if (!boardBuilt) {
    app.innerHTML = `<div class="game g2" id="game">
      <header class="topbar"></header>
      <aside class="side left ${sideOpen.left ? '' : 'collapsed'}"><button class="side-toggle" data-go="toggleSide" data-side="left" id="sum-h"></button><div class="panel" id="heroine-panel"></div></aside>
      <main class="stage"><div class="board" id="board"></div></main>
      <aside class="side right ${sideOpen.right ? '' : 'collapsed'}"><button class="side-toggle" data-go="toggleSide" data-side="right" id="sum-k"></button><div class="panel" id="killer-panel"></div><div class="panel log-panel folded"><h4 data-go="toggleLog" role="button" tabindex="0" aria-controls="log">What happened</h4><div class="log-tick" id="log-tick" data-go="toggleLog"></div><div class="log" id="log"></div></div></aside>
      <footer class="bottombar" id="bottombar"><div class="voice" id="voice" aria-live="polite"></div><div class="deck" id="deck"></div></footer>
    </div><div id="overlay-root"></div>`;
    buildBoard();
    boardBuilt = true;
    audio.setTheme(content.location.art);
    startParticles(document.getElementById('particles') as HTMLCanvasElement, content.location.art, () => !!game?.killer.finale);
  }
  updateGame();
}

function buildBoard() {
  const c = content!;
  const board = document.getElementById('board')!;
  const loc = c.location;
  const edges = loc.edges
    .map(([a, b]) => {
      const A = loc.nodes.find((n) => n.id === a)!;
      const B = loc.nodes.find((n) => n.id === b)!;
      // A dark casing under a light core reads on any backdrop, bright snow or black night.
      const xy = `x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" vector-effect="non-scaling-stroke"`;
      return `<g class="edge" data-edge="${a}|${b}"><line class="case" ${xy}/><line class="core" ${xy}/></g>`;
    })
    .join('');
  board.innerHTML = `<div class="bd">${mapBackdrop(loc, game!.killer.finale)}</div>
    <svg class="edges" viewBox="0 0 1000 640" preserveAspectRatio="none">${edges}<line id="threat" class="threat" x1="0" y1="0" x2="0" y2="0" vector-effect="non-scaling-stroke"/></svg>
    <div class="ring here-ring" id="ring-h"></div>
    <div class="ring danger-ring" id="ring-k"></div>
    ${loc.nodes
      .map(
        (n) => `<button class="node ${n.exit ? 'exit' : ''} ${n.id === loc.lair ? 'lair' : ''} ${n.x < 260 ? 'left' : ''} ${n.x < 140 ? 'edge-l' : n.x > 860 ? 'edge-r' : ''}" data-node="${n.id}" style="left:${n.x / 10}%;top:${n.y / 6.4}%" title="${esc(n.name)} — ${esc(n.flavor)}">
        <div class="disc">${icon(n.icon)}<div class="badges"></div><span class="step-cost" hidden></span></div>
        <div class="label">${esc(n.name)}</div>
        <div class="vics"></div>
      </button>`,
      )
      .join('')}
    <div class="token heroine" id="tok-h"><div class="pin">${heroineToken(c.heroine)}</div><span class="tag">${esc(c.heroine.name.split(' ')[0])}</span><span class="tok-fol" id="tok-fol" hidden></span></div>
    <canvas class="particles" id="particles"></canvas>
    <div class="token killer" id="tok-k"><div class="pin">${killerPortrait({ art: c.killer.art })}</div><span class="tag">${esc(c.killer.name.replace(/^The /, ''))}</span><div class="tok-hp" id="tok-khp"><i class="hp"></i><i class="tmp"></i><span></span></div></div>
    ${(loc.rule.gates ?? [])
      .flatMap((set, gi) =>
        set.map(([a, b]) => {
          const A = loc.nodes.find((n) => n.id === a)!;
          const B = loc.nodes.find((n) => n.id === b)!;
          return `<div class="gate-pin g${gi}" data-gate-edge="${a}|${b}" style="left:${(A.x + B.x) / 20}%;top:${(A.y + B.y) / 12.8}%" title="${esc(GATE_NAMES[gi])} shutter">${glyph('lock')}</div>`;
        }),
      )
      .join('')}
    <button class="mapkey-btn" data-go="mapkey" title="What everything on the map means">${glyph('key')} Map key</button>
    <div class="inspect" id="inspect" hidden></div>`;
}

// ── Drawing the night ───────────────────────────────────────────────────────
function updateGame() {
  if (playing || !game || !content) return; // the replay calls this when it ends
  const s = game;
  const c = content;
  const h = s.heroine;
  const k = s.killer;
  const kAt = killerShownAt(c, s);
  const heard = killerHeard(c, s);
  const dk = k.down ? 9 : killerSeen(c, s) ? (distances(c, h.loc)[kAt] ?? 9) : heard === 'close' ? 2 : 9;
  setMood(h.horror, k.finale, dk <= 1);
  // The board reacts: the dark closes in as he nears, colour drains with her wounds.
  const root = document.documentElement.style;
  root.setProperty('--near', String(dk === 0 ? 1 : dk === 1 ? 0.8 : dk === 2 ? 0.45 : 0));
  root.setProperty('--sat', (1 - 0.6 * (1 - Math.max(0, h.health) / Math.max(1, h.maxHealth))).toFixed(2));
  audio.setMood({ horror: h.horror, finale: k.finale, killerNear: dk <= 1, killerClose: dk === 2, dread: s.act === 2 && s.terrorDeck.length <= 2 });
  if (document.querySelector('#board .bd')?.getAttribute('data-act') !== String(s.act)) {
    const bd = document.querySelector('#board .bd')!;
    bd.setAttribute('data-act', String(s.act));
    bd.innerHTML = mapBackdrop(c.location, k.finale);
    document.querySelector('#tok-k .pin')!.innerHTML = killerPortrait({ finale: k.finale, art: c.killer.art });
  }
  renderTop(c, s);
  renderHeroinePanel(c, s);
  renderKillerPanel(c, s);
  renderLog(s);
  updateBoard(c, s);
  updateDeck(c, s);
  updateOverlay();
  updateVoice(c, s);
  scheduleAutoEnd(c, s);
}

/** The night so far: a pip per turn of each act, then the Finale. */
function renderTop(c: Content, s: GameState) {
  const len = (a: number) => ACT_TURNS[a - 1] - (twistDef(c, s)?.special === 'earlyShow' ? 1 : 0);
  const seg = (a: 1 | 2) => `<span class="act-seg ${s.act === a ? 'on' : s.act > a ? 'past' : ''}" title="${ACT_NAME[a]}: ${s.act === a ? `${plural(s.terrorDeck.length, 'turn')} left` : s.act > a ? 'over' : `${len(a)} turns`}"><b>${a === 1 ? 'I' : 'II'}</b>${Array.from({ length: len(a) }, (_, i) => `<i class="${s.act > a || (s.act === a && i < s.actTurn) ? 'gone' : s.act === a && i === s.actTurn ? 'now' : ''}"></i>`).join('')}</span>`;
  const tw = twistDef(c, s);
  document.querySelector('.topbar')!.innerHTML = `
    <div class="title">LAST <span>LIGHT</span></div>
    <div class="acts">${seg(1)}${seg(2)}<span class="act-seg fin ${s.act === 3 ? 'on' : ''}" title="The Finale: one of you doesn’t get up"><b>Finale</b></span></div>
    <div class="chips">${tw ? `<button class="rulechip twist" data-go="mapkey" title="${esc(tw.text)}">${glyph('die')} ${esc(tw.name)}</button>` : ''}${ruleChip(c, s)}</div>
    <div class="tools"><button class="btn small" data-go="rules" title="How to play (R)">Rules</button><button class="btn small" data-go="settings" title="Sound, guide and more">${glyph('gear')}<span class="wide"> Settings</span></button><button class="btn small" data-go="quit">Menu</button></div>`;
}

function ruleChip(c: Content, s: GameState): string {
  const r = c.location.rule;
  const wait = (n: number) => `in ${plural(n, 'turn')}`;
  let state = '';
  let hot = false;
  if (r.kind === 'tide') [state, hot] = s.env.tideHigh ? ['high tide', true] : ['low tide', false];
  else if (r.kind === 'power') [state, hot] = s.env.dark ? ['BLACKOUT', true] : [`in ${plural(3 - (s.round % 3), 'turn')}`, false];
  else if (r.kind === 'cold') [state, hot] = traits(c, s).coldImmune ? ['you don’t feel it', false] : [`cold ${s.env.cold}/3`, s.env.cold >= 2];
  else if (r.kind === 'calls') [state, hot] = s.env.ringing ? [`ringing at ${nodeName(c, s.env.ringing)}`, true] : ['quiet', false];
  else if (r.kind === 'campfire') [state, hot] = s.killer.finale ? ['out for good', false] : (s.env.fuel ?? 0) > 0 ? [`burning ${s.env.fuel}/3`, s.env.fuel === 1] : ['out', true];
  else if (r.kind === 'shutters') state = `${GATE_NAMES[s.env.gate ?? 0]} ones down`;
  else if (r.kind === 'bus') {
    const p = r.period ?? 3;
    [state, hot] = s.env.bus ? ['HERE NOW', true] : [wait((p - (s.round % p)) % p || p), false];
  } else if (r.kind === 'dj') state = `${SONGS[song(c, s) ?? 0].name}: ${SONGS[song(c, s) ?? 0].short}`;
  else if (r.kind === 'corn') [state, hot] = killerSeen(c, s) || killerHeard(c, s) ? ['', false] : ['no footsteps', true];
  else if (r.kind === 'intermission') {
    const p = r.period ?? 5;
    const n = Math.ceil(s.round / p) * p - s.round;
    state = n ? wait(n) : 'this turn';
  }
  return `<button class="rulechip ${hot ? 'hot' : ''}" data-go="mapkey" title="${esc(r.text)}">${glyph(RULE_GLYPH[r.kind] ?? 'reel')} <b>${esc(r.name)}</b> ${esc(state)}</button>`;
}

/** A row of little marks: filled, then empty. */
const pips = (n: number, of: number, cls: string) => `<span class="pips ${cls}">${Array.from({ length: Math.max(n, of) }, (_, i) => `<i class="${i < n ? 'on' : ''} ${i >= of ? 'extra' : ''}"></i>`).join('')}</span>`;

function renderHeroinePanel(c: Content, s: GameState) {
  const h = s.heroine;
  const next = PERK_AT.find((n) => n > h.rescued);
  const steps = [...PERK_AT.map((n) => ({ n, g: 'arrowup', t: `${n} saved: pick an upgrade` })), { n: ABILITY_AT, g: 'star', t: `${ABILITY_AT} saved: ${c.heroine.ability.name}` }].sort((a, b) => a.n - b.n);
  const last = PERK_AT[PERK_AT.length - 1];
  const track = `<div class="save-track" title="People saved: ${h.rescued}${next ? `. Next upgrade at ${next}` : ''}"><span class="bar"><i style="width:${Math.min(100, (h.rescued / last) * 100)}%"></i></span>${steps.map((x) => `<span class="mile ${h.rescued >= x.n ? 'got' : ''} ${x.g}" style="left:${(x.n / last) * 100}%" title="${esc(x.t)}">${x.g === 'star' ? '★' : '▲'}<small>${x.n}</small></span>`).join('')}</div>`;
  const ups = h.perks.length
    ? h.perks.map((id) => {
        const p = perkDef(c, id);
        return `<button class="up fam-${p.family}" data-tell="${esc(`<b>${esc(p.name)}</b> ${esc(p.text)}`)}" title="${esc(p.text)}">${glyph(FAMILY_GLYPH[p.family])}${esc(p.name)}</button>`;
      }).join('')
    : `<span class="none">${next ? `Save ${next - h.rescued === 1 ? 'someone' : `${next - h.rescued} people`} to pick your first.` : ''}</span>`;
  const body = `<section class="hp-sec"><div class="sec-h"><span>Saved <b>${s.saved}</b></span><span>${next ? `upgrade at ${next}` : 'every upgrade earned'}</span></div>${track}</section>
    <section class="hp-sec"><div class="sec-h"><span>Upgrades</span><span>${h.perks.length || ''}</span></div><div class="ups">${ups}</div></section>
    <section class="hp-sec bag-sec"><div class="sec-h"><span>${glyph('pack')} Bag</span><span>${h.items.length || ''}</span></div><div class="bag">${h.items.map((it) => bagItem(c, s, it)).join('') || '<span class="none">Empty. Search places with a magnifying glass.</span>'}</div></section>`;
  document.getElementById('sum-h')!.innerHTML = `<b>${esc(c.heroine.name.split(' ')[0])}</b><span>${s.saved} saved</span><span>${plural(h.perks.length, 'upgrade')}</span><span>${plural(h.items.length, 'item')}</span><i>${sideOpen.left ? 'hide' : 'show'}</i>`;
  document.getElementById('heroine-panel')!.innerHTML = `<div class="pane">
    <header class="p-id">${heroinePortrait(c.heroine, { grim: h.horror / 6, hurt: 1 - h.health / h.maxHealth })}
      <div><div class="p-name">${esc(c.heroine.name)}</div><div class="p-role" title="${esc(c.heroine.passive.name)}">${esc(c.heroine.passive.text)}</div></div></header>
    ${body}
  </div>`;
}

/** An item: lit when using it now does something; the rest work on their own. */
function bagItem(c: Content, s: GameState, it: HeldItem): string {
  const d = itemDef(c, it.id);
  const chk = d.use ? check(c, s, { type: 'useItem', uid: it.uid }) : undefined;
  const tag = d.damage ? `Hit +${d.damage}` : d.kind === 'lore' ? 'Hit +1' : d.searchDice ? 'search +1' : d.use?.label ?? '';
  const uses = it.usesLeft !== undefined && (d.damage || it.usesLeft > 1) ? ` ×${it.usesLeft}` : '';
  return `<button class="it k-${d.kind} ${chk?.ok ? 'ready' : ''}" data-item="${it.uid}" data-tell="${esc(`<b>${esc(d.name)}</b> ${esc(d.text)}${chk && !chk.ok ? ` <i>${esc(chk.why ?? '')}.</i>` : ''}`)}" title="${esc(d.name)}: ${esc(d.text)}"><span class="i-ico">${itemIcon(d)}</span><span class="i-nm">${esc(d.name)}</span><span class="i-tag">${esc(tag)}${uses}</span></button>`;
}

function renderKillerPanel(c: Content, s: GameState) {
  const k = s.killer;
  const h = s.heroine;
  const beh = k.finale ? c.killer.finale.behavior : c.killer.behavior;
  const seen = killerSeen(c, s);
  const target = foresee(c, s);
  const next = k.down ? '' : target === undefined ? 'someone else' : target === 'maybe' ? 'maybe you' : target === h.loc ? 'you' : nodeName(c, target);
  const kAt = killerShownAt(c, s);
  const heard = killerHeard(c, s);
  const far = k.down ? 9 : seen ? distances(c, h.loc)[kAt] ?? 9 : heard === 'close' ? 1 : 9;
  const where = k.down ? 'One quiet turn. Then {he} gets back up.' : !seen ? `${heard === 'close' ? '<b>Footsteps, close.</b>' : heard ? 'Footsteps, far off.' : 'Out of sight, and not a sound.'}${s.env.seen ? ` Last seen: ${esc(nodeName(c, s.env.seen))}.` : ''}` : far === 0 ? '{He}’s here with you' : `{He}’s at ${esc(nodeName(c, kAt))}, ${plural(far, 'step')} away`;
  const g = c.killer.gimmick;
  let gState = '';
  if (g?.kind === 'traps') gState = `${s.traps?.length ?? 0} set`;
  else if (g?.kind === 'pose') gState = k.posed ? `next: ${nodeName(c, k.posed)}` : 'nothing posed';
  else if (g?.kind === 'captives') {
    const t = Math.min(...(s.captives ?? []).map((x) => x.timer));
    gState = s.captives?.length ? `${s.captives.length} held, ${plural(t, 'turn')} left` : 'nobody held';
  } else if (g?.kind === 'fear') gState = h.horror >= 6 ? 'feeding: faster, harder, healing' : h.horror >= 5 ? 'feeding: faster' : 'quiet';
  else if (g?.kind === 'stalk') gState = `you walked ${h.stepsThisTurn}`;
  const shield = k.power === 'active' ? k.powerHealth : 0;
  const lv = bloodlustLevel(c, s);
  const sec = (title: string, text: string) => `<p><b>${title}</b> ${text}</p>`;
  const events = s.events.map((id) => `<i title="${esc(eventDef(c, id).text)}">${esc(eventDef(c, id).name)}: ${esc(Object.entries(eventDef(c, id).ongoing ?? {}).map(([key, n]) => modText(key as never, n as number)).join(', ') || describeEffects(c, eventDef(c, id).upkeep ?? []))}</i>`).join('');
  document.getElementById('sum-k')!.innerHTML = `<b>${esc(short(c.killer.name))}</b>${k.down ? '<span>down, for now</span>' : `<span>${sym('health')}${k.health}/${k.maxHealth}${shield ? `+${shield}` : ''}</span><span>hits ${killerAttack(c, s)}</span><span>next: ${esc(target === undefined ? 'not you' : next)}</span>`}<i>${sideOpen.right ? 'hide' : 'show'}</i>`;
  document.getElementById('killer-panel')!.innerHTML = `<div class="pane dark">
    <header class="p-id">${killerPortrait({ finale: k.finale, art: c.killer.art })}
      <div><div class="p-name">${esc(c.killer.name)}</div><div class="p-role">${esc(c.killer.epithet)}</div></div></header>
    <div class="boss ${k.down ? 'down' : ''}"><div class="boss-t"><span>${k.down ? 'Down' : s.act === 3 ? 'For keeps' : 'Knock {him} down'}</span><b>${k.down ? '' : `${k.health}/${k.maxHealth}`}${shield ? ` <em>+${shield} shield</em>` : ''}</b></div><div class="boss-bar"><i style="width:${(k.down ? 0 : k.health / k.maxHealth) * 100}%"></i>${shield ? `<u style="width:${Math.min(100, (shield / k.maxHealth) * 100)}%"></u>` : ''}</div></div>
    ${k.down ? '' : `<div class="threat ${k.finale ? 'fin' : ''}">
      <div class="th-next ${target === h.loc || target === 'maybe' ? 'you' : ''}" title="${esc(beh.text)}"><span class="th-l">${seen && target === k.loc ? 'Next {he} strikes at' : 'Next {he} goes for'}</span><b>${esc(next)}</b></div>
      <div class="th-stats"><span title="Damage per attack">hits for <b>${killerAttack(c, s)}</b></span><span title="Steps per turn">moves <b>${killerMoveValue(c, s)}</b></span>${k.stunned ? '<span class="good">stunned</span>' : ''}</div>
    </div>`}
    <div class="th-w ${far <= 1 ? 'bad' : ''}">${where}</div>
    ${g ? `<div class="th-gim gimmick ${g.kind}" title="${esc(g.text)}">${glyph(GIMMICK_GLYPH[g.kind])}<b>${esc(g.name)}</b><span>${esc(gState)}</span></div>` : ''}
    ${events ? `<div class="th-ev">${events}</div>` : ''}
    <details class="k-more" ${kMoreOpen ? 'open' : ''}><summary>How {he} works</summary>
      ${sec('Every turn.', `${esc(beh.text)}${k.finale ? '' : ` But if {he} can reach you (${plural(killerMoveValue(c, s), 'step')}), {he} comes for you.`}`)}
      ${g ? sec(`${esc(g.name)}.`, esc(g.text)) : ''}
      ${k.power !== 'hidden' ? sec(`${esc(c.killer.power.name)}.`, k.power === 'active' ? esc(c.killer.power.text) : 'Broken.') : sec('Act Two.', '{He}’ll show you what {he} can really do.')}
      ${sec(`Bloodlust ${k.bloodlust}.`, `Rises with every kill, and every time {he} gets back up. Now: hits ${lv.attack}, moves ${lv.move}${k.finale ? ', and it rises every turn' : ''}.`)}
      ${c.killer.minions ? sec(`${esc(c.killer.minions.plural)}.`, esc(c.killer.minions.text)) : ''}
      ${sec(`{His} secrets ${loreBonus(c, s)}/${c.killer.items.length}.`, 'Hidden in the item piles. Each one you find: your Hits deal +1.')}
      ${lastQuote ? `<p class="quote">${esc(lastQuote)}</p>` : ''}
    </details>
  </div>`;
}

function renderLog(s: GameState) {
  const line = (l: (typeof s.log)[number]) => `<div class="${l.tone ?? ''}"><span class="r">T${l.round}</span>${esc(l.text)}</div>`;
  const el = document.getElementById('log')!;
  el.innerHTML = s.log.slice(-90).map(line).join('');
  el.scrollTop = el.scrollHeight;
  document.querySelector('.log-panel')!.classList.toggle('folded', !logOpen);
  document.querySelector('.log-panel h4')!.setAttribute('aria-expanded', String(logOpen));
  const last = s.log[s.log.length - 1];
  const tick = document.getElementById('log-tick')!;
  tick.className = `log-tick ${last?.tone ?? ''}`;
  tick.textContent = last?.text ?? '';
}

function updateBoard(c: Content, s: GameState) {
  const h = s.heroine;
  const k = s.killer;
  const seen = killerSeen(c, s);
  const kAt = killerShownAt(c, s);
  const goal = s.outcome || k.down ? undefined : currentGoal(c, s);
  const hereN = s.outcome ? 0 : npcAt(s, h.loc);
  const lead = followPlan(c, s, h.loc, '');
  const rk = c.location.rule.kind;
  const badge = (cls: string, title: string, html: string) => `<span class="badge ${cls}" title="${title}">${html}</span>`;
  document.querySelectorAll<HTMLButtonElement>('.node').forEach((el) => {
    const id = el.dataset.node!;
    const reach = check(c, s, { type: 'step', to: id }).ok;
    const on = (cls: string, v: boolean) => el.classList.toggle(cls, v);
    on('reach', reach);
    on('risky', reach && !k.down && seen && id === k.loc);
    on('goal', !!goal?.node && goal.node === id && id !== h.loc);
    on('here', id === h.loc);
    on('flooded', isFlooded(c, s, id));
    on('ringing', s.env.ringing === id || (rk === 'bus' && !!s.env.bus && hasTag(c, id, 'bus')));
    on('haven', haven(c, s, id));
    on('exit-shut', isExit(c, id) && !exitOpen(c, s, id));
    on('trapped', !!s.traps?.includes(id));
    on('posed', k.posed === id);
    const maybe = !k.down && !seen && (killerHeard(c, s) === 'close' || (killerHeard(c, s) === 'far' && (s.env.could?.length ?? 9) <= 5)) && !!s.env.could?.includes(id);
    on('maybe', maybe);
    on('kflick', !k.down && seen && (id === kAt || neighbors(c, kAt).includes(id)) && id !== h.loc);
    const b: string[] = [];
    const left = s.piles[id]?.cards.length ?? 0;
    if (isExit(c, id)) b.push(exitOpen(c, s, id) ? badge('exitb', 'Exit: bring people here to save them', 'EXIT') : badge('exitb shut', s.lockedExit === id ? 'Locked until Act Two' : 'An exit only while the bus is here', s.lockedExit === id ? 'LOCKED' : 'BUS'));
    if (left) b.push(badge('search', `${plural(left, 'item')} to find here`, glyph('search')));
    if (reach && hereN && !(id === k.loc && !k.down)) {
      const f = followPlan(c, s, h.loc, id).count;
      if (f) b.push(badge('fol', `${plural(f, 'survivor')} will follow you here`, `${glyph('person')}+${f}`));
    }
    if ((s.barricades[id] ?? 0) > 0) b.push(badge('barr', `Barricade: costs {him} ${plural(s.barricades[id], 'move')}`, `${glyph('barricade')}${s.barricades[id]}`));
    const wire = s.snares.find((x) => x.at === id);
    if (wire) b.push(badge('wire', `Your tripwire: ${wire.n} damage to whoever walks in`, `${glyph('wire')}${wire.n}`));
    if (rk === 'cold' && hasTag(c, id, 'outdoor')) b.push(badge('env', 'Outdoors: end your turn here and you get colder', glyph('snow')));
    if (rk === 'cold' && hasTag(c, id, 'warm')) b.push(badge('env warm', 'A fire: end your turn here to warm up', glyph('fire')));
    if (rk === 'tide' && hasTag(c, id, 'shore')) b.push(badge('env', 'Shore: floods at high tide', glyph(isFlooded(c, s, id) ? 'wave' : 'ripple')));
    if (rk === 'calls' && s.env.ringing === id) b.push(badge('env ringing', 'Ringing! Answer it here', glyph('phone')));
    if (rk === 'campfire' && hasTag(c, id, 'fire')) b.push(haven(c, s, id) ? badge('env warm', 'The campfire: nobody can hurt anyone here while it burns', `${glyph('fire')}${s.env.fuel}`) : badge('env out', 'The fire is out', `${glyph('fire')}✕`));
    if (rk === 'shutters' && hasTag(c, id, 'switch')) b.push(badge('env', 'Swap the shutters from here', glyph('lock')));
    if (rk === 'bus' && hasTag(c, id, 'bus')) b.push(badge(`env ${s.env.bus ? 'ringing' : ''}`, s.env.bus ? 'The bus leaves when you end your turn' : 'The bus stops here every 3rd turn', glyph('bus')));
    if (rk === 'dj' && hasTag(c, id, 'booth')) b.push(badge('env', 'Skip the song from here', glyph('music')));
    if (rk === 'corn' && hasTag(c, id, 'corn')) b.push(badge('env corn', 'Corn: you can’t hear {him} in here', glyph('corn')));
    if (rk === 'corn' && hasTag(c, id, 'lookout')) b.push(badge('env', 'Look out over the maze from here', glyph('eye')));
    if (s.traps?.includes(id)) b.push(badge('trap', 'A steel trap: 1 damage if you step in', glyph('trap')));
    if (k.posed === id) b.push(badge('posed', '{He} strikes here next turn', `${glyph('mannequin')}next`));
    if (id === c.location.lair && s.captives?.length) {
      const t = Math.min(...s.captives.map((x) => x.timer));
      b.push(badge('captive', 'Get here to free them', `${glyph('lock')}${s.captives.length} held · ${plural(t, 'turn')}`));
    }
    el.querySelector('.badges')!.innerHTML = b.join('');
    // What the walk costs, on the place itself, the way Search and Hit show it on the button.
    const cost = el.querySelector<HTMLElement>('.step-cost')!;
    const n = reach ? stepCost(c, s, id) : 0;
    cost.hidden = !reach;
    cost.className = `step-cost${n ? '' : ' free'}`;
    cost.title = n ? `Walk here: ${n} nerve${isFlooded(c, s, id) ? ' (high water costs 1 more)' : ''}` : 'Walk here: a free step';
    cost.innerHTML = n ? `${n}${sym('nerve')}` : 'free';
    const mine = id === h.loc && hereN > 0;
    const tag = (f: boolean) => (mine ? (f ? ' fol' : ' stay') : '');
    const named = specialsAt(s, id).map((x) => `<span class="named${tag(lead.specials.includes(x.id))}" title="${esc(specialDef(c, x.id).name)}: ${esc(specialDef(c, x.id).text)}">${victimIcon()}<i>${esc(specialDef(c, x.id).name.split(',')[0].trim().split(' ').pop()!)}</i></span>`);
    const mins = minionsAt(s, id).length;
    el.querySelector('.vics')!.innerHTML = Array.from({ length: s.victims[id] ?? 0 }, (_, i) => `<span class="vw${tag(i < lead.regular)}">${victimIcon()}</span>`).join('') + named.join('') + (mins ? `<span class="minion" title="${esc(mins > 1 ? c.killer.minions!.plural : c.killer.minions!.name)}">${'☠'.repeat(mins)}</span>` : '');
    el.setAttribute('aria-disabled', String(!reach));
  });
  document.querySelectorAll<SVGGElement>('svg.edges [data-edge]').forEach((ln) => {
    const [a, b] = ln.dataset.edge!.split('|');
    ln.classList.toggle('hot', (a === h.loc && check(c, s, { type: 'step', to: b }).ok) || (b === h.loc && check(c, s, { type: 'step', to: a }).ok));
    ln.classList.toggle('shut', gateDown(c, s, a, b));
  });
  document.querySelectorAll<HTMLElement>('.gate-pin').forEach((g) => {
    const [a, b] = g.dataset.gateEdge!.split('|');
    const down = gateDown(c, s, a, b);
    g.classList.toggle('down', down);
    g.title = `${down ? 'Shutter DOWN' : 'Shutter up'}: ${GATE_NAMES[g.classList.contains('g1') ? 1 : 0]} set`;
  });
  const pos = (id: string) => c.location.nodes.find((n) => n.id === id) ?? c.location.nodes.find((n) => n.id === c.location.lair)!;
  const hp = pos(h.loc);
  const kp = pos(kAt);
  const same = !k.down && seen && h.loc === kAt;
  const th = document.getElementById('tok-h')!;
  th.style.left = `${hp.x / 10 - (same ? 3.4 : 0)}%`;
  th.style.top = `${hp.y / 6.4 - 8.5}%`;
  th.classList.toggle('hidden', h.hidden);
  const fol = document.getElementById('tok-fol')!;
  fol.hidden = !hereN;
  fol.classList.toggle('part', lead.count < hereN);
  fol.innerHTML = `${glyph('person')}${lead.count < hereN ? `${lead.count} of ${hereN} follow` : `${lead.count} with you`}`;
  const rh = document.getElementById('ring-h')!;
  rh.style.left = `${hp.x / 10}%`;
  rh.style.top = `${hp.y / 6.4}%`;
  const tk = document.getElementById('tok-k')!;
  tk.style.left = `${kp.x / 10 + (same ? 3.4 : 0)}%`;
  tk.style.top = `${kp.y / 6.4 - 9}%`;
  tk.classList.toggle('gone', k.down || !kAt);
  tk.classList.remove('slip');
  tk.classList.toggle('stunned', k.stunned > 0);
  tk.classList.toggle('ghost', !seen);
  tk.classList.toggle('finale', k.finale);
  tk.querySelector('.tag')!.textContent = seen ? short(c.killer.name) : 'last seen';
  const khp = document.getElementById('tok-khp')!;
  const shield = k.power === 'active' ? k.powerHealth : 0;
  (khp.querySelector('.hp') as HTMLElement).style.width = `${(k.health / k.maxHealth) * 100}%`;
  (khp.querySelector('.tmp') as HTMLElement).style.width = `${Math.min(100, (shield / k.maxHealth) * 100)}%`;
  khp.querySelector('span')!.textContent = `${k.health}${shield ? ` +${shield}` : ''}`;
  khp.title = `${k.health} of ${k.maxHealth}${shield ? `, and a shield of ${shield}` : ''}`;
  khp.classList.toggle('low', k.health <= k.maxHealth / 3);
  const rkEl = document.getElementById('ring-k')!;
  rkEl.style.left = `${kp.x / 10}%`;
  rkEl.style.top = `${kp.y / 6.4}%`;
  rkEl.classList.toggle('same', same);
  rkEl.classList.toggle('gone', k.down || !seen);
  const thr = document.getElementById('threat') as unknown as SVGLineElement;
  for (const [a, v] of [['x1', hp.x], ['y1', hp.y], ['x2', kp.x], ['y2', kp.y]] as const) thr.setAttribute(a, String(v));
  thr.classList.toggle('on', !k.down && !same && seen && neighbors(c, h.loc).includes(kAt));
  const board = document.getElementById('board')!;
  board.classList.toggle('dark', s.env.dark || song(c, s) === 1);
  board.classList.toggle('strobe', song(c, s) === 2);
}

// ── The deck: everything she can do, in one row ─────────────────────────────
/** Turn a reason into three words for a button. */
function why3(why?: string): string {
  return (why ?? '').replace(/^Rescue (\d+) survivors to unlock it$/, 'at $1 saved').replace(/^Not with \{him\} in the room$/, 'not with {him} here').replace(/^It wouldn’t do anything right now$/, 'no use right now').replace(/^Play it when \{he\} attacks you$/, 'when {he} attacks').replace(/^Needs (\d) nerve$/, 'needs $1 nerve').replace(/^\{He\} has to be here( or next door)?$/, 'get closer').replace(/^\{He\}’s out of reach$/, 'out of reach').replace(/^Nothing left to find here$/, 'searched out').replace(/^Nothing to search here$/, 'nothing here').replace(/^\{He\}’s down\. Get ready\.$/, '{he}’s down').replace(/^Finish this first$|^Not your turn$/, '');
}
const boltCost = (n: number) => (n ? `<span class="mc" title="Costs ${n} nerve">${n}${sym('nerve')}</span>` : '<span class="mc free">free</span>');

/** Lowest and highest damage a Hit can do from here. */
function hitRange(c: Content, s: GameState): string {
  const r = canReach(c, s) ? rangeTo(c, s) : 0;
  const top = attackParts(c, s, BASIC_HIT, 3, r).reduce((n, [, v]) => n + v, 0);
  return `1–${top} damage`;
}

function updateDeck(c: Content, s: GameState) {
  const h = s.heroine;
  const dm = DIFFICULTY[s.difficulty];
  const over = !!s.outcome;
  const mv = (o: { act: string; at?: string; g: string; name: string; sub: string; cost?: number; ok: boolean; why?: string; key: string; cls?: string }) =>
    `<button class="mv ${o.cls ?? ''}" data-act="${o.act}" ${o.at ? `data-at="${o.at}"` : ''} ${o.ok ? '' : 'disabled'} title="${esc(o.ok ? `${o.name} (${o.key})` : o.why ?? '')}">${glyph(o.g)}<span class="mn">${esc(o.name)}</span><span class="ms">${esc(o.ok ? o.sub : why3(o.why) || o.sub)}</span>${o.cost === undefined ? '' : boltCost(o.cost)}</button>`;
  const look = searchLook(c, s);
  const sc = check(c, s, { type: 'search' });
  const hc = check(c, s, { type: 'hit', at: 'killer' });
  const mc = check(c, s, { type: 'hit', at: 'minion' });
  const ab = check(c, s, { type: 'useAbility' });
  const ra = ruleAction(c);
  const rc = check(c, s, { type: 'ruleAct' });
  const an = check(c, s, { type: 'answer' });
  const moves = [
    mv({ act: 'search', g: 'search', name: 'Search', sub: isSearch(c, h.loc) || sc.ok ? `see ${look}, keep ${1 + (traits(c, s).keepBonus ?? 0)}` : 'find items', cost: 1, ok: sc.ok, why: sc.why, key: 'S' }),
    mv({ act: 'hit', at: 'killer', g: 'fist', name: `Hit {him}`, sub: hitRange(c, s), cost: 1, ok: hc.ok, why: hc.why, key: 'F', cls: 'atk' }),
    minionsAt(s, h.loc).length ? mv({ act: 'hit', at: 'minion', g: 'fist', name: `Hit ${c.killer.minions!.name.replace(/^(A|An) /, 'the ')}`, sub: `${plural(minionsAt(s, h.loc).reduce((n, m) => n + m.health, 0), 'health', 'health')}`, cost: 1, ok: mc.ok, why: mc.why, key: 'D', cls: 'atk' }) : '',
    mv({ act: 'useAbility', g: 'star', name: c.heroine.ability.name, sub: abilityUnlocked(c, s) ? c.heroine.ability.text : `at ${ABILITY_AT} saved`, cost: abilityUnlocked(c, s) ? 0 : undefined, ok: ab.ok, why: ab.why, key: 'A', cls: 'abil' }),
    ra && hasTag(c, h.loc, ra.tag) ? mv({ act: 'ruleAct', g: RULE_GLYPH[c.location.rule.kind], name: ra.label, sub: ra.text, cost: ra.cost, ok: rc.ok, why: rc.why, key: 'Q', cls: 'spot' }) : '',
    s.env.ringing === h.loc ? mv({ act: 'answer', g: 'phone', name: 'Answer it', sub: 'keeps {him} away', cost: traits(c, s).freeAnswer ? 0 : 1, ok: an.ok, why: an.why, key: 'Q', cls: 'spot' }) : '',
  ].join('');
  const cards = h.hand.map((x, i) => trickCard(c, s, actionDef(c, x.id), `data-card="${x.uid}"`, { chk: check(c, s, { type: 'playCard', uid: x.uid }), key: i + 1 })).join('');
  const g = guardNow(c, s);
  const block = Math.min(g.nerve + g.always, Math.max(1, killerAttack(c, s) - 1)); // a blow always lands for 1
  const can = check(c, s, { type: 'endTurn' }).ok;
  const rose = lastHorror !== null && h.horror > lastHorror;
  const fell = lastHorror !== null && h.horror < lastHorror;
  lastHorror = h.horror;
  const nerveMax = Math.max(h.nerve, dm.nerve);
  document.getElementById('deck')!.innerHTML = `
    <div class="stats">
      <div class="st hp ${h.health <= 2 ? 'bad' : ''}" title="Health ${h.health} of ${h.maxHealth}.${h.lives ? ` ${plural(h.lives, 'last breath', 'last breaths')} left: at 0 she gets back up and hits {him} hard.` : ' No last breath left.'}">${sym('health')}<b>${h.health}</b><small>/${h.maxHealth}</small>${h.lives ? `<span class="lives" >${'❤'.repeat(h.lives)}</span>` : ''}</div>
      <div class="st nv" title="Nerve: ${h.nerve} left this turn${h.freeSteps ? `, and ${plural(h.freeSteps, 'free step')}` : ''}">${sym('nerve')}${pips(h.nerve, nerveMax, 'nerve')}${h.freeSteps ? `<span class="fs" title="Free steps">${glyph('boot')}${h.freeSteps}</span>` : ''}</div>
      <div class="st hr ${rose ? 'up' : fell ? 'down' : ''} ${h.horror >= 5 ? 'bad' : ''}" title="Horror ${h.horror} of 6: you roll ${horrorDice(s)} dice. The more horror, the fewer dice.">${sym('horror')}${pips(h.horror, 6, 'horror')}<small>${horrorDice(s)}${sym('dice')}</small></div>
      ${s.mods.damage ? `<div class="st buff">next attack +${s.mods.damage}</div>` : ''}${h.payback ? `<div class="st buff">payback +${h.payback}</div>` : ''}${h.hidden ? '<div class="st buff hid">hidden</div>' : ''}
    </div>
    <div class="moves">${moves}</div>
    <div class="tricks ${h.hand.length ? '' : 'none'}">${cards || '<span class="none">No cards. You pick one after {his} turn.</span>'}</div>
    <div class="endcol"><div class="endtools"><button class="btn small undo" data-go="undo" ${canUndo() ? '' : 'disabled'} title="Take back your last step (Z)">${glyph('undo')}</button><button class="btn small bag-btn ${h.items.some((it) => check(c, s, { type: 'useItem', uid: it.uid }).ok) ? 'ready' : ''}" data-go="bag" title="Your bag">${glyph('pack')}<b>${h.items.length}</b></button></div>
      <button class="endturn" data-act="endTurn" ${can && !over ? '' : 'disabled'}><span>End turn</span><small>${block ? `${glyph('shield')} blocks ${block}` : 'no guard'}</small><i class="fill"></i></button></div>`;
}

/** A trick card, in the hand or on offer: what it's for, its name, and one line. */
function trickCard(_c: Content, _s: GameState, d: ActionCardDef, attrs: string, o: { chk?: { ok: boolean; why?: string }; key?: number; big?: boolean } = {}): string {
  const job = d.kind === 'reaction' ? 'defend' : ({ move: 'move', nerve: 'boost', attack: 'fight', focus: 'fight', lure: 'trick', hide: 'defend', barricade: 'trick', heal: 'heal', calm: 'heal', rally: 'people', search: 'find' } as Record<string, string>)[d.tags[0]] ?? 'trick';
  const g = { defend: 'shield', move: 'boot', boost: 'bolt', fight: 'fist', trick: 'wire', heal: 'heart', people: 'horn', find: 'search' }[job]!;
  const off = o.chk && !o.chk.ok;
  return `<button class="tc j-${job} ${off ? 'off' : ''} ${o.big ? 'big' : ''}" ${attrs} ${off ? 'aria-disabled="true"' : ''} title="${esc(off ? o.chk!.why ?? '' : d.flavor)}"><span class="t-g">${glyph(g)}</span><span class="t-n">${esc(d.name)}</span><span class="t-t">${esc(d.text)}</span>${off && why3(o.chk!.why) ? `<span class="t-w">${esc(why3(o.chk!.why))}</span>` : boltCost(d.cost)}${o.key ? `<kbd>${o.key}</kbd>` : ''}</button>`;
}

// ── The voice line and the glow: what to do next, and why ───────────────────
/** Where on screen an action lives. */
function targetOf(c: Content, a: Action): string {
  switch (a.type) {
    case 'step':
      return `[data-node="${a.to}"]`;
    case 'hit':
      return `[data-act="hit"][data-at="${a.at ?? 'killer'}"]`;
    case 'playCard':
      return `#deck [data-card="${a.uid}"]`;
    case 'react':
      return `[data-react="${a.uid}"]`;
    case 'useItem':
      return phone.matches && !bagOpen ? '.bag-btn' : `[data-item="${a.uid}"]`;
    case 'keep':
      return a.picks.map((i) => `[data-keep="${i}"]:not(.sel)`).join(',');
    case 'pick':
      return `[data-pick="${a.i}"]`;
    default:
      return c ? `[data-act="${a.type}"]` : '';
  }
}

function updateVoice(c: Content, s: GameState, force = false) {
  document.querySelectorAll('.glow').forEach((x) => x.classList.remove('glow'));
  const el = document.getElementById('voice');
  if (!el) return;
  if (s.outcome || playing) {
    el.innerHTML = '';
    return;
  }
  const on = guideOn() || force;
  const mine = s.phase === 'action' && !s.pending;
  const t = think(c, s);
  if (on) document.querySelectorAll(targetOf(c, t.action)).forEach((x) => x.classList.add('glow'));
  const lesson = mine ? dueLesson(c, s, seenLessons, t.action) : undefined;
  lessonNow = lesson?.id ?? '';
  const goal = s.killer.down ? 'Use the quiet turn' : currentGoal(c, s).title;
  const text = lesson ? lesson.text : on ? t.why : '';
  el.className = `voice ${lesson ? 'lesson' : ''}`;
  el.innerHTML = mine ? `${glyph(lesson ? 'bulb' : 'target')}<b>${esc(goal)}</b><span>${esc(text)}</span>${on ? '' : '<button class="btn tiny" data-go="hint" title="Light up a good next move (H)">Show me</button>'}` : '';
}

/** Nothing left but ending the turn: do it, after a moment she can stop. */
function scheduleAutoEnd(c: Content, s: GameState) {
  clearTimeout(endTimer);
  const btn = document.querySelector('.endturn');
  btn?.classList.remove('auto');
  if (!prefs.autoEnd || s.phase !== 'action' || s.pending || s.outcome || s.heroine.nerve > 0) return;
  if (legalActions(c, s).length !== 1) return;
  btn?.classList.add('auto');
  endTimer = window.setTimeout(() => game === s && !document.querySelector('.modal') && act({ type: 'endTurn' }), 1700);
}

// ── Overlays: one question at a time ────────────────────────────────────────
function updateOverlay() {
  if (playing) return;
  drawOverlay();
  // Under a question, the board and the buttons are out of reach: one set of controls at a time.
  document.getElementById('game')?.toggleAttribute('inert', !!document.querySelector('#overlay-root .overlay'));
}
const setOverlay = (html: string) => (document.getElementById('overlay-root')!.innerHTML = html);

function drawOverlay() {
  const s = game!;
  const c = content!;
  const p = s.pending;
  if (s.phase === 'over') return drawEnding(c, s);
  if (p?.kind === 'roll') return drawRoll(c, s);
  if (p?.kind === 'search') {
    const more = p.keep - keepPicks.length;
    return setOverlay(`<div class="overlay soft"><div class="ask search-ov">
      <h2>${more > 1 ? `Take ${more}` : keepPicks.length ? 'And one more' : 'Take one'}</h2>
      <div class="finds">${p.drawn.map((id, i) => {
        const d = itemDef(c, id);
        return `<button class="find k-${d.kind} ${keepPicks.includes(i) ? 'sel' : ''}" data-keep="${i}"><span class="i-ico">${itemIcon(d)}</span><b>${esc(d.name)}</b><span>${esc(d.text)}</span></button>`;
      }).join('')}</div></div></div>`);
  }
  if (p?.kind === 'reaction') {
    const dmg = s.attack?.damage ?? 0;
    const who = s.attack?.by !== undefined ? c.killer.minions?.name ?? 'Something' : c.killer.name;
    const cards = s.heroine.hand.filter((x) => actionDef(c, x.id).kind === 'reaction').map((x) => trickCard(c, s, actionDef(c, x.id), `data-react="${x.uid}"`, { big: true })).join('');
    return setOverlay(`<div class="overlay soft"><div class="ask react-ov">
      <h2>${esc(who)} swings: ${dmg} damage</h2>
      <p>${dmg >= s.heroine.health ? (s.heroine.lives ? 'That would take your last health. You’d get back up once more.' : '<b class="bad">That would kill you.</b>') : `You have ${s.heroine.health} health.`}</p>
      <div class="offer">${cards}</div>
      <button class="btn" data-act="takeHit">Take it: −${dmg} health</button>
    </div></div>`);
  }
  if (p?.kind === 'offer' && p.of === 'perk') return drawPerks(c, s, p.ids, p.why);
  if (p?.kind === 'offer') return drawTurnEnd(c, s, p.ids);
  setOverlay('');
}

function drawRoll(c: Content, s: GameState) {
  const r = s.rolling!;
  const d = actionDef(c, r.card);
  const hits = r.dice.filter((v) => v >= 5).length;
  const die = r.dice.findIndex((v) => v === 3 || v === 4);
  const dmg = (n: number) => {
    const e = (n >= 2 ? d.great : n === 1 ? d.good : d.fail)?.[0];
    if (!e || e.op === 'graze') return 1;
    return e.op === 'damage' ? attackParts(c, s, d, e.n, r.at === 'minion' ? 0 : r.range, r.at).reduce((n2, [, v]) => n2 + v, 0) : 0;
  };
  const free = !!traits(c, s).freePush;
  setOverlay(`<div class="overlay soft"><div class="ask roll-ov">
    <div class="dice">${r.dice.map((v, i) => `<div class="die ${v >= 5 ? 'hit' : i === die ? 'part offer' : v >= 3 ? 'part' : 'miss'}" style="animation-delay:${i * 0.07}s">${pip(v)}</div>`).join('')}</div>
    <h2>${hits ? plural(hits, 'hit') : 'So close'}</h2>
    <p class="hint">5 and 6 hit. A 3 or 4 almost does: push it, and it counts.</p>
    <div class="two">
      <button class="btn primary" data-act="push">Push it: ${dmg(hits + 1)} damage<small>${free ? 'free' : `horror +1 ${sym('horror')}`}</small></button>
      <button class="btn" data-act="resolveRoll">Keep it: ${dmg(hits)} damage</button>
    </div></div></div>`);
}

const PERK_WHY = { rescue: 'You saved them. You’re stronger for it.', act: '', start: 'Before the lights go down', turn: '' };
function perkCards(c: Content, s: GameState, ids: string[]): string {
  const mine = new Set(s.heroine.perks.map((id) => perkDef(c, id).family));
  return `<div class="offer perks">${ids
    .map((id, i) => {
      const p = perkDef(c, id);
      return `<button class="perk fam-${p.family}" data-pick="${i}"><span class="p-g">${glyph(FAMILY_GLYPH[p.family])}</span><b>${esc(p.name)}</b><span class="p-t">${esc(p.text)}</span><small>${esc(FAMILY_NAME[p.family])}${mine.has(p.family) ? ' · you have more of these' : ''}</small></button>`;
    })
    .join('')}</div>`;
}
function drawPerks(c: Content, s: GameState, ids: string[], why: keyof typeof PERK_WHY) {
  if (why === 'act') {
    const f = s.act === 3;
    const sum = turnSummary(c, s);
    return setOverlay(`<div class="overlay"><div class="ask act-ov ${f ? 'fin' : ''}">
      <div class="act-k">${f ? 'Act Three' : 'Act Two'}</div>
      <h1>${f ? esc(c.killer.finale.name) : 'He’s done playing'.replace('He', '{He}')}</h1>
      <p>${f ? esc(c.killer.finale.text) : `${esc(c.killer.power.name)}: ${esc(c.killer.power.text)}`}</p>
      ${flipped.filter((r) => r.kind === 'event').map((r) => eventDef(c, r.id!)).map((ev) => `<p class="act-ev">${glyph('reel')} <b>${esc(ev.name)}.</b> From now on: ${esc(Object.entries(ev.ongoing ?? {}).map(([k, n]) => modText(k as never, n as number)).join(', ') || describeEffects(c, ev.upkeep ?? []))}.</p>`).join('')}
      ${sum.chips ? `<div class="kt-sum">${sum.chips}</div>` : ''}
      <p class="act-pick">You catch your breath. <b>Pick an upgrade.</b></p>
      ${perkCards(c, s, ids)}</div></div>`);
  }
  const down = s.killer.down && s.killer.downTurn === s.round;
  setOverlay(`<div class="overlay soft"><div class="ask perk-ov"><h2>${down ? '{He}’s down!' : 'Pick an upgrade'}</h2><p>${down ? 'Not for long. Pick an upgrade while you can.' : PERK_WHY[why]} It lasts all night.</p>${perkCards(c, s, ids)}</div></div>`);
}

/** His whole turn in a few words: what he did, where he is, what changed. */
function turnSummary(c: Content, s: GameState): { head: string; where: string; chips: string; log: string } {
  const h = s.heroine;
  const k = s.killer;
  const ts = turnStart;
  if (!ts) return { head: 'The night goes on.', where: '', chips: '', log: '' };
  const lines = s.log.slice(ts.log);
  const hurt = lines.reduce((n, l) => n + Number(/^The blow lands: (\d+)/.exec(l.text)?.[1] ?? 0) + Number(/^She loses (\d+) health/.exec(l.text)?.[1] ?? 0), 0);
  const dead = s.slain - ts.slain;
  const breath = lines.some((l) => l.text.startsWith('LAST BREATH'));
  const chip = (cls: string, t: string) => `<span class="chip-s ${cls}">${t}</span>`;
  const chips: string[] = [];
  const places = [...new Set(lines.flatMap((l) => / kills .+ at (.+)\.$/.exec(l.text)?.[1] ?? []))];
  const head: string[] = [];
  if (breath) head.push('You should be dead. You got up, and hit {him} back.');
  else if (hurt) head.push(`{He} hurt you: −${hurt} health.`);
  if (dead) head.push(`{He} killed ${dead > 1 ? `${dead} people` : 'someone'}${places.length ? ` at ${esc(places.join(' and '))}` : ''}.`);
  if (!head.length) head.push(k.down ? 'Quiet. Nothing moves.' : lines.some((l) => /passes her by|avoids the blow|twists out/.test(l.text)) ? '{He} came for you, and missed.' : 'You’re safe, for now.');
  const dh = h.horror - ts.horror;
  if (dh > 0) chips.push(chip('warn', `horror +${dh}`));
  if (dh < 0) chips.push(chip('good', `horror −${-dh}`));
  const at = killerAttack(c, s);
  const mv = killerMoveValue(c, s);
  if (at > ts.attack) chips.push(chip('bad', `{he} now hits for ${at}`));
  if (mv > ts.move && !c.killer.gimmick?.kind.includes('stalk')) chips.push(chip('warn', `{he} now moves ${mv}`));
  const dm = s.minions.length - ts.minions;
  if (dm > 0) chips.push(chip('warn', `+${dm} ${esc(dm > 1 ? c.killer.minions!.plural : c.killer.minions!.name.replace(/^(A|An) /, ''))}`));
  const kAt = killerShownAt(c, s);
  const far = kAt === h.loc ? 0 : distances(c, h.loc)[kAt] ?? 9;
  const where = k.down ? '' : !killerSeen(c, s) ? (killerHeard(c, s) === 'close' ? '<b class="bad">Footsteps, close.</b>' : '{He}’s out of sight.') : far === 0 ? '<b class="bad">{He}’s right here with you.</b>' : `{He}’s at ${esc(nodeName(c, kAt))}, ${plural(far, 'step')} away.`;
  const seen = new Map<string, string>();
  for (const l of lines) if (!/'s turn\.$|^TERROR|^── /.test(l.text)) seen.set(l.text, l.tone ?? '');
  return { head: head.join(' '), where, chips: chips.join(''), log: [...seen].map(([t, tone]) => `<li class="${tone}">${esc(t)}</li>`).join('') };
}

function drawTurnEnd(c: Content, s: GameState, ids: string[]) {
  const sum = turnSummary(c, s);
  const cards = flipped
    .map((r) => {
      const d = r.kind === 'terror' ? terrorDef(c, r.id!) : r.kind === 'event' ? eventDef(c, r.id!) : undefined;
      const name = d?.name ?? c.killer.power.name;
      const text = d?.text ?? c.killer.power.text;
      const fx = d ? describeEffects(c, r.kind === 'event' ? eventDef(c, r.id!).upkeep ?? [] : d.effects) || Object.entries(d.ongoing ?? {}).map(([k, n]) => modText(k as never, n as number)).join(', ') : '';
      return `<div class="flip ${d?.tone === 'calm' || d?.tone === 'victim' ? 'calm' : ''}">${d ? `<div class="f-still">${eventStill(d, r.kind as 'terror' | 'event')}</div>` : ''}<div><b>${esc(name)}</b><p>${esc(text)}</p>${fx ? `<small>${esc(fx)}</small>` : ''}</div></div>`;
    })
    .join('');
  const n = s.act === 3 ? 0 : s.terrorDeck.length;
  setOverlay(`<div class="overlay"><div class="ask turn-ov">
    <div class="t-top"><h2>${sum.head}</h2><p>${sum.where}</p>${sum.chips ? `<div class="kt-sum">${sum.chips}</div>` : ''}</div>
    ${cards}
    ${sum.log ? `<details class="kt-more"><summary>Everything that happened</summary><ul class="kt-log">${sum.log}</ul></details>` : ''}
    <div class="pick-h"><b>${ids.length ? 'Pick a card for your next turn' : 'Your hand is full'}</b>${n ? `<span>${plural(n, 'turn')} until ${s.act === 1 ? 'Act Two' : 'the Finale'}</span>` : ''}</div>
    ${ids.length ? `<div class="offer">${ids.map((id, i) => trickCard(c, s, actionDef(c, id), `data-pick="${i}"`, { big: true, key: i + 1 })).join('')}</div>` : `<button class="btn primary" data-pick="-1">+1 nerve next turn</button>`}
  </div></div>`);
}

function drawEnding(c: Content, s: GameState) {
  const r = rating(s);
  const win = s.outcome === 'slain';
  const all = records();
  const got = recorded ? newlyDone(all) : [];
  const next = GOALS.filter((g) => !goalDone(g, all)).map((g) => ({ g, p: g.count(all) / g.of })).sort((a, b) => b.p - a.p)[0]?.g;
  const last = s.log.filter((l) => l.tone === 'killer' || l.tone === 'bad').slice(-3).map((l) => `<li>${esc(l.text)}</li>`).join('');
  const tip = s.heroine.items.every((i) => !itemDef(c, i.id).damage) ? 'Find a weapon early: it adds to every Hit, all night.'
    : s.saved < 4 ? 'Saving people is how you get stronger: 4 saved is your second upgrade.'
    : s.heroine.horror >= 5 ? 'High horror means fewer dice. Deep Breath, and saving a Push for when it counts, keep it down.'
    : 'Keep a Dodge for {his} turn. Nerve left over only softens the blow.';
  const fams: Record<string, number> = {};
  for (const id of s.heroine.perks) fams[perkDef(c, id).family] = (fams[perkDef(c, id).family] ?? 0) + 1;
  const build = Object.entries(fams).sort((a, b) => b[1] - a[1])[0]?.[0] as PerkFamily | undefined;
  document.querySelector('.roll-line')?.remove();
  setOverlay(`<div class="overlay"><div class="modal ending ${win ? 'win' : 'lose'}">
    <div class="end-poster">${comboPoster(c.location.id, c.killer.id)}</div>
    <div class="end-body">
      <div class="end-kicker">${win ? `${esc(c.killer.name)} is dead` : `You fell in ${s.act === 3 ? 'the Finale' : ACT_NAME[s.act]}`}</div>
      <h2>${win ? 'THE END' : 'CUT TO BLACK'}</h2>
      <div class="stars" aria-label="${r.stars} of 5 stars">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</div>
      <p><i>${esc(r.blurb)}</i></p>
      <div class="end-nums"><span><b>${s.saved}</b> saved</span><span><b>${s.round}</b> turns</span><span><b>${score(s)}</b> points</span>${recorded?.ms ? `<span><b>${Math.max(1, Math.round(recorded.ms / 60000))}</b> min</span>` : ''}</div>
      ${got.length ? `<ul class="goals got">${got.map((g) => `<li class="done"><i>✓</i><span><b>${esc(g.name)}</b> <small>${esc(g.text)}</small>${rewardsOf(g.id).length ? `<em>Unlocked ${esc(rewardsOf(g.id).join(' · '))}</em>` : ''}</span></li>`).join('')}</ul>` : next ? `<p class="end-next">${glyph('target')} Next: <b>${esc(next.name)}</b>. ${esc(next.text)}${next.of > 1 ? ` (${Math.min(next.count(all), next.of)}/${next.of})` : ''}</p>` : ''}
      ${build ? `<p class="end-build">${glyph(FAMILY_GLYPH[build])} Your build: <b>${FAMILY_NAME[build]}</b>. ${s.heroine.perks.map((id) => esc(perkDef(c, id).name)).join(', ')}.</p>` : ''}
      ${win ? '' : `<div class="end-why"><ul>${last}</ul><p class="tip">${glyph('bulb')} ${tip}</p></div>`}
    </div>
    <div class="end-btns">
      <button class="btn primary" data-go="again">${night.daily ? 'Try it again' : win ? 'Another Night' : 'Again: new twist'}</button>
      <button class="btn" data-go="surprise">${glyph('die')} Surprise Me</button>
      <button class="btn" data-go="share">${glyph('share')} Share</button>
      <button class="btn" data-go="quit">Menu</button>
    </div>
  </div></div>`);
}

// ── Doing things ────────────────────────────────────────────────────────────
function act(a: Action) {
  if (!game || !content || playing) return;
  clearTimeout(endTimer);
  const prev = game;
  const c = content;
  let next = dispatch(c, prev, a);
  if (next === prev) return;
  tickClock();
  if (a.type === 'endTurn') {
    flipped = [];
    turnStart = { log: prev.log.length, slain: prev.slain, horror: prev.heroine.horror, attack: killerAttack(c, prev), move: killerMoveValue(c, prev), minions: prev.minions.length };
  }
  // Nothing to choose, nothing to ask: a search that keeps everything it found just keeps it.
  let found: string[] = [];
  if (next.pending?.kind === 'search' && next.pending.keep >= next.pending.drawn.length) {
    found = next.pending.drawn;
    const fx = next.fx;
    next = dispatch(c, next, { type: 'keep', picks: found.map((_, i) => i) });
    next.fx = [...fx, ...next.fx];
  }
  keepPicks = [];
  // She did something: the lesson on the voice line has been acted on.
  if (lessonNow && prev.phase === 'action' && !prev.pending) {
    seenLessons.add(lessonNow);
    store(LESSONS_KEY, [...seenLessons]);
  }
  game = next;
  if (a.type === 'step' && prev.phase === 'action') history.push(prev);
  else history = [];
  inspectNode(null);
  persist(); // before anything is drawn: the ending counts this night too
  const rolled = !!next.lastRoll && next.lastRoll.id !== prev.lastRoll?.id && next.pending?.kind !== 'roll';
  const show = () => {
    if (rolled) showRoll(next);
    if (!runFx(next, a.type === 'endTurn')) updateGame();
  };
  if (rolled && prev.phase === 'action' && everythingOnIt(prev, next)) void slowRoll(next.lastRoll!.dice, next.lastRoll!.converted).then(show);
  else show();
  if (found.length) toast(`${glyph('pack')} Found <b>${esc(found.map((id) => itemDef(c, id).name).join(', '))}</b>`, 2600);
}

/** Only steps can be taken back, and only while nothing was rolled, drawn or offered since. */
function canUndo(): boolean {
  const prev = history[history.length - 1];
  return !!game && !!prev && game.phase === 'action' && !game.pending && prev.rng === game.rng && prev.saved === game.saved && prev.heroine.health === game.heroine.health && killerSeen(content!, prev) === killerSeen(content!, game);
}
function undo() {
  if (!canUndo() || playing) return;
  clearTimeout(endTimer);
  game = { ...history.pop()!, fx: [] };
  audio.play('click');
  updateGame();
  persist();
}

/** How a roll went, in one line that never blocks: the dice, then what they did. */
function showRoll(s: GameState) {
  const r = s.lastRoll!;
  const dmg = s.fx.find((f) => f.t === 'damage');
  const total = dmg && dmg.t === 'damage' ? dmg.parts.reduce((n, [, v]) => n + v, 0) : 1;
  document.querySelector('.roll-line')?.remove();
  const el = document.createElement('div');
  el.className = `roll-line b-${r.band}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `<span class="rl-dice">${r.dice.map((v, i) => `<i class="${v >= 5 || r.converted.includes(i) ? 'hit' : ''}">${v}</i>`).join('')}</span><b>${r.successes ? plural(r.successes, 'hit') : 'A scratch'}: ${total} damage</b>${dmg && dmg.t === 'damage' && dmg.parts.length > 1 ? `<small>${dmg.parts.map(([l, v]) => `${esc(l)} ${v}`).join(' + ')}</small>` : ''}`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

/** A location rule's change, in one plain sentence. */
function envMsg(c: Content, s: GameState, text: string): string {
  const sg = SONGS.find((x) => x.name === text);
  if (sg) return `Now playing: ${sg.name}. ${sg.text}`;
  switch (text) {
    case 'Fire stoked':
      return `The campfire roars back up (fuel ${s.env.fuel}/3). Nobody can attack anyone in it.`;
    case 'Fire out':
      return 'The campfire is out. It’s no longer a safe place.';
    case 'Shutters':
      return `The ${GATE_NAMES[s.env.gate ?? 0]} shutters are down now; the others are open.`;
    case 'Bus is here':
      return 'The bus is at the shelter. It leaves when you end your turn, with everyone waiting there.';
    case 'Look out':
      return 'From up here you can see {him}. You can follow {him} until the turn ends.';
    case 'Phone ringing':
      return s.env.ringing ? `A phone is ringing at ${nodeName(c, s.env.ringing)}.` : 'A phone is ringing.';
    default:
      return text;
  }
}

// ── Watch him come: his movement replays on the map, one step at a time ────
let playing = false; // a replay is running: overlays, input and board updates wait
let playFast = false; // a click (or reduced motion) skips to the end
const PLAY_EVENTS = new Set<Fx['t']>(['kstep', 'kstrike', 'nearMiss', 'snare', 'victimSlain']);

const beats = new Set<() => void>();
/** A pause in a replay. A tap ends it at once. */
function beat(ms: number): Promise<void> {
  if (playFast) return Promise.resolve();
  return new Promise((r) => {
    const done = () => {
      clearTimeout(id);
      beats.delete(done);
      r();
    };
    const id = window.setTimeout(done, ms);
    beats.add(done);
  });
}
function skipPlay() {
  playFast = true;
  for (const done of [...beats]) done();
}

/** A roll that could put him down, or that she may not live to take again. */
function everythingOnIt(prev: GameState, next: GameState): boolean {
  if (reducedMotion.matches || prev.killer.down || rangeTo(content!, prev) > 0) return false;
  const hit = next.fx.find((f) => f.t === 'damage');
  const total = hit?.t === 'damage' ? hit.parts.reduce((n, [, v]) => n + v, 0) : 0;
  const best = total + next.lastRoll!.dice.length - next.lastRoll!.successes;
  const alone = npcAt(prev, prev.heroine.loc) === 0;
  return barLeft(prev) <= best || (alone && prev.heroine.health <= killerAttack(content!, prev));
}
/** The dice turn over one at a time, a heartbeat each. */
async function slowRoll(dice: number[], converted: number[]) {
  playing = true;
  playFast = false;
  document.body.classList.add('playing', 'hush');
  document.querySelector('.roll-line')?.remove();
  const el = document.createElement('div');
  el.className = 'roll-line slow';
  el.innerHTML = `<span class="rl-dice">${dice.map(() => '<i class="face-down">?</i>').join('')}</span>`;
  document.body.appendChild(el);
  audio.duck(0.4 * dice.length + 0.6);
  try {
    await beat(350);
    for (const [i, v] of dice.entries()) {
      const die = el.querySelectorAll('i')[i];
      die.className = v >= 5 || converted.includes(i) ? 'hit' : '';
      die.textContent = String(v);
      audio.beat(0.5 + i * 0.12);
      await beat(420);
    }
  } finally {
    el.remove();
    playing = false;
    document.body.classList.remove('playing', 'hush');
  }
}

/** Play this batch of effects. Returns true when a replay took over (it updates the game when done). */
function runFx(s: GameState, hisTurn = false): boolean {
  // His turn always plays out on the board (a breath, his moves, the kills, a hold), even when he
  // doesn't walk: the summary never lands before what it sums up.
  if (screen === 'game' && (hisTurn || s.fx.some((f) => PLAY_EVENTS.has(f.t)))) {
    void playback(s);
    return true;
  }
  for (const f of s.fx) runOne(f, s);
  return false;
}

/** A brief mark on the map: a death, a tripwire. */
function mapMark(at: NodeId, text: string, cls: string) {
  const n = content?.location.nodes.find((x) => x.id === at);
  const board = document.getElementById('board');
  if (!n || !board) return;
  const m = document.createElement('div');
  m.className = `kill-mark ${cls}`;
  m.textContent = text;
  m.style.left = `${n.x / 10}%`;
  m.style.top = `${n.y / 6.4}%`;
  board.appendChild(m);
  setTimeout(() => m.remove(), 1600);
}

/** His token walks node to node with footsteps; a hush before he swings; a slow beat on a near-miss. */
async function playback(s: GameState) {
  const c = content!;
  playing = true;
  playFast = reducedMotion.matches;
  document.body.classList.add('playing');
  setOverlay('');
  document.getElementById('game')?.removeAttribute('inert');
  document.querySelector('.toast')?.remove();
  document.querySelectorAll('.glow').forEach((x) => x.classList.remove('glow'));
  const voice = document.getElementById('voice');
  if (voice && s.phase !== 'action') voice.innerHTML = `<b>{His} turn</b><span>${touchOnly.matches ? 'Tap' : 'Click'} to skip</span>`;
  const tok = document.getElementById('tok-k');
  const ring = document.getElementById('ring-k');
  const wait = beat;
  const her = s.heroine.loc;
  const place = (id: NodeId) => {
    const n = c.location.nodes.find((x) => x.id === id);
    if (!n || !tok || !ring) return;
    const same = id === her;
    tok.classList.remove('gone');
    tok.style.left = `${n.x / 10 + (same ? 3.4 : 0)}%`;
    tok.style.top = `${n.y / 6.4 - 9}%`;
    ring.style.left = `${n.x / 10}%`;
    ring.style.top = `${n.y / 6.4}%`;
  };
  // Calm moments stay quick; the last steps toward her, and the swing, take their time.
  const far = (at: NodeId) => distances(c, her)[at] ?? 9;
  const near = (v: number) => document.documentElement.style.setProperty('--near', String(v));
  const mute = !killerHeard(c, s) && !killerSeen(c, s);
  const dire = !s.killer.down && (s.heroine.health <= 3 || (s.attack?.damage ?? 0) >= s.heroine.health);
  let sight = !tok?.classList.contains('ghost') && !tok?.classList.contains('gone');
  document.querySelectorAll('.node.maybe').forEach((x) => x.classList.remove('maybe'));
  try {
    await wait(350); // a breath: the stage clears, then he moves
    for (const f of s.fx) {
      if (f.t === 'kstep') {
        const d = far(f.at);
        if (f.seen) {
          if (!sight) {
            // Out of the dark, right next door.
            document.body.classList.add('hush');
            audio.duck(0.8);
            await wait(600);
            document.body.classList.remove('hush');
          }
          sight = true;
          tok?.classList.remove('ghost', 'slip');
          tok?.classList.toggle('blink', !!f.jump);
          place(f.at);
          near(d === 0 ? 1 : 0.8);
          audio.step(d === 0 ? 1 : d === 1 ? 0.8 : 0.5);
          await wait(d === 0 ? 1000 : d === 1 ? 800 : 480);
          tok?.classList.remove('blink');
        } else {
          if (sight) tok?.classList.add('ghost', 'slip'); // he slips away
          const gone = sight;
          sight = false;
          near(d <= 2 && !mute ? 0.45 : 0.1);
          if (!mute) audio.step(d <= 2 ? 0.5 : 0.18);
          await wait(gone ? 600 : mute ? 150 : d <= 2 ? 520 : 260);
        }
      } else if (f.t === 'kstrike') {
        document.body.classList.add('hush');
        audio.duck(dire ? 1.8 : 1.1);
        for (let i = 0; i < (dire ? 3 : 1); i++) {
          audio.beat(0.6 + i * 0.2);
          await wait(dire ? 560 : 850);
        }
        document.body.classList.remove('hush');
      } else if (f.t === 'victimSlain') {
        runOne(f, s);
        mapMark(f.at, '✝', '');
        await wait(700);
      } else if (f.t === 'snare') {
        audio.play('hit');
        shake();
        mapMark(f.at, 'SNAP', 'good');
        await wait(650);
      } else if (f.t === 'nearMiss') {
        document.body.classList.add('slowmo');
        audio.duck(1);
        if (!playFast) banner(f.text);
        await wait(850);
        document.body.classList.remove('slowmo');
      } else runOne(f, s);
    }
    await wait(500); // let where he ended up sink in before the summary
  } finally {
    playing = false;
    document.body.classList.remove('playing', 'hush', 'slowmo');
    tok?.classList.remove('blink');
    if (game && screen === 'game') {
      persist(); // with the cards his turn flipped
      updateGame();
    }
  }
}

function runOne(f: Fx, s: GameState) {
  const c = content!;
  switch (f.t) {
    case 'terror':
    case 'event':
      flipped.push({ kind: f.t, id: f.id });
      audio.play('card');
      break;
    case 'power':
      flipped.push({ kind: 'power' });
      audio.play('killer');
      flash(false);
      break;
    case 'act':
      flipped = []; // the act card says what's new
      audio.play('finale');
      flash(true);
      banner(f.act === 3 ? c.killer.finale.name.toUpperCase() : 'ACT TWO');
      break;
    case 'knockdown':
      audio.play('stun');
      flash(true);
      shake();
      banner('{HE}’S DOWN'.replace('{HE}', c.killer.pronoun === 'she' ? 'SHE' : 'HE'));
      break;
    case 'env':
      audio.play(/High Tide/i.test(f.text) ? 'tide' : /Blackout|Fire out|Shutters/i.test(f.text) ? 'blackout' : /ringing|Bus/i.test(f.text) ? 'ring' : /Trap|Taken|Posed/i.test(f.text) ? 'killer' : /freed|stoked/i.test(f.text) ? 'saved' : 'card');
      if (s.phase === 'action') toast(esc(f.msg ?? envMsg(c, s, f.text)), 3500);
      break;
    case 'revive':
      audio.play('finale');
      flash(true);
      shake();
      banner(f.who === 'killer' ? c.killer.revive.name.toUpperCase() : 'NOT YET');
      break;
    case 'bloodlust':
      audio.play('killer');
      break;
    case 'unlock':
      toast(`${glyph('star')} <b>${esc(c.heroine.ability.name)}</b>: free, once a turn. ${esc(c.heroine.ability.text)}`, 5000);
      break;
    case 'dice':
      audio.play('dice');
      break;
    case 'card':
      audio.play('card');
      break;
    case 'move':
      audio.play('move');
      break;
    case 'item':
      audio.play('item');
      break;
    case 'killerAppears':
      audio.play('killer');
      lastQuote = c.killer.quotes[Math.floor(Math.random() * c.killer.quotes.length)];
      flash(false);
      break;
    case 'wound':
      audio.play('wound');
      flash(false);
      shake();
      break;
    case 'guard':
      audio.play('hide');
      break;
    case 'hit':
      audio.play('hit');
      shake();
      break;
    case 'victimSlain':
      audio.play('slain');
      flash(false);
      break;
    case 'saved':
      audio.play('saved');
      mapMark(s.heroine.loc, `+${f.n} saved`, 'good');
      break;
    case 'hide':
      audio.play('hide');
      break;
    case 'minion':
      audio.play('killer');
      break;
    case 'stun':
      audio.play('stun');
      break;
    case 'win':
      audio.play('win');
      break;
    case 'lose':
      audio.play('lose');
      break;
  }
}

function flash(white: boolean) {
  const f = document.getElementById('flash')!;
  f.className = '';
  void f.offsetWidth;
  f.className = `on ${white ? 'white' : ''}`;
}
function shake() {
  const g = document.getElementById('game');
  if (!g) return;
  g.classList.remove('shake');
  void g.offsetWidth;
  g.classList.add('shake');
}
function banner(text: string) {
  const b = document.createElement('div');
  b.className = 'banner';
  b.textContent = text;
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 2300);
}

let toastTimer = 0;
/** A line that fades on its own. Never a question, never in the way of a button. */
function toast(html: string, ms = 4000) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  t.innerHTML = `<span>${html}</span>`;
  const dock = screen === 'game' ? document.getElementById('bottombar') : undefined;
  if (dock) t.style.bottom = `${Math.max(8, window.innerHeight - dock.getBoundingClientRect().top + 8)}px`;
  document.body.appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.remove(), ms);
}

function setMood(horror: number, finale: boolean, near: boolean) {
  document.documentElement.style.setProperty('--horror', String(Math.min(1, horror / 6 + (finale ? 0.25 : 0))));
  document.body.classList.toggle('pulse', horror >= 3 || near || finale);
  setGrainIntensity(prefs.grain * (0.7 + horror / 10 + (finale ? 0.3 : 0)));
  audio.setMood({ horror, finale, killerNear: near });
}

// ── Modals ──────────────────────────────────────────────────────────────────
function modal(html: string) {
  const o = document.createElement('div');
  o.className = 'overlay';
  o.innerHTML = `<div class="modal">${html}<div style="text-align:right;margin-top:16px"><button class="btn" data-close>Close</button></div></div>`;
  o.addEventListener('click', (e) => {
    if (e.target === o || (e.target as HTMLElement).closest('[data-close]')) o.remove();
    const go = (e.target as HTMLElement).closest<HTMLElement>('[data-go]')?.dataset.go;
    if (go) {
      o.remove();
      navigate(go);
    }
    const item = (e.target as HTMLElement).closest<HTMLElement>('[data-item]');
    if (item) {
      o.remove();
      tapItem(item);
    }
  });
  document.body.appendChild(o);
  return o;
}

// ── Looking things up ───────────────────────────────────────────────────────
function inspectNode(id: string | null) {
  const el = document.getElementById('inspect');
  if (!el || !game || !content) return;
  if (!id) {
    el.hidden = true;
    return;
  }
  const s = game;
  const c = content;
  const n = c.location.nodes.find((x) => x.id === id)!;
  const v = npcAt(s, id);
  const out: string[] = [];
  const add = (cls: string, t: string) => out.push(`<li class="${cls}">${t}</li>`);
  if (check(c, s, { type: 'step', to: id }).ok) add('', stepCost(c, s, id) ? `Walk here: ${stepCost(c, s, id)} nerve.` : 'Walk here: free.');
  if (id === s.heroine.loc) add('', '<b>You’re here.</b>');
  if (!s.killer.down && id === s.killer.loc && killerSeen(c, s)) add('bad', `<b>${esc(c.killer.name)} is here.</b>`);
  else if (!killerSeen(c, s) && !s.killer.down) {
    if (id === s.env.seen) add('bad', 'You last saw {him} here.');
    if (killerHeard(c, s) && s.env.could?.includes(id)) add('bad', 'From the footsteps, {he} could be here.');
  }
  if (n.exit) add('good', exitOpen(c, s, id) ? '<b>Exit.</b> Bring people here to save them.' : s.lockedExit === id ? 'Exit: locked until Act Two.' : 'Bus stop: an exit every 3rd turn.');
  if (v) add('', `${plural(v, 'survivor')}.${id === s.heroine.loc ? ` Up to ${escortCap(c, s)} follow you.` : ''}`);
  for (const x of specialsAt(s, id)) add('', `<b>${esc(specialDef(c, x.id).name)}.</b> ${esc(specialDef(c, x.id).text)}`);
  const mins = minionsAt(s, id);
  if (mins.length) add('bad', `${esc(mins.length > 1 ? c.killer.minions!.plural : c.killer.minions!.name)}.`);
  const left = s.piles[id]?.cards.length ?? 0;
  if (left) add('', `${plural(left, 'item')} to find.`);
  if (id === c.location.lair) add('', s.captives?.length ? `{His} lair. ${s.captives.length} held here: get in to free them.` : '{His} lair.');
  if ((s.barricades[id] ?? 0) > 0) add('good', `Barricaded: costs {him} ${plural(s.barricades[id], 'move')}.`);
  const wire = s.snares.find((x) => x.at === id);
  if (wire) add('good', `Your tripwire: ${wire.n} damage.`);
  if (s.traps?.includes(id)) add('bad', 'A steel trap: 1 damage if you step in.');
  if (s.killer.posed === id) add('bad', '{His} mannequin: {he} strikes here next turn.');
  if (haven(c, s, id)) add('good', 'The campfire: nobody can hurt anyone here.');
  if (n.tags?.includes('outdoor') && c.location.rule.kind === 'cold') add('', 'Outdoors: end your turn here and you get colder.');
  if (n.tags?.includes('warm') && c.location.rule.kind === 'cold') add('good', 'A fire: warm up here.');
  if (n.tags?.includes('corn')) add('', 'Corn: you only see {him} from 1 step away.');
  const ra = ruleAction(c);
  if (ra && n.tags?.includes(ra.tag)) add('', `<b>${esc(ra.label)}</b> here: ${esc(ra.text)}.`);
  const shut = neighbors(c, id).filter((x) => gateDown(c, s, id, x));
  if (shut.length) add('bad', `Shutter down toward ${shut.map((x) => esc(nodeName(c, x))).join(', ')}.`);
  if (v && s.act < 3) add('dim', `If {he} kills here, they run: ${[...new Set(panicTable(c, id))].map((x) => (x ? esc(nodeName(c, x)) : 'or freeze')).join(', ')}.`);
  el.innerHTML = `<h5>${esc(n.name)}</h5><ul>${out.join('') || `<li class="dim">${esc(n.flavor)}</li>`}</ul>`;
  el.hidden = false;
  el.dataset.at = id;
  const x = n.x / 10;
  const y = n.y / 6.4;
  el.style.left = x > 60 ? '' : `calc(${x}% + 6%)`;
  el.style.right = x > 60 ? `calc(${100 - x}% + 6%)` : '';
  el.style.top = y > 50 ? '' : `${y}%`;
  el.style.bottom = y > 50 ? `${100 - y}%` : '';
}

/** An item: use it if using it does something now, otherwise say what it is. */
function tapItem(el: HTMLElement) {
  if (!game || !content) return;
  const uid = +el.dataset.item!;
  if (check(content, game, { type: 'useItem', uid }).ok) return act({ type: 'useItem', uid });
  if (el.dataset.tell) toast(el.dataset.tell, 4500);
}

function showBag() {
  if (!game || !content) return;
  const s = game;
  const c = content;
  bagOpen = true;
  const o = modal(`<h2>Bag</h2><p>Lit items can be used now, for free. Everything else works on its own.</p><div class="bag big">${s.heroine.items.map((it) => bagItem(c, s, it)).join('') || '<span class="none">Empty. Search places with a magnifying glass.</span>'}</div>`);
  const gone = new MutationObserver(() => {
    if (o.isConnected) return;
    gone.disconnect();
    bagOpen = false;
    if (game && content) updateVoice(content, game);
  });
  gone.observe(document.body, { childList: true });
  updateVoice(c, s);
}

function showMapKey() {
  const c = content;
  const row = (mark: string, text: string) => `<tr><td>${mark}</td><td>${text}</td></tr>`;
  const b = (cls: string, html: string) => `<span class="badge ${cls}">${html}</span>`;
  const tw = c && game ? twistDef(c, game) : undefined;
  const g = c?.killer.gimmick;
  const rk = c?.location.rule.kind;
  modal(`<h2>On the map</h2><table class="keytable">
    ${tw ? row(glyph('die'), `<b>Tonight: ${esc(tw.name)}.</b> ${esc(tw.text)}`) : ''}
    ${c ? row(glyph(RULE_GLYPH[c.location.rule.kind] ?? 'reel'), `<b>${esc(c.location.rule.name)}.</b> ${esc(c.location.rule.text)}`) : ''}
    ${g ? row(glyph(GIMMICK_GLYPH[g.kind]), `<b>${esc(g.name)}.</b> ${esc(g.text)}`) : ''}
    ${row('<span class="kring reach"></span>', '<b>Glowing gold.</b> You can walk there now.')}
    ${row(`<span class="step-cost inline">1${sym('nerve')}</span>`, '<b>What a step costs.</b> 1 nerve, or “free” when you have a free step.')}
    ${row(b('exitb', 'EXIT'), '<b>Exit.</b> Bring people here to save them.')}
    ${row(glyph('person'), '<b>People.</b> Walk in, and up to 2 follow you out. They won’t follow you into a room with {him} in it.')}
    ${row(b('search', glyph('search')), '<b>Things to find.</b> Search here once a turn.')}
    ${row('<span class="kpin him"></span>', '<b>The killer.</b> A red dashed line means {he}’s one step away.')}
    ${row('<span class="kring maybe"></span>', '<b>Footsteps.</b> {He}’s out of sight, and could be here. The faded pin is where you last saw {him}.')}
    ${row('<span class="kring lair"></span>', '<b>{His} lair.</b> {He} comes back here.')}
    ${row(b('barr', `${glyph('barricade')}3`), '<b>Barricade.</b> Costs {him} that many moves.')}
    ${row(b('wire', `${glyph('wire')}4`), '<b>Your tripwire.</b> The next one to walk in takes that much, and stops.')}
    ${rk === 'shutters' ? row(`<span class="gate-pin g0 down kpin-inline">${glyph('lock')}</span>`, '<b>Shutter.</b> A lit lock is a closed path.') : ''}
    ${rk === 'corn' ? row(b('env corn', glyph('corn')), '<b>Corn.</b> It swallows {his} footsteps.') : ''}
    ${g?.kind === 'traps' ? row(b('trap', glyph('trap')), '<b>{His} trap.</b> 1 damage if you step in.') : ''}
    ${g?.kind === 'pose' ? row(b('posed', `${glyph('mannequin')}next`), '<b>Mannequin.</b> {He} strikes here next.') : ''}
    ${g?.kind === 'captives' ? row(b('captive', `${glyph('lock')}1 held · 2 turns`), '<b>Captives.</b> Reach {his} lair in time to free them.') : ''}
    ${c?.killer.minions ? row('<span class="minion">☠</span>', `<b>${esc(c.killer.minions.plural)}.</b> ${esc(c.killer.minions.text)}`) : ''}
  </table>`);
}

function showRules() {
  const dm = DIFFICULTY[game?.difficulty ?? difficulty];
  modal(`<h2>How to Play</h2>
  <p class="big-line"><b>Save people. Get stronger. Put {him} down.</b></p>
  <p>Tap what glows. The line above the buttons says why.</p>
  <h3>Your turn</h3>
  <p>You have ${dm.nerve} nerve ${sym('nerve')}. <b>Walk</b> to a glowing place, <b>Search</b> where there’s a magnifying glass, or <b>Hit</b> {him}: 1 nerve each (Search and Hit once a turn). <b>Cards</b> are one-time tricks that do exactly what they say. Nerve you don’t spend softens {his} hit: 1 each, up to 2, but it always lands for at least 1. Only a card like <b>Dodge</b> stops it.</p>
  <h3>{His} turn</h3>
  <p><b>If {he} can reach you, {he} comes for you.</b> Otherwise {he} goes after someone else. People standing with you are hit before you are. You only see {him} from next door. Further off, you hear footsteps: red rings mark where {he} could be. Something else happens, too. Then you pick 1 of 3 cards for your next turn.</p>
  <h3>Getting stronger</h3>
  <p>People follow you. Walk them to an <b>EXIT</b>. At ${PERK_AT.join(', ')} saved you pick an <b>upgrade</b> that lasts all night; at ${ABILITY_AT} your own ability unlocks. Weapons and {his} secrets, found by searching, make every Hit stronger.</p>
  <h3>Three acts</h3>
  <p>Acts One and Two last ${ACT_TURNS[0]} and ${ACT_TURNS[1]} turns. Empty {his} bar and {he}’s <b>knocked down</b>: an upgrade for you, one quiet turn, and then {he}’s back, tougher. In the <b>Finale</b> {he} hunts only you, and this time {he} stays down.</p>
  <h3>Horror and dice</h3>
  <p>A Hit rolls dice: 5 or 6 hits. The more horror ${sym('horror')}, the fewer dice (${dm.track.map((d, i) => `${i}→${d}`).join(', ')}). If a die shows 3 or 4 you can <b>push it</b>: it counts as a hit, for 1 horror. Even with no hits you do 1 damage.</p>
  <h3>At 0 health</h3>
  <p>${dm.lives ? `You have ${plural(dm.lives, 'last breath', 'last breaths')} (${esc(dm.label)}): you get back up on ${dm.breath} health, and hit {him} for ${dm.breathHit}.` : `On ${esc(dm.label)} there is no last breath.`}</p>
  <h3>Keys</h3><p>S search · F hit · A ability · Q use the place you’re at · 1–4 cards and picks · E end turn · H show me · Z undo a step · R rules</p>`);
}

function showSettings() {
  const flip = (id: string, label: string, on: boolean, note = '') => `<div class="row"><span>${label}${note ? `<small>${note}</small>` : ''}</span><button class="btn small" id="${id}">${on ? 'On' : 'Off'}</button></div>`;
  const slide = (id: string, label: string, v: number) => `<div class="row"><span>${label}</span><input type="range" id="${id}" aria-label="${label}" min="0" max="1" step="0.05" value="${v}"></div>`;
  const o = modal(`<h2>Settings</h2>
    ${flip('s-guide', 'Guide', guideOn(), 'The next good move glows, and says why.')}
    ${flip('s-auto', 'End my turn for me', prefs.autoEnd, 'When there’s nothing left to do.')}
    ${flip('s-sound', 'Sound', prefs.sound)}
    ${slide('s-vol', 'Volume', prefs.volume)}
    ${slide('s-music', 'Music', prefs.music)}
    ${slide('s-grain', 'Film grain', prefs.grain)}
    <div class="row"><span>When it’s a tie <small id="s-tie-t">${esc(TIEBREAK[prefs.tiebreak].text)}</small></span><button class="btn small" id="s-tie">${esc(TIEBREAK[prefs.tiebreak].label)}</button></div>
    <div class="row"><span>Teach me everything again</span><button class="btn small" id="s-reset">Reset</button></div>`);
  const on = (id: string, ev: string, fn: (el: HTMLInputElement) => void) => {
    const el = o.querySelector<HTMLInputElement>(`#${id}`)!;
    el.addEventListener(ev, () => {
      fn(el);
      savePrefs();
    });
  };
  const again = () => game && screen === 'game' && updateGame();
  on('s-guide', 'click', (el) => {
    prefs.guide = !guideOn();
    el.textContent = prefs.guide ? 'On' : 'Off';
    again();
  });
  on('s-auto', 'click', (el) => {
    prefs.autoEnd = !prefs.autoEnd;
    el.textContent = prefs.autoEnd ? 'On' : 'Off';
  });
  on('s-sound', 'click', (el) => {
    prefs.sound = !prefs.sound;
    audio.setEnabled(prefs.sound);
    el.textContent = prefs.sound ? 'On' : 'Off';
    again();
  });
  on('s-tie', 'click', (el) => {
    const order: TieBreak[] = ['adverse', 'plausible', 'comedic', 'random'];
    prefs.tiebreak = order[(order.indexOf(prefs.tiebreak) + 1) % order.length];
    el.textContent = TIEBREAK[prefs.tiebreak].label;
    o.querySelector('#s-tie-t')!.textContent = TIEBREAK[prefs.tiebreak].text;
  });
  on('s-reset', 'click', (el) => {
    seenLessons.clear();
    store(LESSONS_KEY, []);
    prefs.guide = true;
    el.textContent = 'Done';
    again();
  });
  on('s-vol', 'input', (el) => audio.setVolume((prefs.volume = +el.value)));
  on('s-music', 'input', (el) => audio.setMusicVolume((prefs.music = +el.value)));
  on('s-grain', 'input', (el) => setGrainIntensity((prefs.grain = +el.value)));
}

async function share() {
  if (!recorded || !game) return;
  const text = shareText(recorded, rating(game).stars);
  try {
    if (navigator.share && touchOnly.matches) await navigator.share({ text });
    else {
      await navigator.clipboard.writeText(text);
      toast('Copied. Paste it anywhere.', 2500);
    }
  } catch {
    modal(`<h2>Share</h2><textarea class="share-box" rows="5" readonly>${esc(text)}</textarea>`);
  }
}

// ── Input ───────────────────────────────────────────────────────────────────
/** Clicks inside the game screen or the overlay root. */
function handleGameClick(t: HTMLElement) {
  if (!game || !content) return;
  const el = (attr: string) => t.closest<HTMLElement>(`[data-${attr}]`);
  const s = game;
  const node = el('node')?.dataset.node;
  if (node) {
    if (check(content, s, { type: 'step', to: node }).ok) return act({ type: 'step', to: node });
    const open = !document.getElementById('inspect')!.hidden && document.getElementById('inspect')!.dataset.at === node;
    return inspectNode(open ? null : node);
  }
  const p = el('pick');
  if (p) return act({ type: 'pick', i: +p.dataset.pick! });
  const k = el('keep');
  if (k && s.pending?.kind === 'search') {
    const i = +k.dataset.keep!;
    keepPicks = keepPicks.includes(i) ? keepPicks.filter((x) => x !== i) : [...keepPicks, i];
    if (keepPicks.length >= s.pending.keep) return act({ type: 'keep', picks: [...keepPicks] });
    updateOverlay();
    return updateVoice(content, s);
  }
  const r = el('react');
  if (r) return act({ type: 'react', uid: +r.dataset.react! });
  const card = el('card');
  if (card) {
    const uid = +card.dataset.card!;
    const chk = check(content, s, { type: 'playCard', uid });
    if (chk.ok) return act({ type: 'playCard', uid });
    const d = actionDef(content, s.heroine.hand.find((x) => x.uid === uid)!.id);
    return toast(`<b>${esc(d.name)}</b> ${esc(d.text)}${chk.why ? ` <i>${esc(chk.why)}.</i>` : ''}`, 3500);
  }
  const item = el('item');
  if (item) return tapItem(item);
  const tell = el('tell');
  if (tell) return toast(tell.dataset.tell!, 4500);
  const a = el('act');
  if (!a || (a as HTMLButtonElement).disabled) return;
  const type = a.dataset.act!;
  if (type === 'push') return act({ type: 'push', die: s.rolling?.dice.findIndex((v) => v === 3 || v === 4) ?? -1 });
  if (type === 'hit') return act({ type: 'hit', at: a.dataset.at as 'killer' | 'minion' });
  act({ type } as Action);
}

app.addEventListener('click', (e) => {
  if (playing) {
    skipPlay(); // skip the rest of {his} walk
    return;
  }
  const t = e.target as HTMLElement;
  const goEl = t.closest<HTMLElement>('[data-go]');
  if (goEl) {
    audio.play('click');
    return navigate(goEl.dataset.go!, goEl);
  }
  const d = (k: string) => t.closest<HTMLElement>(`[data-${k}]`)?.dataset[k];
  const choose = (fn: () => void, reveal: string[] = []) => {
    fn();
    revealLists = reveal;
    audio.play('click');
    render();
  };
  const f = d('feature');
  if (f)
    return choose(() => {
      feature = FEATURES.find((x) => x.id === f)!;
      pick = { location: feature.location, killer: feature.killer };
    }, ['killers', 'locations']);
  const killer = d('killer');
  if (killer) return choose(() => (pick.killer = killer), ['reel']);
  const loc = d('location');
  if (loc) return choose(() => (pick.location = loc), ['reel']);
  const diff = d('difficulty') as Difficulty | undefined;
  if (diff)
    return choose(() => {
      difficulty = prefs.difficulty = diff;
      savePrefs();
    });
  const mode = d('daily') as Difficulty | undefined;
  if (mode)
    return choose(() => {
      prefs.daily = mode;
      savePrefs();
    });
  const her = d('heroine');
  if (her) return choose(() => (heroineId = her));
  const keep = d('keepsake');
  if (keep)
    return choose(() => {
      prefs.keepsake = keep;
      savePrefs();
    });
  handleGameClick(t);
});
// A mouse wheel scrolls the sideways lists (the feature reel, the phone roster) sideways.
app.addEventListener(
  'wheel',
  (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('.reel, .roster, .builder-grid .cards, .tricks');
    if (!el || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (el.scrollWidth <= el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) return;
    el.scrollLeft += e.deltaY;
    e.preventDefault();
  },
  { passive: false },
);

function navigate(go: string, el?: HTMLElement) {
  switch (go) {
    case 'rules':
      return showRules();
    case 'settings':
      return showSettings();
    case 'mapkey':
      return showMapKey();
    case 'bag':
      return showBag();
    case 'hint':
      return game && content ? updateVoice(content, game, true) : undefined;
    case 'share':
      return void share();
    case 'continue':
      return continueGame();
    case 'undo':
      return undo();
    case 'toggleLog':
      logOpen = !logOpen;
      if (game) renderLog(game);
      return;
    case 'toggleSide': {
      const side = el?.dataset.side === 'right' ? 'right' : 'left';
      sideOpen = { ...sideOpen, [side]: !sideOpen[side] };
      document.querySelector(`.side.${side}`)?.classList.toggle('collapsed', !sideOpen[side]);
      return game ? updateGame() : undefined;
    }
    case 'shuffle': {
      const prev = `${pick.killer}|${pick.location}`;
      for (let i = 0; i < 10 && `${pick.killer}|${pick.location}` === prev; i++) pick = { killer: KILLERS[(Math.random() * KILLERS.length) | 0].id, location: LOCATIONS[(Math.random() * LOCATIONS.length) | 0].id };
      revealLists = ['killers', 'locations', 'reel'];
      return render();
    }
    case 'first':
      return firstNight();
    case 'surprise':
      return surprise();
    case 'daily':
      return daily();
    case 'reroll': {
      const was = night.twist;
      for (let i = 0; i < 10 && night.twist === was; i++) rollNight();
      return render();
    }
    case 'intro':
      rollNight();
      screen = 'intro';
      return render();
    case 'start':
      return startNight();
    case 'again':
      if (!night.daily) rollNight();
      return startNight();
    case 'quit':
      if (game && !game.outcome) {
        tickClock();
        persist();
      }
      clearTimeout(endTimer);
      game = null;
      screen = 'title';
      return render();
    default:
      screen = go as Screen;
      return render();
  }
}

app.addEventListener('mouseover', (e) => {
  if (touchOnly.matches || playing) return; // a tap fakes a hover; taps open the details themselves
  inspectNode((e.target as HTMLElement).closest<HTMLElement>('[data-node]')?.dataset.node ?? null);
});
app.addEventListener('focusin', (e) => {
  const t = e.target as HTMLElement;
  if (t.matches(':focus-visible')) inspectNode(t.closest<HTMLElement>('[data-node]')?.dataset.node ?? null);
});
document.addEventListener('mouseleave', () => inspectNode(null));
document.addEventListener(
  'toggle',
  (e) => {
    const d = e.target as HTMLElement;
    if (d instanceof HTMLDetailsElement && d.classList.contains('k-more')) kMoreOpen = d.open;
  },
  true,
);
// The clock stops while the page is out of sight.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) tickClock();
  else lastTick = performance.now();
});

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target instanceof HTMLElement ? e.target : document.body;
  const modalUp = document.querySelector('.modal:not(.ending)');
  if (modalUp) {
    if (e.key === 'Escape') modalUp.closest('.overlay')?.remove();
    return;
  }
  const key = e.key.toLowerCase();
  if (key === 'r') return showRules();
  if (!game || !content || screen !== 'game') return;
  if (playing) {
    skipPlay();
    return;
  }
  if (key === 'escape') return inspectNode(null);
  if (key === 'z') return undo();
  if (key === 'h') return updateVoice(content, game, true);
  const press = (sel: string) => document.querySelector<HTMLElement>(sel)?.click();
  if (key === ' ' || key === 'enter') {
    // A focused control gets its own native click; otherwise the glowing one does.
    if (t.matches(':focus-visible') && t.closest('button, a, summary, [role="button"], select')) {
      if (t.getAttribute('role') === 'button' && !(t instanceof HTMLButtonElement)) {
        e.preventDefault();
        t.click();
      }
      return;
    }
    e.preventDefault();
    return press(targetOf(content, think(content, game).action));
  }
  if (/^[1-9]$/.test(key)) return press(document.querySelector('#overlay-root .overlay') ? `#overlay-root [data-pick="${+key - 1}"], #overlay-root [data-keep="${+key - 1}"], #overlay-root .offer > :nth-child(${key})` : `#deck .tc:nth-child(${key})`);
  const keys: Record<string, string> = { s: '[data-act=search]', f: '[data-act=hit][data-at=killer]', d: '[data-act=hit][data-at=minion]', a: '[data-act=useAbility]', q: '[data-act=ruleAct], [data-act=answer]', e: '[data-act=endTurn]' };
  if (keys[key]) press(`#deck ${keys[key].replace(', ', ', #deck ')}`);
});

// ── Killer pronouns ─────────────────────────────────────────────────────────
// Text about the killer carries {he}/{him}/{his} placeholders (engine logs,
// shared location text, UI copy). Rather than fill them at each of the many
// places HTML is built, fill them once as they reach the page, in text and
// in tooltips, for the killer on screen (or the one being picked).
const PRONOUN_TOKEN = /\{(?:he|He|him|Him|his|His)\}/;
function screenPronoun() {
  return (screen === 'game' && content ? content.killer.pronoun : KILLERS.find((k) => k.id === pick.killer)?.pronoun) ?? 'he';
}
function fillNode(n: Node) {
  const p = screenPronoun();
  if (n.nodeType === Node.TEXT_NODE) {
    if (n.nodeValue && PRONOUN_TOKEN.test(n.nodeValue)) n.nodeValue = fillPronouns(n.nodeValue, p);
    return;
  }
  if (!(n instanceof Element)) return;
  for (const el of [n, ...n.querySelectorAll('[title]')]) {
    const t = el.getAttribute('title');
    if (t && PRONOUN_TOKEN.test(t)) el.setAttribute('title', fillPronouns(t, p));
  }
  const walk = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) if (t.nodeValue && PRONOUN_TOKEN.test(t.nodeValue)) t.nodeValue = fillPronouns(t.nodeValue, p);
}
new MutationObserver((muts) => {
  for (const m of muts) {
    if (m.type === 'childList') m.addedNodes.forEach(fillNode);
    else fillNode(m.target);
  }
}).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title'] });

startGrain(document.getElementById('grain') as HTMLCanvasElement);
setGrainIntensity(prefs.grain);
render();
