# Captain Claw: fresh committed-main gameplay verdict, 2026-12-07

Run `scratch/runs/captain-claw-tier-a-current-main-verdict-20261207T1236/`
PASSes fresh La Roca movement, jump and an Officer encounter with visible
score, treasure and ammunition consequences. This is ordinary guest input in
the Windows 98 WebAssembly emulator for compatibility engineering. No emulator
repair, game patch, forced call or guest-memory write was needed.

The runtime was compiled freshly from committed main
`857e34223fe056c5c1290b370cb9fdf1a45a45db`, excluding shared foreign WIP.
Module: 2,643,021 bytes, SHA-256
`b25166f527db978d729ca74875a7fdd08af51c24c969f43192d7c48538824038`.
The retained Git loader supplies committed JS/WAT/JSON/fonts in memory to the
compiler, controller, CLI and workers. `compile.json` records all 153 compiler
inputs and 6,151 Git blobs; the offline audit recovers every blob byte exactly
from Git. `excluded-foreign-wip.patch` records the relevant excluded working-tree
diff; it was not applied. The module is retained once. No source-tree copy,
old runtime or historical snapshot supplies this verdict.

`node tools/fetch-fixture.js captain_claw_demo --plan` reported
`local-complete` before and after the run. All three original installer-produced
payloads matched their maintained size/SHA-256 pins:

| Installed path under `test/binaries/candidates/captain-claw-demo/installed/` | Bytes | SHA-256 |
| --- | ---: | --- |
| `clawdemo.exe` | 1227776 | `16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376` |
| `clawdemo.rez` | 16414408 | `7e9da15bfbeca783f638e2162d2f1184046d6ef0d9c2546f811f3c65089af97c` |
| `mss32.dll` | 159232 | `cc7e8d381b21049175ff25f2f628347718df7c8070661dfb31ec4c71fc47ab85` |

The retained outer installer is reported invalid separately; it was neither
executed nor changed. No recovery/download, repack or substitute DLL was used.

## Personally inspected gameplay

One fresh registered `captain_claw_demo` boot used Node v24.22.1, cooperative
threads, software DirectDraw, 640×480, 10,000-block batches and the default
service clock (5,000 retired blocks per guest second). No clock override,
entropy override, snapshot or real-time mode was selected. The CLI's trace
label `clock=batch` describes its deterministic publish path, not a selection
of the legacy batch clock; see `docs/cli-run.md`.

The maintained route advances 500 batches, clicks Single Player at (320,233),
then advances 1,000 batches. All six selected PNGs were personally inspected:

| Capture | Batch | Observation |
| --- | ---: | --- |
| `before.png` | 1500 | Living Claw at the La Roca start; score 0, health 100, ammunition 10. |
| `moved.png` | 1522 | Right held for 20 batches and released, then 2 settling batches. Camera moved to the crate/Officer corridor; purple plumed Officer beside Claw. |
| `jump.png` | 1524 | Space held for 2 batches puts Claw visibly airborne above the Officer. |
| `sword.png` | 1530 | Space released; Ctrl held 4 batches, released, then 2 settling batches. Officer in falling/knockback pose, treasure visible, score 10,000; ammunition still 10. |
| `fire.png` | 1535 | Alt held 3 batches, released, then 2 settling batches. Firing pose, ammunition 09, score 10,100. |
| `settled.png` | 1545 | Ten input-free batches: living Claw, health 100, score 10,100, ammunition 09, dropped treasure and no Officer beside him. |

The score, falling Officer and persistent absence support defeat of this
encounter; no enemy internal health was read. The additional 100 points are
consistent with nearby treasure collection, without identifying the exact
object. The later shot is ammunition-use evidence, not the cause of the earlier
Officer fall. This is meaningful responding gameplay, not level completion.
The offline pixel check also requires >30,000 changed pixels between start and
movement; its exact count is retained in `offline-audit.json`.

Only maintained click and DirectInput families were reused. Right, Space,
Ctrl and Alt have balanced down/up edges; all are released before the final
settling interval. The click supplies its normal button pair. No new input
family or browser/native polling-consumption qualification is claimed.

## Custody and reproduction

The single original scope held global weighted slot 1 (512 MiB / weight one),
with finite 900-second admission and no preemption. The previous Heroes scope
had already released its slots before admission; the next Heroes request
arrived after admission. The CLI had a 300-second bound, controller 320,
native supervisor 360 plus finite cleanup. The scope closed normally at batch
1545: all 26 gameplay requests ACKed, followed by acknowledged QUIT, stdin EOF,
exit 0, both output EOFs, gzip finish/CRC and fsync. Controller and outer logs
are retained. Native supervision reports exit 0, `leaked:false`, no termination
or disk trigger; all observed runtime PIDs are nonrunning. Slot release is
recorded at 13:23:06 UTC. The runtime disk monitor sampled a minimum
5,640,249,344 bytes free, above the 1.5 GB owner floor; intervals are unproved.

Reproduce into a new owned run directory, preserving the original evidence:

```sh
node scratch/runs/captain-claw-tier-a-current-main-verdict-20261207T1236/prepare-reproduction.cjs scratch/runs/UNIQUE-CLAW-REPRO
```

The command prints the exact pinned compile command, loader environment and
finite launcher command. Verify the fixture plan first. The retained adaptive
input files become a fixed route in the new directory; they address no old
endpoint. This helper copies only small owned run inputs, never a repository
or media tree. The fixture, module, Git recovery, pixel and custody audit passed under finite
native supervision (262,754 changed movement pixels). The separate full
`test/test-control-session.js` attempt passed its fake-clock assertions but
failed its ten-second synthetic echo-child deadline under the inherited Git
loader. That native scope exited 1 with no leaks and both EOF/gzip/fsync
receipts; its logs are retained, and no failed endpoint was reused. Loader
startup overhead is the likely cause, not a proven attribution. The existing
`--fake-clock-only` mode was then checked in a separate finite scope; its
receipt records the actual result. This check creates no game runtime.
No maintained source changed, so no full-build/code-publication claim is made.

## Filed release task: CLAW-CURRENT-MAIN-RELEASE-GATES-20261207T1236

Fresh gameplay PASSes; current-main release qualification remains OPEN. The
unique per-app suite entry is
`scratch/perf-suite/captain_claw_demo/tier-a-current-main-verdict-20261207T1236.json`,
with a nested preparation-only recipe. The maintained loader explicitly accepts
it with `allowPreparations:true` and refuses measurement with:

```sh
node -e 'require("./tools/perf-suite.js").loadRecipe("scratch/perf-suite/captain_claw_demo/tier-a-current-main-verdict-20261207T1236/captain_claw_demo")'
```

Observed refusal: `captain_claw_demo: preparation only; authentic snapshot/replay/CPU evidence unavailable`.
This is the expected missing-evidence gate, not a failed current recorder.
`release-blocker.json` retains the exact runtime command/source/module/media
identity and done conditions. Required work is a task-owned temporary capture
box, quiet gameplay save, strict full-memory/all-globals/all-instances/all-19-
host-parts restore and A/C/R equivalence, complete representative strict FULL
WARP with observed guest-ms/presentation denominator, then repeated V8 and
SpiderMonkey CPU receipts on an owned quiet benchmark box. Browser/default
Worker input and audible audio, renderer parity, broad correctness and release
packaging also remain untested. No local oversized WARP/fullhash was attempted.
Historical canonical captures, static loader notes, foreign WIP, and rejected
actions AND parts remain untouched. CPU and FPS are null; no promotion.

No box was created: box ID/state/expiry/create/delete/stop receipt are all null.
This worker stops after this one game verdict.
