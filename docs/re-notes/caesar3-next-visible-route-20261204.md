# Caesar III: next visible route, 2026-12-04

**Next boundary: cancel construction once, then inspect one occupied house.
The small resumed route is not executable yet: a current-module checkpoint
before cancellation is missing. Do not replace it with a long fresh boot.**

This is original Windows demo input/rendering compatibility inside the
WebAssembly emulator, not capture of real user input. This preparation used
file reads and finite Node parsing only; no guest, browser, engine, build,
download, disassembly, worker or remote box ran. Evidence and the runnable
prerequisite assignment are in
`scratch/runs/20261204-caesar3-next-visible-route-preparation/`.

## Why this boundary

The canonical game note is [caesar3-demo.md](caesar3-demo.md), not
`caesar3.md`. Its Tier A introduction's missing-snapshot-tooling statement is
historical and stale: current `test/run.js`, `lib/snapshot/session.js` and
[snapshot.md](../snapshot.md) implement it. The canonical note has foreign WIP
and was preserved. The [current gameplay note](caesar3-current-gameplay-20261202.md)
also documents the subsequent historical snapshot capture.

The [ordinary observation](caesar3-ordinary-cancel-consumer-observation-20261202.md)
has one down-body and one up-body entry, no reset entry, and eight action-block
samples showing no held/release edge. These are not ordered store/sampler
evidence. The [pump map](caesar3-message-pump-sampler-order-static-20261203.md)
permits consecutive message processing without an intervening frame and also
identifies earlier consumer guards. Neither alternative is established live.
The prior step-720 failed scope stays closed; no old endpoint was contacted.

The [service/occupancy map](caesar3-service-scheduling-occupancy-static-20261202.md)
requires signed-positive residents in an active housing record. The
[water predicate map](caesar3-water-service-predicate-static-20261202.md)
separates Well access W from fountain access F. State 3→1 at phase 40 followed
by phase 28 is not a host-batch wait guarantee. Those facts make an occupied
house's readable panel the useful next witness; no Well construction, water
receipt, service comparison, evolution or Assignment 2 objective belongs here.

## Actual prerequisites and recovery

`availability.json` inventories all **114/114** registered files, with no
missing paths. `c3.exe` is 1,343,488 bytes, SHA-256
`d7c73f21d3837b1fc465a6035f4fea6ab5a7eddf62907c72c4dd076a5193d236`;
`c3.eng` and `Wavs/rome1.wav` also match their cited note/source pins.
Other media hashes are measured inventory, not independent historical proof.
The original wrapper `test/binaries/candidates/caesar-3-demo/caesar3.exe`
is present. [sources.md](../../sources.md) records its size 25,035,493 and
SHA-1 `0f342a7722a0819bcfb225d51148ceb3c8f309d5`, source
`https://archive.org/download/CaesarIiiDemo/caesar3.exe`, and the ordinary
wrapper→setup→InstallShield→installed-tree recovery chain. Existing installed
files need no recovery now. This task neither downloaded nor reran installation.
Do not silently substitute cabinet payloads or modify media.

The observed `build/wine-assembly.wasm` was 2,629,417 bytes, SHA-256
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`.
This is an inventory observation, not a current-source build attestation.
At preparation time the five discoverable retained Caesar snapshots were:

| Under `scratch/perf-suite/caesar3_demo/` | Batch | META moduleSha prefix |
|---|---:|---|
| `S.wasnap` | 7400 | c343bec435d2 |
| `verify/S.wasnap` | 7400 | c343bec435d2 |
| `verify/S2.wasnap` | 7400 | c343bec435d2 |
| `clean-record-20261202/S.wasnap` | 7400 | cc0f27bdfabb |
| `clean-record-20261202-final/S.wasnap` | 7400 | 9ff1e81a2f7c |

Only raw META framing/size/hash was inspected with the existing
`tools/perf-gate-job.cjs` reader function; nothing was restored or compiled.
Full metadata is retained. All five differ from the observed module. The
earlier note's 12 candidates are not 12 available candidates today. Snapshot
META names the **base** module: `prepareBytes` hashes the input before creating
the snapshot twin. Compare that hash with the base module, not a gexport twin.
The historical recipe's `snapshot.wasm` is not a current-main substitute.
Snapshot module equality is necessary, not sufficient: run fingerprint, host
schema, fixture identity, original/no-patch environment and build provenance
must also agree. Environment is not fully represented by META.

**Smallest prerequisite:** one current-source, normally built, original-demo
city checkpoint immediately before the first cancellation, with construction
preview active and one visible occupied tent, plus its source/module/media,
environment and reviewed frame receipt. Target the documented batch-4550 state;
an eligible supplied checkpoint must fix the same viewport/coordinates and
execution settings below. None is presently available. The retained ordinary
`controller.cjs` and note recover the old fresh route but that route needs
roughly 4550 boot/navigation/construction batches and formerly a 360-second
CLI allowance. It is not a small checkpoint continuation and is not authorized
here. The demo's native Save is unavailable; a WASNAP must be supplied by a
separately authorized checkpoint-producing run, not fabricated from a PNG.

## Exact conditional continuation (not launched)

Keep the documented ordinary settings explicitly: `--app=caesar3_demo
--screen=800x600 --batch-size=50000 --clock=batch --tick-ms-per-batch=200
--repaint-every=1000000`, cooperative threads, and
`WA_SKIP_EXE_COMPAT_PATCHES=1`. Do not change speed, pause, viewport, thread
mode or clock to admit a checkpoint. Current CLI defaults to service time;
explicit batch clock here preserves the prior ordinary route. The historical
snapshots' fingerprints match these six flags, but do not prove their original
environment or current compatibility. No `--no-threads` is added because it
would change this fingerprint despite selecting the same default mode.

Once the prerequisite is actually met and runtime is separately authorized,
use frozen stdio control, `--no-build --wasm=BASE --snapshot-load=CHECKPOINT
--control-stdin --frozen --max-seconds=60 --max-batches=4950 --quiet-api
--quiet-blocks --no-close`, with BASE and CHECKPOINT supplied by that receipt.
No command here pins an old module. Bound native custody to 80 seconds and
an independent outer watchdog to 90; use one weighted emulator slot and
`tools/native-supervise.cjs`. Reserve the final 15 seconds for quit/closure,
at most 30 control commands, 5-second ACK limit, 8 MB output/evidence cap,
and free disk ≥6 GB. These are future assignment bounds, not a launched scope.

The **single finite route window is 4550..4930**, maximum 380 batches, with
no extension beyond 4950. Every step is ≤100 batches. `route.json` contains
the exact control packets and review gates:

1. At restored 4550 capture `before-cancel.png`. Require the documented 800×600
   city, two tents, construction preview and no modal panel. The historical
   frame was personally viewed in this preparation: Dn1980/Pop10/Feb500BC,
   near-road tent at (385,472), and empty fluted sidebar at (780,550).
   This is a target-selection reference, not a fresh checkpoint witness.
   If the current frame does not support these targets, stop; do not hunt.
2. Queue `mousemove:780:550`; step40 to4590; queue **one** `rclick:780:550`;
   step100 to4690. Queue `mousemove:500:510`; step100 to4790; capture
   `after-cancel.png`. Compare full frames: the placement preview must be
   absent at the clear-terrain cursor. A red marker or ambiguous cursor means
   stop, with cancellation UNKNOWN and no house input.
3. Only on that positive review, queue `mousemove:385:472`; step40 to4830;
   queue **one** `rclick:385:472`; step100 to4930; capture `house-panel.png`.
   Stop and retain the actual readable dwelling title, **positive occupants**,
   and complete current needs/status text. No second right-click or waiting
   for service follows, even if the panel is vacant/unreadable/wrong.
4. Quit explicitly, end stdin and await actual child exit and both output EOFs.
   Any timeout, missing ACK, runtime failure, closure, resource limit or unknown
   lifecycle ends the scope; do not contact it again or retry an input.

`rclick` is intrinsically balanced: current `test/run.js` calls renderer
`handleMouseDown(x,y,2)` then `handleMouseUp(x,y,2)` consecutively. There is
no held interval between them. The generic `mousedown`/`mouseup` actions use
button1 and are not separated right-button substitutes; `di-mousedown` is
also not the ordinary renderer path. No Escape, bare-terrain cancel or new
hold variant is proposed. ACK proves command handling, not guest consumption.

Copy only each frame's batch, target coordinates, title/HUD date/population,
preview/panel state, and final dwelling name, signed-positive displayed
occupants and exact needs text into the review receipt. Bind the house to the
same near-road visible tent and panel-opening target, without viewport changes.
Numeric building ID/map coordinates remain UNKNOWN unless already identified
in the supplied checkpoint receipt; do not invent them from city population.
For any later record-bound service comparison the minimum is identified
ID 1..1999 and copied `B(i)=0x7daae0+0x80*i` fields: state+0, housing+5,
x/y+6/+7, type+0xa, model+0xc, signed residents+0x16, F+0x2d, W+0x37,
reason+0x73. State1/housing≠0/residents>0 are the selection guards. These are
original-PE record addresses, not fixed WASM region bases. No unknown record
dump, guest write or service probe is needed for this immediate visible test.

## Ordered observation capability checked, not requested

Current `--value-probe-records=N` (1..256) now retains bounded ordered tuples,
unlike the predecessor's histograms. Source inspected: `lib/value-probe.js`,
`test/run.js` main `log_eip` forwarding closure and `src/13-exports.wat`
count-slot callback. WAT increments the count and calls the host synchronously
at **block entry before executing that block**, tagged `-256-slot`. The main
observer copies registers/expressions and appends sequence/generation/site/EIP/
scalar status/value records. Cap is process-wide across reset/rearm; suppressed
count and unreadable values must be retained. No cooperative/Worker/child
coverage, invocation pairing, interior-store completion or absence proof is
provided; disarm retires callbacks, reused tags have no old-generation token.

Thus `--count` or plain value-probe histograms cannot order the prior right
gesture. Even the new bounded main-only tuples cannot by themselves prove its
cooperative message→sampler ordering or that an interior store executed.
The pump note's buffered cooperative EIP-range log is a different, broad,
block-entry observer without a per-hit cap. Neither observer is added to this
small visible route; no trace infrastructure or diagnostic branch is assigned.

The pertinent Tier A TODOS item is
`T-c2cdfca7-6fdf-4927-aa08-823742849143`. Its generic fetch/wait next line is
stale for Caesar's available media. `TODOS.md` is foreign dirty and owned;
the precise Caesar-only replacement is retained as `todos-proposed.txt`.
No other game's task or historical Assignment 2 result was rewritten.

Validation: `inspect.cjs` checks availability/META only; `validate.cjs` parses
the route with the production input parser and checks flags/fingerprint and
balanced right-click source. No runtime result or build is claimed. Only this
new note is committed. Result metadata is written last, resources/box ID/state/
expiry/create/delete/stop receipt are all null; ownership is released and this
single preparation task stops after strict main pull/push.
