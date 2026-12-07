# Warcraft III corrected getters and visible startup, 7 December 2026

Evidence: `scratch/runs/warcraft3-correct-getters-and-visible-startup-20261207T0236/`.
The original Warcraft III Demo **main menu is personally verified** at batch
580. First mission remains unmet. At the hard 600-advance bound the same menu
remains after one ordinary balanced Single Player click. No emulator defect,
crash, hang, input-consumption failure or native fault is proved. The first
unsupported emulator contract remains unidentified.

Original-game inspection and ordinary guest input here are Windows 98 emulator
compatibility/performance engineering only. No Wine reference behavior, guest
patch, forced call, controller/source repair or browser timing was used.

The 0200 historical run and its `get_reg` caller failure remain unchanged.
This fresh task reuses its corrected isolated driver, replacing every sampled
register with real exports `get_eax()` and `get_esp()`. The required export set
also includes `get_eip`, `get_yield_reason`, `get_quit_flag` and `gl_gps_stat`.
`get_reg` is absent. Presents use index 4; draws use index 0. No optional getter
fallback hides a missing export. Export inspection precedes any guest launch.

One generated synthetic fixture validates the exact serialized getter expression
against the actual retained module, all sample fields, six steps, mouse/key
down and up, physical-up state, the actual PNG command and its reply/path/size/
dimensions, ordinary quit, exit 0, both pipe EOFs, and completed/fsynced gzip.
Its PNG was personally viewed before a file gate permitted the original:
640x480 uniform teal canvas, not an asserted GL-rendering demonstration. The
visible host window is titled W3 harness. Every fixture reply shape was read.
There were no fixture failures or corrections in this task. Later original-free
mock controls additionally refuse each absent getter and distinguish the two
counter indices; these later controls are not claimed as prelaunch checks.

The sole original uses registered `warcraft3_demo`, `-opengl -window`,
cooperative threads, software GL/GPS, service-clock defaults, seed 12189,
1,000,000-block batches, frozen stdin and snapshot control. Its exact command
is `original/command.json`. The retained module is
`ae53031bfa42c3c98c7ad392ad1204c80c9a5ca4054dbe08586816f90fcc6f0c`;
prelaunch and postflight compiler provenance accept 153 inputs. It matches
both the current build artifact and the 0200 retained module. No new build was
needed or claimed: no maintained source changed.

All twelve registered media files were pinned before launch and unchanged
at closure; `war3.mpq` matches authenticated SHA-256
`9e19d7ffb65054e4bdd3add7e26d70e16f063cdc20fa5b57639f3b9b7a196f9c`.
Additional dynamic Miles plugins, fonts, TLB and installed package reads have
observed hashes in `observed-non-source-inputs.json`. The source read audit
finds zero prepin/actual-read drift and zero read/postflight drift. Some test
helpers and non-source dependencies were observed at read time rather than
prepinned; the explicit list is in `postflight.json`. The synchronous audit
does not cover every asynchronous/native read.

## Personally reviewed route and remaining boundary

- Batch 100: black 640x480 startup surface, two GL presents.
- Batch 580: readable original 1.01 Demo main menu, five presents.
- One grounded choice: pointer to (548,113), left down, eight advances,
  left up, two advances; another ten advances finish at batch 600.
- Batch 600: the same main menu; the PNG is byte-identical to batch 580.
  No profile controls, mission world, HUD or unit response are visible.

Input ACKs establish queueing and subsequent step ACKs establish completed
advances. They do not prove guest callback consumption or activation. The
sampled final PC `16101334`, yield 5 and physical-up state do not diagnose a
hang. Terminal counters report five presents, zero GPS draws, three software
frames and two GPU frames; visible menu pixels are stronger scene evidence
than inferring absence of rendering from the draw counter. No FPS is inferred.
The current boundary is a finite main-menu activation observation, distinct
from December 4's incomplete Single Player transition and the 0200 harness
failure. No unsupported API/renderer/input contract was isolated to justify a
source repair. No second original or closed-endpoint contact occurred.

## Closure and recovery

One actual weighted slot (slot 1) served fixture then original sequentially;
900-second finite queue, 2700-second native runtime, no preemption. Both guests
quit normally with exit 0, both pipe EOFs and finished/fsynced valid gzip.
The driver, native supervisor and outer launcher are awaited exit 0. All
tracked process identities are absent; owned slot descriptors are released.
The disk monitor minimum is 4,473,999,360 bytes, above 1.5 GB. All input is up.
No snapshot was earned/requested, and there is no WARP, profile, benchmark,
Boat box, worker or deployment. Box ID/state/expiry/stop receipt are null.
CPU and FPS remain null; the per-app perf entry is preparation only.

`identity.json`, source pins, binary source patch, loaded tracked/new-file
patches, actual-read journal, media hashes, retained module/compiler facts,
commands, selected PNGs and artifact hashes are the recovery inputs. Git is
the source archive; no source tree or media copy was made. Recover the recorded
commit plus the patches in an owner-authorized recovery environment, restore
non-Git input bytes at recorded paths and verify hashes. `postflight.cjs`
checks these receipts offline; `gzip -cd original/output.log.gz` reads the
closed log without contacting a process. PNG review is reproducible with
`image-review.json` hashes. Missing inputs must be restored from their sources,
not replaced with stubs.

A future original run requires fresh authorization and a new unique evidence
directory. Adapt the retained `driver.cjs`, `prepare.cjs` and `read-audit.cjs`
there; do not copy the existing fixture review gate, inbox or runtime outputs.
Repeat export/fixture/PNG review before original. To investigate mission entry,
allocate an explicitly sufficient new advance bound after the visible menu;
this task's 20 remaining advances did not establish callback completion. Do
not reuse closed endpoints, infer a repair from sampled PC stability, or
reinterpret the earlier failed caller as an emulator defect.
