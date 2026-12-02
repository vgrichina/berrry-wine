# Heroes III demo: fresh clean capture, 2026-12-02

Tasks: `T-c2cdfca7-6fdf-4927-aa08-823742849143` and
`T-797f7d86-2926-4c12-9343-2d1e89762b43`. App: `heroes3_demo`.
Candidate: `heroes-3-demo-installer`.

This task tests the original demo inside the Windows emulator. Guest input
and any tracing serve compatibility engineering; no guest executable or media
was patched. Evidence is in `scratch/runs/20261202-heroes3-clean-record/`.
Historical captures, modules and snapshots are excluded from qualification.
Only ordinary route inputs were recovered from the two authorized historical
Heroes III run directories. None of their modules or capsules was executed.

## Independent admission

The full locked build passed. A separate task-local canonical compile retained
its own compiler facts and a read audit of all 152 actual compiler inputs.
The DirectX input, current source and committed HEAD source each hash to the
authorized `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The independently derived base is
`cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04`;
its snapshot twin is
`3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e`.
The actual compiler fingerprint is
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.
Current ordinary shared changes are identified by Git, binary diffs and source
hashes; this task owns no compiler, snapshot transform, recorder or engine code.

All 24 unique registered media files were present locally and hashed before
guest admission. No fetch, reinstall, asset overwrite or media copy occurred.
Prelaunch host pins are checked before Node compiles each loaded host module;
the actual WebAssembly compilation must match the admitted twin.

## Capture status

Two pin-list helpers first stopped before WebAssembly compilation: the initial
list omitted the shared slot helper, then a CLI timing helper. Their scopes
are closed and preserved. A subsequent original run exposed a third omission,
`node_modules/pngjs/lib/png.js`. The CLI caught that host-loader exception,
disabled rendering and dropped all pointer inputs. It stopped at batch 4811
on its 240-second safety limit; the verifier exited 3 with no leaked processes.
Its `invalid-renderer-acr/S.wasnap` is explicitly **INVALID / NEVER RESTORE**.
This is a task harness failure, not an emulator defect or gameplay evidence.
The dependency list was corrected, all installed module files were pinned,
and a separate fresh original scope was started with a finite 420-second
CLI guard. No failed endpoint or snapshot was reused.

## First fresh gameplay scope (withheld)

The separate fresh scope (`verify4/`) closed normally, exit 0 with no leaked
processes. Its original route clicks New Game at 3500, dismisses the objective
at 4650/4652 and moves the pointer to the left edge at 4760. I personally viewed
the Welcome objective, Orrin/castle/treasure-chest adventure map and the resulting
camera pan. The scheduled captures at 4701 and 4799 show 78.654% changed map
pixels and 0.277% changed fixed-HUD pixels. No hero walk, chest collection,
building purchase, combat, audio or browser-play claim is made.

A first pixel predicate incorrectly compared a scheduled canvas capture with
the CLI's final direct-surface capture. It reported many small HUD pixel
differences despite the visible matching UI. That failure is preserved in
`mixed-pipeline-review.log` and `review-diagnostic.json`. The corrected control
comparison uses the two existing scheduled captures; no game rerun or weakened
pan/HUD thresholds were used. A/C final captures use the same path and match
byte for byte independently.

The new `acr/S.wasnap` was saved at exactly 4700 (bounded request `4700+20`).
VERIFY through 4900 passes the full-memory hash `2eeb4c7a:e3a0fb55`, all 19 host
parts, 2,876,953 crossings and their digest, the final PNG, and every non-META
round-trip chunk. There are eight actual instances: main, three currently live
cooperative thread instances, and four retained retired instances with reused
thread IDs. A/C/R each actually compiled the admitted twin and read all 24
hash-pinned original media files. The full historical batch-5161 survival test
is not claimed: this comparison ends at 4900.

## Admission tightening and final fresh scope

The first complete capture passed its A/C/R and strict FULL checks, but its
prelaunch list omitted bundled fonts and auxiliary system data. It is
**WITHHELD**, including its snapshot and WARP; it will never supply the
replacement recipe. Its completed proofs remain in the run root.

The separate `final/` scope starts the original route from zero using the same
independently compiled, clean module. Expanded prelaunch pins cover bundled
fonts, system data, root metadata, runtime code and installed dependencies.
Every root file read is checked before consumption and audited; any unpinned
or changed read is retained as a qualification failure, even if a renderer
catches the exception. No fonts or game files were copied or overwritten.
Its initial slot-only admission timed out without starting native or guest
execution; that closed attempt is retained separately.

## Final original gameplay and checkpoint

`final/verify5/` closed normally with no leaked processes. The fresh original
route saved `final/acr/S.wasnap` at 4700 and passed A/C/R through 4900:
full-memory `2eeb4c7a:e3a0fb55`, 2,876,953 crossings, all 19 host parts,
byte-identical final PNGs and every non-META round-trip chunk. All three
guest audits consumed the admitted twin and all 24 original media files.
Actual root-file reads numbered 188 in A/C and 187 in R, including the
bitmap/substitute fonts, substitutions manifest, API table and stdole2.tlb;
there were zero pin violations.

I personally viewed the new final objective, unobstructed adventure map and
input-caused camera pan. The same scheduled-capture comparison passes:
78.654% changed map pixels and 0.277% changed HUD pixels. This earns controlled
adventure-camera gameplay, without a hero-movement or building-purchase claim.

## Final fixed-work recording

A separate finite scope records 4700:4800 from the accepted fresh snapshot,
using maintained `heavy` export scans, default impure import scans and pure
probes. No scan ranges, dropped hashes or relaxed crossings are requested.
The final recording and replay both closed normally, exit 0 with no leaked
processes. Complete END and strict FULL pass: 13,387 export calls, 1,358,908
import calls, three MEM events / 36,885 bytes, eight retained instances and
299 run calls. Full-memory recorded/replayed hash is
`[542772539, 177966402]`. Every one of 4,323 mutable globals on each of the
eight instances matches at both boundaries; a changed-global negative
control is refused. No settings, loose crossings or flush were used.

The recorder's read-only boundary sidecar observes every mutable global of
**all eight instances**, including retired ones. The CLI's live presentation
rows alone cover only four; they are not an all-instance denominator. The
strict check compares the sidecar with replayed globals at both loop tops,
corroborates the starting counters with snapshot GLOB and the live counters
with the actual WARP getter returns. WARP MARKs are batch boundaries, not frames.

No CPU or wall performance sample is taken on this box. No benchmark box is
created: box ID, state, expiry, creation/deletion times and stop receipt are null.

The original virtual clock advances 475,700 → 485,700 ms: **10,000 guest ms**.
The full instance ledger is main 275 → 284 presentations, with all seven
other instances 0 → 0, including four retired cooperative instances. Thus
there are **nine presentation events**, not 101 frames from the 101 MARKs.
Logical game frames remain unknown. The final postflight passes four actual
guest audits, 137 unique loaded modules and 189 unique actual root-file reads;
all consumed hashes and all 24 original-media hashes remain unchanged.

## Replacement recipe and quiet queue

The canonical `scratch/perf-suite/heroes3_demo/recipe.json` now references only
`clean-20261202/` artifacts from the final fresh scope. Its SHA-256 is
`cd02cd4c9cb5a6e95ecbb855fe8ea948531272ca10801b71341c07ec40347150`.
The immutable queue is `final/quiet-batch-queue.json` (also retained beside the
canonical capsule). Recipe loading passes. The old recipe is preserved as
`excluded-recipe-before-clean-20261202.json`; all other historical canonical
files retain their original bytes. Historical route directories are untouched.

The final snapshot SHA-256 is
`4a08eaabe15805dab82c4852dfddbef50d9b9956faf9480f78b8114f8cc9b9b7`.
The complete 97,882,120-byte WARP SHA-256 is
`865df54478ca780bf96e831383ecdc8786eb9fd87c4e33eb36443ca24272dd27`.
That WARP happens to reproduce the withheld fresh recording byte for byte;
the final snapshot and recording were independently produced in separate
new files/scopes, as documented by `final/fresh-origin-check.json`. No withheld
or historical snapshot or WARP supplied the final capture.

Source recovery is exact Git `cc97c8c007fd084bf04f82b7924aa08f9f35c229` plus
`final/host-source.patch`, independently checked compiler facts and actual
loaded hashes. The ordinary unnamed base/twin were admitted before named
compiler readiness; their identities remain exact, without renaming or
cross-build qualification. No emulator correction was required. All native
scopes and the board watcher are closed; no control endpoints were created.
This queues correctness-qualified fixed work for quiet measurement, without
a CPU, wall-time, FPS, hero-walk, building-purchase or game-completion claim.
