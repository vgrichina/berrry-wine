# Diablo II demo: name-entry readiness and town movement

Evidence: `scratch/runs/20261202-diablo2-name-entry/`.
This is original guest input compatibility engineering in the Windows 98
emulator. No game binary, guest memory, media, or emulator input implementation
was patched. All 25 installed original media pins passed locally.

## D2-NAME-ENTRY-20261202 resolved

The earlier identical PNG demonstrated an early observation, not lost input.
The fresh bounded trace found one window, `Diablo II`, with guest wndproc
`0xca3040` and focus `0x10001` before and after the name-field click. The name
edit is a game-drawn control inside that window, not a Win32 Edit child.

In `trace-all-shots/run.log`, WM_CHAR-only TEST submitted at batches
412/414/416/418 remained queued after class selection.
All four were dequeued and dispatched to `0x10001` at batch 472. The additional
balanced physical keys in that diagnostic also dispatched at 472, so that
mixed diagnostic cannot establish that physical keys were necessary. Its
batch-436 screenshot was still empty: its 8,729 changed pixels were animation,
and the 14 changed pixels inside the full field were a caret.

The separate `readiness-shots/live.log` control supplied **only WM_CHAR** for
the name, at 413/415/417/419. It retained focus on the same main window and
dispatched the four characters at 472. `before-text-presentation.png` at 496
still has no name; `visible-TEST.png` at 521 visibly reads TEST, first observed
at 501. No letter keydown or keyup was submitted in this control. Ordinary
balanced physical keys are therefore not required to enter this name.

The maintained route now waits, in bounded five-batch increments, for text in
the left name area `(260,414,50,12)` before clicking OK. This excludes the
pointer at the field-click position, the caret at y=426, and the animated
Barbarian/campfire. The named control changes 236 pixels in this crop; every
earlier empty-field control changes zero. No input semantics changed.
`test/test-diablo2-name-entry.cjs` rejects a delayed empty frame with thousands
of animation pixels plus caret/pointer changes, unchanged frames, and size
mismatches, and accepts text only after its delayed presentation. The existing
Direct3D backend positive/negative controls also pass.

## Fresh maintained original test

`original-shots/run.log` is the actual maintained
`test/test-diablo2-demo-gameplay.js`, full route, using its default service
clock and `--trace-input-dispatch`. It observes TEST at batch 500, the actual
Act I portal at 874, town at 3994, and completes ground-click movement at 4084.
The two 44-batch comparison intervals changed 4,617 idle pixels versus 250,595
after the ordinary ground click. The TEST, town, idle, and moved images were
personally inspected. Both life/mana orbs, the Barbarian, NPCs, terrain, and a
shifted town view are visible. This proves town input response, not full-game
or combat qualification.

The pinned module for this fresh test is 2,617,572 bytes, SHA-256
`79ac087fe48c259c1b5e808b0f55beef4720a26c1b7269e82ad6382bbdc2e522`.
`original-base.txt` and `original-tracked.patch` record the shared checkout;
the earlier causal controls used the separately retained `d2632d50...` module.
The locked full build and both focused tests passed. The original process
scope exited zero with `leaked:false`.

## Capture and performance

The current host's snapshot/WARP wiring is restored. The previous note's
capture-integration absence is historical and is not a present blocker.
The separate capture route explicitly selects the supported batch clock at
200 ms/batch. It reached town at 3384 and demonstrated another ordinary ground
click: 250,283 changed pixels versus 6,950 during the equal 44-batch idle
interval. Its personally inspected gameplay snapshot is at batch 3475.
The capture scope exited zero with no leaks.

A/C restore verification at 3495 matches memory, all 19 host parts, 42,387
crossings, the crossing digest, and PNG bytes. Re-saving the snapshot matches
all 22 non-META chunks. `verify/verdict.json` records this separate correctness
gate; it is not a performance result.

## D2-WARP-RECORD-20261202: open capture blocker

The fresh recording from verified `verify/S.wasnap` requested batches
3475..3525 with `--clock=batch --tick-ms-per-batch=200`,
`--replay-sync=heavy --replay-sync-imports=writers`. The actual START
observation is guest millisecond 695,685 and main-thread frameEnds 162;
the other two instances each report zero frameEnds. No END observation,
complete recorder report, or end PNG was produced. The 620-second independent
guard terminated the runtime, escalating from SIGTERM to SIGKILL after its
five-second grace. Its receipt records `terminated:deadline`, signal SIGKILL,
and `leaked:false`. The enclosing verifier exited 1 with no leaks. The outer
shell/tool returned 143 separately; all three owned process IDs were checked
absent. No endpoint was reused.

The retained 88,080,384-byte `window.warp` is incomplete diagnostic material,
not a qualified replay. Actual window duration, presentation denominator,
full hash, and crossing counts are unavailable. The requested 50 times 200
is not substituted for an observed guest duration. This does not undo the
separate original-gameplay and snapshot verification results above. The
cause of recording noncompletion remains unknown; an input failure or a
missing current capture integration is not inferred.

`perf-blocker.json` and `record-command.json` provide the precise task and
reproducer: use the retained snapshot, `original.wasm`, its prepared
`original.snapshot.wasm`, and `original-region-map.cjs` via `WINE_REGION_MAP`.
Reproduce once in a fresh finite ONE-slot scope with fresh output paths;
diagnose recorder progress/coverage and require the complete END boundary,
8..12k observed guest milliseconds, actual presentation delta, and strict
full-hash/count replay before qualifying it. The snapshot already restores
deterministically through 3495, so boot and name entry need not be replayed.

The canonical `scratch/perf-suite/diablo2_demo/recipe.json` remains an honest
`game-preparation` entry, with `preparation-evidence.json`, the verified
snapshot/module/map, and `incomplete.window.warp`. The former preparation
entry is preserved as `preparation.recipe.20261202.json`. No incomplete
recording was queued for benchmarking.

No local CPU or wall performance measurement, benchmark box, promotion, or
public deployment is claimed. Box ID/state/expiry/create/delete/stop receipt
are all null for this worker. The sole benchmark worker owns any subsequent
quiet timing after capture qualification.

## Closed diagnostic scopes

The first scratch adapter had an incorrect runner path and exited before
guest execution. The second refused the old module/new region-map mismatch
after the shared upstream sync, also before execution. The third reached the
main menu but its bounded trace window suppressed the dynamic DLL-binding
line required by the backend assertion. Each scope closed with no leaks and
was never contacted again. Fresh, separately named scopes corrected those
investigation setup issues. No automatic-review rejection occurred.
