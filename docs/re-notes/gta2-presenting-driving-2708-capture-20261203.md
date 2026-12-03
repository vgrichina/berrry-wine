# GTA2 exact 2708 driving capture — 2026-12-03

**WITHHELD.** The single authorized original S2707 restore reached exactly
2708, saved the bounded S2708 snapshot without advancing, and captured its
exact PNG. The next one-batch recording request, `ctl-10`, exceeded the fixed
180,000 ms total ACK deadline with **completion UNKNOWN**. There is no exact
2709 PNG, original END observation, complete capsule, strict replay proof or
qualified recipe. Nothing was queued. The underlying cause of the slow or
unfinished recording step is UNKNOWN; this task makes no clock-defect claim.

Evidence: `scratch/runs/20261203-gta2-presenting-driving-2708-capture/`.
This is original guest DirectInput/rendering compatibility inside Wine
Assembly's Windows 98 emulator, not real-user input capture. It follows
[the maintained discovery](gta2-presenting-driving-window-discovery-20261203.md)
(`4756c1bae`), [the original capture](gta2-original-driving-perf-capture-20261203.md)
(`793a73c87`) and [the clock diagnosis](gta2-presenting-window-clock-diagnosis-20261203.md).
No discovery, boot-to-gameplay or vehicle route was repeated.

## The one execution

`capture-command.json` records the full absolute Node command. Its base
arguments are exactly discovery's `execution-config.json`: original
`gta2_demo`, batch size 10000, legacy `--branch-clock`, `--dx-slot=7`, frozen
stdin control, `--snapshot-control`, original Enter schedule and the retained
S2707 path. Only these save/record observers were added:

```text
--snapshot-save=2708+0:<this-run>/gta2_demo/gameplay.wasnap
--replay-record=<this-run>/gta2_demo/window.warp
--replay-window=2708:2709 --replay-sync=heavy --replay-page-hashes
```

The maintained service clock remains at 5000 blocks/s. Branch charging is
observed as 1, not treated as a clock selection or frame count. No purity,
export coverage, address range, clock rate, budget, module, config fingerprint
or host-schema override was introduced.

The actual restore reports two instances, 19 host parts and 15,893 sparse
pages. Ordinary Up+Right goes down at 2707. The first step ACK parks at 2708;
the bounded save succeeds there with no slide and no extra batch. The exact
start image is requested while parked. `endpoints.json` records:

| Actual parked batch | Guest ms | Paused ms | Main blocks | Branch | Main frame ends |
|---|---:|---:|---:|---:|---:|
| 2707 | 23,478,933 | 1,016 | 106,095,273 | 1 | 487 |
| 2708 | 23,487,845 | 1,016 | 106,135,273 | 1 | 487 |

These exactly match the maintained discovery prefix. The original recorder's
2708 boundary additionally records T1 frame ends 0. The proposed 2708..2709
step is requested once at `2026-12-03T05:04:02.396Z`; it has no ACK. The
discovery's 8,944 guest ms and positive presentation must not be substituted
for this execution's missing END. MARKs and run calls are not frames.

## Visual and replay limits

I personally inspected `recording-start-b2708.png`: it shows the brown
WELLARD beneath the gantry, $50 and five hearts. This is the exact current
2708 image, not the previous task's PNG. No current 2709 image exists, so
world-relative movement inside precisely [2708,2709), presentation growth,
and heading change are all UNKNOWN. The start image alone cannot qualify
driving work.

The valid new S2708 is retained for recovery, but it was not independently
restored in this assignment. The partial `window.warp` is retained once;
there are no `.final` or `.pages` endpoint artifacts and no duplicate capsule
copies. It is not a replayable or qualified capsule. The prepared `proof.cjs`
and `producer.cjs` were **not executed**. Strict FULL/every-crossing replay,
every mutable global of both instances at both endpoints, start/END FULL
memory checks, genuine `loadRecipe`, strong `projectCapture` and source
admission remain NOT RUN because the original window never completed. No
gate was weakened or bypassed and no candidate recipe was manufactured.

## Identities, checks and closure

The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passes;
its lock is released before game execution. Ten weighted focused checks
pass: control-session, snapshot-control-config, snapshot-control, actual CLI
input source hooks, GTA2 DllMain clock, and recorder export-ranges,
absorb-copy, late-file-writes, retained-input and writers. Both focused tests
and the game use one available slot (1); GTA2 has the default 512 MiB guest
memory and no bigMemory flag. The installed absolute Node is
`/home/user/.nvm/versions/node/v24.18.1/bin/node`, libuv 1.52.1.

Tested source identity is Git `78180669089cf831cfaba9f64a45770db4bee290`
plus `source.diff.gz` and `new-source.patch.gz`. All 394 source observations,
71 original registered media and 27 actual CLI-mounted standard inputs match
postflight. These are before/after pins, not an exclusive source lease or a
complete actual-read journal. Authentic 73-file installer provenance remains
UNKNOWN. Original media/modules/S2707 are referenced in place, never copied.

Canonical module SHA-256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Current derived snapshot twin:
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.
Retained S2707:
`3dc16f1e94fc6668d215e3959e7e16e54566ea65f7737d0aff9f39091b3628a2`.
The original EXE remains
`97ad743b6ec9ea1be95282053c3127084acd764a7f37a3e57e2268af52d02ae3`.
Artifact hashes retain the unique new S2708 and partial WARP identities.

Bounds remain ACK 180 s, action 1500 s, CLI/native 1800 s, quit/close 90 s,
native cleanup allowance 30 s, maxstep 2000. All nine received raw ACKs
match; request ten has completion UNKNOWN. Only two keydown edges execute.
Balanced key releases, cleanup batch, quit ACK, stdin finish, both stream
EOFs and child-close receipt are missing; none is inferred. After timeout
the endpoint is never contacted again. An identity-checked SIGTERM to the
owned native supervisor requests process cleanup; its receipt records TERM
and escalation to SIGKILL after ten seconds, exit signal SIGTERM, and
`leaked:false`. Every recorded runtime PID is absent and slot 1 is released
and successfully probed. This is process cleanup, not a successful game quit.

The full 300,000,000-byte reservation passed before execution: observed free
space 6,352,371,712 bytes, leaving 6,052,371,712 after reservation; forecast
240,685,588 bytes. Native sampled minimum free is 6,063,239,168 bytes, above
the 6 GB floor. Evidence stays below 300 MB. Disk observations are sampled.
The global evidence checker reports pre-existing foreign errors; the owned
run receives separate schema, containment, presence and SHA readback checks.

Only this note is committed and immediately published using strict SSH.
`result.json` is written last after publication and closure checks. No second
gameplay attempt, correctness replay, timing, benchmark box, browser,
download, source fix, guest write, forced call, patch, deployment or worker
was used. The prior GTA2 rejected temporary deletion was never retried,
rephrased or rerouted. No new automatic rejection occurred. External box
ID/state/expiry/create/delete/stop receipt are all null.
