# Heroes III first combat attempt, 2026-12-02

**Bounded resource blocker: no combat attack, damage, or victory observed.**
One fresh original game collected gold, walked south, revealed a creature
stack, and plotted a route to it. The independent 1.7 GB disk guard stopped
the encounter approach before its next observation. This does not demonstrate
an emulator defect or justify Tier A promotion.

Task: `T-c2cdfca7`; evidence:
`scratch/runs/20261202-heroes3-first-combat/`. All original binary and input
inspection here is compatibility engineering for the Windows 98 emulator.
No patches, cheats, forced state, imported saves, snapshots, WARP copies,
historical module execution, Wine reference, workers, or public deployment
were used. The retired GetCaps patch was neither recreated nor executed.

## Fresh source and original media

Admission source was main `7df03a243f677aa4e332bead523383e5dc48a372`
with `source.patch` and `untracked-runtime.patch` retaining shared source
differences. `prepare.cjs` ran `flock /tmp/wine-build.lock` around
`bash tools/build.sh` and retained that fresh output before releasing the
build lock. The full build passed. Its 152 compiler inputs agree with the
before hashes, actual compiler read journal `reads-1975744.jsonl`, and
postflight hashes. `watx-facts.json` and `compiler-actual-proof.json` retain
the input identities.

Actual runtime module SHA-256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The allowed DirectX input SHA-256 is
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
`current.wasm` is the uniquely retained fresh module; the runtime observer
checked actual WebAssembly compilation against its hash.

All 24 registered original `heroes3_demo` media files were already installed;
`media.json` hashes them before execution, and postflight verifies them
unchanged. No fetch or media copy occurred. The actual guest journal contains
344 source/file observations, all unchanged at postflight, including 12 of
the media files. The observer covers synchronous and promise reads, but omits
callback `fs.readFile`; it does **not** prove actual reads of every MP3.
An initial author checker incorrectly required all 24 to appear and failed
on `StrongHold.mp3`. The corrected static check reports this observation
limit without changing the observer or rerunning the game.

## Personally reviewed ordinary route

`command.json` retains the exact maintained runner arguments. The runner is
`node test/run.js --app=heroes3_demo --screen=800x600`, with
`--batch-size=200000 --thread-slices=1 --tick-ms-per-batch=100`, frozen stdin
control, the fresh `--wasm`, `--max-batches=18000`, and
`--max-seconds=1150`. `scope.cjs` records the full vector, supervised command,
one weighted slot, and independent guard. `inbox.jsonl` retains every ordinary
control request; `stdout.log` retains its actual ACKs and input delivery logs.

1. Held centre clicks at batches 700/1300/1900/2500 cross the intro; held
   New Game at 3500 and objective dismissal at 4650 reach the map.
   `map.png`, ACK 2 at batch 4700, shows Orrin, the castle, chest and coast,
   without an identifiable enemy in the initially visible area.
2. The first portrait/map clicks opened Orrin's character panel. The files
   `chest.png`, `chest-reward.png`, and `chest-dialog.png` all show that panel,
   despite their provisional names; they are **not** chest rewards. Escape
   returned to the map (`after-escape.png`). Explicit ordinary pointer travel
   before the next held clicks produced the intended destination selection.
   This is an input-route observation, not a diagnosed emulator bug.
3. Move to (368,312), then two held clicks with intervening batches, reaches
   the real chest reward dialog (`chest-ordinary.png`, ACK 61, batch 5598).
   Move/click (336,365) chooses 1,000 gold, then (400,477) accepts it.
4. Two held clicks at (272,408), after pointer travel, walk south.
   `south-walk.png`, ACK 84, batch 5965, shows newly revealed coastline,
   Orrin south of the castle, and gold **20,500 -> 21,500**. The map has a
   centaur-shaped creature stack beside another chest near (276,410).
   `enemy-hover.png` is a further view, not a readable creature-count tooltip.
5. After inspecting those actual images, move to (276,410) and click once.
   `encounter-route.png`, ACK 94, batch 6049, shows a green route ending at
   that visible stack, with crossed swords near its endpoint. This is path
   plotting, not combat or completed approach evidence.
6. The second held click is queued by ACK 95; ACK 96 confirms four batches
   through 6053, and ACK 97 queues mouse-up. The log shows down/up delivery.
   Request 98 (`step`, 260 batches) has no completion ACK; request 99
   (`png:.../encounter.png`) has no ACK and produced no file. No actual combat
   scene or creature identification dialog was observed.

All nine retained PNGs were personally inspected, totaling 5,777,004 bytes,
below the 12 MB capture limit. No edge panning is offered as hero movement
or combat proof. Duplicate panel images and unsuccessful route selections
remain disclosed rather than relabeled as progress.

## Known stop cause and closed scope

The native scope started at `17:02:28.992Z`, with deadline
`17:22:28.944Z` and cleanup deadline twenty seconds later. At
`17:08:31.586Z` its independent disk guard recorded **1,699,971,072 bytes
free**, below the unchanged 1,700,000,000-byte threshold, and signalled its
owned controller process group. The 1.5 GB hard floor was not crossed by
the observed guard or postflight checks. No threshold was lowered.

`native/receipt.json` records controller SIGTERM, guest cleanup sweep,
`leaked:false`, and closure at `17:08:31.659Z`. The slot launcher exited 143.
Both tracked PIDs, 1977160 and 1977168, are absent. The shutdown stderr
contains EPIPE after the controller's stdout pipe closed; it is not evidence
of a gameplay defect. There are 99 control requests and 97 successful ACKs;
the last two remain unfinished. No stale endpoint contact, unchanged restart,
speculative harness repair, or further original game occurred after closure.
This stop has a retained local guard cause; the earlier cancellation task's
upstream sender remains UNKNOWN and is not reinterpreted here.

The bounded blocker is insufficient shared disk headroom to complete this
one permitted encounter attempt. Next combat evidence still requires a new
authorized fresh route with adequate disk headroom. It cannot be inferred
from this map, path, gold reward, or an unacknowledged step.

## Performance entry and limits

The existing qualified modern
`scratch/perf-suite/heroes3_demo/start-boundary-20261202/heroes3_demo/recipe.json`
still passes maintained admission with SHA-256
`bba19fd0d3cd2f9c66fcc4eddc114ddd68624b41cd92c29f9677980ea123c0e0`.
All 825 pre-existing suite artifacts, including canonical content and all old
exclusions, match `prior-perf-manifest.json`; no benchworker tools were edited.

The separate nested
`scratch/perf-suite/heroes3_demo/first-combat-20261202/heroes3_demo/recipe.json`
uses the maintained **PREPARATION** schema. Default `loadRecipe` **REFUSES**;
`allowPreparations:true` **PASS** (`preparation-check.json`). It explicitly
lacks a combat recording, snapshot/twin, exact A/C/R, strict FULL WARP,
guest-time/presentation boundary evidence and quiet-engine timing. No timing
or FPS was measured or borrowed; the map-walk capsule is not combat evidence.

Only this truthful new note is committed. No emulator repair was demonstrated.
All owned game, guard, slot and board-watcher processes close before final
evidence publication. No remote box was created: box ID, state, expiry,
create/delete times and stop receipt are all null. `result.json` is written
last after publication and artifact readback.
