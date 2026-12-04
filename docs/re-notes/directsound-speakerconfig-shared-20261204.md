# DirectSound GetSpeakerConfig shared DWORD

Run: `20261204-refill-1036-directsound-speakerconfig-shared`.

This is emulator game audio compatibility. The fixture never plays audio,
executes the loader calculator, benchmarks timing or uses Wine as a reference.
Coverage search found only `test/test-directsound-speaker-config.js`: injected
WAT exports calling private handlers with linear output. It does not cover
public compiled-x86 COM dispatch or an allocated HEAP_SHARED output.

The new `test/test-directsound-speakerconfig-shared.js` uses the ordinary module,
DirectSoundCreate, public COM SetSpeakerConfig slot 9 and GetSpeakerConfig slot 8.
It explicitly configures the currently supported stereo/WIDE packed DWORD
`0x00140004`. This expected value is independent of either query result.
[Microsoft documents GetSpeakerConfig](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708946(v=vs.85))
as a packed configuration/geometry DWORD with DS_OK on success;
[SetSpeakerConfig documentation](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/mt708949(v=vs.85))
documents stereo plus WIDE geometry (20 degrees). DSound.h defines stereo as 4,
WIDE as 20, and combines configuration with geometry shifted left 16 bits.
This is an emulator configuration contract, not a physical speaker oracle.

One ordinary allocation and a public HeapCreate(HEAP_SHARED)/HeapAlloc allocation
each contain a DWORD at offset 16 within 36 bytes. HeapSize/HeapValidate verify
the shared allocations. Both outputs must equal literal bytes `[4,0,20,0]`,
with all 32 surrounding guard bytes and a separate allocation unchanged.
The fixture checks HRESULT, stdcall ESP, stack guard, EBX/EBP/ESI/EDI,
zero borrowed spans/overflow, null-output failure without output mutation,
and frees both shared allocations, destroys the heap, releases the COM device,
frees every guest allocation and stops the host audio adapter.

Baseline: linear passed; allocated shared output returned `0x80070057`
(DSERR_INVALIDPARAM), with successful cleanup. GetSpeakerConfig required a
process-local affine span even for shared-heap storage. The narrow repair keeps
ordinary affine validation, admits shared authority addresses, and writes the
single DWORD through `gs32`. Shared bounds remain enforced by the heap authority.
Only `handle_IDirectSound_GetSpeakerConfig` changes; foreign 3D/audio edits and
`lib/host-audio.js` are preserved and verified by reversing only the owned change.

Candidate validation passes 16 public x86 calls, including both authorities,
null failure and complete cleanup. The original speaker-configuration regression
also passes its accepted/rejected settings and initialized/uninitialized roots.
Evidence contains the failing baseline,
passing candidate, module hashes, compiler facts, relevant Git diffs, minimal
handler patch, owned new-file patches and finite process receipts. Mandatory
build and original-regression outcomes are recorded in the run's final metadata.

The source file already contains foreign uncommitted changes. The handler repair
and its dependent new test remain uncommitted WIP, with a minimal patch retained;
this independently useful note is published alone. Apply the handler and test
patches together. No host-audio changes, game/browser route, worker, remote box,
deployment or physical audio claim belongs to this task.
