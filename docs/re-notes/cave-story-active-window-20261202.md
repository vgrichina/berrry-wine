# Cave Story sustained gameplay window, 2026-12-02

Evidence: `scratch/runs/20261202-cavestory-active-window/`. Original registered
Japanese `Doukutsu.exe`, SHA-256
`e02cc98f5914ec80abe2b6190cf158b889db08ae3fa3eb8074283495e8ad770b`.
This is emulated Windows input and game compatibility engineering. No guest
patch, host input collection, public deployment or benchmark box.

## Why the previous recording is unsuitable

Before any replacement, every file of `scratch/perf-suite/cave_story/` was
copied byte-for-byte into `historical-capsule/`. `historical-manifest.json`
records sizes and SHA-256 values and the preservation script checks the
original against every retained copy. Previous failures and recordings remain
in their original run directories. All **18** original capsule files remain
byte-exact in that retained history.

The original 842–895 WARP's boundary clocks advance 32,390,734 to
32,402,106 ms. Actual presentations, summed over both instances' `frameEnds`,
advance **one**. Its 54 WARP marks are batches, not frames.

`old-warp-audit.json` independently decodes the complete WARP, including
signatures and nested export/import returns. `old-window-cause.json` compares
the original snapshot's service ledger with its recorded `svc_flush` returns:

| Instance | Initial blocks | Final blocks | Delta | Recorded run budget |
| --- | ---: | ---: | ---: | ---: |
| main | 161,623,093 | 161,644,293 | 21,200 | 212 calls × 100 blocks |
| T1 | 328,615 | 364,274 | 35,659 | 123 calls, 1,000-block slices |

At the default service rate of 5,000 blocks/s, these 56,859 blocks explain
the **entire 11,372 ms** boundary delta (integer ledger rounding included).
The residual idle-time charge is zero. This is aggregate abstract CPU service
time, not ten seconds of sustained game simulation. The service clock charges
work on both instances; the cooperative scheduler's 1,000-block minimum slice
also leaves the sibling with a larger quantum than the main's 100 blocks.
The main budget was reduced at batch 841 from 100,000 to 100. One presentation
over the resulting small amount of main-thread work is not evidence of a
presentation API defect or representative FPS.

## Fresh route investigation

The first locked build stopped at callback-census before compilation because
the concurrently owned `uop_fast` producer changed. `build.log` retains the
failure; its owner was informed without changing their files.

The finite `explore` attempt uses a retained module/mirror, a normal
100,000-block budget, explicit `--clock=batch --tick-ms-per-batch=20`, seed 42,
and balanced ordinary keys. It saved at 1100 and 1300, exited 0 and leaked no
processes. Personal review of the named start/jump/return/end images shows
the **opening dialogue**, not playable First Cave. Therefore this attempt is
not a candidate performance capsule. The old service-clock startup batches
cannot simply be reused under the explicit clock: ordinary dialogue inputs
need a newly observed route.

The separately supervised `explore2` continuation resumes 1300, sends another
32 balanced Z pulses, and reaches First Cave. Personal review of
`active2-start.png`, `active2-jump.png`, `active2-return.png` and
`active2-end.png` shows the character at the central platform, airborne to
its right, returning left through the lower cave, and moving right again.
Health stays at 3. Both exploration scopes exited 0 with no leaked processes.

## Fresh snapshot verification

The uop owner repaired their census contract and completed the full locked
build. `shared-build-after-repair.log` preserves that result. The subsequent
fresh boot uses its retained `qualified-base.wasm`, corresponding snapshot
twin and generated region mirror; `qualified-identities.json` pins all three.
Execution settings are 100,000 blocks, explicit batch clock at 20 ms, seed 42,
800×600 viewport and cooperative threads. There is no 100-block budget change.

`verify/verdict.json` passes A/C from actual save batch 2700 through 3200:
memory `3d0b84f7:c85db354`, 374,313 crossings with identical digest, all
19 host-part digests and identical end PNG. R compares every non-META chunk
exactly. All three children exited 0. The personally reviewed fresh
`qualified-start.png` and `qualified-jump.png` repeat the observed platform
and airborne movement. The exact compare-point `verify/A.png` shows the
character alive in the lower cave, health 3 and remaining air 97.

The full input is `qualified-input.txt`; `verify.spec.json` and
`qualified-base-args.json` retain the exact finite route and flags.
`record-source-comparison.json` records that only the later source WAT owned
by the uop worker changed after the module was pinned; it is not recompiled
into this run. Runtime host sources remain unchanged. The retained module
and its qualification source patch, rather than a later build on disk, define
the tested code.

## Qualified sustained window

The completed WARP starts at 2700 and ends at 3200. These are original
loop-top observations, not the requested duration substituted for evidence:

| Observation | Start | End | Actual delta |
| --- | ---: | ---: | ---: |
| Guest clock, ms | 54,060 | 64,060 | **10,000** |
| Main `frameEnds` | 2,099 | 2,599 | **500** |
| T1 `frameEnds` | 0 | 0 | 0 |

There are 624 `run` exports, two instances and 501 WARP batch marks. The
500 presentation events are not inferred from marks, calls, service-block
charging or host elapsed time. The ordinary input holds Right/Left and sends
balanced Z jumps repeatedly through the active window. The named gameplay
images were personally reviewed before and after the movement and jumps.

`replay-result.json` proves strict **full-memory** equality at
`1024165111:3361583956`, with no loose mismatches, settings overrides or
flush/cross-build mode. This also equals A/C's compare-point memory hash.
An independent WARP decoder agrees exactly on 39,282 export calls, 374,097
import calls, 500 MEM events / 3,000 bytes and two instances. The complete
32,108,488-byte recording has one file and no extra segments. The recorder
uses supported heavy export / explicit writer import synchronization,
including `voice_play_ring` and `voice_open`; replay equality verifies the
resulting original workload. The correctness replayer's clock is constant
zero; its output supplies no performance measurement.

All recording and verification scopes exited 0 without leaks. The canonical
end image is `verify/A.png` at the exact 3200 compare point. The separate
reviewed `record-end.png` includes one ordinary post-END batch and does not
define either denominator.

After qualification, `assemble.cjs` validated the staged recipe, checked every
old canonical hash again, replaced only `scratch/perf-suite/cave_story/`,
and validated the installed recipe with `loadRecipe`. Historical bytes remain
in `historical-capsule/`; `canonical-replacement.json` records the switch.
The new canonical recipe SHA-256 is
`e7b20708d696fb02597cf56cd8a030c844168f4919cfd1c432ea877ce5fbc61e`.

| Retained input | SHA-256 |
| --- | --- |
| Base module | `bd5fdae30574bf25601511ca416b7a7eb5970973a664521be460ed3bd5e1795e` |
| Snapshot twin | `ed3b7e4becb32a34bdded45679c4dd3d5fac59c982268208fd671920bbe125ea` |
| Region mirror | `3cb9fd246210376740060356236c14bdbf86de232061d7418222ad3278ac171e` |
| Snapshot | `352fe08826de82c28da63e97b4e28871f2ccf32e41b5996ab947ff14f882078d` |
| WARP | `99001a2473ec404e5b432a3efcc960f7026d32e70c5639e4aa396710c7737c66` |
| Input | `4dba564c26fa0941cff94b7f5dc055b3e47d7795019eb53ca9e9dc293cafba8f` |

## Recovery and quiet-batch handoff

The code basis is `cf43f0a89fa3f6a5b83baa74d9db3c5ca287ed10` plus
`qualified-source.patch` and the untracked-runtime `new-runtime.patch`.
Git plus those diffs supplies source recovery; the unique base/twin, generated
mirror, snapshot and WARP remain retained directly. No source tree or game
media archive was copied. `qualified-runtime-start.json` pins runtime sources;
`registered-media.json` proves all 435 local registered entries unchanged.

From the repository root, these finite recovery commands preserve the original
evidence and create a fresh `recovery-<timestamp>-<mode>/` under this run:

```sh
node scratch/runs/20261202-cavestory-active-window/recover.cjs plan
node scratch/runs/20261202-cavestory-active-window/recover.cjs replay
node scratch/runs/20261202-cavestory-active-window/recover.cjs snapshot
node scratch/runs/20261202-cavestory-active-window/recover.cjs capture
```

`replay` was executed successfully as a recovery check with its clock disabled.
`snapshot` and `capture` construct the exact retained commands, relocate PNG
and output paths, and require matching runtime host/media hashes before use;
they do not rebuild or substitute a current module. They use the common
one-slot helper with 1,800,000 ms admission bound and independent finite native
supervision. Restore matching host source first if their integrity gate fails;
do not apply patches over another worker's WIP. Plan generation and syntax
checks passed. The original captured verification/record commands are also
retained independently of this recovery helper.

`quiet-batch-queue.json` contains exact capsule hashes, all segment hashes,
counts, full-memory hash and actual denominators for the next quiet batch;
the coordinator/benchmark owner was notified on the board. No benchmark was
run here. CPU-per-guest-second, CPU-per-presentation and achieved FPS remain
unmeasured. Own box ID/state/expiry/create/delete/stop receipt are all null.

No emulator source or guest bytes were changed by this task. Japanese dialogue
glyph correctness, original-package integrity and distribution clearance
remain unresolved release gates. No promotion or public deployment occurred.
