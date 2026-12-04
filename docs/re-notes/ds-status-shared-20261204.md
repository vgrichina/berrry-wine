# DirectSound stopped GetStatus shared output, 2026-12-04

Wine Assembly Windows 98 emulator game/API compatibility. The fixture uses
emulated guest calls, never real-user input. No game, browser or audio device
is started.

Existing public natural-stop coverage checks GetStatus after playback through
ordinary output. Existing buffer-format, looping and volume/pan tests cover
other status transitions. The allocated shared GetCaps and GetFrequency tests
provided equivalent fixture patterns; no stopped GetStatus comparison using
HeapCreate(HEAP_SHARED)/HeapAlloc was found before authoring this test.

`test/test-ds-status-shared-output.js` loads an authored PE process, resolves
DirectSoundCreate through public LoadLibraryA/GetProcAddress, and creates one
16-byte mono PCM8000/16-bit secondary buffer. It never calls Play or advances
a clock. Public compiled-x86 COM slot 9 returns DS_OK and independent literal
DWORD zero in both linear and actual allocated HEAP_SHARED output. Each
destination passes the literal check before equality comparison. No defect
was reproduced. Production remained read-only; no GetStatus ownership claim
or repair was made. GetFrequency and all foreign WIP were preserved.

Both queries pass complete 64-byte active and inactive allocation guards,
an unrelated 73-byte shared allocation guard, full guarded format and
descriptor checks, the complete 4096-byte call stack, exact stdcall cleanup,
EBX/EBP/ESI/EDI preservation, and zero borrowed spans/overflows. Final COM
Release, shared HeapFree/HeapDestroy, DLL unload and guest allocation cleanup
pass. Playback, host playing-state queries and clock access fail immediately
if invoked; their observed count is zero. The fixture passes 33 public calls.

Evidence: `scratch/runs/20261204-refill-1200-ds-status-shared/`. The mandatory
locked build passes. The exact retained canonical module is SHA-256
`4009893de2601f01d6e36fcea021d0b77f1dbff2cd553314c9755fd1b88a2a55`.
Existing public shared GetCaps (12 calls) and public natural-stop (26 calls)
tests pass on that same module. The latter is a separate original regression
test that plays audio through its inert deterministic tap; the new stopped
fixture never plays. Twenty relevant status, COM, scalar-write and heap
functions match the recorded build HEAD. Compiler facts, relevant source and
runtime diffs, own new-file patches, logs and finite process receipts are
retained. Two source parts changed elsewhere after capture; the input audit
records these mismatches without relabeling the tested module.

Initial evidence setup exceeded git show's default output buffer, before
runtime. Its incomplete shell then attempted a missing script (exit 127).
A fresh scope passed the canonical fixture but failed to open the optional
compatibility module before instantiation. Compatibility capture encountered
a lock timeout and then correctly refused a changed canonical identity after
a foreign rebuild. No compatibility-module result is claimed. These setup
failures and closed process receipts are retained; original regressions ran
in a fresh finite scope.

Reproduce with `node test/test-ds-status-shared-output.js MODULE.wasm` while
holding any free `/tmp/wine-emu-slot-{1,2,3}.lock`. This establishes only one
stopped secondary buffer's output, HRESULT, ABI and lifetime contract; no
playback, timing, audible output or game compatibility claim follows.
No Boat box was created: box ID/state/expiry/create/stop receipt are null.
