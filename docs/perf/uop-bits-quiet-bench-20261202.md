# Uop bits quiet benchmark: prerequisites incomplete

Task `T-296bd790-e2a6-477a-8af2-c5734c2abccb` remains **incomplete**. No CPU
samples or six-arm guest-equivalence results were collected. No benchmark box
was created. The requested branch was fetched read-only and resolved to
`648a6b87c4cd5f5616fcfd3ce4743ef10f769cd8`; the shared checkout stayed on main.
No optimizer was merged or changed. Evidence:
`scratch/runs/20261202-uop-bits-quiet-bench-owner/`.

This task concerns compatibility and performance of the Windows 98 WebAssembly
emulator. The native code inspected below belongs to the emulator.

## Six arms and verdicts

Each planned sample explicitly sets `set_uop_opt:0` before its selected mask,
including control. Values below are requirements, not measured results.

| Arm | Mask | V8 user CPU ms/frame | SpiderMonkey user CPU ms/frame | Change vs control / band | Per-bit verdict |
|---|---|---|---|---|---|
| Control | `0x26ffdb7` | unmeasured | unmeasured | unavailable | baseline incomplete |
| A | `0x66ffdb7` | unmeasured | unmeasured | unavailable | undetermined |
| B | `0xa6ffdb7` | unmeasured | unmeasured | unavailable | undetermined |
| C | `0x126ffdb7` | unmeasured | unmeasured | unavailable | undetermined |
| D | `0x226ffdb7` | unmeasured | unmeasured | unavailable | undetermined |
| All | `0x3e6ffdb7` | unmeasured | unmeasured | unavailable | interaction unmeasured |

There is no evidence for choosing default-on, opt-in or drop for any bit.
Existing branch opt-in status is not a measured recommendation. Laptop uop-visit
counts and other modules' timings cannot fill these cells.

Static branch inspection identifies A as merge sort in region formation;
B tracks known zero upper register bits and simplifies equivalent operations;
C fuses budget checks with branches (ops 115–119); D combines dependent table
loads (op 114). A requires compiler work to occur in the measured window to
show an effect. D's benefit may depend on opportunities exposed by B. None of
these observations establishes a CPU improvement.

## Exact module prerequisite

The tested retained candidate from `20261202-uop-six-arm-bench` exists:

| Artifact | SHA-256 |
|---|---|
| `candidate.named.wasm` | `094f7bf1f607998428a49f2453acf69cd5f208fc3bc1221f906a0fc8efcaf4bd` |
| `candidate.snapshot.wasm` | `9fcc374417c6957a3ec3d7cb8596a8bb2bf72ff9d73d9486cfdf88c8d748b274` |
| `candidate.watx-facts.json` | `b303b287e437afdc8495b223e0db44b30583331e65ddcaea3859f510456601c7` |

Its provenance is main `8625004b6e25c90a14ebfec393df5204c3fb693d` plus the
branch's two optimizer WAT files and retained source-state patch. A new
read-only comparison of all 152 compiler-input hashes against Git blobs at
`648a6b87c` finds **117 equal and 35 different**. The two optimizer inputs
match, but the complete module is not an exact branch build. The clean DirectX
input matches the branch; this difference finding does not allege a withdrawn
DirectX patch. `inventory.json` retains every comparison and source-patch pin.
No mixed-main or historical module was substituted or executed.

The task's `scratch/runs/20261202-uop-loop-opts/result.json` is absent locally
and has no tracked entry at the fetched commit. Fetching Git cannot recover
ignored run evidence. No exact-branch tested module with corresponding actual
compiler-read provenance was established in the inspected retained inputs.

An exact branch build cannot be obtained by merely running today's shared
`tools/build.sh`: it would compile main and shared WIP. Installing 35 historical
inputs would violate this assignment's ownership scope. A full branch tree on
a quiet box would violate the replay-only upload rule, and local compilation
would violate the CPU-light assignment. No such build was attempted.

The concrete next step is delivery from the existing laptop branch environment
at the exact commit: its tested module, actual compiler facts, build log,
source/dirty-patch identity, ignored run recipe and qualified replay capsules.
On that existing environment, the checked-in build supports
`WINE_WAT_NAMES=1 flock /tmp/wine-build.lock bash tools/build.sh` and
`node tools/wasm-replay.js prep --snapshot --wasm=build/wine-assembly.named.wasm`.
These are **unexecuted recovery commands**, not permission to switch or copy
this shared checkout. Preserve the module actually fingerprinted by each WARP;
an ordinary `.gexp.wasm` must not replace a snapshot twin. If those outputs
cannot be delivered, a separate explicitly authorized build/capture location
is needed before this benchmark can run.

## Capsule prerequisite

The audit enumerated 57 related retained module/snapshot/WARP files without
loading large logs or reading game media. Recipe metadata and 32-byte WARP
headers were inspected; this is not fresh replay qualification.

| Requested workload | Available evidence | Remaining gap |
|---|---|---|
| Heroes III walk, primary | New walk route reports strict replay and snapshot equality, but `walk-20261202/preparation.json` explicitly excludes maintained admission; canonical recipe uses module `3ff7836c…` | Qualified walk capsule for the exact requested branch |
| Heroes II null | Canonical recipe is `game-preparation`; no snapshot/WARP in the inspected inputs | Original qualified null capsule |
| StarCraft null | Canonical recipe is `game-preparation`; no snapshot/WARP in the inspected inputs | Original qualified null capsule |
| BG2 null | New clean canonical measurement recipe exists, module `390fa221…`, 10,000 guest ms and 30 presentations declared | Branch-compatible original capsule and six-arm proof |

The retained optimizer candidate's ordinary H3 walk produced no WARP. Its
previous passive recorder audit used a later-withdrawn pin; this task did not
reuse that pin. The newer excluded walk's schema and missing-start-observation
findings were read as existing evidence; its closed runtimes were not restarted
or contacted. Earlier missing StarCraft media is historical context, not a
fresh claim about today's media: this worker did not inspect `test/binaries`.
No game files were copied or downloaded.

## Native evidence and runner preparation

Both retained native captures were rehashed and agree with their identity
receipts for candidate twin `9fcc3744…`. `$uop_fast`, index 1618, contains
inline ops 114–119; whole-function bytes preserve those arms.

| Engine | Retained version / tier / architecture | Bytes | Native SHA-256 |
|---|---|---:|---|
| V8 | 15.7.57 / TurboFan / x64 | 27,584 | `b7b987a29536789ffe1b0d6124eb360a3e36d6c700678dfd71baf82e0cc3c575` |
| SpiderMonkey | JavaScript-C158.0 / Ion / x64 | 21,903 | `74c30cb1b9e04ddb7982719a57311f23105fffeb5fda8759445993dbea803bbb` |

Inspection confirms stack-frame allocation and spilled values in both
prologues (V8 reserves `0x50` bytes; SM `0x40`), so dispatch-visit reductions
alone cannot predict CPU savings. These are retained static captures of the
mixed-main candidate, not newly collected exact-branch native evidence, matched
control comparisons or proof that a game visits those arms. Exact benchmark
module captures and timing-engine versions/tiers remain incomplete.

`planned-matrix.json` contains 144 unexecuted samples: four games × two engines
× six arms × three repetitions. Arms alternate, the starting arm rotates by
repetition, and engine order reverses on odd repetitions. Every sample retains
the ordered zero/mask pair. Assertions checked schedule size, repetition counts
and settings order.

Report median whole-engine **user** CPU divided by original presented frames;
retain system CPU separately. Percent change is
`100 * (medianArmUserCpu / medianControlUserCpu - 1)`. Report all raw controls
and the min/max control deviations around their median as the null band.
Compilation, restoration, tier-up and verification remain in process CPU.
Require identical frame MD5, API counts, guest clock and fixed-work denominators
for every arm, plus original SNAP/final GHASH and strict crossing verification.
Private caches cannot be required byte-identical after changing optimization
settings. Any allowed private diagnostic differences need an explicit narrow
contract; no blanket loose mode or cross-build bypass was used here.

The current `bench-box.js` strict validator requires full hash, no settings
and no flush, and its summaries add user and system CPU. It cannot consume
this settings-aware user-CPU task unchanged. This is implementation work after
capsule recovery, not an external permission blocker. No shared tool was edited.
Allocation remains deferred until the batch is ready; execution must use the
global two-box lock/reservations, detached finite watchdog, server TTL ≤3h,
retrieval before stop, and verified archived/stopped cleanup. Only replay
runtime/module/capsules go to the box.

## Validation and closure

The run-local JavaScript preparation passed its assertions: fetch identity,
main branch, 152 input comparisons, four retained module hashes, both native
byte identities, and the complete 144-sample schedule. Only this report is a
tracked change; no code build or gameplay was run. Evidence stores source and
module references/hashes, not source-tree snapshots or copied media.

Box ID, state, expiry, creation/deletion/stop times and stop receipt are all
**null**. CPU model/core count and timing-engine identities are also null.
No API key was read or printed, no foreign box was contacted, and no automatic
review rejection occurred. The benchmark and all four per-bit verdicts remain
explicitly incomplete.
