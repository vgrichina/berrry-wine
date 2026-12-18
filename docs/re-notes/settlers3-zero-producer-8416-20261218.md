# Settlers III first zero-code writer, 8416

2026-12-18. **Unresolved; no emulator repair published.** The first observed transition of the two watched live code spans to zeros is a guest byte-copy writer at `0x7b378e`, before the eighth invalid VirtualFree. The subsequent architectural exception is ACCESS_VIOLATION (`0xc0000005`), followed by exceptions in the erased handler. Why the copy produces zeros and the exact transfer to EIP 0 remain unknown. Gameplay, owned action and normal Quit remain unproved. Evidence: `scratch/runs/settlers3-zero-producer-8416-20261218/`.

This is Windows 98 emulator compatibility engineering. Guest disassembly and installer input establish what the emulator must implement for the original demo. The [8392 VirtualFree validation](settlers3-virtualfree-8392-20261218.md), [8368 relative-JMP repair](settlers3-loader-api-8368-20261218.md), and [8248 decoder/SEH repairs](settlers3-live-fault-8248-20261218.md) remain unchanged. No guest patch, fabricated exception/return, forced API success, GlobalFree reinterpretation, clock change, seeded state, Wine or download was used. No production source or tracked test was edited; foreign host/FPU/uop/allocator work and protected helpers were preserved.

## First live-to-zero transition

The corrected control arms the existing native store watcher at entry to the first VirtualAlloc with size `0xd600`, before all eight probe allocations. It watches `[0x7b31fe,0x7b325e)` and `[0x7b2e36,0x7b2e96)`. Existing narrow EIP callbacks compare only the latest owning-CPU state; there is no block-history ring. Full copies are emitted only for API/exception boundaries and a changed watched span. The diagnostic uses the actual endpoint's imported memory, exported guest_to_wasm translations and guest_read8, the same `$gl8` read path used by decoder fetches. Its observation mode changes execution granularity; it does not change guest bytes or clock policy.

Endpoint 5, slot 0, guest TID 1 emits 159 consecutive causal records with no sequence gaps or observer errors. Sequence 130 captures the only watched code transition, between EIP `0x7b378e` and `0x7b3790`:

| State | Before | After |
| --- | --- | --- |
| ESI | `0x8490000` | `0x8490bc7` |
| EDI | `0x7b26dc` | `0x7b32a3` |
| ECX | `3015` (`0xbc7`) | `0` |
| ESP | `0x74ff870` | `0x74ff870` |
| Bytes at `0x7b321e` | `52 eb 01 ff` | zero |
| Bytes at `0x7b2e56` | `8b ec 8b 45` | zero |

Each complete 96-byte watched span becomes zero. The native store receipts independently report **96 completed one-byte writes per span**, writer PC `0x7b378e`, host-writer flag 0, no overflow and no invalidation. The last written addresses are `0x7b325d` and `0x7b2e95`. Guest translations remain identical; raw mapped reads and fetch-path reads agree before and after. Image base `0x400000`, guest backing base 73728, the MZ header, 512 MB imported memory and owning CPU identity remain stable. This is a real guest code overwrite before teardown, rather than a read of another CPU or released mapping.

Register changes and two-byte instruction length are consistent with REP MOVSB copying 3015 bytes from `0x8490000` to `0x7b26dc`. **The writer's opcode bytes and source-buffer bytes were not captured**, so that mnemonic and the reason its source yields zeros are not independently proved. Receipts establish the actual byte-store producer of the watched zeros. They do not establish the upstream compressed-data/decompression defect.

All eight actual VirtualFree calls still return FALSE for `(allocation,0xd600,2)`. The eighth free is sequences 131–132, after the overwrite at 130. Therefore this final invalid free is not the zero-byte producer. No deallocation-error dialog appears in the captured continuation.

## Actual exception and raw SEH changes

Sequence 133 captures EIP `0x7b321e`, ESP `0x74ff878`, EAX 0, and previous EIP `0x7b3cfd` at instruction observation granularity. The synchronous exception import's next words are **`0xc0000005`, `0x7b321e`**. Zero instruction bytes are not exception code zero. The zero-entry decoder path interprets `00 00` as ADD [EAX],AL and raises AV for unmapped EAX 0.

The next fault is in erased guest handler `0x7b2e56`, ESP `0x74ff53c`, also AV. Before dispatch, FS:[0] names `0x74ff96c`; at the handler fault it names newly constructed registration `0x74ff550`, linked to `0x74ff96c`, with emulator raw-SEH continuation `0x7504600`. The stack contains return `0x75045f8`, EXCEPTION_RECORD pointer `0x74ff55c`, establisher `0x74fffd0`, CONTEXT pointer `0x74ff5ac`, and zero dispatcher argument. The record contains AV and exception address `0x7b321e`. The following recursion creates registration `0x74ff214`, record `0x74ff220`, CONTEXT pointer `0x74ff270`, and exception address `0x7b2e56`. Eight retained handler-fault samples descend **828 bytes (`0x33c`) per frame**. Both code spans remain zero with unchanged translations and matching fetch/raw bytes throughout.

These stack and registration changes match the existing raw-SEH dispatch construction. Complete saved CONTEXT bytes and the original handler-selection walk were not captured, so this is not a proof of every context field or handler-chain decision. The two earlier expected illegal-instruction exceptions at `0x7b2efe` and `0x7b2ffc` were recorded separately with code `0xc000001d` while handler code was live.

At 20:22:56.479 the host logs `Program exited (worker)`, last block `0x7b2e56`, ESP `0x5c21e00`. That current host.js branch requires a worker reply with EIP 0 and yield 0. No original-game synchronous terminal import or ExitProcess/ExitThread API appears in the captured sequence. Two ExitProcess0 messages follow 78 ms later during host cleanup. **The instruction or internal state transition that produced EIP 0 is unknown**: terminal-transfer recording was not armed. This is neither proof of real guest ExitProcess/ExitThread nor normal Quit.

## Controls, original scopes and closure

Locked canonical build passes at Git `e7075f55e6631d0d9193acb472ceeb4f04bb11ff`, using Node 24.18.1. All 162 compiler input hashes match that Git view; uncommitted foreign code is excluded. Retained module SHA-256 is `fec9d4c66700a399f9de55baad7d3e0fa962f4ff251ac6200240c16b21525f6f`; matching RegionMap SHA-256 is `2fb85bf97f356ecf817b7c3e691f8c33ac647ae43dcdcf5092944e19a9715ddd`. Both finite scopes independently fetch and verify HTTP module/map hashes before ordinary SETUP execution. Current pinned Git JS, canonical module and matching map are coherent apart from documented run-local observation imports.

Fourteen controls pass: all six prior decoder/raw-SEH regressions, self-modifying relative JMP, the full same-block SMC matrix, VirtualFree operation validation, decommit zero/unmapping, unhandled-SEH termination, continue execution, and an authored REP MOVSB observation control. The authored control copies zeros and a nonzero pattern, armed/unarmed, and checks all 3015 bytes, register advancement, unchanged translations, fetch/raw equality and the exact two 96-write PC receipts. Its first harness attempt called a nonexistent disarm export; the corrected attempt uses the existing zero-span arm operation and passes. Both logs are retained. These are controls, **not an authored baselineFAIL/fixedPASS repair pair**.

Original scope 1 ran 20:18:35–20:21:22. Its watcher armed too early at initial allocation 19, made the initial decrypt loop slow, and did not reach the eight probes. It was deliberately stopped and remains inconclusive, with forced guest retirement. Corrected scope 2 ran 20:21:52–20:24:00 and reproduced the code overwrite and recursive fault, then the game self-retired prematurely. No tested repair was established; the third allowed original scope was not used and no postfix is claimed.

Both scopes use `/opt/google/chrome/chrome`, normal Threads/Auto/clocks/quality and the ordinary DirectX notice → SETUP Welcome → default destination → FileConverter → s3Demo route. All 81 original source files, 57,854,015 bytes, still match retained `source-assets.json`. Both scopes close with native exit 0/no leaks, Chrome exit 0/both EOFs, profile removal and all four host memories released. Every tracked owned PID is independently absent. Minimum free disk was 1,946,296,320 and 2,146,836,480 bytes respectively; admission passed the RAM guard and each original held two weighted emulator locks. No stale endpoint was contacted after closure. Native cleanup 0 is separate from failed guest behavior.

Recover from the existing package and Git, retained module/map/facts, run-local observer and preparation scripts. No media or source-tree copy, gameplay snapshot, WARP or deployment was created; cold donors and recovery maps remain untouched. [Performance preparation](../perf/recipes/settlers3_demo/zero-producer-8416/README.md) is UNREADY with zero runnable entries and one preparation. No performance number or external box: ID, state, expiry and stop receipt are all null. This bounded worker publishes diagnosis only, releases its files and stops with the requested repair unresolved.
