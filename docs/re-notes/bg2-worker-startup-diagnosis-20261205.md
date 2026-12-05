# BG2 recovered desktop startup

Evidence: `scratch/runs/bg2-worker-startup-diagnosis-20261205T1706/`.
The 1648 predecessor and its helpers were read as data; no historical helper
or endpoint was executed. This is Windows 98 emulator compatibility work.

The recovered preload performs synchronous Git recovery and hashes 886 pins
(2,109,492,109 bytes) before installing its module hooks. Node inherits its
`--require` in each native Worker. Original `ProcessDesktop` synchronously
waits only 3000 ms for its new authority. Its queued Worker errors cannot
reach the blocked main event loop before that timeout.

A fresh inert Worker repeated only the prerequisite Git reads and pin hashes,
excluding patch reconstruction and receipt output. On original Node 24.18.1,
the 3000 ms deadline expired with all 166 Git reads and only 684/886 pin reads
complete. Prerequisites finished at 4069 ms, exit 0. This demonstrates that
the inherited preparation itself can exhaust the desktop deadline; it does
not establish an additional transport or guest failure in the historical run.
An initial Node 20 diagnostic likewise exceeded the deadline (4710 ms).

`tools/bg2-runtime-startup.cjs` now accepts caller-authenticated source records.
`install(records)` replaces the old extension-hook phase after preparation:
parent imports compile the exact mapped bytes, while native Workers receive
those records and original workerData directly. Workers start without inherited
execArgv or NODE_OPTIONS and validate the transferred hashes. Their private
CommonJS loader refuses missing sources and packages. SharedArrayBuffer backing
is retained. No original emulator source, module, snapshot or save is patched.
Callers must still recover/check inputs, enforce admission and supervision,
authenticate parent package imports, and retain their runtime read census.
This helper is a startup component, not a standalone game controller.

All 166 historical source rows were freshly reconstructed in memory from
`8aff1f1989565463523338519e5c84c39e7676e8` plus the original 0427 patches,
and checked against their recorded SHA-256 values. Duplicate historical rows
were deduplicated only after verification. Using the maintained install API,
the original desktop authority/client pair completed hello and snapshot in
173 ms on Node 24.18.1, then both Workers closed and the socket directory was
absent. No guest VM or game was started. Four focused tests cover pin and
fallback refusal, shared backing, preload inheritance, and parent installation
over conflicting live fixture bytes. The locked project build is required
before publishing this change; its actual status belongs in the run result.

The actual compiled BG2 module and complete game runtime census remain
unestablished. Dungeon scene, ordinary party input and visible consequence
remain unverified; transport replies alone are not gameplay. The original
module remains `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`,
0416 S75301 snapshot remains
`9fea6df80ae52cf263abdc60ad56194482542301b7fd88d3a9013d75b9aedb9f`,
and original 0858 eight-file quicksave remains in place. Historical1322 exit
and EOF stay UNKNOWN. Every part of rejected BG0416 cleanup, including
`/tmp/bg2-0416-reading.txt`, is untouched. Qualified/OPEN/UNKNOWN/rejected
scopes and peer WIP keep their prior status.

Perf-suite T-797f7d86 remains linked to the four original recovery recipes:
top-level `recipe.json`, `clean-current-20261202/immutable-recipe.json`,
`party-progress-20261204/baldurs_gate2_demo/recipe.json`, and
`quiet-batch-queue.json`, all under `scratch/perf-suite/baldurs_gate2_demo/`.
Their retained identities are checked in this run's `perf-linkage.json`.
No CPU measurement, WARP, new snapshot/save/media, game slot or box is claimed.
Box ID/state/expiry/stop receipt are null.
