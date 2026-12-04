# DirectSound3D GetVelocity shared output — 2026-12-04

No defect reproduced in the requested immediate getter. Production stayed
read-only. This is Windows 98 emulator game/API compatibility work.

Existing `test-directsound3d-deferred-velocity.js` covers immediate/deferred
linear reads, while `test-directsound3d-allparams-shared.js` reads a structure.
Neither supplies the requested exact getter into an allocated shared heap.

`test/test-ds3d-velocity-shared-output.js` loads an authored PE process without
running an application. Public LoadLibraryA/GetProcAddress resolves
DirectSoundCreate; one stopped 16-byte mono PCM CTRL3D secondary buffer is
created (8000 Hz, 16 bits), then public QueryInterface obtains its 3D interface.
Compiled x86 calls SetVelocity slot 20 once with immediate (1.25,-2.5,3.75),
then GetVelocity slot 11 once into linear memory and once into actual
HeapCreate(HEAP_SHARED)/HeapAlloc memory. Each output independently must equal
literal little-endian bytes `0000a03f000020c000007040`, with DS_OK. There is no
AllParameters substitute, Play, clock advancement or browser/game boot.

Checks cover full 64-byte active and inactive output allocations, an unrelated
73-byte shared allocation, full 48-byte format/descriptor/IID inputs and the
interface output allocation. Every public call checks the full 4096-byte stack
and 128-byte caller code, stdcall cleanup, EBX/EBP/ESI/EDI, and span cursor and
overflow. Getters preserve full active/pending spatial state and stopped voice
state. Cleanup checks COM references, shared allocations, heap, DLLs, guest
allocations, voices, timers and worklet slots. Playback/clock hooks reject calls.

Evidence: `scratch/runs/20261204-refill-1226-ds3d-velocity-shared/`.
The retained committed module from run `20261204-refill-1212-ds3d-mode-shared`
was reused without a redundant module copy: SHA-256
`a594d25dd5138ecbe5cba232c5b5035742978f859d752a646f9596cb75005509`, compiled
from commit `20983c83c7e248d22aa6c4821014df211b82cecd`. Its retained input
manifest is referenced and copied as metadata. An in-memory loader reads the
harness, fixture helper and host JS/JSON from that commit. The new exact getter
test passes independently of foreign WIP: 38 public calls, two queries, full
guards/ABI/spans/cleanup, zero playback/clock calls. Existing shared
AllParameters regression also passes (16 calls) on that module with current
host code.

The existing uncommitted deferred-velocity test fails on that older committed
module after SetVelocity(DEFERRED): the committed value becomes (4,5,-6).
This is a distinct deferred-setting limitation, outside this immediate getter
task; its failed scope was closed and not retried. No native Windows reference
behavior, deferred correctness, playback or game compatibility is claimed.

The first mandatory locked build was interrupted by the disk guard at
6,434,230,272 free bytes, below 6 GiB; its receipt records no tracked leaks.
Free space recovered, but the second build scope also stopped at the disk
threshold (6,436,495,360 bytes) while waiting for the lock; its build log is
empty and its receipt records no tracked leaks. No mandatory build completed.
The new test remains uncommitted because that prerequisite is unavailable
within this bounded task. Only this independent investigation note is
committed/published. Reverse-checked own-file patches retain the fixture.
No build success is inferred from either interrupted scope.

No boxes were created: box ID/state/expiry/create/stop receipt are null.
Evidence stays outside Git, including exact relevant source diffs, own-file
patches and test receipts. Foreign WIP was preserved.
