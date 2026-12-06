# LF2 / Solitaire shared interpreter profile: storage refusal

No shared hot path was established. The bounded preflight closed before remote
allocation: `/home` had **1,502,330,880 available bytes**, only **2,330,880 bytes**
above the owner's 1.5 GB floor. No sampling, native capture, emulator run or CPU
baseline repetition occurred. Evidence:
`scratch/runs/lf2-solitaire-shared-hotpath-profile-20261206T1735/`.

The requested batch needs four captures: authentic stock LF2 combat and unchanged
Solitaire1656, each under V8 and SpiderMonkey. A conservative retention plan uses
the [retained single SM proof](sm-original-profile-20261202.md)'s 10,893,247
compressed bytes per capture, plus 2,000,000 bytes for metadata and a 4,096-byte
write cushion. Required available space is **1,545,577,084 bytes**; the observed
shortfall is **43,246,204 bytes**. This is a planning allowance, not a proven
compression lower bound or the measured size of these future profiles. No
remote trial was launched to discover its size with evidence retrieval already
at risk. No broad scan, cleanup, recompression or shared hardlink write occurred.

The read-only preflight streamed and verified 46 referenced files, including
the exact recipe/module/snapshot/WARP/segment/sidecar inputs against retained
pins. `inputs.json` records sizes, hashes, inodes and recovery paths. The LF2
recipe is the isolated authentic stock entry under
`lf2-authentic-stock-combat-suite-entry-20261206T1710/suite/little_fighter_2/`,
SHA-256 `c8e420bc55ca368dba669de27e2fc122ea1afa0a19196bd24796d9187269d33e`.
It is **not** the older reduced `scratch/perf-suite/little_fighter_2/` recipe.
Solitaire is referenced unchanged from
`solitaire-authentic-fixed-work-suite-entry-20261206T1656/suite/sol/`, recipe
SHA-256 `00cc5f6d6932d63ba3b85ab58333f6457621fcbf39b9c7f6d415e72e9130b597`.

LF2's module is
`aeb03b5df80acbab0260348b407a91ee3abb157fe1d3d07067bf3cbce6466dfb`,
WARP `c25ddf04b3ec596a68c50464e695ae12eca4e41e692fcbfae5dcd370c94dfc1b`,
MARKs 4756–4806, 50 replay calls and 178 presentation events. Solitaire's
module is `c162e2845afeded3715f42741f7d843d02279e55214fd460c2f0fb8dad0c0add`,
WARP `916d71f583f049a09964f3a5d0bd9225c440b759e20dae57012b0765446e8aca`,
MARKs 240–2240, 2,000 calls and one changed-display publication. Both windows
represent 10,000 virtual guest milliseconds. No logical FPS is inferred.

The prior 1710 batch reports 20 strict successful samples across these two games
and engines. That correctness evidence is inherited, not rerun here. This task
additionally checked both exact module schemas have all **4,412 actual mutable
globals**, and both preserved sidecar endpoints contain one actual instance,
4,412 global entries and full **536,870,912-byte** memory digests matching the
plan. The full-memory two-word digest is not collision-free bytewise equality.
No ABI, import, endpoint or sidecar repair was attempted.

Those CPU baselines cover the entire native engine process, including startup,
compile, restore, tier-up and verification. They provide no per-function or
phase attribution. The maintained `tools/wasm-replay-profile.cjs` collector uses
native `perf record -e cpu-clock:u`, initially disabled, with acknowledged FIFO
enable after the initial full-state observer and disable before the final
observer/END scan. A future admitted batch must retain those monotonic ACK
bounds, both live native maps/jitdumps, actual engine/tier identities, strict
FULL receipts and both endpoint observations. Only samples inside that replay
interior can support a replay hot-path claim; compiler threads during the
interior still need explicit attribution. Samples outside it cannot be folded
into the replay numerator, and the window profile does not quantify excluded
startup/restore/verification CPU.

Next step: after sufficient headroom is available, collect that single four-cell
batch on one quiet `wine-bench-*` box with the independent watchdog armed before
creation. Select a shared actual function from the sampled evidence, bind its
source to each exact module, and inspect its generated native disassembly in
both matching engines/tiers before proposing an implementation. No concrete
function or optimization hypothesis is justified yet. Native sampling support
on a fresh box remains untested. Static disassembly was not substituted for
profiles. Retained phys80 candidate060039 remains **WITHDRAWN** because of its
incompatible canonical suite; no speedup or landed optimization is inferred.

Validation: `node scratch/runs/lf2-solitaire-shared-hotpath-profile-20261206T1735/preflight.cjs`
passed all 46 identity checks and endpoint/schema checks without instantiation.
This documentation-only change requires no build. Box ID/state/create/expiry,
STOP receipt, deletion time and watchdog are all **null**; no remote scope or
owned background process exists. No credentials were read, old endpoints
contacted, workers spawned or public deployment made.
