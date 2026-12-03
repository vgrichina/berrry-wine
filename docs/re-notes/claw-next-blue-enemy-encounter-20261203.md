# Captain Claw: next blue enemy sword reaction, 2026-12-03

Run `scratch/runs/20261203-claw-next-blue-enemy-encounter/` personally
observes the next blue-clad enemy thrown backward after ordinary sword
input. This is original guest gameplay compatibility testing inside the
Windows 98 WebAssembly emulator, using its emulated DirectInput controls.
No emulator change, guest-state write, forced call, patched save or synthetic
progress was used.

## Observed encounter

The single fresh original-media boot follows the prior recorded route through
the earned flag to batch **2055**. `approach2055.png` shows Claw on the lower
step, facing right, with the blue enemy above/right: score **24,800**, HP
**65**, lives **2**, ammunition **10**. The first Officer and respawn were
not investigated again; the earlier route is only the approach to this target.

From 2055, hold Right+Space ten batches, release Space, hold Right eight
more, release Right, then settle two. At **2075**, `upper-approach2075.png`
shows Claw beside the enemy on the upper platform. Claw faces right; the
enemy faces left. Claw's feet are slightly higher as he finishes the jump.
The score is now **24,900**; that pickup is not used as enemy-damage proof.

Press Ctrl for two batches and release at **2077**. `sword2077.png` still
shows the enemy upright beside Claw; no clear enemy reaction is credited to
that press. Settle three batches, press Ctrl for two more, then release at
**2082**. In `sword2082.png`, Claw stands facing right while the same enemy
is airborne to his right, rotated backward with raised limbs and a bright
white/yellow impact burst between them. This is the personally visible
enemy reaction following the sword encounter. HP remains **65**, lives **2**,
ammunition **10**, score **24,900**. All four selected captures were inspected.

The run quit immediately after this consequence. Persistent removal, numerical
enemy health, attribution of damage to an individual press, and level
completion remain **UNKNOWN**. No new emulator defect was established.

## Build, route and closure

The current ordinary `flock /tmp/wine-build.lock bash tools/build.sh` and
maintained `test/test-control-session.js` passed. The build lock was released
before gameplay. Qualified Linux Node **24.18.1**, libuv **1.52.1**, passed
the maintained caller-clock-domain check. Current build provenance verifies
**152** compiler inputs. The actual CLI read canonical
`build/wine-assembly.wasm`, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Recovery can use the identical retained module at
`scratch/runs/20261202-claw-compact-checkpoint-snapshot/current.wasm`;
no new module or media copy was made.

The registered `captain_claw_demo` uses cooperative threads, 10,000-block
batches, 100-ms ticks, entropy 42, calendar 946684800000, frozen stdin control,
640×480 and repaint interval 1000000. `game-command.json` retains the exact
launch and inherited scheduled approach. `intents.jsonl` and `commands.jsonl`
retain every live input and ACK. The initial advance is split into **2000**
and **30** batches; no step exceeds 2000. All **28** requests received matching
ACKs; scheduled and live arrows, Space and Ctrl balance.

The historical compact snapshot was not loaded or newly qualified: its prior
host-source drift remains a reason to prefer this fresh route. No compatibility
gate was relaxed. Four actual original-media reads and **27 actual CLI-mounted
standard inputs** match preflight and postflight hashes. The missing optional
localOnly `stdole32.tlb` is unselected; no dependency-closure claim follows.
All 134 protected media/perf pins remain unchanged. Source pins show no
preflight/postflight drift; sampled hashes are not a source lease or proof of
complete runtime-read coverage. Git identity, relevant tracked binary diff
and untracked source patches are retained without copying source trees.

One weighted slot, **1**, covers the sole finite gameplay scope. Bounds were
1800 seconds for actions, 180 seconds per ACK, 90 seconds for quit, CLI
1900 seconds/20,000 batches, native 2000 seconds plus 30 seconds cleanup,
500 requests maximum, and a finite 1800-second slot queue. An independent
outer native supervisor bounds queue and execution. Game-native scope ran
**03:22:07.309–03:22:53.298 UTC**. Explicit quit ACK, stdin finish, actual
CLI PID **3032286** close **0**, and both output EOFs are recorded. Both
native supervisors exit 0 with `leaked:false`; all tracked PIDs are absent,
and the owned slot is released. The native disk guards report no trigger or
error; minimum sampled free space is **7,212,175,360 bytes**, above 6 GB.
Space between samples is not proved. Retained evidence stays below 15 MB.

No browser, WARP, new snapshot, performance timing, download, Boat box,
worker, deployment or automatic-review rejection occurred. Box ID, state,
expiry, creation/deletion and stop receipt are all null. Performance and
release qualification remain unchanged. Artifact checks, publication and
cleanup receipts precede `result.json`, written last. Unrelated historical
global evidence-check errors do not establish a repository-wide pass.
