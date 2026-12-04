# DirectSound3D GetAllParameters shared output — 2026-12-04

Guest positional audio compatibility in the Windows 98 emulator. Search of
`test/test-directsound*.js` found no equivalent public compiled-x86
GetAllParameters output into an allocated HEAP_SHARED DS3DBUFFER. Existing
`test-directsound3d-listener.js` calls private handlers for structure contracts;
the public deferred position/velocity and listener tests cover other contracts.

`test/test-directsound3d-allparams-shared.js` creates one ordinary mono PCM
secondary CTRL3D buffer through DirectSoundCreate/CreateSoundBuffer and obtains
the 3D interface through QueryInterface. It runs one immediate SetPosition
(1.25, -2.5, 3.75) and SetVelocity (-4.5, 6.25, -8.75), using literal float bits.
GetAllParameters then writes first into a linear allocation and next into a
96-byte HeapCreate(HEAP_SHARED)/HeapAlloc allocation with a 16-byte prefix and
suffix guard. Public HeapSize/HeapValidate confirm the live allocation.

All 16 DWORDs of the documented 64-byte layout are compared with literal
expected values, including size, both vectors, cone angles/orientation/volume,
distances and mode. Outputs also match byte for byte; the six changed floats
are independently decoded. Untouched fields pin the emulator's existing
compatibility defaults, not observations of native Windows initial state.
Microsoft documents the [structure layout](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee416816(v=vs.85))
and [GetAllParameters output and success result](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417963(v=vs.85)).
[SetPosition](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee417996(v=vs.85))
and [SetVelocity](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/ee418001(v=vs.85))
document immediate application; velocity does not move the position.

All 16 public x86 calls check return values, stdcall argument removal, return
stack/guard, EBX/EBP/ESI/EDI preservation and zero borrowed-span usage/overflow.
Input descriptor, format and IID remain unchanged. Finally blocks free the
shared allocation, destroy its heap, release both buffer references and device,
free every fixture allocation, verify no remaining voice/timer, and stop audio.
The original calc.exe only initializes the process; its code is never run.
No physical audio, playback, native initial-state oracle, Wine, browser or game
route is used.

No production defect was found and no production file changed. Baseline and
locked-build module SHA-256 `25ebe2c2ccc2f658c013a240263a6a381c5623703edcd607d6b27de6ebae95df`
both pass. Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes.
The same test also passes a module compiled entirely from committed source
`37f1504a00d8d220fdd75170513dd0e798f5401d`, with that commit's host-audio module
loaded in memory: SHA-256 `088c76b2ebc7716d9f03da5eddd2299098b748d2bb7d11ff73e3a619a302e280`.
This proves the test is independent of foreign deferred3D/velocity/audio WIP.
No GetCaps/GetFormat or other host implementation was rewritten.

Evidence and the committed-source recovery runner:
`scratch/runs/20261204-refill-1009-directsound3d-allparams-shared/`.
Each short emulator scope takes one available weighted flock slot and has
finite native supervision and cleanup; compile/build never wait in a slot.
No Boat box was created: box ID/state/expiry/create/stop receipt are null.
