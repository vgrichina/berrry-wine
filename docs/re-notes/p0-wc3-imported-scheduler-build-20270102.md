# P0: current imported completion-port scheduler build

Tested source: `ce7fa085af002d504f4579d1a088f3598f313999`, including imported scheduler fix `b36fa8cc3941ab47c9226fe548e38418586e9d7a` through upstream `81a841b16`. No source changes were needed in this task. This checks Win98 emulator compatibility; no game, browser, benchmark or box was run.

Pinned `/home/user/.nvm/versions/node/v24.18.1/bin/node` (`v24.18.1`) was first on PATH for a fresh, normal `flock /tmp/wine-build.lock bash tools/build.sh`: actual exit **0**, 2027-01-02 11:03:06–11:03:37 UTC. All normal gates and the hard budget gate passed. Build wall time 30.7 seconds exceeded its warning threshold; no gate or budget was changed.

All five requested focused tests exited **0**: `test/test-clock-spin-park.js` (68 assertions), `test/test-cooperative-idle-deadline.js`, `test/test-thread-clock-park-sleep.js`, `test/test-wat-iocp-overlapped.js`, and `test/test-gl-gps-frames.js` (including full-window scissored-clear coverage).

Physical canonical artifacts, also retained in the evidence directory:

| Path | SHA-256 |
| --- | --- |
| `build/wine-assembly.wasm` | `472a52633ee24583676bb2dbb5be0b1dbd1d31b48e9f247a12ab31e671a588bf` |
| `build/wine-assembly.compat.wasm` | `aa89f56e497de76d414d939f3f7042b0c067e108124b9f3f6d19f202a155d520` |
| `build/watx-facts.json` | `f24b21b358b0fa1cae8bd7ee24763b0e940e59c925919d18657459cb8817551e` |

Strict compiler-facts verification matches all 168 input hashes, compiler/build fingerprints and the physical tail module. Both physical modules validate under the pinned Node and match their retained copies. Tracked source hashes were compared before/after execution and again for publication. Evidence: `scratch/runs/P0-wc3-imported-scheduler-20270102T1102/`, including `before.json`, `execution.json`, build/test logs and native exit receipts, exact empty source diff, retained modules/facts, closure files, and `result.json` written last. Recovery uses the tested Git commit plus the recorded empty source diff and pinned Node; no source archive is required.

The software mip-chain suite's retained pre-existing failure (per-triangle expectation, seven colours) remains a known failure; it was not rerun or marked passing here. Root's owner1091 null-gameplay measurements qualify only older c1ef/eb13, not this scheduler source or these modules. This task establishes build and focused regression outcomes, with no current gameplay/FPS claim.

The unrelated staged `docs/re-notes/simcity-observer-cutoff-gameplay-20270101.md` blob `dead50edbe654013fccbdecf9627428d34adf390` and its working bytes were preserved. The 6,000,000,000-byte `/home` floor was monitored throughout heavy subprocess execution without violation. Box ID/state/expiry/stop receipt: all null (none created).
