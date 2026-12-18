# Settlers III upstream decoder selection, 8440

2026-12-18. **Tested generic import-binding repair; original progresses to a new decoder blocker, before gameplay.** Static KERNEL32 imports used process-wide dispatch addresses while GetModuleHandleA and GetProcAddress identified a separate native PE image. The original compares their address high bytes, selects the wrong decoder path and interprets ordinary code as compressed input. Binding EXE imports to the native image's actual export entries repairs that inconsistency. The tested original takes the correct branch and retains its handler, then traps while decoding address16 POP FS:[0]. Gameplay, an owned action and normal Quit remain UNREADY.

Evidence: `scratch/runs/settlers3-copy-source-8440-20261218/`; final manifest `result.json`. This is Windows 98 emulator compatibility engineering: guest disassembly and installer input identify missing emulator behavior. The [8416 investigation](settlers3-zero-producer-8416-20261218.md), [8392 VirtualFree validation](settlers3-virtualfree-8392-20261218.md), [8368 relative-JMP fix](settlers3-loader-api-8368-20261218.md) and [8248 decoder/SEH repairs](settlers3-live-fault-8248-20261218.md) are preserved. No guest patch, bypass, fabricated exception/return, fake bytes, forced success, Wine, clock change or allocator edit was used. No foreign host/FPU/uop/Delphi WIP was adopted.

## Captured producer and upstream choice

The corrected narrow baseline uses the existing owning-CPU native-store/EIP diagnostic. Endpoint 5, guest TID 1 captures allocation initialization, actual output writers, decoder entry and source immediately before each copy. Raw mapped reads and fetch reads agree. It adds no SEH census.

The eighth output allocation is `0x8490000`, size `0xd600`, initially zero. Its decoder entry at `0x7b361f` receives ESI `0x7b26dc`, whose bytes begin `8b fa eb 41 83 f8 03 75 02 8b f2`—ordinary loader code. The first output-writing path uses `MOV AL,[EDI+EBP]` / `STOSB` at `0x7b369e` / `0x7b36a1`, with inherited EBP `0x7b1000`. Other actual writers are MOVSB at `0x7b3631` and STOSB at `0x7b368f`, `0x7b36c5`, `0x7b36e2`. All 3,015 output byte writes are recorded without overflow/invalidation before the copy.

Sequence 130 captures the actual copy opcode **`f3 a4` (REP MOVSB)** at `0x7b378e`, ESI `0x8490000`, EDI `0x7b26dc`, ECX 3015. The source has **2,963 leading zero bytes and 26 nonzero literal bytes**, rather than being entirely zero. The leading span covers the handler and the previously watched code. Source capture, allocation-init capture, writer records and branch extraction are indexed by `upstream-cause.json`; complete records are `corrected-baseline/causal-5-*.json`. The copy faithfully transfers decoder output. No instruction-semantics discrepancy was established.

The decoder-entry ring also preserves the upstream selection:

| Baseline instruction | Actual state |
| --- | --- |
| `0x7b33bc`, CALL imported GetModuleHandleA | KERNEL32.DLL query |
| `0x7b33c2`, `c1 e8 18` | EAX `0x7bba74` → high byte 0 |
| `0x7b33c5`, CMP AL,[EBX+0x7964] | imported address high byte 7; ZF 0 |
| `0x7b33d4`, JNE | taken to `0x7b356f` |

The three initial imports at `0x7b8961/65/69` contain `0x07500000/08/10`. The mismatch selects decompression of code that is already valid. This is upstream of the erased handler and subsequent exception recursion. It does not require changing the valid zero initialization supplied by VirtualAlloc or relaxing the invalid VirtualFree guards.

## Generic repair and public controls

`src/08-pe-loader.wat` now accounts for the native KERNEL32 image's dispatch records during import-capacity preflight, creates that image before binding its EXE imports, and binds known KERNEL32 API IDs to the existing executable export entries. The API IDs are those already resolved by the original named, ordinal and hint-correction paths. Unknown entries retain fail-fast dispatch. Other DLLs retain their existing binding path. `tools/gen-kernel32-image.js` emits the manifest-derived thunk count; no export surface or API return value changes.

This implements the PE import meaning: the IAT contains imported symbol addresses, while the EAT describes the exported entries. See Microsoft's [PE format specification](https://learn.microsoft.com/en-us/windows/win32/debug/pe-format). The repair makes static IAT, GetProcAddress and direct EAT lookup identify the same existing symbol; it does not force any chosen address high byte.

`test/test-kernel32-import-identity.js` is public and independent of retained game inputs. Baseline fails at `GetModuleHandleA static IAT = dynamic export` (122683392 versus 4276516). Fixed passes named imports, supported unnamed ordinal 99, stripped lookup tables, all seven fixture imports, name/ordinal/EAT identity, executable stdcall calls and missing-export failure. It also checks native-image capacity rejection before IAT writes/reservations and the same import count fitting for USER32. It is discovered in the unit tier.

All 14 prior decoder/address16/SMC/memory/SEH controls pass on the retained candidate, including the relative-JMP SMC and invalid VirtualFree tests. KERNEL32's 539 EAT/GPA exports pass direct and sparse controls; PE import/relocation bounds pass. The first SEH-control attempt encountered a source-change-during-compilation harness error while this worker edited its own source; the stable rerun passes. Run-local observer installation/import/branch controls pass before instantiation and in a real Node Worker.

Locked canonical `flock /tmp/wine-build.lock bash tools/build.sh` passes. Compiler facts verify all 162 inputs against Git `286604a35781028877adb4cce860265ae76d6d26` plus the owned loader delta. Baseline module SHA-256: `fec9d4c66700a399f9de55baad7d3e0fa962f4ff251ac6200240c16b21525f6f`. Tested candidate: `8e9167fb7b796985e0e9d387a618134826baedeb36b062e89cceeb531b667599`. Matching RegionMap: `2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`. Full canonical review enumeration covers 386 review files and their content hashes. Each original independently fetches and hashes HTTP module/map before launch; all 116 unique served entries per scope are checked against the declared Git/diagnostic/module/map sources. Published peer changes in later main commits are distinct from this pinned comparison; uncommitted foreign code is excluded.

## Original progress and next blocker

The tested postfix follows original SETUP → default destination → FileConverter → s3Demo with normal Auto/clocks/quality. Its real KERNEL32 handle is `0x7b9004`; the initial imported addresses are `0x7c962c`, `0x7c95ac`, `0x7c99a4`. The actual JNE at `0x7b33d4` has ZF 1 and falls through to `0x7b33da`. The handler bytes at `0x7b2e56` remain unchanged through the terminal capture. Ordinary decompression and import resolution now proceed. `postfix/progress-verification.json` verifies these observations.

The next actual trap is owning TID 1 at block start `0x7b570c`, with bytes:

```
8b a3 a3 76 00 00    MOV ESP,[EBX+0x76a3]
64 67 8f 06 00 00    POP dword FS:[disp16=0]
```

The PE32 address67 guard in `src/07-decoder.wat` does not admit opcode `8f`. A run-local authored control reproduces that exact sequence: guard marker `0xca5e0067`, opcode `0x8f`, unchanged ESP and FS memory because block decoding fails before execution. The equivalent address32 FS POP executes the expected store and stack advance. This explains why the reported EIP still names MOV ESP. Evidence is `next-blocker-control.json` and the synchronous `postfix/causal-5-467.json`. No speculative next repair or fourth original was attempted. A Windows reference is not needed to identify this explicit unsupported-instruction guard.

## Scope and recovery limits

The first original observer incorrectly accessed instance.exports before assignment; Worker startup fell back to the main thread and reached the prior failure without usable observations. That scope was closed and retained honestly. At 20:46:53 the coordinator explicitly revised the cap to three: failed startup, corrected narrow baseline, tested repair postfix. No subworker or fourth original ran.

All three scopes are CLOSED. Native statuses are 0, 0, 1, each no leaks, no deadline expiry, profile removed and every tracked/supervisor/watchdog/Chrome PID independently absent. Minimum free disk was 1,994,625,024 / 1,959,473,152 / 1,897,426,944 bytes; RAM admission exceeded 2.5 GB and each game held two weighted emulator locks. First two scopes have Chrome exit0/both EOF and per-host memory-release receipts. The postfix's actual fatal path closed Chrome and removed its profile, but its explicit Chrome EOF/exit and per-host memory-release receipts are **unavailable**; no such receipt is reconstructed and no cleanup is called normal Quit. No stale endpoint was contacted after failure.

Reuse the retained original ZIP (SHA-256 `f7a2c2cc25d81cf712e628597114afebf4e3a988d4f5b8d89cd6cb17bbd4f3f4`) and unchanged 81 files (57,854,015 bytes), source-assets manifest, Git plus owned source/new-test patches and retained module/map/facts. No new media/asset copies, source-tree snapshots, donor changes, deployment or external boxes were made. [Performance preparation](../perf/recipes/settlers3_demo/copy-source-8440/README.md) validates as zero runnable entries and one UNREADY preparation; no performance claim. Box ID/state/expiry/stop receipt are all null. This bounded worker publishes its tested repair and concrete remaining blocker, releases ownership and stops.
