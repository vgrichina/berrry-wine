# Uop loop bits A/B/C/D: prerequisite blocker, 2026-12-02

Task `T-296bd790-e2a6-477a-8af2-c5734c2abccb` cannot receive a measured
default-on/opt-in/drop verdict yet. Two exact original StarCraft fixtures are
missing and the documented original download does not reproduce them. No CPU
samples were taken, no benchmark box was created, and no candidate optimization
was committed or merged. Existing defaults remain unchanged.

Evidence: `scratch/runs/20261202-uop-six-arm-bench/` (run-local paths below).
This work implements and measures the Windows emulator for original games;
native disassembly here inspects the emulator's generated code.

## Six-arm result

Every timed arm must call `set_uop_opt(0)` followed by `set_uop_opt(MASK)`,
including control. These are the required arms, not collected measurements:

| Arm | Mask | V8 CPU ms/frame | SpiderMonkey CPU ms/frame | Change vs control / band | Verdict |
|---|---|---|---|---|---|
| Control | `0x26ffdb7` | unavailable | unavailable | unavailable | prerequisite blocked |
| A, merge sort | `0x66ffdb7` | unavailable | unavailable | unavailable | prerequisite blocked |
| B, zero-upper rewrites | `0xa6ffdb7` | unavailable | unavailable | unavailable | prerequisite blocked |
| C, fused CHK/branch | `0x126ffdb7` | unavailable | unavailable | unavailable | prerequisite blocked |
| D, paired lookup | `0x226ffdb7` | unavailable | unavailable | unavailable | prerequisite blocked |
| All | `0x3e6ffdb7` | unavailable | unavailable | unavailable | prerequisite blocked |

There is no control-spread null band, CPU model/core count, or timing tier to
report. Static native tiers below are not timing results. Laptop visit counts,
build CPU, ops-box elapsed time and other games' quiet results are not substitutes.

## Exact external prerequisite

The registered `starcraft_shareware` official fixture set has eleven absent
paths (`sc-final-media-audit.json`). The documented source,
`https://archive.org/download/SCDEMO/SCDEMO.EXE`, was downloaded without executing
it. Its 29,569,615 bytes have SHA-256
`3c10439a63f1dc06f07fb3451d7d2788ba5cd000c798fd846294f467431663d0`.
Maintained `tools/mpq` extraction reproduces nine installed-file pins exactly,
including `starcraft.exe`. It cannot supply these two required runtime inputs:

| Required path under `test/binaries/candidates/starcraft-demo-official/` | Required bytes | Required SHA-256 |
|---|---:|---|
| `SCDemo.exe` | 29,569,755 | `c979399d8543917bb091266fbd12c1e1d8631647231163cf5ac931ef4de9cb83` |
| `installed/stardated.mpq` | 29,005,415 | `499655e14b20b7d63c4d4c34a126eee941dc56fb6be84322cf02cacf4aefebe3` |

The source's extracted `stardated.mpq` is 27,910,948 bytes, SHA-256
`aba1b5241803000aab3b2a3ee1293b016204e3a98e257955b4e7a3ca2700603e`.
The installer is itself a mounted guest runtime input, so matching the executable
alone is insufficient. Neither differing file was substituted, patched or
relabeled. See `sc-download.json`, `sc-installed-recovery-plan.json` and
`verdict-prerequisite.json`. The coordinator delivered laptop-sync request 3940
for the exact originals; their absence is not an emulator regression.

The missing requested StarCraft null prevents the required four-game decision
matrix. Fresh Heroes II and BG2 qualification and six-arm guest-equivalence
proofs were not earned. Missing authorization is **not** the blocker: this
single worker was authorized to prepare all four games. Existing strict runner
refusal of settings is also **not** treated as an external blocker; implementing
an exact settings-equivalence contract remains in scope when the originals are
available.

## Candidate source and build admission

Inspected the complete fourteen-file diff from merge base
`390ca2e876d7bf44ff27dcf64c1414a9fd79ed85` to branch commit
`648a6b87c4cd5f5616fcfd3ce4743ef10f769cd8`, retained as
`complete-branch.patch` (SHA-256
`8b2e989d887ff3ace8315295f806bfc135a9716b63e4493fa137214e0828b39d`).
The two WAT files implement the bits, but the branch also contains snapshot-set
wiring, runner diagnostics, census tooling/tests and callback review metadata.
The two-file patch alone was not assumed to implement that workflow.

After board coordination, temporarily installed exactly the branch's two WAT
files, two focused uop tests and callback review. The full flock build passed;
focused compiler/optimizer tests passed on the six selected masks, both clocks,
and invalidation checks. The test's printed total arm-list size is not the
number selected for this run. Baseline full build and 79 focused infrastructure
tests also passed. All temporary source/test/review changes were removed only
after matching their exact installed bytes; `source-restored.json` records
byte-identical restoration. Foreign WIP was retained in the shared checkout.

Exact pre-edit Git state/diff, isolated candidate patch and full source-state
patch are retained. The candidate compiler facts preserve all 152 actual input
hashes; all were checked against actual source before restoration. Complete
unique compiler identities cover 18,113 functions and 6,124 globals. Relevant
identities:

| Artifact | SHA-256 |
|---|---|
| Named candidate base | `094f7bf1f607998428a49f2453acf69cd5f208fc3bc1221f906a0fc8efcaf4bd` |
| Actual snapshot/runtime twin | `9fcc374417c6957a3ec3d7cb8596a8bb2bf72ff9d73d9486cfdf88c8d748b274` |
| Actual compiler facts | `b303b287e437afdc8495b223e0db44b30583331e65ddcaea3859f510456601c7` |
| DirectX compiler input | `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7` |

Old rejected, withdrawn and withheld modules/capsules were not executed. Adding
21 functions and 14 globals and changing bodies/locals does not qualify this
candidate against an old capsule under structural code-only checks. No such
crossbuild qualification is claimed.

## Fresh Heroes III ordinary hero walk

Using original pinned media and the actual candidate twin, earned a new ordinary
snapshot at batch 4700 and compared through 4900. Personally reviewed the hero
moving toward the chest, newly uncovered map terrain, then the gold/experience
chest dialog. This is hero movement rather than edgepan. Route, runtime-read
guards, media hashes, selected screenshots and original reports are retained in
`h3-walk/`; no historical snapshot or module supplied the starting state.

`h3-walk/acr-completion/verdict.json` records full A/C report equality, all 19
host parts deeply equal, all non-META snapshot roundtrip chunks byte-identical,
nine instances, full-memory hash `8b7bd1c3:4987321c`, 4,528,364 import crossings
with digest `14fa6ebb:682fed2a`, and end-frame MD5
`4f26914dcfebeb4b9f4d3436263e186b`. Earlier pre-start audit refusals and the first
C dependency-pin refusal remain recorded and closed. A/S were not rewritten;
fresh C/R used the then-coordinated recorder candidate `12b397cb` only in the
passive audit, with no recorder instance, and required the complete guest and
host equality checks. Its author subsequently withdrew that broad-allocator
candidate in favor of `c25d29d8`; the retained ordinary comparison is diagnostic
evidence, not a recorder qualification. No future capture may reuse that pin.

No WARP capsule or qualified perf-suite recipe was earned. Its still-queued
record admission was cancelled before guest start to release the unused
recorder pin for the author's coordinated repair. The ordinary route is useful
recovery evidence, not an accepted replay or six-arm equivalence proof. No strict
qualifier, hash, settings, clock or memory requirement was relaxed.

## Native inspection and maintained fix

`tools/wasm-native.js` previously recognized only V8's unnamed
`JS:wasm-function[N]` spelling. The named candidate emitted
`JS:uop_fast-1618-turbofan`, so its first static V8 capture found no functions.
The maintained parser now recognizes named indices and validates code/name
extents, malformed records and conflicting/duplicate indices. Focused fixture
tests and actual named-module extraction passed. The full flock build passed
with durable native-supervisor exit 0 and no leaks; a previous tool-session
exit 143 is retained separately and is not counted as that pass.

Both engines' complete `$uop_fast` function (index 1618), including the inline
op 114 LUT and op 115–119 fused branch arms, is retained as native bytes and ASM
for the exact runtime twin. These are static compilations, with no guest work
or performance samples:

| Engine | Version / tier | Native bytes | Native SHA-256 |
|---|---|---:|---|
| V8 | 15.7.57 / TurboFan x64 | 27,584 | `b7b987a29536789ffe1b0d6124eb360a3e36d6c700678dfd71baf82e0cc3c575` |
| SpiderMonkey | JavaScript-C158.0 / Ion x64 | 21,903 | `74c30cb1b9e04ddb7982719a57311f23105fffeb5fda8759445993dbea803bbb` |

See `native-snapshot-v8/identity.json` and `native-snapshot-sm/identity.json`
for exact module/facts/tool hashes and segments. Whole-function capture preserves
all new arms; it does not demonstrate which arms a game visited.

## Resume conditions and cleanup

Recover the two exact StarCraft originals and verify all eleven registered
files. Earn fresh ordinary gameplay and qualified WARP/S/ACR for the requested
games under the then-current maintained recorder. Establish six-arm guest
equivalence, explicitly covering ordered zero/mask settings, exact clock,
frame MD5, API counts, memory, globals and crossings. Then use only a quiet
`wine-bench-*` box for at least three alternating repetitions per arm on both
engines, compute the control-spread band and CPU ms/frame, and decide each bit.
Do not use the incomplete ordinary capture as a qualified capsule.

No owned benchmark box: ID, state, expiry, creation/stop times and stop receipt
are all null. No foreign box was contacted. Runtime failures and static capture
scopes closed without leaks; the unused record queue was cancelled. Candidate
source ownership was released after exact restoration. Evidence remains ignored
under the run ID; only this report and the tested native extraction fix belong
in Git.
