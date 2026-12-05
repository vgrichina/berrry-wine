# TA original reinforcement attempt, December 5

Run `scratch/runs/ta-fixed-original-reinforcement-20261205T180113/` ended
before native or guest startup. The two-slot shell tried the three distinct
slot pairs with nonblocking `flock`, acquired no complete pair, and exited
**75**. This is a slot-admission failure, not a demonstrated emulator defect.
There was one launcher attempt and no retry. No snapshot was restored, no
battlefield was viewed, no game ACK arrived, and no maneuver or consequence
was observed. Gameplay remains OPEN; CPU time is unmeasured.

The preceding harmless transport proof and the actual attempt's preallocation
handshake both passed. A controller owned the writable pipe to its driver;
the driver reported a socket stdin and returned the exact random nonce with
`guestAllocated:false`. The harmless proof closed with exit 0 and both EOFs.
This avoids the earlier Solitaire outer `/dev/null` transport mistake.

The actual shell's exit notification arrived while the driver awaited its
first `ping`. The outer controller incorrectly accepted that untagged closure
notification as completion of its pending request and queued a PNG request on
its own pipe. The driver reported `run.js exited before replying to ctl-1
(exit 75)` and the controller stopped it. Neither request reached a guest;
there was no successful control ACK. This task-local controller must not be
reused unchanged as evidence of sequential command acceptance. No maintained
startup/runtime defect was demonstrated and no maintained code changed.

The published TA argv fix is **d20f77156**. Its predecessor result's `commit`
field names the later remote head aa1e93a5f. The original 115 guest and four
native records (118 unique paths) were recovered and authenticated from the
1542 `RECOVERY.json`, original Git, and retained exact patches. The prepared
run-local entry uses the maintained private source/package/Worker mechanisms;
it was never executed because slot admission failed. Therefore this task does
not qualify that full gameplay entry. The 181-command authored protocol
fixture was not run or replayed.

All four original pins matched before and after the attempt:

| Original | SHA-256 |
| --- | --- |
| `20261204-ta-battlefield/base.wasm` | `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9` |
| `ta-progress-20261205T0338/ordinary2/progress.wasnap` (S25896) | `5d79d42e0212b3df2d9aa6e1da2b422ca61317555dcd6a19f8434364886a98c3` |
| `ta-hammer-support-20261205T1542/ordinary/args.json` | `e5e316f341fdc711c6148debc9b09e2b180cdc1dda87ef6fb5d57e05bde82090` |
| Original perf-suite `total_annihilation_demo/recipe.json` | `5777a10ff6aad5d25193b1c968c1926c615a2a9e3db48ff3c361aca6aeb76723` |

The first three relative paths above are under `scratch/runs/`. The retained
argv remains unchanged, including its 900-second inner guard. The proposed
native supervisor command independently bounded execution to 580 seconds and
cleanup to 595 seconds, with `/home` and a 1560000000-byte free-space floor.
It would require two weighted slots for this bigMemory app. No
`--spawned-child` was added and no snapshot fingerprint was weakened.

Closure checks found the harmless-proof driver, actual driver and slot-launcher
PIDs absent with both kill0 and `/proc` checks. Both output streams closed for
the actual driver and launcher; the controller tool session ended. No native
receipt directory, guest authentication record, desktop directory or screenshot
was created. All task processes are closed and no slot descriptor remains
owned. No box was created (ID, state, expiry and stop receipt are null).

The peer `total-annihilation-demo.md` diff was preserved byte-for-byte. The
original T-797f7d86-2926-4c12-9343-2d1e89762b43 recipe is unchanged; the task
adds a supplemental entry only. Historical1730 EOF UNKNOWN, historical
environment UNKNOWN and transfer UNQUALIFIED remain unchanged, as do earlier
qualified, OPEN and rejected-action scopes. Evidence includes preflight pins,
transport transcripts, launch argv, closure checks and postflight hashes;
`result.json` is written last. No source/media copies, snapshots, WARP exports,
performance measurements or Wine reference runs were made.
