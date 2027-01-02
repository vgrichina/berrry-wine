# Cave Story: complete saved-VFS staging and current busy functional replay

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

The fresh four-phase functional replay **passes**. ROOT separately assigned
`bx_8ad2wxwd`, boot `006627d0-07db-4431-bab4-23e0819793a8`, then supplied a
file-only stage grant and a distinct four-phase runtime grant. Its independent
finite watcher was live before allocation. The stage verified every fresh file
remotely; the real parent closed 0/null with both EOFs and fsynced logs.
All four remote commands subsequently closed 0/null, without truncation or OOM:

| Phase | Actual handle | Terminal UTC |
| --- | --- | --- |
| Record | `17744/cmd_j62rfa59f0ij` | 05:00:19.804 |
| Restore | `18619/cmd_oiramd3maspl` | 05:00:41.394 |
| Replay | `19063/cmd_zwxnebxewkc0` | 05:00:52.009 |
| Compare | `19129/cmd_xjwxq4x1u6rf` | 05:00:58.833 |

The complete HEAVY window is exactly `2302:2702`, with the original default
import probes, 64 MiB segment limit, 182 probes, `finished:true`, `finalMark:true`,
no error and no promoted writers. The 30,795,996-byte WARP is SHA-256
`20f82f99aabaa759f74cb3e07abcc84b703ee6195d11d5a5e3d5e0821afb4283`.
It contains 37,046 export crossings, 326,729 import crossings, 401 marks and
500 replay calls. It is an accepted complete recording, distinct from the
failed historical header-only WARP.

Maintained snapshot verification passes exact A/C/R at 2302 plus 400 batches,
with earned seed reuse and gzip reports. FULL replay matches the entire
536,870,912-byte endpoint and all 6,295 mutable globals in each of two instances;
the additional wrapper globals are zero. Endpoint memory SHA-256 is
`3192a247d29d4ba09fbeafc69d71cfe20f5fbee28ccdfb8900129a4fea3c60a3`.
Every one of the original endpoint's 26 chunks, including all 22 HOST parts,
matches A, C and the record endpoint; only META `savedAt` is excluded. R
round-trips the saved checkpoint exactly. No ranges, loose results, reduced
state hashes or synthetic guest state are used.

The author collected all 68 unique runtime files (40,606,754 bytes), preserving
raw API responses before decoding and authenticating every artifact by size,
SHA-256, file fsync/readback and nested-directory fsync. Collection and its
parent closed 0/null with both EOFs. All guest execution and full-memory
materialization occurred remotely. No extra original route ran on either host.
`artifact-authentication.json` and `ROOT-cleanup-request.json` retain custody and
the independent physical-release/archive handoff.

ROOT's final physical proof verifies 885 pins, all 23 recorded runtime PIDs
absent, all seven locks simultaneously free, no namespace processes and all
four task temporary directories removed. ROOT archived the assigned box at
`2027-01-01T05:07:50.486Z`: state `stopped`, completed unforced stop
`stop_3952fba59051986c`, verified snapshot available. Its original expiry was
`2027-01-01T07:45:12.857Z`. Evidence and physical closure preceded the single
stop submission; no closed runtime endpoint was contacted again.

The reproducible maintained recipe is
`scratch/runs/P1-cave-vfs-after-disk-20270101T0450/measurement-suite/cave_story_en/recipe.json`.
`validateRecipe`, `loadRecipe`, `loadSuite`, `projectCapture` and the ordinary
`tools/perf-suite.js validate --suite=.../measurement-suite` all pass. Inputs,
wrapper, WARP and original/functional proof logs are same-device hard links to
their authenticated retained files. Git plus the relevant binary diff and owned
helper patch recover source without a source-tree archive. Work is 500 replay
calls, 400 presentation events and 8,000 guest milliseconds. There are **zero
CPU measurement records**: this functional result establishes no CPU/FPS
performance. Future measurements require separate quiet-host authority.

The [0330 failure](cave-remote-busy-replay-20270101.md) remains preserved:
omitted `stdole2.tlb` caused restore admission failure; the 32-byte WARP header
is failed evidence. Shell32/Shlwapi warnings also occur in the passing 0310
original and establish no new defect. Later disk-author cancellation is separate.
ROOT archived `bx_982pkbxq` after retaining all 16 unique runtime evidence files.
Its old grants, commands and endpoints are never executed by this fresh caller.

This is emulator compatibility engineering. Input represents ordinary guest
Windows input. No extra original route or Ops full-memory materialization is
part of this functional replay.
