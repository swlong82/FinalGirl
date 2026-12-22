# LAST LIGHT — Design Document

An original solo slasher‑survival board game built for the browser. It belongs to the same
genre as tabletop "final girl" games: one heroine, one killer, one location, survivors to
rescue, and a doomed night to get through. **All names, characters, rules text, art and audio
are original.** No third‑party game content, art or trademarks are used.

---

## 1. What the design is for

v2.0 rebuilt the game around three questions: *would someone with a short attention span, tapping more or less at random, have a good time? Is a night 20–30 minutes? Is the next night different?*

| Goal | What it means here |
|---|---|
| **One thing to do** | The next good tap glows, and one line above the buttons says the goal and why. Nothing else asks to be read. |
| **Every lit tap helps** | Nothing lit is a trap: walking, searching, hitting and every card do what they say, a missed Hit still scratches him, and nerve you forget to spend protects you. |
| **Few numbers** | Health, nerve (3 or 4 a turn), horror. One line of text per card, upgrade, twist and item. |
| **He plays by visible rules** | How far he moves, how hard he hits and whether he could be coming for you are always on screen. Where he is, you only see from next door; past that you hear him, and the map rings every place he could be. What you're told is never wrong. |
| **A film‑shaped night** | Three acts. He goes down and gets back up; the last time, one of you doesn't. |
| **Saving people is how you win** | Rescues are the main source of upgrades, so the kind thing and the smart thing are the same thing. |
| **No two nights alike** | 10 killers × 10 places × 12 heroines × 13 twists, 29 upgrades in 6 families, goals that unlock twists and keepsakes, and one shared Daily Night. |

What went: the Shop, the planning phase, the ten‑card hand, partial dice bought with cards, rescue slots, final‑health tokens, hand slots and the backpack. Each was interesting on a table with time to think; together they were the reason new players stopped reading. The v1 rules are in the git history.

## 2. Rules

### Your turn
You have **nerve** (4 on Matinee, 3 otherwise). Do things in any order:

| Action | Cost | What it does |
|---|---|---|
| **Walk** | 1 a step | To a place next door; the tag on it shows the price (*free* with a free step). Up to 2 survivors there come along (never into his place). Walking onto an **exit** saves everyone with you. |
| **Search** | 1, once a turn | Shows 2 items; keep 1. Only where there's a magnifying glass. |
| **Hit** | 1, once a turn | Roll dice; see below. Grows with your weapon, his secrets and your upgrades. |
| **Trick card** | 0–2 | One use. Hold up to 4. |
| **Ability** | free, once a turn | Yours after 3 rescues. |
| **The place** | 0–1 | Whatever the location offers: answer the phone, stoke the fire, swap the shutters. |
| **Item** | free | Lit items can be used; everything else in the bag works by itself. |

The turn ends by itself when nothing useful is left. Each nerve left over takes 1 off his next hit, up to 2, but a hit always lands for at least 1: only a card (Dodge, Counter) stops one.

### Rolls
Horror sets your dice. **5–6 hits.** If one die short of a hit shows 3 or 4 you can **push it**: it counts, for 1 horror. A Hit does 3 with two or more hits, 2 with one, and 1 with none.

| Horror | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|---|
| Matinee | 5 | 5 | 4 | 4 | 3 | 3 | 3 |
| Midnight Show | 4 | 4 | 4 | 3 | 3 | 2 | 2 |
| Nightmare | 4 | 3 | 3 | 3 | 2 | 2 | 1 |

### His turn
**If he can reach you, he comes for you.** Otherwise he goes for somebody else (the closest person, for most killers), moves, and attacks: survivors standing with you are hit before you are. If you're hidden and nobody else is left, he comes looking. When he attacks you, you can answer with a Dodge or a Counter. Then one thing happens (a Terror card: his, or good luck), frightened people run, someone new may turn up, and the location does its thing. You see the result on one screen and **pick 1 of 3 cards** for the next turn; the three always do different jobs.

**Bloodlust** rises when he kills and as the night goes on; it sets how far he moves and how hard he hits.

### Three acts
| Act | Lasts | His bar (share of his health) | Starts with |
|---|---|---|---|
| One | 6 turns | 36% | |
| Two | 7 turns | 55% | heal, horror −2, an upgrade, his power |
| Finale | until one of you is dead | 140% | the same, and he hunts only you |

Empty his bar in Act One or Two and he's **knocked down**: an upgrade (first time each act; an item after that), one quiet turn, and he's back at his lair, tougher. In the Finale he stays down, and you win. If you both fall at once, you win.

**Last breaths:** when a blow should kill you, you get up on a few health, hit him hard and throw him back. Matinee has 3, Midnight 1, Nightmare none.

### Upgrades
Pick 1 of 3 at **1, 4, 8 and 12 saved**, at each act break, and at the first knockdown of an act: about 7 in a careful night. They last all night. Every one is good alone, two from a family are better together, and the draw leans toward families you already have.

| Family | Upgrades |
|---|---|
| **Fighter** | Heavy Hands (Your Hits deal +1) · One-Two (Hit twice a turn) · Killer Instinct (+2 dice when you attack) · Payback (When he hurts you, your next attack deals +2) · Big Finish (In the Finale, your Hits deal +2) |
| **Runner** | Quick Feet (1 free step every turn) · Hit and Run (When you attack: 1 free step, and his next blow does 1 less) · Head Start (End a turn away from him: +1 nerve next turn) · Shadow (End a turn alone and away from him: you’re hidden) |
| **Protector** | Follow Me (1 more survivor can follow you, and blows do 1 less while anyone’s with you) · Big Heart (+2 health, and every rescue heals you 1) · On a Roll (Every rescue gives you +2 nerve) · Loud Voice (Every turn, 1 survivor next door runs to you) · For All of Them (Your Hits deal +1 for every 4 people you’ve saved) |
| **Builder** | Rigged (Each time he batters a barricade, he takes 3) · Sharp Wire (Your tripwires deal +4) · Home Alone (Searching a place leaves a tripwire there) · Dug In (Every turn, a barricade goes up where you stop) |
| **Nerve** | Nerves of Steel (+1 nerve every turn) · Cool Head (Ignore the first horror each turn) · Ice Water (While horror is 2 or less, your Hits deal +1) · Running on Fear (While horror is 4 or more: +2 nerve every turn) · Push Through (Pushing a roll costs no horror) · Tough as Nails (+3 health) |
| **Finder** | Keen Eye (Searching shows 2 more items) · Both Hands Full (Keep 1 more item every search) · Packrat (Your Hits deal +1 for every 4 items you carry) · Waste Not (Things you find work twice as often) · Up Your Sleeve (1 more card to choose from every turn) |

### Trick cards
| Card | Nerve | Does | Copies |
|---|---|---|---|
| Sprint | 1 | 3 free steps. | 3 |
| Run for It | 1 | Straight to the nearest exit, with everyone here. | 2 |
| Adrenaline | 0 | +2 nerve. | 2 |
| Full Swing | 2 | A big hit: 1, 3 or 5 damage. | 3 |
| Cheap Shot | 1 | 2 damage. Can’t miss. | 3 |
| Kick Him Back | 1 | 1 damage and he goes 2 back. | 2 |
| Throw Something | 0 | 2 damage, from up to 1 step away. | 2 |
| Psych Up | 0 | Your next attack this turn deals +3. | 2 |
| Gang Up | 1 | 1 damage, +1 for each survivor with you. | 1 |
| Dodge | 0 | When he attacks: he misses. | 4 |
| Counter | 0 | When he attacks: block 1, hit back for 3. | 3 |
| Trip Him | 1 | He loses his next move. | 2 |
| Hide | 1 | Hidden for his turn. In the same room, he may still find you. | 2 |
| Barricade | 1 | Block this place: costs him 3 moves. | 2 |
| Tripwire | 1 | Set it here. Next enemy in: 4 damage, and he stops. | 3 |
| Catch Your Breath | 1 | Heal 3. | 3 |
| Deep Breath | 0 | Horror −3. | 2 |
| Over Here! | 0 | 3 survivors next door run to you. | 2 |
| Everybody Out! | 1 | Every survivor takes 1 step to an exit. Any who reach it are out. | 2 |
| Make a Noise | 0 | He walks 2 steps back toward his lair. | 2 |
| Ransack | 1 | Look at 4 items here, keep 2. | 3 |

### Twists
One a night, shown at the top. Locked ones join the draw when their goal is met.

| Twist | What changes | From |
|---|---|---|
| Blood Moon | Everyone hits harder: you +1, him +1. | open |
| Full House | 4 more people are here tonight. | open |
| Slow Burn | He moves 1 slower, but his blood is already up. | open |
| Garage Sale | Searching shows 2 more items. | open |
| Wide Awake | +1 nerve every turn, and you start out scared. | open |
| Early Show | Acts One and Two are a turn shorter. Start with an upgrade. | open |
| One Way Out | One exit is locked until Act Two. | Good Neighbor |
| Boarded Up | Three places are already barricaded. | Roll Credits |
| Somebody Got Here First | Three tripwires are already set. | Early Lead |
| Bad Company | Every act, he brings a friend. Start with an upgrade. | Midnight Movie |
| Old Wound | He starts 5 health down. You start 1 down. | Repeat Offender |
| Full Pockets | Start with 2 more cards. | Stay for the Ending |
| Lights Out | You can’t hear him coming: no footsteps to go by. | Last One Standing |

### Goals and keepsakes
Heroines, killers and places are open from the start. Goals add twists to the draw and **keepsakes** to choose from (one small thing you bring along). What's unlocked is worked out from the list of finished nights in the browser (`src/meta/goals.ts`), so there is nothing to sync.

| Goal | How | Unlocks |
|---|---|---|
| Good Neighbor | Save 5 people in one night. | Twist: One Way Out |
| Stay for the Ending | Reach the Finale 3 times. | Twist: Full Pockets |
| Early Lead | Knock him down in Act One. | Twist: Somebody Got Here First |
| Not a Scratch | Finish Act One without losing any health. | Keepsake: Lucky Coin |
| Roll Credits | Win a night. | Twist: Boarded Up · Keepsake: Pocket Knife |
| Everybody Out | Save 8 people in one night. | Keepsake: Good Sneakers |
| Specialist | End a night with 4 upgrades from one family. | Keepsake: Packed Bag |
| Midnight Movie | Win on Midnight Show. | Twist: Bad Company |
| No One Left Behind | Save 10 people in one night. | Keepsake: Fishing Line |
| Repeat Offender | Beat 3 different killers. | Twist: Old Wound |
| Untouchable | Win without needing a last breath. | the tick |
| Regular | Play the Daily Night 3 days in a row. | the tick |
| Ensemble Cast | Win with 6 different heroines. | the tick |
| Franchise | Beat all 10 killers. | the tick |
| Last One Standing | Win on Nightmare. | Twist: Lights Out |

**The Daily Night** is worked out from the date, so it is the same killer, place, heroine, twist and dice for everyone, on Matinee or Midnight Show: her choice on the intro card, remembered for the next day. The first finish of the day counts, on either; later tries are practice. The shared result says which it was. *Share* copies a short text result with no spoilers.

**First Night** is one fixed night on Matinee (`FIRST_NIGHT` in the registry). Following the glow wins it, and a test keeps it that way: any rule change can turn a fixed seed into a loss.

**Score:** 15 per person saved − 5 per person killed; a win adds 100, 5 per health, 20 per last breath left and 5 per turn under 18; a loss adds 20 per act survived.

### Heroines
| Heroine | Level | Health | Always | Ability (at 3 saved) |
|---|---|---|---|---|
| Rosa Ibarra | Easy | 7 | 1 free step every turn. | Hot Butter: 2 damage, if he is here. |
| June Okafor | Normal | 10 | Searching shows 1 more item. | Head Count: Horror −2. With survivors here, +1 nerve too. |
| Margo Kessler | Normal | 9 | Weapons never run out, and barricades hold 1 more. | Jury-Rig: Set a tripwire where you stand (3 damage). |
| Tess Lindqvist | Normal | 13 | 1 more survivor can follow you. | Whistle: 2 survivors next door run to you. |
| Ivy Marchetti | Normal | 8 | Ignore the first horror each turn. | Never Split Up: With survivors here: +2 nerve. Alone: horror −2. |
| Sunny Halvorsen | Normal | 9 | Never cold, hides better, and +1 die when she attacks. | Traverse: 2 free steps. |
| Dee Castillo | Normal | 7 | Every blow does 1 less. Answering a phone is free. | Cue the Jingle: He walks 2 steps back toward his lair. |
| Nora Whitcomb | Normal | 12 | Traps never hurt you, and calls bring 1 more survivor. | Buddy System: With survivors here: +1 nerve, horror −1. Alone: 2 next door run to you. |
| Bea Calloway | Normal | 11 | Shutters never stop you, and barricades hold 1 more. | Lockdown: Barricade every place next to you. |
| Lou Ann Pickett | Easy | 7 | Keep 1 more item every search. | Bottomless Cup: Heal 1. |
| Roxy Delgado | Easy | 7 | Your Hits deal +1. | Jam: 2 free steps. |
| Mae Dunleavy | Hard | 6 | +1 die when you attack, and you see him from 2 steps away. | Hayloft: Hide, unless he’s right here. |

### Locations
| Location | Rule | Effect |
|---|---|---|
| The Holloway Drive-In | Intermission | Every 5th turn the projector stops for intermission: horror −1. |
| The Gullhaven Tide Cabins | The Tide | The tide turns every few turns. At high tide, each step onto the shore costs 1 extra nerve. |
| Saint Agatha's — West Wing | Rolling Blackouts | The power fails every 3rd turn. In the dark, searching shows 1 item fewer, hiding is safer, and he moves 1 farther. |
| Kettle Peak Lodge | Whiteout | End a turn outdoors and you get colder. At 2 cold you lose 1 nerve a turn; at 3 you lose 1 health. A fire warms you up. |
| KXRL 1340 AM — Hilltop Studio | Request Line | Every turn a phone (☎) rings somewhere. Answer it there (1 nerve, horror +1). If nobody does, a survivor turns up there and he walks 2 steps toward it. |
| Camp Tamarack | The Campfire | While the Fire Circle (🔥) burns, nobody can hurt anyone in it. It burns down 1 every turn: stoke it there for +2 (1 nerve). In the Finale, the rain puts it out. |
| Starlite Galleria | Security Shutters | Red and blue shutters take turns: one set is always down. A closed shutter stops you and survivors, never him. Swap them at the Security Office (1 nerve). |
| The Paloma Motor Court | The Last Bus | The night bus stops at the shelter (🚌) every 3rd turn. That turn it’s an exit, and everyone waiting there gets on, with you or without you. |
| Rollerdrome Skateland | The DJ’s Set | A new song every turn. FAST: 1 free step for you, he moves 1 farther. COUPLES: good for hiding. STROBE: he hits 1 harder. Skip a song at the DJ Booth (1 nerve). |
| Harrow Farm Corn Maze | The Corn | The corn (🌽) swallows his footsteps: you can’t hear how close he is. Climb the Grain Silo to see where he is (free). |

### Killers
| Killer | Health | Help | Power (from Act Two) |
|---|---|---|---|
| The Projectionist | 53 | Charred Patrons: 2 health, move 1, attack 1 | Wrapped in Celluloid: He winds strips of film around his arms like bandages. A shield of 6; while it holds, his attacks deal +1. |
| The Tidewife | 53 | Drowned: 1 health, move 1, attack 1 | Barnacled Skin: Her hands are crusted with shell. A shield of 6; while it holds, she heals 1 every turn. |
| The Anesthetist | 43 | Sleepwalkers: 1 health, move 1, attack 1 | Rubber Apron: He ties on a heavy apron and the ether follows him. A shield of 6; while it holds, she loses 1 nerve every turn. |
| The Snowblind | 55 | Buried Skiers: 2 health, move 1, attack 1 | Frost Rime: Ice builds up over his parka like armor plate. A shield of 10. |
| The Caller | 52 | Listeners: 1 health, move 2, attack 1 | Wrapped in Cable: He winds microphone cable around his chest, layer after layer. A shield of 6; while it holds, he moves +1. |
| The Trapper | 54 | Trap Hounds: 1 health, move 2, attack 1 | Winter Coat: A coat of stitched pelts, stiff as armor. A shield of 8. |
| The Window Dresser | 53 | Mannequins: 2 health, move 2, attack 1 | Under Glass: He steps inside a display case and comes out glazed, hard as porcelain. A shield of 8. |
| The Night Manager | 58 | Housekeepers: 1 health, move 1, attack 1 | Do Not Disturb: She hangs the card on her own door and locks herself in her housecoat of quilted pink. A shield of 8. |
| The Mirrorball | 51 | Rink Rats: 1 health, move 2, attack 1 | Spotlight Dance: The spotlight swings to him and his suit blazes. A shield of 6; while it holds, every turn she spends next to him costs her horror +1. |
| The Harvestman | 52 | Scarecrows: 2 health, move 1, attack 1 | Stuffed with Straw: Blades go in and come out clean. A shield of 8. |

The five from Season 2 also have a signature mechanic that works on any map:

| Killer | Mechanic | Effect |
|---|---|---|
| The Trapper | Trapline | He leaves a steel trap everywhere he walks (3 at most). Step in one and you lose 1 health. |
| The Window Dresser | The Display | His mannequin shows where he strikes next: he appears beside it and attacks. If nobody is there, he goes after the closest. A barricade there keeps him out. |
| The Night Manager | Room 13 | She doesn’t kill survivors: she drags them to her lair alive (3 at most). Get there within 2 turns to free them all. |
| The Mirrorball | Reflections | He feeds on your fear. At horror 5 he moves 1 farther; at 6 he hits 1 harder and heals. |
| The Harvestman | Only When You Move | He moves exactly as far as you walk each turn (1 to 4 steps). Stand still and he only creeps. |

### Named survivors
Each location has one, brought in by a card. They follow every survivor rule except one:

| Location | Named survivor | Exception | Rescued | Killed |
|---|---|---|---|---|
| Holloway Drive‑In | Mr. Pruitt, the Night Usher | walks 1 toward the nearest exit every Upkeep | +2 nerve, horror −1 | horror +2 |
| Gullhaven Tide Cabins | Old Man Gilley | heavy: counts as 2 when following | heal 1, +1 nerve | bloodlust +1 more |
| Saint Agatha's | Father Ruiz | never panics | horror −2 | horror +2 |
| Kettle Peak Lodge | Marty, the Bartender | loud: the killer's next target is his noise | heal 2 | horror +1 |
| KXRL Hilltop | Old Herb, the Engineer | wanders to a neighbor every Upkeep | the killer is stunned, +1 nerve | horror +1, bloodlust +1 more |
| Camp Tamarack | Nurse Opal Haines | **medic**: heals her 1 every Upkeep she is with her | heal 1, +1 nerve | horror +2 |
| Starlite Galleria | Gus Wexler, the Mall Santa | **brave**: when an enemy attacks where he stands, he hits it for 1 first | +2 nerve | horror +2 |
| Paloma Motor Court | Earl Tibbs, the Trucker | walks 1 toward the nearest exit every Upkeep (he'll catch the bus) | +1 nerve, draw 1 item | horror +2 |
| Rollerdrome Skateland | Disco Dan, the DJ | loud: the killer's next target is his noise | horror −2 | horror +1, bloodlust +1 more |
| Harrow Farm | Old Jessup, the Hired Man | wanders to a neighbor every Upkeep | draw 1 item, horror −1 | horror +1, bloodlust +1 more |


### Minions
Every killer brings help: their own health, move, attack and target rule, 2 at most on the map.

| Killer | Minions | Stats | Targets | Order |
|---|---|---|---|---|
| The Projectionist | Charred Patrons (*Reserved Seating*) | 2 health, move 1, attack 1, max 2 | whoever is closest | after him |
| The Tidewife | The Drowned (bloodlust 3, *Out of the Shallows*) | 1 health, move 1, attack 1, max 2 | closest survivor | before her |
| The Anesthetist | Sleepwalkers (bloodlust 3, *Sleepwalking*) | 1 health, move 1, attack 1, max 2 | whoever is closest | after him |
| The Snowblind | Buried Skiers (*They Dig Themselves Out*) | 2 health, move 1, attack 1, max 2 | her | before him |
| The Caller | Listeners (*Call-In Winners*) | 1 health, move 2, attack 1, max 2 | closest survivor | after him |
| The Trapper | Trap Hounds (*Let the Dogs Loose*) | 1 health, move 2, attack 1, max 2 | whoever is closest | before him |
| The Window Dresser | Mannequins (*New Stock*) | 2 health, move 2, attack 1, max 2; **frozen while watched** (in her location or next to it) | whoever is closest | before him |
| The Night Manager | Housekeepers (*Turndown Service*) | 1 health, move 1, attack 1, max 2 | closest survivor | after her |
| The Mirrorball | Rink Rats (*Rink Rats*) | 1 health, move 2, attack 1, max 2 | her | before him |
| The Harvestman | Scarecrows (*Off Their Poles*) | 2 health, move 1, attack 1, max 2 | closest survivor | after him |


When he and his minions are both in reach, you choose who to hit.

### Tie‑break policy
When the rules leave a genuine tie (equally close targets with as many survivors, equally short routes, or a named survivor standing with the crowd when he attacks), the policy chosen in Settings decides and the Script logs it:

| Policy | Target tie | Route tie | Who dies first |
|---|---|---|---|
| **Player‑adverse** (default) | her, else the group nearest her | the step nearest her | the named survivor |
| **Most plausible** | whoever he was already chasing, else the one nearest his lair | the step nearest his lair | the crowd |
| **Comedic** | the group farthest from her (he wanders off) | the step farthest from her | the named survivor, obviously |
| **Unpredictable** | seeded coin flip | seeded coin flip | seeded coin flip |

Comedic ties also log a pratfall ("He walks face‑first into a hanging sign, recovers, and pretends that was the plan.").

### Difficulty
| | Matinee | Midnight Show | Nightmare |
|---|---|---|---|
| Nerve a turn | 4 | 3 | 3 |
| Last breaths (health back, damage to him) | 3 (4, 22) | 1 (3, 12) | 0 |
| Health back between acts | 4 | 2 | 1 |
| His bars | ×1.2 | ×1 | ×1 |
| Added to each bar per knockdown (Act One / Two / Finale) | 8 / 12 / 45 | 3 / 3 / 9 | 3 / 3 / 9 |
| Extra damage by act | 0 / 1 / 2 | 0 / 1 / 1 | 0 / 1 / 1 |

The knockdown numbers are what keeps a Matinee honest: a player who is running away with it meets a bigger Finale, a player who is only tapping around barely notices.

### Balance
Three simulated players (`scripts/pace.test.ts`): *careful* always does what glows; *half‑attentive* does so about half the time and otherwise taps something lit; *random* taps anything lit.

| | Careful | Half‑attentive | Random | Minutes (p10 / median / p90, careful) |
|---|---|---|---|---|
| **Matinee** | 81% | 47% | 5% | 24 / 28 / 32 |
| **Midnight Show** | 42% | 1–3% | | 20 / 24 / 28 |
| **Nightmare** | 14% | | | 16 / 23 / 27 |

v2.2, 130–200 nights each (Midnight careful: 1,200). v2.0.1 scored 80 / 50 / 6% on Matinee over 200 of the same nights, so the new rules moved the danger earlier without making nights harder to win. On Matinee even the random player reaches the Finale in 99% of nights. **Minutes are a model** (seconds per tap and per decision, set by hand), not a stopwatch. The game records real play time in Box Office; trust that over this table.

Spread on Midnight Show, careful, 1,200 nights (`scripts/tune.test.ts`): killers 36–47%, locations 36–52%, heroines 31–59% (Rosa and Roxy highest, both marked Easy), twists 30–62% (Wide Awake kindest, Full House and Old Wound harshest). A single heroine or twist has only about 100 nights behind it, so read those as ±10.

```
SCRIPTS=1 D=story PLAYER=half npx vitest run pace
SCRIPTS=1 PART=0 PARTS=4 npx vitest run tune     # and PART=1..3, side by side
```

## 3. Architecture

```
src/
  engine/      pure, deterministic rules (no DOM)
    types.ts   content schema, runtime state, effects, pending decisions, actions
    rules.ts   newGame / check / dispatch / effect queue / his turn / acts; tunables at the top
    bot.ts     the guide: next good action, the goal and the reason (also plays the simulations)
    pronoun.ts {he}/{him}/{his} in every text
    rng.ts     seeded RNG (state stored in the save → exact replays)
  content/     data packs: the only thing an expansion touches
    actions.ts  perks.ts  twists.ts      trick cards, upgrades, twists and keepsakes
    <location>/location.ts  <killer>/killer.ts  heroines/heroines.ts
    registry.ts     Features (killer × location pairs)
  meta/goals.ts     goals, unlocks, the Daily Night, share text
  ui/lessons.ts     one‑line lessons, shown the first time their moment comes
  ui/text.ts        plain‑words descriptions of effects
  ui/game.css       the game screen (desktop, tablet, phone, short phone)
  art/ audio/ ui/   art with procedural fallbacks, WebAudio, grain and particles
  main.ts           screens, board, overlays, input, replay of his turn
tests/         rules, Season 2 mechanics, goals and daily, whole nights, all 100 pairings, art
scripts/       pace and balance reports (SCRIPTS=1)
```

- **Effects are data.** Cards, items, Terror and Event cards, bloodlust levels, behaviors, powers, Finales and rescue rewards are all `Effect[]`. One interpreter runs them through an ordered queue; new effects are pushed to the front, so triggered effects (a bloodlust level, a revival) resolve before the rest of the sequence continues.
- **Decisions pause the queue.** A move route, a dice buy‑up, a search pick or a reaction sets `state.pending`; the matching player action resolves it and the queue drains on. Revival or "end the phase" drops everything up to the next phase marker.
- **Reducer pattern.** `dispatch(content, state, action) → state`; illegal actions return the same object. The UI only reads state and plays `state.fx`.
- **Portable.** Static build with a relative `base`: GitHub Pages, Netlify, S3, itch.io, Capacitor/Tauri.

## 4. Adding a Feature (expansion)

1. `src/content/<location>/location.ts` exports a `LocationPack`: nodes (with `search` / `exit` flags and a d6 `panic` table each), edges, lair, two or more `setups`, `terror` cards, ongoing `events`, named `specials`, items, and one signature `rule`.
   - **Mixing rule:** killer packs must never name a location's nodes. Use `heroine`, `lair`, `random`, `nearKiller` or `farFromKiller`. A test enforces this.
2. `src/content/<killer>/killer.ts` exports a `KillerPack`: health, starting horror, the 8‑level `bloodlust` track, `behavior`, `power`, `finale` (with its own behavior), `revive`, optional `minions`, optional `gimmick` (Season 2: traps, pose, captives, fear, stalk), `terror` cards, lore items and quotes.
3. Register both in `src/content/registry.ts` and add a `Feature`.
4. Optionally add heroines (`HeroineDef`: traits, passive, ability).
5. Art: set `art` keys, add prompts for every new backdrop, portrait, icon, still and item in `scripts/flux/prompts.mjs` (a test lists anything missing), render with `scripts/flux/render.mjs`, and add a procedural fallback in `src/art/` (Season 2's are in `src/art/season2.ts`).
6. Run `npm test`.

## 5. Atmosphere & audio

**Dread (v2.2).** A player said the nights felt boring. Measured over 150 nights: the first wound came on turn 7–8 of 19, he attacked on 1 turn in 4 in Act One, two spare nerve cancelled those hits outright, and he was always in plain sight. Now: *he bites early* (moves 2 from turn 1, comes for her whenever she's in reach, and a hit always lands for at least 1), *he slips away* (seen from 1 step; `killerHeard` says close or far past that; `env.could` holds every place that fits what she has seen and heard, and the map rings them), and *slow scary beats* (his last steps, the hush before a swing, and dice that could end it, one at a time; calm turns are quicker than before; a tap skips). First wound now turn 4, attacked on 2 turns in 5 in Act One. Later acts were eased so win rates stayed put.

**Tension without clutter (v1.2).** Two rules: never add a panel, and never hide what she needs to plan. *Watch him come*: the engine logs his movement as effects (`kstep` per step or jump, with whether she can see it; `kstrike` before he swings at her; `nearMiss` when his search roll fails on her hiding place or a reaction blocks the whole blow), and the board replays that timeline in order: after a short lead-in his token walks node to node (about 0.56 s a step, with a hold at the end; a footstep that is louder the closer he gets; steps hidden in the corn are only heard), the vignette and music drop away for a beat before a strike, and a near-miss goes slow and grey under a one-line banner. Overlays and input wait for the replay; a click skips it; reduced-motion players get it instantly. *The board reacts*: `--near` (0 / .45 / .8 / 1 at three, two, one and zero steps from where she believes he is) closes the vignette; `--sat` drains the map's colour as her health drops; locations at and next to him flicker; with 3 Terror cards or fewer left the clock pulses red and the music box drifts out of tune.

- **Visual:** a 24 fps film‑grain canvas with scratch lines, a vignette that reddens and pulses with horror, a projector beam flicker, drifting fog (`feTurbulence`), a screen shake on hits, a red or white flash, and the backdrop turning blood‑red in the Finale.
- **Location themes:** Drive‑In = A (crickets, projector), Coast = G (waves, foghorn), Hospital = B♭ (fluorescent hum, elevator dings), Snow = E (howling gusts), Radio = C (rain, static, thunder).
- **Audio (all synthesized):** an A‑minor drone whose filter opens with horror and drops to E in the Finale; wind; crickets that thin out as fear rises; 24 fps projector clatter; a heartbeat whose BPM follows horror and killer proximity; an original music‑box motif with tape delay that drops a semitone in the Finale; and stingers for the killer appearing, wounds, hits, kills, saves, items, dice, cards and the Finale.

## 6. Roadmap

| Phase | Scope |
|---|---|
| **v2.2: He slips away** | He hunts you from the first turn, drops out of sight past 1 step, and the frightening beats take their time (see *Dread*). Every lit place shows what the step costs. Daily Night on Matinee or Midnight. Fixed: hiding forever in the Finale made him stand still. |
| **v2.0: One long night** | A new game on the same content. Walk, search, hit for 1 nerve each; one‑use trick cards, pick 1 of 3 after his turn; three acts with knockdowns; 29 upgrades, 13 twists, 7 keepsakes, 15 goals, the Daily Night. One voice line and one glowing tap instead of a tutorial. Tuned for 20–30 minutes and for players who don't read |
| v0.1 | Feature One: 1 killer, 1 location (11 nodes), 5 heroines, 22 events, 16 items, 15 instincts; full UI, audio, saves |
| **v0.2** | Difficulty modes (Matinee / Midnight Show / Nightmare); undo for deterministic actions; Box Office stats screen; **terror deck** (a killer‑specific escalation card each time bloodlust crosses a multiple of 4); **multi‑phase Finales**; **Feature Two** (*The Tide Cabins*, *The Tidewife*); mix‑and‑match Custom Double Bill picker; per‑killer and per‑location art keys; extra Feature One events and items |
| **v0.3** | **Feature Three** (*Saint Agatha After Hours*, *The Anesthetist*): 3×3 = 9 killer/location pairings. **Double Bill builder**: shelf of curated posters, killer and location cards, a live poster preview, and a random "Spin the Reel" button. Generic `nearKiller` spawn target, plus a test that keeps killer packs free of location‑specific node references. **Art overhaul**: layered heroine portraits that show injuries and fear, an Anesthetist portrait, a hospital cutaway backdrop, film‑still illustrations on every event and terror card, item icons, VHS feature posters, and ambient particles on the board |
| **v0.4: Season 1 complete** | **Feature Four: Whiteout** (*Kettle Peak Lodge*, *The Snowblind*) and **Feature Five: Dead Air** (*KXRL Hilltop Studio*, *The Caller*), giving 5×5 = 25 pairings. Two new heroines: Sunny (cold‑immune) and Dee (phone specialist). **Each location now has one signature rule**: Intermission, The Tide, Rolling Blackouts, Whiteout cold, and Request Line phones. Node tags (`outdoor`, `warm`, `shore`, `phone`), `env` state, an `answer` action, the `warm` effect, and new heroine traits support the rules |
| **v0.5: Polish & balance** | Rule‑aware bot (`engine/bot.ts`) powers the balance sim and an in‑game **💡 Hint** (H). Hide‑search roll, Finale +1 speed, Saint Agatha and KXRL retuned. **Per‑location audio themes**: drone key, wind, fluorescent hum, rain and periodic ambience (waves and foghorn, elevator dings, howling gusts, static and thunder), plus stingers for the tide, blackout and phone ring. CI fuzz trimmed to about 20 s |
| **v0.6: First night & readability** | **Guided tutorial**: 14 coach‑mark steps on a scripted Drive‑In opening; offered to new players, replayable. **Clear tokens**: name‑tagged standee pins, a "you are here" pulse, a killer danger ring, and a red threat line when he's adjacent. **One‑screen layout**: the board scales to fit and panels scroll internally, with a stacked layout on phones. **Tabletop materials**: cardstock character sheet with polaroid, case‑file killer dossier, typed script‑page log, ticket‑stub actions, marquee‑bulb top bar, and SVG glyphs in place of emoji |
| **v0.7: Tension economy** | **Banked nerve** (+3 per round, cap 8; carries over). **Noise**: every 5 nerve spent in a round draws the killer a step closer. **Action deck**: a hand of 5 ticket cards drawn each round instead of fixed buttons (Search/Ransack, Lead, Fight/Desperate Swing, Hide/Hold Your Breath, Barricade, Catch Your Breath, Sprint). **Bleeding** junk cards per hit and **Panic** junk cards at horror 5 and 6 clog your hand. **Survivor panic clock**: survivors left alone for 4 rounds may bolt, sometimes into the killer. Escorting 3 or more costs +1 per move |
| **v0.8: Draft & readability** | **Lineup draft**: 6 face‑up action cards each round, take up to 3 for free (hand max 5), pay nerve to play. Every lineup is guaranteed a Lead card and a Hide or Fight card. Bleeding and Panic go straight into the hand. Noise every 6 nerve. **Readable map**: labeled badges with icons (searches left, panic n/4, barricade), a **Map key**, and a hover **location card** |
| v0.9: Hunt him down | **The only win is killing him**; dawn means he escapes, which is a loss. **Resolve**: each rescue gives +1 fight die (max 3) plus an item. **Nerve resets each round** again (5/4/4/3); banking and noise removed. **Movement comes from cards**: Walk, Run and Slip Away, with 2 Walk cards to start and a move card guaranteed in every lineup. **Hands + backpack**: 3 active hand slots and an unlimited backpack; readying an item costs 1 nerve, or is free at the moment you find it. Killers −2 health, dawn at round 14, "he gets back up" at 4 health |
| **v1.0: The five‑phase night** | Core loop rebuilt to a generic solo‑survival spec: **Action → Planning → Killer → Panic → Upkeep**. **Nerve 6** and an open **tableau** you buy from (used cards locked until Planning ends; discard for +1 nerve; nerve debt ends your turn). **Horror Rolls** with partials you buy up with cards, and 2+ / 1 / fail outcome bands on every card. **10‑card Terror deck** as the clock; **Finale** when it runs out (dawn removed). **Bloodlust track** sets his move and attack, with level effects and a **power** revealed at level 4. **Hidden final‑health tokens** for both sides. Survivors follow (2) and shield you; **exit rescues** fill slots and unlock an **ability**. **Reactions**. Elimination‑triggered **directional panic**. **Two hand slots** and per‑location **item piles**. Tie‑break policy setting. New tutorial, rule tests and balance pass |
| v1.0.3: Tighter nights, clearer numbers | **Economy**: nerve 5 (Matinee 6, Nightmare 4) and at most 4 buys per Planning (5/3), free cards included; Adrenaline costs 1; Steady Hands only rerolls. **Light attacks**: Shove and Swing take no weapon, lore or focus bonus, so heavy attacks are worth their cost; Full Swing's miss costs horror instead of health. Killers 10–12 health, a gentler attack curve, heroines +2 health; Margo's weapons never wear out. **Visibility**: his health bar on his map token and a big segmented health meter in his file; a Horror / dice / nerve block beside your hand that flashes when horror moves; an ascending horror track; every die explained on cards and in the dice tray; buys left shown in Planning |
| **v1.0.14: Symbols, not words** | Horror, dice, nerve and health are shown as symbols (a staring eye, a bone die, a gold lightning token, a heart) wherever they sit beside a number: the status box, heroine vitals and horror track, card costs and dice, card outcomes (*👁+1*, *+2⚡*), shop meter and pills, End and Shop buttons, peek banner, phone summaries and the tutorial. Every symbol keeps a text label for tooltips and screen readers. They are vector placeholders (`src/ui/symbols.ts`); painted versions are queued in the art pipeline as class *symbol* (`scripts/flux/prompts.mjs`, 4 assets, ~104 neurons) and replace the placeholders in the larger spots once rendered, while tiny inline uses stay vector. |
| **v1.0.15: Learn by playing** | Feedback: *“graphics and UI are really nice, but it's complicated; the tutorial isn't enough, I still don't know what to do.”* The tutorial opened with six screens and 277 words before the first click, taught the screen rather than the plan, and ended before any fight. **A 10‑second pitch** (Rescue → Power up → Kill him), then **do‑first bubbles** of 20 words or fewer that appear the moment their idea matters (dice on the first roll, the shop at the first Planning, Duck when he first swings), with chapter pips instead of a step count and the panels not yet taught dimmed. **A staged first fight**: he waits in the shed by the exit, steps in and attacks after the rescue, she Ducks it, and on turn 2 her Full Swing with the Tire Iron takes him from 7 to 3 (fixed seed; a test guards the script). **Goal bar** under the map (a slim row in the phone hand bar) that always says what she's after: get them out, rescue a survivor, find a weapon, hunt him, fight, get away, Finale (`src/engine/coach.ts`, read from the same plan the bot plays), with a **GOAL** flag on the target location. **Show me** / Hint (H) now rings the exact card, location or button and says *why* in a callout (*“Play Walk. Rescue a survivor: head for Parking Rows A.”*); the shop says what the hand is missing for next turn. On phones, tutorial bubbles dock to a screen edge instead of covering full‑screen panels, targets under the hand bar are scrolled into the clear, and the items sheet no longer pops over the hand mid‑tutorial. **Newcomer playtest** (an agent playing someone who skims and clicks whatever glows) won its first game in 5 turns on Show me alone, but caught the goal bar, Show me and the shop Hint disagreeing: all three now come from one decision (0 contradictions across ~8.5k bot states), a killer at 3 health or less becomes a **Finish him** goal the bot also plays (balance unchanged, 30%), the shop's *still need* list is the Hint's own and drops gaps the shop can't fill, End Action no longer nags when Show me said to end, a buy‑up isn't offered when the current row already blocks the whole hit, *Keep it* is always the main dice button, his turn opens with one plain line (*“You're safe this turn.”*), and the move picker reads *Survivors coming with you*. |
| **v1.3.0: One calm turn** | From a four-persona UX study (phone newcomer, tablet casual, laptop veteran, keyboard/screen-reader player). **Calm turn**: no confirm pop-ups (End Action and Done say on the button what leaving now would waste); rolls a buy-up can't change and searches that keep everything resolve on their own (the guided night still pauses to teach them); his replay has a lead-in, slower steps and a hold; his whole turn is one screen (a headline with kills, damage and where he is now, chips for horror, bloodlust and his new move and attack, the Terror card he flipped, the blow-by-blow folded); one voice at a time (toast, tip and lesson never stack); key hints hidden on touch. **Lean panels**: one status box for health, horror → dice and nerve (the heroine panel's duplicate tiles and horror table are gone); the killer is a threat card (who he goes for next, where he is and how far, move, attack, bloodlust, his mechanic, events in play) with the rest under *How he works*; the log is a one-line ticker; one-line Shop header; card keys never renumber; readable captive badges; the view toggle lives in the top bar. **Fixes**: a faint fake threat line was always drawn; Enter/Space on a focused map location or button did nothing; the location card stuck open; lessons were marked seen before they were read; Terror/Event cards flipped but unread were lost on Continue; tie-breaks logged as jargon; the night's first log line came after the survivors; clashing killer names (Mr. Abernathy, Lonnie Boudreaux); Brandt’s. **Re-test** (same personas on v1.3; clarity 5→7, 6→7, 5→6; calm 4→6 for all three): his turn now always replays (a breath and a hold even when he doesn't walk, a ✝ where someone dies), his power reveal and new Events fold into the summary too, the summary's headline, card keys and unread cards survive a reload, the Map key leads with this night's rule, the status box names the horror level that costs the next die, a find on a phone no longer opens the Items sheet over the board, lessons say *tap* on touch, and tips the lessons or the summary already cover are gone. **Polish**: the night's opening Event is a one-line banner instead of a full-screen card; toasts dock above the goal strip (or the bottom bar) instead of over it; tips sit in the quiet lower-left corner; the hand's overflow pill takes its own slot beside the cards; names of locations at the map's edges read inward. No rules or balance change. |
| v1.2.0: Watch him come | His turn replays on the map step by step (footsteps by distance, a hush before he strikes, a slow beat on near-misses; overlays wait, a click skips), and the board reacts (vignette closes with his distance, lights stutter around him, colour drains with her health, the clock bleeds and the music box detunes for the last 3 Terror cards). Presentation only: no rules or balance change. See §5 |
| v1.1.1: Tuning, and every mechanic taught | **Lessons**: one just-in-time lesson for each location rule (all ten maps) and each Season 2 killer mechanic, plus nudges at the campfire, the shutter override and a waiting bus; veterans who skip the basics still get these once. **Map key** lists the marks the current map and killer use. **Balance**: see the tuning table above. **Newcomer playtest** of Season 2 (an agent playing someone who skims, from screenshots only, about 20 turns over three features) found, and this release fixes: a doubled **E** could skip the whole Shop (E is now ignored for 0.8 s after the Shop opens, and leaving with nerve the coach would spend asks once); **Space on a search kept nothing** (the coach's pick is now pre-selected); on phones the **move banner and Map key covered exits** (the banner lets taps through, the key moves to the top-left corner); toasts named the location's rule for **killer events** ("The Last Bus: Taken"): they now name the real source, read as a sentence, and wait for her turn; **rule chips** say what the state does (*Fast Song: you both move +1*, *HIDDEN · last seen at…*); the **bus** lesson comes as the bus arrives and a bus stop with no bus loses its green ring; the shutters lesson speaks to **Bea**, whose keys cancel them; the heroine screen shows health as played (*7 health + 2nd chance*); **Over Here!** needs a survivor next door. Feel: the Window Dresser was too easy for a human who just steps off his mark (an empty scene now sends him hunting at full move); the Night Manager snowballed (a captive's death no longer adds bloodlust). |
| **v1.1.0: Season 2** | Five new features, all original: **Lights Out at Camp Tamarack** (*The Trapper*, 1982 summer camp), **Closing Time** (*The Window Dresser*, a 1986 mall on Christmas Eve), **No Vacancy** (*The Night Manager*, a 1979 desert motor court), **Skate Night** (*The Mirrorball*, a 1980 roller disco), **Harvest Moon** (*The Harvestman*, a 1988 corn maze). Design research: slasher settings the first season hadn't used (camp, mall after hours, roadside motel, roller rink, cornfield), and solo/hidden-movement horror board games for mechanics that change *how you plan*, not just the numbers: line of sight and last-known position, telegraphed threats, shifting maps, safe zones on a clock, timed rescues. **Each location adds one rule kind and each killer one gimmick** (tables above), 10 new engine mechanics in all, each a no-op where it isn't in play, so all 100 pairings mix freely. New effect ops (`fuel`, `gates`, `bus`, `song`, `reveal`, `trap`, `pose`, `strikePose`, `barricade around`), a `ruleAct` action for the location's own button (Stoke / Override / Skip song / Look out, key **A**), node tags (`fire`, `switch`, `bus`, `booth`, `corn`, `lookout`), two named-survivor traits (`medic`, `brave`), frozen-while-watched minions, and six heroine traits. **UI**: rule chip states, map badges (fuel, traps, the posed mannequin, captives and their clock, bus, corn, look-out), shutter pins on the passages, a ghosted "last seen" killer token with a ? in the corn, a killer-panel section for each gimmick, both rules on the intro crawl, Rules screen and Map key, a dimmed board for couples skate and a strobe for strobe songs, new particles and ambience per location. **Art**: 251 new painted assets queued (backdrops, finales, 10 portraits, map icons, card stills, items) on Cloudflare Workers AI Flux, with procedural fallbacks for anything not yet painted; a test now fails if any content lacks an art prompt. **Bot & coach** understand every new rule (stoke a dying fire, flip shutters that shorten the way, time the bus, raid Room 13, look out over the corn) and the coach never reveals a hidden killer. **Tests**: 21 Season 2 rule tests; the pairing fuzz samples 3 heroines per pairing to stay fast |
| v1.0.18: One thing at a time | Playtest feedback: the tutorial came all at once, and the screen was busy with no clear place to look. **Tutorial**: the core is 7 bubbles on turn 1 (pitch; search, roll, keep; walk the survivor out; your goal and Show me). Everything else is a **lesson** (`LESSONS` in `ui/tutorial.ts`): a one-time spotlight bubble that opens the first time its moment comes, in the tutorial night or any other: dice, search picks, his attack, his turn, the Shop, the fight, survivors following, rescues, ending the turn, his health, the Terror clock, horror, the Finale. One at a time; after a "Got it" the next waits for the player's next move. Seen lessons are remembered (`lastlight.lessons.v1`; players with 3+ nights start with them all seen; Replay Tutorial and Reset tips clear them). The bigger tips became lessons; the small print stays as tips. **Simple view** (Settings → Screen, or the link under each side panel; default until 5 nights are on record): her panel keeps health, rescues and hands; his keeps health, move/attack, his next move, minions and named survivors; the log folds to one line (click to open). **Focus**: on her turn his panel, the log and the phase bar step back (hover brings them back); while moving, places she can't reach, the hand and the panels dim. **Cards** (Simple view): the best result as one big line (*2+ Move 2*), the other outcomes small beneath. **Map** (Simple view): place names only where she can go, her goal and where she stands (hover or tap for the rest); smaller badges. **From the newcomer test**: the Shop lesson follows the coach buy by buy (the tutorial night scripts Full Swing first), and every buy hint names the gap it fills in the header's words (*you still need 2 Move cards*), so lesson, Hint and header agree and nobody leaves the shop without a way to move; bubbles keep off the whole panel around their target (dice tray, search, his attack, his turn), and dock at the edge that covers less of it; the clock lesson waits until mid‑turn instead of landing on the Terror card; a tip closes when its phase ends and whenever a lesson opens; the goal holds steady during a roll; the stat box is labelled (*horror, dice, nerve*) and a lesson explains the eye; a lesson announces the ability when it unlocks (its text stays visible in Simple view); Simple view shows only the current phase, drops the duplicate Hint button and the minion stat chips, and keeps *Show all details* pinned in view; the location card closes when she moves. |
| **v1.0.17: Who follows you** | Playtest feedback: nothing showed that survivors follow her, or how many (3 on her square, only 2 can come). **Token tag**: under her token, *2 follow* (green) or *2 of 3 follow* (gold, someone stays) from `followPlan`. **Map**: at her location the survivors who will follow glow green and the rest dim; while moving, every reachable location gets a *+N* badge (✕ on his location: they won't walk into him). **Words**: the bring picker adds *of 3 (you can lead 2)*; the escort goal reads *Walk 2 of the 3 survivors to the exit: X. Come back for the rest.*; the location card says *2 of 3 follow you*; a one‑time tip after a step names who stayed behind. |
| **v1.0.16: Plain words** | Follow‑ups from the newcomer playtest. **Words**: a 3–4 is *almost* (not *partial*); the hidden final‑health token is a *second chance* (*+? 2nd chance*); the phase bar reads *Action → Shop → His turn → Panic → Turn end* (formal names in its tooltips and in the rules, which give both); *Stow* is *To backpack*, *1H/2H* is *1 hand/2 hands*, the log is *What happened*, and the bloodlust track says what it does (*every kill feeds it: he moves farther and hits harder*). **Rolls say what they did**: a short line after every roll, including the ones that resolve on the spot with no tray (*✗ Hurry: no hits → horror +1 · you don't move*), and the same line in the dice tray; a miss never looks like nothing happened. **Tips don't block**: tips are a small note clicks pass through, top right (top centre on phones, lower left in the shop), fading on their own with a × instead of OK; toasts let clicks through everywhere but their button and keep off the shop's buttons. |
| v1.0.13: Your pockets, on a phone | On phones the heroine panel folds away, which hid her items and ability. A **backpack button** in the bottom bar (beside Undo and Hint) shows how many items she carries and glows when an item or her ability can be used right now; it opens an **Items & ability sheet** from the bottom with her ability (and its Use button), both hands, the backpack, and the selected item's actions. The sheet opens by itself when she finds something. Desktop is unchanged. |
| v1.0.12: Picks you can see | On the feature picker, choosing a feature or Spin the Reel glides the killer and location lists to the new picks (down on desktop, sideways on phones); picking a killer or location that makes up a feature glides the reel to it. Nothing moves if the pick is already in view. |
| v1.0.11: A killer worth the fight | v1.0.9 had cut killer health by 2 to offset the fewer dice, but heavy hits stack (Full Swing 3 + weapon + lore + Psych Up): the bot's biggest single hit took 52% of his health and token, and a human's stacked hit nearly one‑shot him. **Killer health is back to v1.0.8.** The fewer dice had made horror max out often, and every spill‑over raised his bloodlust, snowballing the night; now **horror past the top feeds his bloodlust at most once a turn** (+1). Heroines keep their +1 health. Bot sim, Midnight (875 games): biggest hit 43% of his health (v1.0.8: 43%), 4.4 hits to kill (4.0), wins in 1–2 hits 13% (22%); win 29% (was 35%: deliberately harder), Matinee 74%, Nightmare 3%. |
| v1.0.10: Should I spend cards? | The dice tray shows the card's three rows with where you stand (*now*) and, when a buy‑up would move you up a row, that row outlined in gold (*buy up*); a gold button spells out the trade (*Spend 2 cards: move 1 instead of horror +1*) beside *Keep it: horror +1*. Each die is labelled (hit / buy up / partial / miss), buyable partials glow, and the result is a coloured tag (best / middle / fail row). When spending can't help (already the best row, buy‑up used, too few cards, no 3–4) the tray says so and the dice stay inert. Choosing a buy‑up pre‑picks the two least useful cards (changeable); dice tumble once per roll, not on every re‑render. |
| v1.0.9: Fewer dice, real risk | Rolls were too easy: Midnight averaged 3.7 dice (Matinee 4.3, up to 7), and buying up every 3–4 turned 4 of 6 faces into successes. Now the Horror track is one die lower at every level (floor 2), and only **one partial per roll** can be bought up. To keep the night's overall difficulty, killers have 2 less health on every mode and heroines 1 more. Bot sim (875 Midnight games): 2.95 dice a roll (was 3.74), best band 37% of rolls (was 50%), fail 22% (was 17%); win 35% (unchanged), Matinee 83%, Nightmare 8%. A human who always buys up gets 59% best band and 4% fail at 3 dice (was 89% and 1% at 4). |
| v1.0.8: Links you can see | Map links are drawn road‑map style: a dark casing under a light dashed core (gold and solid when you can step along it), so they read on bright art (Kettle Peak's snow, Saint Agatha's lit walls) and dark art alike, and on any backdrop a future location brings. Strokes keep their pixel width at any board size or shape (`vector-effect: non-scaling-stroke`), including the taller phone map. |
| v1.0.7: Show your work, her pronouns, a phone that plays | **Damage breakdown**: every heavy hit logs and pops a tally beside his health (*7 damage = Full Swing 3 + Tire Iron 1 + lore item 1 + Psych Up 2*); light attacks say why nothing was added; waiting bonuses (*next hit +2*, *reroll misses*, extra dice) show as chips under your horror. **Killer pronouns**: text about the killer carries `{he}`/`{him}`/`{his}` placeholders (engine logs, shared location and card text, UI copy) that the page fills for the killer on screen, so the Tidewife is *she/her* at any location; text about anyone else keeps plain words (`engine/pronoun.ts`). **Phone layout** (≤700px): compact header, the map first and taller, heroine and killer folded into one‑line summaries you tap open, and a bar fixed to the bottom with status, Undo/Hint (icons), End, and one sideways row of cards; tapping a location reads it (no hover on touch), and every location stays tappable. |
| v1.0.6: A shop you can read, a night a newcomer can follow | **Planning shop**: cards grouped on shelves (Free, Move, Fight, Search, Defend, Recover, Tricks); big *Nerve to spend* and *Cards in hand* meters; each card says *N left*, *need N nerve*, *in your hand* or *back after Planning*; a warning (and a glowing free Walk) when you'd end Planning with no way to move. **Peek at the board** (B) shows a banner with a *Back to the shop* button. **From a novice playtest** (a fresh agent playing only from the UI): a full hand scrolls with *N more* arrows and the mouse wheel; the dice result and toasts can no longer pass a click to the map or a card; Undo survives a finished Walk; greyed hand cards say why (*out of reach*, *his turn*…); health shows *4/4 + ? backup* instead of folding the hidden token into the number; *Down at 0* note on the killer; the reaction prompt names a minion when a minion attacks; the end screen says *You win* / *You died*, lists the last blows and a tip on a loss, and keeps its buttons in view; Intermission counts down (*in 3 turns*); difficulty chips say easy/normal/hard; How to Play uses your difficulty's numbers. |
| v1.0.5: Harder fights, fuller nights, easier picking | **She's frailer**: heroines −2 health (Margo and Dee −1), killers +1 (Tidewife 8, others 10), so a straight brawl no longer wins easily. **A survivor wanders in every Upkeep** (at least 2 steps from him) until the supply of 16 runs out, so there's someone to save most of the night. **Pick screens fit the window**: the action bar (Back, difficulty, Roll Film) is pinned and never scrolls away; heroines are a roster grid plus one big file for your pick; features sit on a sideways reel grouped by season, killer and location lists scroll inside their columns; it all keeps working with many more heroines and seasons. Balance sim gains a `STYLE=rush` bot |
| v1.0.4: Fewer freebies, more people | **No buy cap**: buy as many cards as leftover nerve pays for. **Only three free cards** (Walk, Look Around, Duck), the spec's always‑available safety net; Hurry, Shove, Steady Yourself and Scream cost 1, Run and Deep Breath cost 2, and Shove became a break‑away (hit and move 1). **More survivors**: setup cards put 2 on each spot (6 at the start, supply 16), so the rescue track and her ability come online early (unlocked in 81% of games, up from 49%). Killers −3 health (Tidewife 7, others 9) to keep the Midnight win rate at 46% |
| v1.0.2: Readable night | **UI overhaul**: one type system (Oswald for labels and numbers, the typewriter face for sentences, Creepster for names) with fonts bundled locally instead of loaded from Google; rebuilt side panels (three big stat blocks, an ascending horror track with the dice it leaves you, a rescue track, item tiles with a detail strip instead of cramped rows); a big **Stop here** button and click‑yourself‑to‑stop while moving; card names no longer truncated; a capped, scrolling end‑of‑turn summary with repeats collapsed and a damage/kill/bloodlust summary strip; visible minion markers. **Choices**: tell a named survivor to stay put; divide damage between minions yourself. **Minions for every killer** |
| v1.0.1: The rest of the spec | All four tie‑break policies, named survivors (one per location), minions for the Tidewife and the Anesthetist with the him‑or‑them attack choice, written panic tables for every location, and v0.9 saves converted on Continue |
| v1.2 | Heroine scars and campaign mode |
| v0.4 | Achievements, daily seeded challenge, more heroines |
| v0.5 | PWA/offline, controller support, localization, optional commissioned art and music swapped into the art/audio slots |
| Later | Campaign mode (heroines carry scars and items between features), daily seeded challenge with a shared leaderboard (needs a backend) |
