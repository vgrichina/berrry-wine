# DirectSound GetFrequency allocated shared output, 2026-12-04

Wine Assembly Windows 98 emulator game/API compatibility. This fixture uses
emulated guest calls, never real-user input. No game, browser, physical audio,
Play call, or audio clock is involved.

Existing `test/test-directsound-frequency.js` covers ordinary output and a
sparse page-boundary DWORD through a test dispatch wrapper. The public COM
`test/test-directsound-frequency-original.js` checks ordinary output during
inert worklet playback. Neither allocates GetFrequency output with
HeapCreate(HEAP_SHARED)/HeapAlloc. No equivalent allocated shared fixture was
found before authoring `test/test-ds-frequency-shared-output.js`.

The new fixture loads an authored PE process and resolves DirectSoundCreate
from dsound.dll with public LoadLibraryA/GetProcAddress calls. It creates one
16-byte mono PCM8000/16-bit secondary buffer with CTRLFREQUENCY, then calls
SetFrequency(16000). GetFrequency returns DS_OK and literal DWORD 16000 in
both a process-linear allocation and an actual allocated HEAP_SHARED block.
Each result is checked against the independent literal before comparing them.
No defect was reproduced; production remains read-only and no getter claim
or repair was needed. The getter already writes through gs32.

Checks include each complete 64-byte active and inactive output allocation,
an unrelated 73-byte shared block, complete guarded format/descriptor inputs,
the 4096-byte call stack, exact stdcall cleanup, EBX/EBP/ESI/EDI preservation,
zero borrowed spans and overflows, and NULL-output E_INVALIDARG without output
writes. Device and buffer AddRef/Release controls retain a usable reference;
final Release returns zero. All shared allocations, the heap, DLL references,
and guest allocations are released. Playback creation, rate publication to a
voice, and audio clock access fail immediately if invoked; their count is zero.

Run evidence: `scratch/runs/20261204-refill-1150-ds-frequency-shared/`.
The normal and compatibility modules each pass two queries and 35 public x86
calls. The existing public GetCaps shared-output test also passes (12 calls),
without playback. Retained compiler facts match all 152 source inputs at the
initial and final captures; 21 relevant frequency, COM, scalar-write and heap functions
match HEAD despite unrelated shared-tree edits. Evidence retains the exact
modules, relevant binary Git diff, compiler facts, owned new-file patches,
runtime hashes and finite process receipts.

Initial mandatory locked build failed at the foreign lib/storage.js:host-file
callback-census hash while its owner edited profile-string output. No foreign
file was changed here. A second build failed on its review anchor; the owner
then supplied a separate valid review. The final mandatory locked build passes,
including the build budget. The focused normal/compatibility fixtures and
existing GetCaps control pass again on that captured final module. The initial capture helper also
looked for HeapSize in the wrong source part; that metadata-only error was
corrected before the complete input/function audit. No emulator ran in that
failed capture scope. These failures are retained in their original logs.

Reproduce with `node test/test-ds-frequency-shared-output.js MODULE.wasm`,
holding any free `/tmp/wine-emu-slot-{1,2,3}.lock`; the test defaults to
`build/wine-assembly.wasm`. Build with
`flock /tmp/wine-build.lock bash tools/build.sh` before committing tests.
This establishes one inactive buffer's getter output, HRESULT and COM lifetime
contract only; it makes no playback, timing or game-compatibility claim.
No Boat box was created: box ID/state/expiry/create/stop receipt are all null.
