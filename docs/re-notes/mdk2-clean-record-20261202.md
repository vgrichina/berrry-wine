# MDK2 fresh clean gameplay recording, 2026-12-02

Run: `scratch/runs/20261202-mdk2-clean-record/`. Original MDK2 demo New
Game/Medium reached its tutorial through ordinary controls. Personally viewed
forward and backward movement, then Space entering sniper mode at batch 4816
(reticle, x1.0, Sniper Bullet HUD) and a second Space restoring third person
at 4826. Health remained 100. A new gameplay snapshot saved without refusal
at actual batch 4853. Selected named images and observations are retained in
`gameplay-review.json`.

This is Windows 98 emulator compatibility engineering. Guest keyboard and
memory inspection serve the original game inside the emulator. No host input
capture, Wine reference, historical executable capsule, CPU benchmark, remote
box or public deployment was involved. Withheld `c343bec4`/`08c54b76` capsules
and other historical snapshots/modules were never executed; historical route
text was consulted. The retired rejected GetCaps input was never recreated,
built or retried. No emulator or maintained recorder source was changed by
this task.

## Independently compiled and pinned inputs

The compiler read window was requested before building. Compilation began
only after `uop-six-arm-bench` restored and released its baseline sources.
Admission, compiler facts and `compiler-reads.jsonl` establish all 152 matching
before/actual-read/after compiler inputs. The Git anchor is
`7f31abdc394a5d66e20b916fd90c8aae7e4f45cf`; source differences are retained as
patches, with recovery instructions in `RECOVERY.md`. Later foreign changes
are recorded separately and do not relabel this frozen module.

| Input | SHA-256 |
| --- | --- |
| Fresh named base | `9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d` |
| Fresh snapshot twin | `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625` |
| Unchanged DirectX source | `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7` |
| Maintained recorder | `c25d29d8687176949eac2119f1cccc05fb880b8ccb92fdc9b12e563ed9ab8268` |

Complete unique names pass for the base and twin. The independently retained
paired region map matches all 302 non-span compiler regions. The original
local executable and all 27 manifest companions were present: 28 pinned media
entries, with no fetch, copy or overwrite. Runtime/dependency/font/system-data
pins precede consumption; actual file reads, CJS compilation, WebAssembly
compilation and native loads are audited. Node v20.20.2 and its eight actual
mapped native files are pinned. The compiler inputs and runtime inputs have
separate actual-read evidence.

The initial `12b397…` recorder candidate was preparation only and instantiated
no recorder here. Its author withdrew it. After coordination, the published
`0ca142f05` allocator shadow fix, with allocation-aware `ef610f8e` ancestry,
was admitted at the recorder hash above. MDK2 consumed that final version.

## Fresh ordinary route and closed failures

Five finite ordinary scopes are retained. The first reached Interplay and
then hit its absolute controller deadline after acknowledged batch 448;
SIGKILL cleanup and absent tracked PIDs are recorded. The second saved new
startup S385, then refused an unsupported controller command. Both closed
permanently. A third continuation personally reached New Game at 748, but a
foreground observer parent lacked its child-exit/EOF observation. Its inner
guest receipt is missing; the independent outer receipt and absent-PID audit
verify cleanup without claiming the missing observation. These are controller
failures, not established emulator defects. Ports 18432/18434/18436 are retired.

The fourth continuation saved new S578/S739 and quit normally. The fifth
restored only this run's S739, personally showed original New Game at 739 and
Medium highlighted at 749, passed maintained readiness predicates before both
balanced Enter presses, and accepted the difficulty transition at 759. Normal
loading led to the intro comic at 2934, world transition, and original tutorial
at 4628. Forward movement at 4638/4672 and retreat at 4698 were personally
viewed. Space at 4708 during a tutorial prompt did not change mode and is not
counted as success. Ordinary tutorial progression cleared the instruction at
4806, followed by the successful reversible sniper demonstration and new
S4853. The fourth and fifth scopes have actual normal exit/both EOFs/no leaks
and absent tracked PIDs. Ports 18438/18440 are retired.

All scopes use finite `native-supervise.cjs` deadlines and explicit cleanup.
The fifth scope's actual memory is exactly 512 MiB and it uses one weighted
slot. The recording pipeline keeps one slot continuously through both tiny
calibrations and full recording/replay; it does not yield into a new queue.

## Exact A/C/R and calibration

A and C independently restored the new S4853 and ran the same balanced Down
input through 4903. R immediately reserialized the same S. The checks pass:

- All 512 MiB memory: `261db36d:83fb574c`; all 3,448,601 guest crossings,
  digest `8b851ca6:e7a05995`.
- All 19 actual serialized host parts deeply equal, including the run loop.
- End PNG byte equality, SHA-256
  `4fc44f8e12ef91391256a55fe809e048d11a11c7991464fc71e540dccb01770b`.
- All 4,323 mutable globals in each of two instances deeply equal.
- All 22 non-META snapshot chunks match S/R by tag, ID, bytes and SHA-256.

`acr/verdict.json` and `acr/roundtrip.json` retain the checks. The A end image
was personally viewed. This establishes exact restored A/C branches and S/R;
it does not claim a separately observed uninterrupted pre-save endpoint.
Canonical `acr/S.wasnap` remains uncompressed. Closed intermediate snapshots,
the original gameplay save and R output were losslessly gzip archived only
after streaming decompression verified original SHA-256 and size. Ledgers
retain the recovery paths.

The first tiny recording covers 4853..4855, 400 guest ms. Export seeds derive
from actual live allocations, observed writers and the complete paired
GPU_STREAM directory validated against actual snapshot magic/version/API.
The snapshot decoder uses its maintained 4 KiB page format; recorder chunks
are 64 KiB. No addresses are guessed. First calibration scans impure imports
without import ranges; pure probes remain full-memory.

The bounded policy derives 108 import chunks from the accepted calibration's
actual written-chunk addresses. Its 125 export chunks additionally include
independently identical actual Device.copy destinations over the entire A/C
50-batch interval and the actual GPU directory. Maintained allocation/map
tracking covers subsequent allocations. Every impure import remains scanned
with the declared ranges; pure-import probes remain full-memory.

Both tiny logs have complete END and pass unchanged strict FULL, every
crossing and all 4,323 globals in both instances at both boundaries. Each has
48,439 export calls, 140,763 import calls and 16 run calls; full memory hash
`c8a1f287:bad484d0`. Raw boundary globals, crossing counts, run calls and hash
are identical across broad/bounded calibrations. Their differing MEM event
representations are retained. A one-word global negative control is refused.
All calibration recording/replay scopes closed normally without leaks.
Accepted tiny raw logs are losslessly archived with verified recovery ledgers.

## Full recording and release

The complete new recording covers 4853..4903: 51 batch MARKs, 400 run calls,
1,259,978 export crossings and 3,448,601 import crossings in two instances.
Both raw segments have complete grammar/stack/END acceptance. Strict FULL
replay passes with memory hash `261db36d:83fb574c`, exactly matching A/C.
All 4,323 mutable globals in both instances match at both boundaries. There
are no settings, loose mismatch allowances, promotions or flushes. Timing is
disabled with `now:()=>0`. The recorded end image was personally viewed and
is byte-for-byte identical to A/C.

Independent clock reconstruction from the saved S and exact-verified C clock
parts matches both original recording boundaries: 868,505 to 878,505 ms,
**10,000 guest ms**. The presentation getter body was decoded to its actual
mutable global; snapshot globals and unchanged strict replay instances agree
with the original recording counters:

| Instance | Start | End | Presentation events |
| --- | ---: | ---: | ---: |
| main, tid 0 | 7,158 | 7,381 | 223 |
| cooperative T1, tid 1 | 0 | 0 | 0 |

Thus the denominator is **223 presentation events**. MARKs are batches; this
does not establish distinct logical game frames or stock-browser FPS.

The immutable release is
`scratch/perf-suite/mdk2/clean-named-20261202/`, with canonical supported
recipe `scratch/perf-suite/mdk2/recipe.json`, SHA-256
`b538a8b28e98534952789bc48d0cdda4cf2dd4f933c03f5f296fe533d7d72f1c`.
The separately audited current committed packaging validator
(`81a99f11f6a078087b36dbf77261862df0158182`) accepts `loadRecipe`
and `projectCapture`; its actual read/compile journals and pins are retained.
This validator identity does not relabel the independently compiled emulator.
The immutable recipe carries the exact new snapshot, input, module, raw
segments, source patches, actual provenance and acceptance evidence. The
quiet-batch queue is `qualified-queued-no-measurement`, prepared for d8/sm
and a future combined quiet batch. No CPU timing was taken on this box, and
no remote box was created; all box fields are null.

Recording, strict replay and the continuously held one-slot pipeline all
closed normally with no leaks and absent tracked PIDs. Final native closure,
artifact hashes, publication and run outcome are retained in the run. Only
this note is published to Git; ignored evidence and the nonpublic capsule
remain on disk. No emulator/recorder fix was demonstrated or introduced by
this task, so no production-code commit or full-build claim is made.
