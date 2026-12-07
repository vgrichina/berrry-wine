# Heroes III fresh Day 1: Whistledale recruitment and Valeska preparation

**One ordinary New Game reaches owned Whistledale, Castle.** Recruit all
14 available Pikemen for 840 gold, then use an ordinary stack swap to give
Valeska the 14 Pikemen and leave six Archers defending the town. The later
prepared-town checkpoint is S21394. No exploration, End Turn or combat occurs.

Evidence: `scratch/runs/heroes3-new-scenario-town-and-army-start-20261207T1196/`.
Read `recovery-instructions.txt`, `immutablepins.json`, `postflight.json`,
`gameplay-milestones.json`, `operator-report.json` and `result.json`.
Per-game entry:
`scratch/perf-suite/heroes3_demo/new-scenario-town-and-army-start-20261207T1196.json`.
Original-game inspection and ordinary guest input are solely Windows 98
emulator compatibility/performance engineering. One worker, no spawning.

## Exact menu restore and qualification

The sole original directly loads the predecessor's
`native-v1/original/best-later-elimination-acknowledged-main-menu.wasnap`,
S20357, 31,681,024 bytes, SHA256
`409c39b2be91169a4ea2f48df6d1b9adbe4808b83b28348512dc96fcdf3734cb`.
Before STEP, fresh native proof checks **every byte of 512 MiB including
zero pages, all 72 instances × 4,322 mutable globals and all 19 canonical
host parts**. Personally reviewed PNG01 is the settled main menu. Its stale
selected AI hero fields do not establish a remaining human hero.

The runtime remains the exact 179 recovered inputs from Git
`cc97c8c007fd084bf04f82b7924aa08f9f35c229` plus the retained Dec 2 patch
SHA256 `0d86c9f32d6557552c6ee793b6f8f521278535f1a054c5ede88022d49c5608f6`.
Absolute Node 24.18.1, retained execution arguments and all 24 media pins are
preserved. Base module SHA256:
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`;
snapshot twin:
`3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`.
No current mutable foreign runtime WIP is substituted and no new loader is needed.

Before original, the authored actual native fixture validates seven query
labels, five distinct serialized strings, atomic query reading, all **16 exact
original PNG paths**, 800×600 decoding, quiet save/continue and independent
saved-MEMM MSG reading. `newgame` equals the documented `state` query;
`town` equals the documented resource query. Both have independently seeded
native PE oracles. No town/army layout offsets are guessed. Town identity,
ownership and army observations come from personally reviewed actual UI.

A separately restored native fixture proves full-state equality and **268 full
Dequeue/Dispatch tuples**: 42 bounded main-menu/New Game/scenario/map/difficulty/
player/start/town/recruit/transfer points and eight E/Enter/D/Escape edges.
Separate epochs retain the 1,000-trace cap. Three native fixture PNGs are
personally reviewed. These qualify transport, not synthetic game progress.
`qualification-current.json` corrects inherited helper summary labels claiming
five queries and broad 138-point reuse: this task relies on its 42 freshly
qualified points. All delivered original inputs are audited against the native
oracle. Two fixture scopes close before the sole original starts.

## Fresh start and actual town preparation

- One balanced New Game click (650,80) directly starts the built-in demo.
  S20759 shows the welcome objective: defeat enemies within four weeks.
  No Single Scenario, map, difficulty or player picker is offered. No map
  selection, Normal-difficulty proof, custom map or seed search is claimed.
- Human side is red, selected hero **Valeska**, ID1, at (18,17,0), movement
  1,630, Month1/Week1/Day1. Dismiss welcome at (400,414). FIRST normal quiet
  save completes S20802 and continues 40 batches before town actions.
- Select town portrait (770,225), then Enter. S21056 is a black transition;
  another bounded 160 neutral advances renders **Whistledale, Castle** at
  S21216. Valeska is already in its visiting-hero row, with six Archers;
  upper garrison is empty. Red flags, controllable town and debited human
  resources support ownership. No approach/scouting loop is needed.
- Click dwelling (335,143): S21248 offers **14 Pikemen at 60 gold**.
  Maximum (310,344) shows **14 / 840** at S21270. Accept (385,344).
  S21312 shows upper garrison **14 Pikemen**, with gold **20,800 → 19,960**
  in both town UI and the independently qualified resource query.
  All other resources remain [20,10,20,10,10,10].
- Select upper stack (335,420). A qualified lower-border click (400,550)
  does not transfer it; no credit is assigned. Click occupied visiting-hero
  cell (335,514): **S21393 shows the ordinary swap**, six Archers in upper
  garrison and 14 Pikemen with Valeska below. Gold remains19,960.
  This is a swap, not a merge or both stacks with the hero.
- BEST normal quiet save completes **S21394** and continues 40. Escape
  returns to adventure S21536: same (18,17,0), movement1,630, no destination
  or path, gold19,960, Day1. No scout move, End Turn, reward or combat is sent.

**UI interpretation limits:** the initial adventure panel displays28,000 gold
and an additional10-Pikemen cell, whereas the qualified resource query reads
20,800 and the rendered town agrees20,800 with only six Archers in its
visiting row. The final adventure panel retains an extra10 cell absent from
town. Its cause is unestablished; no army credit is assigned to that cell,
and no speculative source fix is made. Prefer the actual prepared town save.
Town selection also sets selected-hero ID255: the state query's computed hero
fields then have no meaning and are not interpreted. Raw resource `day:0`
is not a calendar decoder; Day1 is read from the actual game UI.

## Recovery and closure

Checkpoints under this run's `native-v1/original/`:

| Checkpoint | Batch | Instances | SHA256 |
| --- | ---: | ---: | --- |
| `first-fresh-day1-gameplay.wasnap` | 20802 | 76 | `ec603d9dcaa2e3c82b3451315ef94168db96dc74bb968207b80ebc73a9037b3a` |
| `best-prepared-whistledale-valeska-army.wasnap` | 21394 | 79 | `77cfe8226430c29d6a97c223124b7059cf7451137916e115feff487593c395a6` |

FIRST is33,621,459 bytes; BEST is37,970,853 bytes. Both authenticate container/
chunks, all instances' 4,322 globals and19 host parts offline. Both continue40;
neither is restored again. Recovery preserves exact arguments, changes only
snapshot-load for a separately authorized future run, and requires a fresh
full-memory/all-instance/all-part proof before STEP and personal town PNG review.
All current endpoints are closed. The eliminated Ore Pit/Gem route and every
older checkpoint remain unchanged; they receive no new credit.

Detached owned controller survives foreground return. Finite900-second queue
admits two weighted slots1/2 without preemption. The sole original uses
**1,179 advances, 11 gestures and12 personally reviewed PNGs**, below the
3,200/28/16 bounds and55 minutes. All49 operator requests and310 original
control ACKs complete. All three native scopes normally QUIT0, inputs up and
queue zero; both EOFs and six finished/fsynced/CRC-valid gzip logs are checked.
All62 recorded runtime PIDs are absent; controllers join and both slots release
at12:34:52 UTC. Minimum sampled /home free is6,118,957,056 bytes.

Exact Git plus supporting/owned-input patches and byte-exact fixture rebuild
support recovery. CPU/FPS are null. No WARP, profile, heavy capture, timed
benchmark or Boat box; box ID/state/expiry/create/delete/stop receipt are null.
No maintained source change/build. Only this owned note is committed and
immediately strict-SSH pulled/pushed. Frozen LF20320 producers, rejected actions
AND parts, foreign WIP, S8055 GM1/facts and historical failures remain unchanged.
No Wine, Python, workers, worktrees, guest writes, forced calls, closed-endpoint
retry or public deployment. Publication children and board watcher join before
`result.json` is written last.
