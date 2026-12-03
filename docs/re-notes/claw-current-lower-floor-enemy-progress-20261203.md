# Captain Claw: treasure beyond the earned checkpoint, 2026-12-03

Run `scratch/runs/20261203-claw-current-lower-floor-enemy-progress/`
completed one fresh original La Roca route beyond the known checkpoint toward
the next enemy, with a visible treasure consequence. At batch **2030**, Claw
stands right of the raised skull flag: **score 24,200, HP 65, two lives,
ammunition 10**. Ordinary Right+Space for ten batches, Space release, ten
more batches Right, Right release and five settling batches reach **2055**:
Claw stands on the next rising step, with a blue enemy above/right, and
**score 24,800**, still HP 65, two lives and ammunition 10. Both selected
640×480 captures, `checkpoint.png` and `treasure-approach.png`, were personally
inspected. Camera scrolling, changed position and the 600-point treasure
increase establish movement and pickup beyond the flag. The blue enemy was
not attacked; enemy damage/removal and level completion remain untested.
The run stopped promptly after reviewing that consequence.

This is original guest gameplay compatibility testing inside the Windows 98
WebAssembly emulator, using standard DirectInput movement and jump controls.
There was no real input capture, guest-state write, forced call, patched save,
synthetic progression or speculative emulator patch. No new emulator bug was
demonstrated. The previously earned recovery at 2483 and lower floor at 2493
were not reproved. This fresh route continued right from the earned flag
instead of deliberately consuming another life to reproduce that recovery.

The retained compact checkpoint was **not loaded**. Container, compiler-input,
compiler-identity, module and execution-fingerprint checks passed, but exact
historical host-source comparison found changes in `lib/snapshot/format.js`,
`test/run.js`, `lib/snapshot/session.js` and `lib/guest-rpc.js`. That failed
admission selected fresh original-media boot without relaxing compatibility.
The prior `20261202-claw-post-respawn-route` ended under external SIGTERM,
sender/cause UNKNOWN; it establishes no new progression or emulator failure.
No old endpoint was contacted.

The exact ordinary `flock /tmp/wine-build.lock bash tools/build.sh` passed
and closed before gameplay. Current maintained provenance verified 152 inputs;
the actual CLI read canonical `build/wine-assembly.wasm`, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Qualified Linux Node **24.18.1**, libuv **1.52.1**, passed the maintained
caller-clock-domain check. The registered `captain_claw_demo` boot used
cooperative threads, 10,000-block batches, 100-ms ticks, entropy 42, calendar
946684800000, frozen stdin control and 640×480. Its retained scheduled route
reproduces the original checkpoint approach, including balanced Right
2012–2020. The short continuation is recorded in `intents.jsonl` and all
requests/replies in `commands.jsonl`.

All four original media buffers and all **27 actual CLI-mounted standard
inputs** matched their preflight hashes at observed reads and afterward.
The missing optional localOnly `stdole32.tlb` was unselected; no dependency
closure claim follows. All **138** protected original-media/perf pins remained
unchanged. Current source pins show no preflight/postflight drift; this is a
sampled comparison, not a source lease or proof of complete runtime-read
coverage. Git identity, relevant tracked binary diff and untracked source
patches are retained without copying a source tree or media. The unchanged
module is recoverable from the pinned existing compact-run module; no new
module copy was needed. Maintained control-session lifecycle tests passed.

One free weighted slot, **1**, covered the sole gameplay scope. Bounds were
900 seconds for actions, 60 seconds per ACK, a 60-second quit allowance,
1,000 seconds/20,000 batches in the CLI, 1,040 seconds native execution and
1,060 seconds cleanup. An independently supervised outer scope bounded the
finite slot queue plus route. Actual game-native scope was
**02:34:58.940–02:35:30.834 UTC**. All **11** requests received matching ACKs;
scheduled and live key edges balance. Explicit quit ACK, stdin finish, actual
CLI PID **2963936** close **0**, and both output EOFs are recorded. Both native
supervisors exited 0 with `leaked:false`; all their tracked PIDs are absent,
and the owned slot is released. The native disk guards reported no trigger
or error; sampled free-space minimum was **7,621,902,336 bytes**, above the
6-GB floor. Samples do not establish free space between samples. Forecasted
owned workspace was capped at 15 MB; retained evidence is much smaller.

No browser, snapshot save, WARP recording, performance measurement, download,
Boat box, worker or deployment was used. No automatic-review rejection occurred.
Box ID, state, expiry, creation/deletion and stop receipt are all null.
Performance/release gates and canonical perf remain unchanged. The global
evidence checker has unrelated historical errors; this run records them
without claiming a repository-wide pass. Publication receipts, artifact
hash/readback checks and process cleanup precede `result.json`, written last.
