# Elasto Mania: apple collected, flower still unproven, 2026-12-02

Evidence: `scratch/runs/20261202-elasto-first-flower/`. The requested finish
was **not achieved**. One fresh current-build emulator process ran four
ordinary Warm Up rides through the game's Play Again menu. I personally
inspected apple disappearance on rides 1, 3 and 4. Rides 1–3 failed; ride 4
was returning toward the flower when the disk guard stopped the process.
No flower contact or level-complete response was observed. The earlier
first-finish batch-1397 failure had no apple/flower and is not counted.

This is original-game compatibility engineering for the Windows 98 WebAssembly
emulator. Only ordinary Enter, arrow and Space controls were used. There were
no cheats, guest patches, forced state, save imports, historical module runs,
snapshots or WARP. No emulator defect was established and no compatibility
source change was made. This note records partial progress, not success.

## Original inputs and fresh build

Read `elasto-first-level-20261202.md`, `elasto-first-finish-20261202.md` and
`elasto-mania.md` first. All 512 registered paths match the prior original
inventory, before and after this run; the inventory has 513 files including
the browser manifest. No download was needed. Original EXE SHA-256:
`348d1f3480c001956493f67f159d815bbe5bc51d8a16f8805cc2052039c1c44d`.
Resource SHA-256:
`87a24b8f9e56066b418e78c80e30561235118dbf20344089e94bad1bfea50146`.
`state.dat` remains
`d9fc672ccf9a00c9b5270a991d6facbcc8d53825002631abe5a02c6e34128f30`.

The full locked `flock /tmp/wine-build.lock bash tools/build.sh` passed.
The same lock covered copying the fresh module into the new run directory.
Preparation HEAD: `7e8d4f069e55edc0ce99bca9016af5d85606107d`.
Explicitly executed `current.wasm` SHA-256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`
(2,624,624 bytes). DirectX source remained the allowed
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
`identity.json`, compressed binary source/new-file patches and compiler facts
retain the shared dirty-checkout identity. Foreign WIP was preserved. This
does not assert an audit of every concurrent compiler/runtime read.

`command.json` preserves the literal launch vector: registered `elasto_mania`,
explicit fresh module, 200000-block batches, tick 16, copy-superops, seed 42,
640×480, cooperative scheduling, quiet API/blocks, `--no-close`,
`--control-stdin --frozen`, 840-second and 20000-batch bounds. Frozen mode
parks only between normal emulation batches. There was one emulator launch,
no process relaunch, browser/profile, benchmark box or historical execution.

## Personally inspected route and outcomes

The bundled original manual says Up accelerates, Down blocks both wheels,
Right/Left rotate clockwise/anticlockwise and Space reverses direction.
Food disappears on wheel/helmet contact; the flower completes a level only
after all food is collected. The retained controls are actual acknowledged
CLI requests; they are not synthetic completion acknowledgements.

Menu: Enter 120/121 selects san, 260/261 selects Play, and 400/401 opens
Select Level. Fifteen one-batch Up pulses, ten batches apart from 540,
select **1 Warm Up** at 690 (`01-selected.png`). Enter 690/691 loads the
level; `02-start.png` at 1050 shows the original bike/tree/flower.

Ride 1: Space 1050/1051; Up 1060..1165; Right 1165..1171; coast to 1240;
Up 1240..1280 and 1280..1310; Right 1310..1314; Up 1314..1334 and
1334..1349. At 1334, `08-climb.png` shows the red apple just above the
front wheel. At 1349, `09-apple.png` shows that location reached by the wheel
and the apple gone. Space 1349/1350, Right 1374..1380, Left 1424..1430 and
coasting reach a safe landing at 1474. Up 1474..1509 then coasting to 1554
overturns the bike on the return ridge (`17-ridgeback.png`). Left 1554..1564
is too late. At 1649, `19-outcome.png` explicitly says **You Failed to
Finish!** Apple collection is proven; completion is not.

Ride 2: ordinary Play Again Enter 1649/1650, settle to 2009, then the same
relative outbound control schedule. At 2308, `21-apple2.png` is already the
failure menu. No apple collection is claimed for this ride. The unobserved
failure point is unknown; repeating controls after a different settling
interval did not reproduce ride 1.

Ride 3: Play Again 2308/2309, settle to 2447; Space 2447/2448; Up
2457..2562; Right 2562..2568; coast to 2637; Up 2637..2707; Right
2707..2711; Up 2711..2746. `24-apple3.png` shows the apple gone at the
same wall approach. Space 2746/2747, Right 2771..2777, Left 2821..2827 and
coasting reach a visibly unstable landing at 2871. Up 2871..2891 does not
recover it. `27-failed3.png` at 2971 explicitly confirms failure.

Ride 4: Play Again 2971/2972, settle to 3110; Space 3110/3111; Up
3120..3225; Right 3225..3231; coast to 3300; Up 3300..3370; Right
3370..3374; Up 3374..3409. `28-apple4.png` again shows the apple gone.
Down 3409..3525 brakes through the descent; Space 3409/3410 reverses;
Right 3410..3416 and 3430..3433, then Left 3485..3491 align the bike.
`33-land4.png` at 3525 shows the rider upright on the return slope. Up
3525..3540, then coast to 3555 reaches `34-move4.png`, still upright and
moving toward the middle ridge. The flower remains offscreen and completion
is unproven. There was no fifth ride.

All 274 requests received successful CLI ACKs. All issued key edges balance,
including the brake release at 3525 and final acceleration release at 3540.
`queue.ndjson`, `commands.ndjson` and `game.log` retain the exact sequence and
batch ACKs. I inspected every generated PNG, retained selected named
milestones, and removed the intermediate captures listed in
`discarded-intermediates.json`; no video or frame series is retained.

## Guard termination and evidence limits

Slot 3 was admitted immediately within the finite five-minute admission
loop. The single native scope ran 17:32:23..17:40:02 UTC (about 7m39s).
Both the driver and independent launcher guarded free disk at 1.56 GB.
They fired at 1,557,667,840 and 1,557,639,168 bytes respectively, still above
the 1.5 GB floor. No post-terminal request, stale endpoint contact or relaunch
occurred. Later disk changes are concurrent box activity, not owned cleanup.

The game log explicitly says **SIGTERM requested orderly shutdown**. The
game nevertheless closed with code 0 and signal null; the driver, native
supervisor and launcher also report code 0, with `leaked:false`. These are
truthful process exit receipts, **not an ordinary quit or completed level**.
No quit request/ACK exists. All recorded native PIDs are absent. The guard
trigger files and log distinguish this resource termination from game failure.

The new immutable nested entry
`scratch/perf-suite/elasto_mania/first-flower-20261202/elasto_mania/recipe.json`
is **PREPARATION** only. Default loading refuses it; preparation loading
passes. All prior canonical files and recipes remain unchanged. No new
snapshot, WARP, recording, replay, CPU receipt, presentation denominator,
timing or performance/FPS claim exists; no inherited timings are promoted.

The full build, maintained control-session tests, offline original-media
comparison, request/ACK/key validation, canonical hash comparison, native
closure and preparation-loader checks passed. `validation.json` retains the
details. Evidence is below 6 MB excluding the one fresh module; `result.json`
is written last. Git plus the retained compressed patches and original media
pins provide recovery; no source tree or media copy was retained.

No emulator fix, worker spawn, Python, /dev/shm scratch, Wine reference,
automatic-review rejection or public deployment occurred. Box ID/state/expiry/
create/delete/stop receipt are all null. Only this new note is committed.
