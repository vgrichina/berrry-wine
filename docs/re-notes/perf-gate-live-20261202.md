# Maintained quiet regression job — T-114261b2

Implemented a real durable queue and consumer around the existing proposal
projection/comparator and native bench tooling. The watchdog now services the
queue on main/source/module/recipe changes and each UTC day. The server applies
an independent performance readiness overlay without changing the existing
gameplay/fixture review files. Operator commands and exact evidence rules are
in `ops/README.md`, “Maintained quiet performance job”.

Evidence: `scratch/runs/20261202-perf-gate-live/`. No emulator, game, native
timing run, worker or box was started by this task. Real retained quiet batch 3
was read independently: 50 native samples, five repetitions across five games
under V8 and SpiderMonkey, reconstructed into ten median CPU/frame rows.
Those observations retain their historical commit/source patch/recipe/module
identities and archived box receipt. They are not a current regression verdict.

The live inventory contains 30 app directories, including preparations.
Current dirty sources and historical captures cannot satisfy exact current
source/module identities. There is also no supported cross-build semantic
snapshot/WARP transformation in the strict comparator. The maintained job
therefore leaves current performance gates unknown/pending qualification and
posts no regression alert. It records that gap explicitly instead of swapping
arbitrary wasm into old state, weakening full hashes or comparing windows.

Focused process tests exercise real concurrent CLI producers, kernel queue
locks, the actual watchdog once cycle against a local test dashboard, restart
idempotence, daily/main/source/module/recipe changes, rejected retries with
durable partial state, native median reconstruction and tamper/missing-engine
rejection, stale gates, preservation of every other review gate, and board
dedup after a lost checkpoint. All protocol fixtures are TEST ONLY and live in
temporary test directories; none is actual measured evidence. Tracked tests
do not read retained run directories.

The worker's final `result.json` records actual focused/build/publication/live
queue/readiness outcomes and the remaining qualification gap. Own box id,
state, expiry and stop receipt are null; the observed archived batch box is
historical provenance, never an allocation owned or operated by this task.
