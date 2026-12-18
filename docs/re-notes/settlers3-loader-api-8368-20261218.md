# Settlers III first loader dispatch repair, 8368

2026-12-18. **Repaired:** a helper rewrites a relative jump in its currently executing decoded block, but dispatch used the previous target. The unchanged original demo now passes this loader path and reaches the next concrete blocker: `PECRYPT32: MEMORY ERROR!` / ` - Deallocation error.` Gameplay, owned action and normal Quit remain unverified. Evidence: `scratch/runs/settlers3-loader-api-8368-20261218/`.

This is Windows 98 emulator compatibility engineering. Read alongside [8248](settlers3-live-fault-8248-20261218.md), [8312](settlers3-zero-transfer-8312-20261218.md) and [8344](settlers3-zero-transfer-8344-20261218.md). Their six published repairs remain in place; no guest bytes, return values or exceptions were patched. No media was downloaded and no Windows behavior was inferred from Wine.

## First live loader failure

The second original scope captures synchronous API entry/exit in the actual owning CPU, endpoint 5, slot 0. Existing API diagnostics observe loader APIs, allocation/free, MessageBoxA and ExitProcess; block tracing stays off. Each selected entry retains registers, argument words, return address, live import slots and helper bytes. This capture reaches the failure without a block-trace cap.

Selected calls 1–22 return valid results. At call 23, actual dispatch is **GetModuleHandleA**, EIP `0x7500008`, argument `0x177`, return address `0x7b6a24`; it returns zero and advances ESP `0x74ff940` → `0x74ff948`. At that same entry, the live helper jump at `0x7b6c00` is `e9fb93d406`, targeting **GetProcAddress**, `0x7500000`. Live slots `0x7b8961/65/69` contain `0x7500000/08/10` for GetProcAddress/GetModuleHandleA/LoadLibraryA respectively. Thus the API actually called disagrees with the live jump and uses the wrong argument count. This is stronger evidence than the static import labels in the previous task.

The next calls corroborate the lag: call 24 dispatches GetProcAddress while the live jump targets GetModuleHandleA; call 25 dispatches GetModuleHandleA while it targets LoadLibraryA. The resulting zero returns enter the recurring loader-error path. The eventual EIP0 fault is reproduced, but its final consuming transfer remains unproved; this repair does not require inventing that provenance.

The captured helper writes `[EDX+1]` at `0x7b6bd3`, where EDX is `0x7b6c00`, then restores registers and executes that JMP in the same basic block. Invalidation retires the cached block, but its active stream still contains the old decoded displacement. A generated PE executing this exact captured helper reproduces five consecutive wrong API identities and cleanup sizes. The earlier helper control did not alternate targets and therefore missed this mismatch.

## Generic repair and regression

`src/07-decoder.wat` emits the existing H501 continuation checkpoint immediately before rel8/rel32 JMP when preceding operations may write memory. A retired continuation re-enters at the branch's original instruction start and decodes the current displacement. Read-only blocks retain their path; opt-in per-store SMC mode already has the checkpoint. No API, thunk layout, uop/FPU implementation or host transport changed.

The independent unit test `test/test-self-modifying-relative-jump.js` generates a writer, intervening instructions and three branch targets with different return values and RET cleanup sizes. All 24 target changes fail on the published baseline and pass on the repair, covering rel8/rel32 and default/uop-off controls. It is discovered in the normal unit tier and has no retained-run dependency. The captured actual-helper assertion also fails on baseline and passes on the repair, including all five API identities and stack cleanup sizes. Existing store-fallthrough and full same-block SMC matrices pass.

The locked full build passes using canonical Git inputs at `f93e20535` plus the owned decoder. Compiler facts verify all 162 input hashes, excluding foreign WIP. Fixed module SHA-256: `7eb68decdbdd655141a97cdd45a1fd2e031b2a85cfddff313f19d5d02b6d6b64`. Baseline module: `0829673caf413b483087671cf45779ccfae446f1edaea9497ef9d91e4c4d3f84`. Browser JavaScript remains coherently pinned to `9eeb3fa8d00f0770984e04918a9cdd7b836ca936` for all scopes; the intervening published Win16 changes are included only in the fixed module. Served-module hashes are retained.

## Original postfix and next blocker

The final scope follows SETUP → DirectX notice OK → Welcome → default destination → original FileConverter → original s3Demo, using `/opt/google/chrome/chrome`, normal Threads/Auto/clocks/quality. Fixed calls 23–27 resolve KERNEL32, VirtualAlloc and VirtualFree correctly. Call 28 allocates `0x8420000` for `0xd600` bytes. Call 29 is actual **VirtualFree(0x8420000, 0xd600, 2)**, returning **1**, ESP `0x74ff924` → `0x74ff934`, return address `0x7b37b8`.

Live caller bytes show `OR EAX,EAX` at `0x7b37b8`, then `JE 0x7b3817`. The nonzero result takes the fall-through error construction, which resolves USER32/MessageBoxA correctly and presents `PECRYPT32: MEMORY ERROR!` / ` - Deallocation error.` The existing VirtualFree implementation starts with success and has no rejection of this flag value. This identifies the next concrete API/branch boundary; its semantics are not repaired or guessed in this bounded task. MessageBox entry and guest strings are captured; its apparent exit diagnostic precedes completion of the yielding dialog and is not claimed as a completed return.

## Scope closure, recovery and performance

Exactly three original scopes were used. Scope 1 stalled before s3Demo with API diagnostics active on the installer, then received SIGTERM at 121 seconds: native exit 143, sender unknown. Scope 2 limited observation to the identified s3Demo image and reproduced the loader failure: native exit 1. Both failed scopes closed without endpoint reuse. Their Chrome EOF and complete host-retirement receipts are unavailable.

Postfix ran 19:51:25–19:53:21 UTC and was deliberately stopped at the next blocker. Native exit 0/no leaks, Chrome exit 0 with both EOFs, profile removed, all four hosts released memory. Game retirement was forced; installer/converter ExitProcess0 records do not prove normal game Quit. Independent process checks find no live owned processes. Minimum free disk was 1,873,592,320 bytes in postfix; every scope used two emulator locks and the unchanged 1,550,000,000-byte guard. RAM admission exceeded 2.5 GB.

All 81 original package files (57,854,015 bytes) still match `scratch/runs/settlers3-live-8248-20261218/source-assets.json`. Recover from the existing package and retained baseline/fixed modules, Git plus the owned patches, and run-local prepare scripts; no media copies, source-tree archive, installed-state export, WASNAP or WARP was made. Cold snapshot donors and maps were untouched.

[Performance preparation](../perf/recipes/settlers3_demo/loader-api-8368/README.md) remains UNREADY: zero runnable entries, one preparation. No benchmark or performance improvement is claimed. No external box was created; box ID/state/expiry/stop receipt are all null. All original scope allowance is exhausted; this worker stops after publication.
