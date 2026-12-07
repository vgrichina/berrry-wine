# Diablo II: earned camp and NPC-dialogue snapshots, 2026-12-07 1304

Registry ID **`diablo2_demo`**. One fresh original extends the
[1224 gameplay verdict](diablo2-tier-a-current-main-verdict-20261207T1224.md):
TEST reaches Rogue Encampment, walks on ordinary ground input, approaches a
visibly selected blue-clad NPC, and opens the native conversation about the
Dark Wanderer and the eastern mountain pass. This is Windows 98 emulator
compatibility engineering using ordinary guest input; there was no combat.
No production code changed. Evidence is ignored under
`scratch/runs/diablo2-earned-gameplay-snapshot-and-release-gates-20261207T1304/`.

## Earned saves and exact restore

| Save | Quiet batch | Bytes | SHA-256 |
| --- | ---: | ---: | --- |
| FIRST, requested immediately at earned camp | 3385 | 18,973,509 | `ffa9afb8b9f0e1402443b40b8b3a8116d456c7c36307e3a8a9001335cd563047` |
| BEST, native NPC conversation open | 3680 | 19,013,250 | `442ac8f4549bc1440e3ab31f6a3b01e2b0757a6e537af69debe56e0d94d3241b` |

Both files are under `original/`. The original continued 40 batches after
BEST and acknowledged normal QUIT at batch 3720: native exit 0, 165 advance
commands, 3720 total batches. Six original PNGs were reviewed. Equal 44-batch
idle and movement comparisons changed 6,950 and 250,283 pixels respectively.
The fourth image grounded the single NPC click at (48,201); subsequent
advances let that existing approach complete, without additional blind clicks.

The final `strict/first-beforeStep.json` and `strict/best-beforeStep.json`
prove, **before STEP**, after all host serializers:

- Every byte of 536,870,912-byte memory, including every zero page. FIRST has
  20,508 nonzero / 110,564 zero 4 KiB pages; BEST has 22,388 / 108,684.
- Every one of 4,415 saved globals in each of three instances, with exact
  main/coop identities (tid 0/1/2), and zero run depth.
- Complete canonical JSON and every blob for all 19 saved host parts,
  including `run-loop`, rather than merely their digests.

Each strict restore then continued 40 batches (3425 / 3720) and normally
quit with native exit 0. Two additional reviewed PNGs show the restored
camp and conversation before stepping: eight reviewed PNGs total.

The earlier `first-beforeStep.json` / `best-beforeStep.json` and their
restore scopes remain intact. Those checked memory/globals and 19 digests,
but the production run-loop digest is intentionally empty. They alone did
not prove complete run-loop restoration. The task observer was strengthened
using the existing `onRestored` hook, then both saves were restored again.
`strict/observer-negative.json` proves equal digests cannot hide altered
run-loop JSON. No production snapshot fix is claimed.

## Exact source, module and media

The module was compiled from committed main
`d796d3f55ed92693fa067d32f11d5785cfc0f0ac`, with all 153 WATX input hashes
retained in `compile.json`. Canonical module: 2,645,132 bytes, SHA-256
`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`.
The actual compiled snapshot twin is 2,702,028 bytes, SHA-256
`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`;
actual compile observations are retained for original and strict scopes.

Before any game launch, runtime/helper pins moved to published main
`c0bedd47b47124532680de0fa1498f315e87689b` after strictSSH remote verification.
The runtime/compiler diff from the compilation base is empty. The published
Heroes1300 `tools/h3-scoped-git-source.cjs` hash is
`8452643919bd79dbb0c326af847655764e2f58d02f8a3a063208078f9ac40716`.
Future guest processes used it with hash-checked lazy Git reads. Existing
queue parents retained this task's tested metadata-only lazy adapter; no
keeper, launcher or watchdog retained an eager source archive. Actual Node
24 sync/async reads, Worker overrides and wrong-hash/unpublished-path
refusals passed, including explicit Worker `execArgv:[]` and `env:{}`.

Final audit validates 1,515 observed source reads against retained committed
inventories, including compiler/runtime/Worker coverage. All 25 installed
media files (135,378,002 bytes) match the pinned fixture and registered app
manifest. Foreign WIP was excluded, preserved and recorded separately;
there were no source-tree or media copies. `RECOVERY.md` and the task-input
patch document recovery from Git and retained unique inputs.

## Checks, limits and custody

Maintained name-entry and route-evidence focused checks pass, as do the
snapshot codec checks, including 15 early schema refusals. An authored native
input fixture runs 128 steps and quits normally; real guest MSG tuples
verify movement, button edges, Escape and TEST characters. Original input
audit matches all 33 dispatched tuples in order to 40 dequeues; the seven
remaining dequeues are hit tests. Four key-down/up pairs and seven mouse
down-or-double-click/up pairs balance, and inputs are released at QUIT.

The generic snapshot refusal source census did **not** pass: directory
enumeration exposed foreign unpublished `lib/cli-command-progress.js`, and
the committed reader refused it. Its failed logs remain intact. This is a
source-enumeration harness limitation, not a game regression or full-build
pass. No tracked code was edited or published, and no new locked-build
claim is made.

Detached finite custody had an independently ready watchdog before each
queue. Weight one was admitted in finite 900-second windows under the
global three-slot limit, honoring latest Heroes priority without preemption.
Original admission was 14:50:16Z; strict restores admitted at 14:58:21Z.
Both successful allocations were released. One unused strict queue was
cancelled before any guest existed because its priority interpretation was
too conservative; its SIGTERM/exit-130 evidence is preserved under
`strict/unused-queue-attempt1/`. A corrected negative check preserves
RELEASED-plus-new-queue as PENDING. A separately considered original-queue
cancellation was refused before any signal because the guest was already
live; both records remain intact. There was exactly one fresh original.

The final audit checks all 58 gzip streams through CRC completion and fsync,
both EOFs for owned joined log streams, native receipts with no leaked
children, and 130 recorded PIDs nonrunning. Detached roots joined their
children and streams; this session separately observes root exit, rather
than claiming to have reaped a root adopted by PID 1. Failed preflights and
unused-queue custody remain intact. No historical SIGKILL is attributed to
OOM counters. No automatic-review rejection occurred in this task, and
foreign rejected actions and parts were preserved. No temporary box was
created: box ID/state/expiry/create/delete/stop receipt are all null.

## Release gates still OPEN

`D2-EARNED-SNAPSHOT-AND-RELEASE-GATES-20261207T1304` now has earned
FIRST/BEST and exact restore/40-step continuation PASS. It does not close
current-main A/C/R, input-bearing strict FULL WARP with complete END,
observed guest-time/presentation denominators, quiet repeated V8 and
SpiderMonkey CPU receipts, browser/default Worker input/audio, renderer
parity, broad correctness or packaging/distribution gates. No current WARP
failure is inferred from old failures; this task did not attempt that work.

The unique per-app entry at
`scratch/perf-suite/diablo2_demo/earned-gameplay-snapshot-and-release-gates-20261207T1304/`
remains **preparation only**, accepted with `allowPreparations` and refused
as a measurement. CPU and FPS are null. There was no local heavy capture,
WARP or timed benchmark and no promotion to measured/release-ready status.
