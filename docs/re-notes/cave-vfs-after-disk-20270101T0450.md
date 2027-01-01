# Cave Story: complete saved-VFS staging, fresh preparation

Run: `scratch/runs/P1-cave-vfs-after-disk-20270101T0450/`.

Fresh preparation integrates ROOT's tested offline `complete-stage.cjs` from
`P1-cave-vfs-completion-offline-20270101T0440`. The fresh manifest is rebuilt
from current physical source and new caller paths; it is not the historical
0330 candidate manifest. It includes physically present maintained
`SYSTEM_DATA_FILES`, then checks every saved clean VFS identity against staged
bytes or the maintained system-file generators. The absent `stdole32.tlb`
remains absent. Original game bytes, snapshots, input and save state are unchanged.

The original 802-row baseline gains exactly `stdole2.tlb` (15,088 bytes,
SHA-256 `db456130e4b131aff27a6a3179464a28c9452f06eb6f2081d2aea38128d31895`).
The fresh source/helper closure has 812 files, 38,523,857 bytes. All 488 clean
saved VFS files are covered, including 15 maintained generated files.
Twenty run-dependent dependency controls pass, including actual omission,
missing-file, changed hash/size, undeclared/escaping source, generator omission,
idempotence, unchanged checkpoint/fingerprint, and fresh helper closure checks.
Thirty-nine guard/fingerprint/tiny-child closure controls also pass. These tests
live with their retained inputs in the ignored run, not the tracked test suite.

Physical verification matches the authenticated current P0: 168 compiler inputs,
196 canonical files, 895 extended source files, base and compat modules. The
genuine CURRENT0310 checkpoint/input, original end checkpoint, earned Profile,
wrapper and original execution fingerprint remain the required runtime inputs.

This publication records preparation only. ROOT's initial authority expressly
forbids API, staging and emulator execution until distinct actual host and phase
grants. `ROOT-readiness.json` records concrete invocation vectors, current pins,
resource/clock/guard checks and the required handoff. No box has been assigned
to this worker and no API, guest, native game or browser execution has occurred.
`commands.json` and `recovery-plan.json` retain the reproducible full HEAVY
2302:2702, exact A/C/R, FULL 512 MiB/all mutable globals, and all 26 original
endpoint chunk checks. The perf-suite recipe remains `game-preparation` until
all four remote phases and exact artifact recovery succeed. No functional replay
or CPU/FPS performance claim follows from preparation.

The [0330 failure](cave-remote-busy-replay-20270101.md) remains preserved:
omitted `stdole2.tlb` caused restore admission failure; the 32-byte WARP header
is failed evidence. Shell32/Shlwapi warnings also occur in the passing 0310
original and establish no new defect. Later disk-author cancellation is separate.
ROOT archived `bx_982pkbxq` after retaining all 16 unique runtime evidence files.
Its old grants, commands and endpoints are never executed by this fresh caller.

This is emulator compatibility engineering. Input represents ordinary guest
Windows input. No extra original route or Ops full-memory materialization is
part of this preparation.
