# USER retrieval caller guard: 5712 decision

**INCONCLUSIVE; production unchanged.** This task evaluated only the existing
two-call candidate: wrap the `nsm_retrieved` calls in `handle_GetMessageA` and
`handle_PeekMessageA` with `nsm_mode`. The candidate existed only in the compiler
VFS. There is no CPU gain, null-spread, median, Windows parity, CI, or game claim.
Evidence: `scratch/runs/user-default-guard-measurement-20261214T5712/`.

This is Windows 98 guest USER compatibility/performance work. It does not
capture physical user input. The reviewed source initializes mode to zero,
sets it to one for selected-message arming, and resets it to zero on causal
rearming. There are exactly two retrieval callers. The unchanged inner
`nsm_active` mode/armed guard continues to gate selected retrieval state,
including after cancellation/failure. All-event ABI 1, return/MSG ownership,
host hooks, filters, and Windows probe policy were not edited.

Fresh Node24 compiles used the same physical WIP source closure, compiler and
tail-call settings, with the selected-message test exports in both arms. Input
hashes, relevant binary diffs, compiler facts and the two-call patch are retained.
Recompiling without the overlay reproduced the baseline module byte for byte.
The production file's raw SHA-256 remained
`48d23a335723f33e3e64e7d6beb6478f2c5432ccf9d36be30664e953210175f0`.
The compiler-decoded source-text hash is a different representation.

All 204 ordinary/actual warm-µop cases passed with real CPU Workers at TIDs
1–16, including off, selected, all-event overflow and selected depth/omission/
failure controls. Both arms also passed positive all-event and causal controls.
Worker joins and subprocess closures were retained. Guest-output projections
match across arms; host observer timestamps/deadlines differ and remain intact.
Foreign heap/Worker files changed during this phase; pre/post pins and diffs
record this limitation. There is no immutable host-closure or clean-module claim.

Three freshly authored 50,000-iteration public Get/Peek/post/dispatch profiles
passed exact initial MEMM/GLOB, final mutable globals, full memory hashes and
fixed crossing-work comparisons. Each arm has its own authenticated module,
WARP and module-only WASNAP; no fingerprint substitution or relaxed replay was
used. Maintained snapshot preparation adds a run-depth wrapper. Its actual
export relocation and compiled function count were checked against maintained
compiler/module facts, rather than inferred from same-named helpers.

Both arms have fresh x86-64 V8 16.1.152 TurboFan and SpiderMonkey C163.0 Ion
captures. Each contains the actual 18,454 defined functions (321 imports), with
target identities from compiler facts and the actual WASM export table. Early
stage journals remain explicitly unqualified; closed-engine streams, consumed
module hashes, segment bounds, caller checks and native review are retained.
Both engines emit the new mode branch over retrieval-call setup/call. The inner
armed check remains. V8 Get's frame grows from 0x88 to 0x90; its native extent
grows 256 bytes. V8 Peek's frame/extent stay unchanged. Ion Get/Peek frames stay
0x50/0x60; each extent grows 26 bytes. This establishes structural call avoidance,
not a measured benefit or reduced-spill claim. V8 concatenated code extents
include metadata and do not preserve original relative-call placement.

The frozen pre-create plan contained four native captures followed by 126 CPU
units: three profiles × two engines × seven rounds × baseline/null/candidate,
alternating order, warmup 1/repeats 3, 20-second runtime/28-second API limits.
**The first CPU RPC failed before loading the replay tool or launching its
engine.** My new `node -e` wrapper changed cwd but used a relative `require`,
which still resolved from `/home/user/[eval]`, producing `MODULE_NOT_FOUND`.
This is a new orchestration error, not failure of the repaired native tools or
an engine replay result. All dependent execution stopped: zero accepted CPU
units, no aggregation and no retries. Static preflight corrections are recorded
separately; none were native/CPU execution retries. No old 5676/5692/5704 units,
boxes or partial receipts were reused or retroqualified.

Own box `bx_rhkxf8vb`, `wine-bench-usermeasure-20261214061906`, was created
06:19:06.598Z on 2026-12-14 (four AMD EPYC cores; TTL 3600, derived expiry
07:19:06.598Z). All unique remote evidence was downloaded and SHA-verified at
06:21:19.938Z before stop. The box was verified **archived** at 06:21:21.234Z;
`stop_06d53a0176ebb8e2` completed, nonforced. Delete attempt is null; archival
is not deletion. The independent watchdog's actual parent wait, exit, both EOFs
and PID/start-token absence passed. Native custody retains its documented
sampled-process limits; no historical custody claim changed.

Concurrent disk growth and duplicate extraction briefly took free space below
the required floor (observed 1408 MiB). Only own verified duplicate native
binaries were removed; exact code remains in the verified compressed archive.
Own WARP inputs/modules/metadata were losslessly compressed with recovery hashes.
Free space subsequently exceeded 2 GiB. No foreign or frozen paths were cleaned.

The overlay is not applied. This notes-only outcome requires no production
build or source commit. Normal publication is subject to the existing shared
WIP blocker; no alternate publication or foreign repair is authorized.
