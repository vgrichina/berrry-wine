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

The original run published this note alone as `3ac1123ea`; its exact handler
repair and dependent test remained uncommitted WIP. The 15:36 successor stopped
before build or runtime because free disk was below 6,000,000,000 bytes. Its
UNKNOWN result does not invalidate the historical passing tests.

## Completion run, 17:42 assignment

`20261204-next-speakerconfig-shared-repair-1742` adopts the released handler and
test byte for byte. The independent configured DWORD oracle and failure cases
are unchanged. Microsoft GetSpeakerConfig and SetSpeakerConfig documentation
above was checked again; this remains a configuration contract for the emulated
device, without a physical speaker claim.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed. Both
canonical and compatibility modules passed the existing public fixture: 16 x86
calls each, literal `[4,0,20,0]` in linear and actual HEAP_SHARED allocations,
all buffer guards, unrelated allocation, HRESULT, stdcall, nonvolatile registers,
zero borrowed spans and cleanup. The adjacent original
`test/test-directsound-speaker-config.js` also passed. All four finite native
supervisor scopes exited zero with no tracked process leaks; emulator slots
were held only during tests, never while waiting for the build lock.

Validation used the shared working tree. Module hashes, compiler facts, relevant
binary Git diffs, the exact handler-only patch and dependent new-test patch
are retained in the completion run. A handler-only commit must include its
dependent test and this note, preserving every other DirectX/DS3D hunk.
An additional in-memory compile of Git HEAD plus only this handler repair
passed the same public fixture (16 calls). Source and module were never copied
to disk. Its exact base and input/module hashes are recorded; host JavaScript
still came from the shared working tree. This fifth finite scope also exited
zero without tracked leaks.
No host-audio edits, game/browser route, worker, remote box, deployment or Wine
reference belongs to this task. Publication and final resource cleanup are
recorded in the run's `result.json`, written last after ownership release.
