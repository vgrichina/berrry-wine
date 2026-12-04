# DirectSound GetCurrentPosition shared outputs

Run: `20261204-refill-directsound-shared-position-output`.

No output defect was demonstrated. The existing public handler writes each
optional cursor DWORD with `gs32`, whose shared-address branch uses the shared
heap authority. Its exact function body matched HEAD during this investigation;
no production changes or handler ownership were needed.

The existing SetCurrentPosition test covers stopped, looping and one-shot cursor
behavior through private handler exports. Public natural-stop and Lock-contract
tests use linear or sparse guest outputs, rather than genuinely allocated
HEAP_SHARED cursor cells. The new
`test/test-directsound-shared-position-output.js` adds that missing public x86
COM case with the production host audio imports.

The fixture publicly creates a secondary buffer, fills exactly 64 mono8 PCM
bytes through Lock/Unlock, and allocates two 24-byte output areas using
HeapCreate(HEAP_SHARED)/HeapAlloc. HeapSize and HeapValidate verify the live
allocations. Fourteen GetCurrentPosition calls compare linear, shared, mixed,
and optional NULL outputs: stopped position 16 reports exactly `[16,31]`, and
Play from 48 followed by Stop after five synthetic milliseconds freezes exactly
`[53,4]`, including write-cursor wrap. Every output is checked byte for byte,
including twenty guard bytes and all untouched allocations. Every public call
checks HRESULT/return value, stdcall stack cleanup, preserved EBX/EBP/ESI/EDI,
finite x86 return and zero retained guest spans. Both buffers of shared storage,
the shared heap, DirectSound buffer and root are freed; no voices or notification
timer remain. No audio device or worklet executes. This establishes emulator
output compatibility, without changing audio timing or claiming audible output.

Validation passed:

- New public regression: 35 calls, 14 cursor queries.
- Existing public Lock contract: 717 checks.
- Existing public natural-stop test: 26 calls, exact 64 consumed PCM bytes.
- Existing SetCurrentPosition regression: stopped, one-shot and looping paths.
- Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` and test-tier check.

The first three runtime scopes used retained module SHA-256
`7118b4dbc2a5414e52d8f38bb90ef3f749e15919e2e87e75b25e871579de8750`;
the SetCurrentPosition test compiled its existing extra-WAT harness. Each scope
was finite, supervised and held one available emulator flock slot. Logs,
receipts, relevant dirty Git diff, new-file patches, handler comparison and
tested module are retained in the ignored run folder. Existing deferred3D,
DirectInput, MCI and host-audio changes were preserved. No production repair
patch exists because no repair was justified.
