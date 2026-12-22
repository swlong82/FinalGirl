# LAST LIGHT

An original, solo slasher survival game for the browser.

### ▶ [Play now: swlong82.github.io/FinalGirl](https://swlong82.github.io/FinalGirl/)

[![Deploy to GitHub Pages](https://github.com/swlong82/FinalGirl/actions/workflows/pages.yml/badge.svg)](https://github.com/swlong82/FinalGirl/actions/workflows/pages.yml)

Runs in any modern browser on desktop or mobile, with no install. Headphones recommended. First time? Tap **First Night** on the title screen, then tap whatever glows.

> Route 9, autumn 1984. Tonight is the Holloway Drive‑In's farewell double feature, and three minutes into the first reel, the film skips.

## The game in five lines

- **Save people, get stronger, put him down.** Walk survivors to an exit; at 1, 4, 8 and 12 saved you pick an upgrade that lasts all night.
- **A turn is a few taps:** walk, search, hit, or play a one‑use trick. Nerve you don't spend softens his next hit.
- **Then he moves.** If he can reach you, he comes for you. You only see him from next door; past that you hear footsteps, and red rings mark where he could be. After that, pick 1 of 3 cards for your next turn.
- **Three acts, 20–30 minutes.** Knock him down and he gets back up, tougher. In the Finale, one of you doesn't.
- **Don't want to read?** The next good tap glows, and one line says why. Every lit tap does something useful.

## Every night is different

- **10 killers × 10 places × 12 heroines,** all open from the start, plus a twist every night (13 of them).
- **29 upgrades in 6 families:** fight, run, protect, build, keep your nerve, or live out of your pockets.
- **Daily Night:** the same night for everyone, once a day, on Matinee or Midnight Show, with a result you can share.
- **15 goals** that unlock new twists and keepsakes.
- **Matinee, Midnight Show, Nightmare:** from forgiving to merciless.

## Now showing

- **Feature One: Last Show at the Holloway**. Killer: *The Projectionist*. Location: *The Holloway Drive‑In*.
- **Feature Two: The Tide Cabins**. Killer: *The Tidewife*. Location: *The Gullhaven Tide Cabins*.
- **Feature Three: Saint Agatha After Hours**. Killer: *The Anesthetist*. Location: *Saint Agatha's West Wing*.
- **Feature Four: Whiteout**. Killer: *The Snowblind*. Location: *Kettle Peak Lodge*.
- **Feature Five: Dead Air**. Killer: *The Caller*. Location: *KXRL Hilltop Studio*.
- **Feature Six: Lights Out at Camp Tamarack**. Killer: *The Trapper*. Location: *Camp Tamarack*.
- **Feature Seven: Closing Time**. Killer: *The Window Dresser*. Location: *Starlite Galleria*.
- **Feature Eight: No Vacancy**. Killer: *The Night Manager*. Location: *The Paloma Motor Court*.
- **Feature Nine: Skate Night**. Killer: *The Mirrorball*. Location: *Rollerdrome Skateland*.
- **Feature Ten: Harvest Moon**. Killer: *The Harvestman*. Location: *Harrow Farm Corn Maze*.

Painted art is rendered with Flux on Cloudflare Workers AI, with original procedural SVG art as a fallback for anything not yet painted ([status](docs/ASSETS.md)). The soundtrack is generated in the browser (WebAudio). Autosave, undo, keyboard shortcuts, and layouts for desktop, tablet and phone. Earlier versions: [`docs/CHANGELOG.md`](docs/CHANGELOG.md).

## Play locally

```bash
npm install
```

```bash
npm run dev
```

## Test & build

```bash
npm test
```

```bash
npm run build
```

`npm test` covers the rules, every Season 2 mechanic, goals and the Daily Night, whole nights with every heroine, random tapping that must never get stuck, and all 100 killer × location pairings. For pace and balance reports:

```bash
SCRIPTS=1 D=story PLAYER=coach npx vitest run pace
```

## Deploy (GitHub Pages)

1. Repo **Settings → Pages → Source: GitHub Actions**.
2. Push to `main`. `.github/workflows/pages.yml` tests, builds and deploys `dist/` to https://swlong82.github.io/FinalGirl/.

The build uses a relative base path, so `dist/` also works on any static host.

## Painted art (Flux)

Prompts live in `scripts/flux/prompts.mjs`; the renderer calls `@cf/black-forest-labs/flux-2-klein-4b` one asset at a time, writes WebP files to `src/art/gen/`, and updates `scripts/flux/manifest.json` and `docs/ASSETS.md` after every asset. It stops cleanly at the Workers AI free limit (about 10,000 neurons, about 100 per image). The limit counts a rolling 24 hours, so run it again a day after the last run to continue.

```bash
CLOUDFLARE_API_TOKEN=<token with Workers AI Read+Edit> NODE_USE_ENV_PROXY=1 node scripts/flux/render.mjs
```

Options: `--max N`, `--only key1,key2` (add `--force` to redo finished ones), `--retry-flagged` (after rewording a prompt the model's filter flagged), `--dry` (show the queue and neuron estimate).

## Docs

[`docs/DESIGN.md`](docs/DESIGN.md): what the design is for, the full rules, balance numbers, architecture, how to add expansions, and the roadmap.

## Controls

Tap or click what's lit. Keys: `S` search · `F` hit · `A` ability · `Q` use the place you're at · `1`–`4` cards and picks · `E` end turn · `H` show me · `Z` undo a step · `R` rules
