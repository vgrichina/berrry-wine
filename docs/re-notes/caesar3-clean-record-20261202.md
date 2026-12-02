# Caesar III: fresh clean gameplay capsule, 2026-12-02

Evidence: `scratch/runs/20261202-caesar3-clean-record/`, accepted capture in
`final/`. This runs the original installed demo to verify Windows 98 emulator
compatibility, ordinary guest input, city construction, and running simulation.
It makes no emulator implementation change.

## Fresh provenance

A fresh locked full build passed. Before original execution, all **152** actual
compiler inputs were independently checked against the fresh compiler facts,
and the compiler sources and fingerprint were pinned. DirectX source and its
committed HEAD version both match authorized SHA-256
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The compiled canonical unnamed output still matches the clean comparison
baseline; the accepted run uses a **new compiler-named output**, prepared after
the naming worker's readiness announcement. No names were added to an old
module or capsule.

- Named base: `9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d`.
- Actual compiled snapshot twin: `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`.
- Compiler fingerprint: `559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.

The registered original **114** media paths were present locally and hashed
before execution and after completion. No fetch, reinstall, overwrite or media
copy was needed. Project host sources and all installed Node dependencies were
pinned before launch, including bundled fonts, system type libraries and CLI
dependencies. File reads fail closed before consumption on missing pins or
hash mismatches, including asynchronous and ranged reads. The accepted A/C/R
audit records 288 unique files and 135 unique JavaScript sources; recording
records 285 files and 137 JavaScript sources. Actual media reads and
`WebAssembly.compile` bytes were independently logged. Exact Git anchors,
relevant binary working diffs, compiler facts and untracked source patches
provide source recovery without a source-tree archive.

Strict replay uses the retained exact module and immutable compiled-input
facts, with separately pinned replay dependencies and guards on actual reads.
It does not rebuild from concurrent source edits. DirectX and the module SHA-256
remain checked. Exact original/record and strict audit/supervisor helper bytes
are retained separately and verified against their prelaunch pins.

Historical `c343bec4` / `08c54b76` modules and their snapshots/WARPs are
excluded because their actual compiler facts contain the excluded
`e5fa6a0d` GetCaps source. They were never built, executed or replayed here.
Only ordinary route instructions were recovered from the two authorized
Caesar III run folders. All historical suite files remain byte-identical;
the old recipe is retained as `recipe.excluded-historical-20261202.json`.

## Controlled original gameplay and checkpoint

The native route dismisses the title, starts a new career, types **Codex**,
continues to Assignment 1 and enters the city. Separate Space inputs visibly
pause and resume it. While paused, four housing clicks beside the road reduce
the treasury from **2000 to 1980**; after unpausing, occupied tents appear,
population becomes **10**, and the calendar advances from February to April
500 BC. The named run's authentic captures were personally viewed, including
these input-caused construction and simulation consequences.

The fresh bounded checkpoint `7400+20` saved at **7400**. A/C/R through
7450 passed full memory (dd59e196:69ee5a0d), **1156** guest-caused
import crossings and digest, every **19** host parts, identical end pixels,
and the exact non-META snapshot round trip. This is running city gameplay;
assignment completion is not claimed.

## Complete strict FULL WARP

The maintained supported virtual clock is explicit:
`--clock=batch --tick-ms-per-batch=200`. Original SNAP/END observations are
**1479800 → 1489800 ms**,
exactly **10000 guest ms**. All-instance presentation
ledgers show **41 actual presentation events**: main
9451 → 9492,
with the other instance at zero. WARP's **51 MARKs are batch boundaries**,
not frames; logical game-frame count is unknown.

One complete WARP reaches END with an empty crossing stack and no continuation
segments. Strict FULL replay, with its clock disabled and no settings, flush,
loose results or cross-build allowance, matches all memory and every crossing:
**242 run calls**, **5363 export calls**,
**1101 import calls**, **42 MEM records** /
**344064 host-patched bytes**, **2 instances**,
full hash **3713655190:1777228301**. All **4323 mutable
globals on each instance** are independently compared at both original
boundaries. Full heavy export scanning, impure-import scanning and pure probes
were retained; no allocation guesses, writer omissions or hash exclusions were
used to obtain the FULL result.

The immutable maintained recipe is
`scratch/perf-suite/caesar3_demo/recipe.json`, SHA-256
`8947b104b20c1a814f63507293724ffb7906cf9b3e6a2e09c01081abd5112f10`. Its new files live under
`clean-record-20261202-final/`. The maintained recipe loader and capture
projection passed. The completed capsule is queued through the board for a
quiet worker's future d8/SpiderMonkey measurement. **No CPU time, FPS or replay
performance rate was measured on the ops box**, and no benchmark box was made.
Box ID, state, expiry, creation/deletion times and stop receipt are all null.

## Scope history and limits

The first fresh unnamed A/C/R and WARP passed gameplay and strict FULL, but its
preflight omitted third-party Node dependencies; that capsule was withheld and
preserved. The accepted named run earns a wholly new checkpoint and recording
after expanding those pins. A later unnamed admission raced cancellation of
its queue launcher: its native supervisor was explicitly closed with TERM then
KILL, all tracked PIDs disappeared, and its partial evidence is preserved in
`withheld-font-data-prepin/withdrawn-unnamed/`. Nothing from that closed scope
was restored. A complete named A/C/R was then withheld because bundled fonts
and system data lacked prelaunch pins. The expanded read guard subsequently
stopped a separate attempt before WASM on an unpinned maintained region-layout
helper; that closed attempt is retained in `final/failed-unpinned-tool/`.
The accepted checkpoint was earned from a new original boot after expanding
the complete maintained tool dependencies. Its recording and strict replay
have zero admission violations. A queued strict launcher was briefly stopped
with no child or admitted scope to prepare retained-module replay admission;
its pause/resume receipts are preserved.

Pre-guest evidence helpers also encountered a Git output-buffer limit and a
compiler-facts basename/path mismatch; both were corrected without guest
execution. An initial strict helper had a CommonJS variable-name syntax error,
closed before replay, and was corrected in a separate fresh scope. These are
harness errors, not emulator bugs or automatic-review rejections.

All accepted native supervisors closed successfully without leaks; every owned
scope is closed, no endpoints remain, and the postflight pins and artifact
hashes are retained. The name-entry test, 70 perf-suite checks and locked full
build passed. No source fix, foreign WIP adoption, workers, Wine, Python,
deployment, audio/touch/browser qualification or readiness promotion is claimed.

There is no Caesar III entry in the current candidate manifest. Evidence stays
attached to this investigation note; `result.json` deliberately uses a null
candidate ID rather than attaching captures to an unrelated dashboard card.
