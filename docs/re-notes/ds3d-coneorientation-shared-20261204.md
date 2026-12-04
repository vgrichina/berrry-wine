# DirectSound3D GetConeOrientation shared output — 2026-12-04

No defect reproduced. Production remained read-only; no function ownership was
claimed. This is Windows 98 emulator game/API compatibility work.

Inspection found no equivalent public actual-allocated-shared getter test.
`test-directsound3d-deferred-cone.js` exercises setter/commit behavior and panner
state, while the existing shared GetCaps/GetFormat and frequency tests exercise
other getters. GetAllParameters does not substitute for this getter.

`test/test-ds3d-coneorientation-shared-output.js` initializes an authored PE,
loads kernel32/dsound through public exports, creates one 16-byte mono PCM8000
CTRL3D secondary buffer, and obtains IDirectSound3DBuffer with QueryInterface.
SetConeOrientation (slot 14, DS3D_IMMEDIATE) receives literal IEEE-754 words for
`(1.25, -2.5, 3.75)`. GetConeOrientation (slot 5) then writes into an ordinary
allocation and an actual HeapCreate(HEAP_SHARED)/HeapAlloc allocation. Both
independently match the exact 12 bytes `0000a03f000020c000007040`, with DS_OK.

Each query verifies the complete 64-byte active and inactive allocations, a
73-byte unrelated shared allocation, and all 48 bytes of each format,
descriptor and IID allocation. Every public call checks the complete 4096-byte
stack image, stdcall ESP, EBX/EBP/ESI/EDI, zero borrowed-span bytes and no span
overflow. Host observations only check preservation/inactivity; they do not
supply expected getter bytes. All spatial and pendingSpatial state is preserved
across queries. No Play or clock advance occurs; playback/stream and audio-clock
seams fail if called. COM references, heap blocks/heap, DLL acquisitions and
guest allocations are released; no voices, notification timer or worklet slots
remain. Each new-fixture run passes two queries and 38 public calls.

Evidence: `scratch/runs/20261204-refill-1205-ds3d-coneorientation-shared/`.

- Mandatory `flock /tmp/wine-build.lock bash tools/build.sh`: PASS; all 152
  captured compiler inputs matched the build facts before module retention.
- New fixture: PASS on canonical module SHA-256
  `7eb394088e1e50df505d5ef81655e5be6de117aba3316ae52312124917e4ae5a`
  and compatibility module
  `5eaa1be4b5877678e10a13a712323053b77645ad4da64dc4be9f8803db5208c4`.
- Existing deferred-cone fixture: PASS, 28 calls, using the retained canonical
  module; its AudioContext adapter stays at currentTime 0.
- Independence check: PASS with all 152 source inputs and loaded lib modules
  read from committed revision `01238e156d84489f846773723f0b987c067306d0`.
  Module SHA-256:
  `a594d25dd5138ecbe5cba232c5b5035742978f859d752a646f9596cb75005509`.

The run retains exact modules, source hashes and binary diff, committed-source
isolation recipe, new-file patches, logs and finite supervisor receipts. Foreign
deferred-3D and other shared-tree WIP was preserved. Results establish this
immediate exact getter and allocation route only: no invalid-pointer, deferred
getter semantics, audibility, physical device, real Windows reference or game
playability claim. No boxes were created (box ID/state/expiry/stop receipt null).
