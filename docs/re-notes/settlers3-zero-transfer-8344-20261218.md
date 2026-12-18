# Settlers III consuming-transfer investigation, 8344 — incomplete

2026-12-18. The requested repair is **not established**. Two fresh original scopes reproduce scope15's terminal fault, but neither proves the exact consuming instruction or zero provenance. No emulator code changed. Gameplay, owned action and normal Quit remain unverified. Evidence: `scratch/runs/settlers3-zero-transfer-8344-20261218/`.

This is Windows 98 emulator compatibility engineering for the original demo. Main was pulled first under the Git sync lock with strict SSH. The runs use canonical Git JavaScript at `c098e3345c2c41b22721fa2f5f2eab180c6ffab4`, the matching generated RegionMap, and the published six-repair module SHA-256 `0829673caf413b483087671cf45779ccfae446f1edaea9497ef9d91e4c4d3f84`. That module's publication integration is recorded in the [8248 note](settlers3-live-fault-8248-20261218.md). Foreign CPU/FPU/uop/host WIP was excluded, including concurrent host-transport edits. No six-fix work was repeated.

## First scope: normal tiers, exact fault reproduced

`diagnostic/` ran 19:25:05–19:26:06 UTC. The unchanged original SETUP route accepted the DirectX notice, Welcome and default destination, then launched FileConverter and s3Demo. Chrome was explicitly `/opt/google/chrome/chrome`, with Threads, Auto slices, normal clocks and default quality. Two emulator locks and finite native supervision bounded the process tree. RAM admission exceeded 2.5 GB; the 1,550,000,000-byte disk guard sampled a minimum of 1,688,338,432 bytes.

The run-local owning-CPU observer enabled only the existing terminal-transfer recorder, with block tracing off. Existing exception imports copied bounded registers, live code, stack and SEH metadata. No guest memory, return slot, clock, exception behavior or execution-tier policy was changed.

After the two known architectural #UDs, the terminal capture validates the original PE and reports TID1, EIP `0`, previous EIP `2`, previous-previous EIP `0x7b6b40`, ESP `0x5f59010`, EAX `0x7b6b26`, ESI `0x7500008`. This reproduces the [predecessor scope15](settlers3-live-fault-8248-20261218.md) signature. The live span includes RET at `0x7b6b40`. All eight terminal-transfer fields are zero: the existing recorder did not furnish a valid consuming-transfer record. This is not proof of a RET consuming zero.

The expanded stack span starts at ESP−32. Its word at ESP−4 is `2`. This is a post-fault observation, not an instruction-time load; it does not prove which instruction consumed that word or which earlier instruction wrote it. The initial board observation of this word must retain that limitation.

## Second scope: late narrow control

`control/` ran 19:26:45–19:28:10 UTC. It used the same original files, module, canonical sources and ordinary route. Tracing remained off until the owning CPU's second known #UD at `0x7b2ffc`; only then did the observer arm the existing `0x7b6800..0x7b6c00` block-entry range. It kept the last 256 copied records and disarmed after 1,024 callbacks. The earlier broad 8-million-callback recipe from [8312](settlers3-zero-transfer-8312-20261218.md) was not used. No initial wrapped-ECX loop was observed in either new scope.

The cap was reached **before** the final consumer. Its retained records are numbers 769–1024, not the terminal 256 transfers. That cap was inadequate for instruction-time provenance at the requested fault. The later terminal capture nevertheless reproduces the exact first-scope EIP/ESP/predecessor signature and again has eight zero terminal fields. This establishes reproduction under this late observer; it does not establish that tracing preserved every intermediate state or identify a tier defect. The disk minimum was 1,616,023,552 bytes and the unchanged guard did not fire.

The ring captures repeated entries to `0x7b69bd` at record numbers 802, 869, 936 and 1003, with ESP respectively `0x74ff83c`, `0x74ff824`, `0x74ff80c`, `0x74ff7f4`: a 24-byte decline per observed recurrence. The live code traverses the loader/error-resolution path and calls its register-saving helper at `0x7b6ac3`. The retained helper tail patches a relative jump at `0x7b6c00` before restoring registers and reaching an import thunk. The current trace-code reconstruction has a jump to `0x7500008`; this reconstruction combines overlapping live captures and is not one coherent terminal memory snapshot.

Static original PE bytes label IAT slots at `0x7b8961/65/69` as GetProcAddress/GetModuleHandleA/LoadLibraryA and nearby strings as MessageBoxA, USER32.DLL and `PECRYPT32: LOADER ERROR!`. These labels interpret the captured code layout only. Those strings and live import-slot contents were not captured in the owning CPU at the first failing call. Consequently the first actual failed API, its live arguments, and the cause of the recurring loader-error route remain unproved. No missing DLL, thunk-hook incompatibility, SEH defect or decoder repair is asserted from static labels.

## Synthetic controls and the remaining boundary

`probe-ret.cjs` loads a generated PE and executes generated RETs with targets 2, 0 and 4 on the exact retained module. Target 2 traps in the zero-entry handler with EIP **2**, target 4 with EIP **4**; target 0 returns to the host with an exact terminal RET record. Thus a plain RET-to-2 does not by itself reproduce the original's later EIP0. The control neither establishes an original consuming RET nor justifies accepting RET0 as successful game exit.

`probe-helper.cjs` uses a generated PE with three real KERNEL32 imports and reconstructs the captured register-saving helper in synthetic memory. Direct and helper-mediated GetModuleHandleA(USER32.DLL) both return the same nonzero handle, with the expected one-word difference in stack cleanup. The helper is therefore not a sufficient reproducer of the original failure in this control. No original game entry runs in either synthetic fixture. `verify.cjs` asserts these results; they are controls, not a baselineFAIL/fixedPASS repair pair.

The exact terminal consumer and zero provenance remain **UNKNOWN**. No core file was claimed or changed, because the required causal baseline was not obtained. There is no new locked-build or repair-regression PASS claim. Two diagnostic scopes used the authorized normal diagnosis and justified control; the third scope was reserved for a tested postfix and left unused. No further original run is authorized by this completed bounded task. A later separately authorized investigation needs instruction-time observation at the final consumer and the first actual failing loader API, rather than replaying this exhausted ring or treating a post-fault predecessor as provenance.

## Closure and recovery

Both original scopes failed and are closed. Native supervision reports exit 1, no leaks; independent `/proc` checks find no live owned processes, including each supervisor and all 26 tracked descendants. Both temporary Chrome profiles were removed. Chrome's own exit code/stdout/stderr EOF and complete host-retirement receipts were not retained on the failure path, so those are unverified. No failed endpoint was contacted again. Setup/converter/teardown ExitProcess0 records do not establish normal game Quit.

All 81 original source files, totalling 57,854,015 bytes, match the predecessor's SHA-256/size manifest after both scopes. Recovery uses the existing package and `scratch/runs/settlers3-live-8248-20261218/source-assets.json` plus its retained `imm.wasm`; do not copy media or contact retired endpoints. Run-local prepare scripts, canonical source-use manifests, served hashes, native receipts, unique live code/stack captures and synthetic inputs remain in this run. No source-tree archive, installed-state export, WASNAP or WARP was created.

[Performance preparation](../perf/recipes/settlers3_demo/zero-transfer-8344/README.md) remains UNREADY: zero runnable entries, one preparation. No performance number or benchmark box exists; box ID, state, expiry and stop receipt are all null.
