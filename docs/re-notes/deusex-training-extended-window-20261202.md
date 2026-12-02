# Deus Ex Training: door traversal and ordinary quit, 2026-12-02

**One fresh original run opened the first unlocked Training door, crossed its
threshold, and closed through acknowledged control quit.** All three selected
small PNGs were personally viewed. Evidence:
`scratch/runs/20261202-deusex-training-extended-window/`. This is the assigned
T-c2/T-5c investigation; Deus Ex belongs to Dashboard Tier A T-c2cdfca7.

This is Windows 98 emulator compatibility testing with ordinary guest controls,
not real user input capture. No guest state edits, emulator patch, imported save,
snapshot, WARP, media download, module/facts copy or performance measurement was
used. The earlier first-interaction harness failure and the later batch922
CLI-guard outcome remain separate findings.

## Original route and inspected evidence

The retained controller's original route and guest settings are unchanged:
registered `deus_ex_demo`, software renderer, cooperative threads,
200000-block batches, 25 ms guest ticks and entropy seed42. The sole original
run used `--max-seconds=600`, with a native game bound of660 seconds. The
unsupported `input-state` diagnostic was omitted. No second attempt occurred.

Escape down842/up843, mousemove1267, relative move1437 and held left press
1500..1540 selected Training. W2050..2180 approached the first door. The control
receipts establish these deliveries and completed steps; the following scene
review establishes their visible consequences.

| Capture / acknowledged batch | Personally observed detail |
| --- | --- |
| `01-door-unlocked.png` /2190 | Original-resolution240×180 crop shows the **Unlocked** label, target brackets and dark closed-door surface. It preserves target detail rather than the whole viewport. |
| `02-door-open.png` /2250 | After one ordinary right-click queued at2190, the160×120 full-viewport reduction shows an open passage, lit side rails, red flooring beyond and another door on the far wall. No movement occurred between these two captures. |
| `03-through-door.png` /2330 | W2250..2320 followed by ten settling batches moves the viewpoint into the red-floored room: the floor now fills the lower view and the far wall and door are much nearer. |

Together the target, stationary use consequence and subsequent viewpoint change
support door opening and traversal. The far door visible in the last two views
is not claimed opened. There is no conversation, pickup, combat, Training
completion, browser/WebGL, audio-quality or release-promotion claim.

PNG reduction replaced transient640×480 captures in place. The three retained
images total74937 bytes; source dimensions, source hashes and exact crop/scale
recipes are recorded in `capture-reduction.ndjson`. No frame series or capture
bundle was retained.

## Build, admission and closure

The single admission under `/tmp/wine-build.lock` measured1587277824 free bytes
against1510371216 required: the1500000000-byte floor,10121216 bytes of measured
conservative build/transient-PNG workspace and250000 bytes of retained evidence.
It did not depend on an artificial1.6GB READY threshold. The full
`bash tools/build.sh` passed under that lock; the lock stayed held through the
game and post-run provenance check. One common emulator slot, slot1, was held
and released. The registered app does not request `bigMemory`.

Build preparation HEAD was
`c9419080e07ac7311d982bdf797f03018ecbe692`. The tested2624624-byte module has
SHA-256 `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Maintained provenance verified all152 compiler inputs before and after the
game. The read/compile journal confirms this module was consumed and all134
loaded repository JavaScript source identities match the pre-run inventory.
Git identity, relevant binary diff, owned new-file patches, compiler-input
hashes and task-local controllers provide recovery without source snapshots.
The module and full compiler facts remain at their maintained build paths;
neither was copied into this run.

All28 requests received matching acknowledgments. Gameplay keys and the held
left mouse press are balanced; the maintained right-click action supplies both
edges. Request28 explicitly quit and returned `{"quitting":true}` at the end
of the batch2330 route. Stdin ended, the child closed with code0/no signal,
both stdout and stderr reached EOF, and controller/game/whole native scopes
exited0. All three native receipts report no leaks or forced termination;
every tracked PID is independently absent. The native disk monitor sampled a
minimum1578926080 bytes over4254 samples, with no trigger or failure, and
closed with the worker. This is sampled floor coverage, not an assertion about
unsampled instants. The build lock and game slot released with the scope.

Focused preparation and factual checks pass: the documented route, balanced
edges,600/660 guards, syntax, module/source identities, ACKs, selected image
dimensions, explicit quit/EOF/child close, cleanup and preservation. The first
audit invocation incorrectly expected32 requests from the older controller;
the actual three-capture controller has28. That offline assertion was corrected
after inspecting the complete receipt sequence, without contacting or restarting
the closed guest.

All125 original installed files and14 native DLL pins match before and after.
The allowed DirectX source and canonical perf recipe remain unchanged; the
recipe remains SHA-256
`0d839e519d2d2504102fdbf7ab0da879f56750281fedf197dd3f76e43442e3b3`.
No existing performance qualification is upgraded. Only this owned note is
committed; ignored evidence is checked for schema, containment and artifact
hashes, with `result.json` written last after publication. No Boat box was
created: box ID/state/expiry/create/delete/stop receipt are all null.
