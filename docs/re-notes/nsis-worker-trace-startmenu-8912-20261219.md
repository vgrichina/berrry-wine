# NSIS Worker observer and Start Menu boundary, bounded8912 — 2026-12-19

**Browser/production Worker preflight PASS. Start Menu repair NOT established.**
One fresh genuine Rival Ball installer reached its default Start Menu page.
The working observer recorded the owning TID and the actual loader request,
but not its final return. The scope then received SIGTERM from an unidentified
sender. No documented API mismatch was proved, no production change was made,
and the reserved repaired-original run was not used.

Evidence: `scratch/runs/nsis-worker-trace-startmenu-8912-20261219/`.
Earlier closed investigations remain separate:
[8888](nsis-shared-trace-startmenu-8888-20261219.md),
[8848](nsis-startmenu-api-cause-8848-20261219.md),
[Rival Ball 8824](rival-ball-installed-first-board-8824-20261219.md), and
[DX-Ball 2 8816](dxball2-installed-first-board-8816-20261219.md).

## Executed preflight and coherent module

The retained ignored observer and small helpers were copied into this task's
own run before modification. Parent scripts were read-only and never invoked.
The observer copies its existing bounded emulator-owned public API-name view
using `new Uint8Array(sharedView)` before decoding. It does not use
SharedArrayBuffer.slice or read proprietary code/data for diagnostics.

Node **24.18.1** passed the existing shared/ordinary WebAssembly.Memory controls.
Actual **Chrome 151.0.7922.108** independently confirmed that the shared baseline
throws TypeError while the ordinary baseline decodes, and that the copy fixes
offset, length, zero length, embedded NUL, 256-byte truncation and mutation
isolation. Synthetic nested/interleaved controls verified per-instance/TID/
sequence pairing and exact original hook receiver, arguments, call count and
returned values. Diagnostic arguments are stripped before forwarding the
original `h.log` and `h.log_api_exit` calls.

The already-authored public kernel32 PE ran through the real production browser
Worker path, with threads enabled and shared memory. TID 1 returned GetLastError
33 and TID 2 returned 44, each with a unique matching entry. There were **138
records** without suppression. This proves these public fixture operations
and observer transport; it does not prove asynchronous loader or guest callback
completion. Preflight native exit0/no leaks, normal Chrome exit0/drained/ACK,
forced guest retirement and memory release, profile removal and absent tracked
PIDs are retained separately in `preflight/`.

The old 55279/8824 module was not presented as current. A new complete canonical
Git build at `d30e0a770c33463ff897ac25d522845ce2983581` passed
`flock /tmp/wine-build.lock bash tools/build.sh` with owned Node24 source-view
helpers, excluding foreign WIP. Inside the build lock, all **163** compiler
inputs, compiler/build fingerprints, module, map and facts verified. The module
is **2,914,846 bytes**, SHA-256
`b59372cbd7f7279131713bb20012b28349b3f7ca6f7d151f144d40cff833a693`.
HTTP receipts identify the actual served module/map and diagnostic RPC bytes.
A final locked provenance check also passed against published
`492a8db0b4c8a4df601c4952b43af97d50edb9a3`.

## Genuine diagnostic and exact remaining contract boundary

The sole package was the existing parent8800 `Rival Ball Demo Install.exe`,
**6,144,240 bytes**, SHA-256
`451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf`.
Acquisition bodies, complete 41-member manifest, integrity receipt, public
README/licence and historical module/map/facts pins were checked read-only.
No package download, asset copy or parent-helper rewrite occurred.

The fresh original queue began **02:37:03.398 UTC**, with a separate absolute
600-second admission deadline. It admitted immediately, using all three
existing emulator locks below 2.2 GB. Startup disk/RAM and runtime/owner floors
were retained. Explicit Chrome used a new disk-backed profile and threaded
execution. Ordinary Welcome/default Enter, licence agreement, unchanged
components and unchanged `C:\Program Files\LDA Games\Rival Ball` led to the
blank/stale Start Menu page. The attempted mouse click did not advance Welcome;
the subsequent balanced Enter did. All later navigation used balanced keys.
No installer defaults, shortcuts, renderer or settings were changed.

During unpacking, at 4,642 records and **zero suppression**, the selected trace
set explicitly omitted frequent I/O/pump APIs to preserve a bounded loader/
dialog/callback trace. `trace-selection.json` lists those omissions. They never
mean that an omitted API did not execute. The retained original log contains
**5,104 selected records / 2,552 paired handler exits**, below its 40,000-record
cap, with no observer exception. `api-boundary.json` records:

- **02:38:50.786 UTC**, instance 1, **TID 1**, sequence **43882**:
  `LoadLibraryExA(namePointer, 0, 8)` entry.
- The existing host trace identifies the same boundary as
  `has_dll_file("C:\WINDOWS\TEMP\nst3.tmp\StartMenu.dll") => 1`.
- **02:38:50.788 UTC**, matching handler exit: **EAX 0, yield 5**.
  This is a loader-service yield, **not a completed LoadLibrary return**.
- No subsequent GetProcAddress entry appears in the retained selected trace.
  Later host samples reached empty-message yield15, while Start Menu remained
  unusable. Neither observation establishes the load's final result.

The first unresolved contract is therefore the **completion of that actual
TID 1 StartMenu.dll LoadLibraryExA request**: its final HMODULE/NULL result and
LastError, loader initialization outcome, and whether export resolution should
follow. Those values remain **UNKNOWN**. No absent call is relabeled a failed
call. In particular, handler-exit logging can precede callback completion even
when its yield field is zero; CreateDialog/CallWindowProc handler metadata is
not certified as a final callback return.

Public upstream NSIS 3.01 v301, commit
`6bfeb7c879212a7c91cc467a26e54de20f7e46f7`, remains a contract lead only;
equivalence to this package's DLL is **UNKNOWN**. Pending real Windows VM
requests **6228/6230/6242/6243** remain necessary for the native comparison.
No Wine result or guessed undocumented native behavior substitutes for them.
There is no causal public-x86 baseline-FAIL/fixed-PASS repair pair to publish.

## Abnormal closure and limits

At **02:39:45 UTC**, native supervision received SIGTERM; its receipt identifies
an incoming signal but not the sender. Native exit **143**, no tracked leaks;
Chrome ended **SIGKILL**, with drained streams and **non-normal** closure.
The disk guard did not trigger: sampled minimum **1,972,142,080 bytes**.
All **29** tracked/receiver PIDs are absent and the owned profile was removed.
Normal installer exit, cooperative guest retirement and guest memory-release
acknowledgment were **not observed** in this original scope; OS process memory
was reclaimed. This differs from the normally closed authored preflight.

The subsequent metadata helper refused the closed marker **before connecting**.
No closed endpoint was contacted, scope reopened, admission extended or
unchanged second original run. The second original stays unused because no
tested causal repair exists. This trace narrows the earlier page-only evidence
to a real loader entry and owning thread; it does not establish a loader bug.

The licence's no-reverse-engineering restriction was respected: ordinary UI
and public host/API metadata only, for Windows 98 emulator compatibility, not
real input capture or security research. No proprietary installer/game/DLL
inspection, disassembly, guest dump, patch, seed, silent/extracted launch,
bypass, forced return, settings change or renderer change occurred.

Installation/Finish/shortcut, offline board, paddle/ball/brick/score and normal
Quit remain **UNTESTED**. Performance is **UNREADY**, one preparation and zero
measurements; perf-suite validates preparation and refuses measurement. No
eligible gameplay window, snapshot, WARP, CPU/FPS claim or external box exists;
box ID/state/expiry/stop receipt are all null. Foreign WIP and protected maps,
patches, RAW donors and frozen scopes were preserved. Recover source from the
recorded Git base; the retained foreign diff is excluded evidence, not adopted
code. Retain the tested module/map/facts, small helpers, logs and selected
captures. `result.json` is written last after publication and Telegram delivery.
