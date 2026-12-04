# D3D9 GetStreamSource allocated shared output

Run: `20261204-refill-d3d9-shared-stream-output`.

No emulator defect was found. The existing public `GetStreamSource` handler
uses `gs32` for all three DWORD outputs; that accessor already routes shared
addresses to their owning byte store. No guest-span repair or production edit
was warranted. Shader constants and all foreign resource spans were preserved.
This investigation concerns emulator compatibility for original game rendering.
It makes no Windows reference, native renderer, browser, or game progress claim.

Coverage checked first: `test/test-d3d9-gps-streams.js` binds multiple streams
and compares seven rendered frames but never calls the getter.
`test/test-d3d9-stateblocks.js` covers direct-handler linear getter output and
binding references. Neither is equivalent to public x86 calls with genuinely
allocated shared output memory.

`test/test-d3d9-shared-stream-output.js` adds one small fixture using the shipped
module and calc PE only as loader scaffolding. Guest x86 CALLs use the published
COM vtable, whose getter/setter/create slots and API IDs are checked. Public
HeapCreate(HEAP_SHARED), three separate HeapAlloc calls, HeapSize and HeapValidate
establish real shared storage. Three separately allocated linear controls never
alias those allocations. Stream 3 binds a created 512-byte vertex buffer at
offset 28 and stride 36. Each shared output is exercised independently, then
all three together. Every allocation has eight prefix and eight suffix guard
bytes; complete byte comparisons also preserve unselected allocations.

The fixture checks the unbound neighboring stream, invalid stream and each null
output, exact HRESULTs, stdcall stack cleanup, EBX/EBP/ESI/EDI preservation,
bounded guest return and zero guest-span scratch usage after every call.
Getter references are balanced through public Release. Dropping the creator
reference while bound, retrieving the buffer, unbinding it, and exercising
AddRef/Release proves the returned reference survives unbinding. Shared blocks,
heap, device, parent and window are retired through their public APIs.

Validation: final fixture PASS, 43 public calls; original GPS streams PASS,
seven pixel-exact software frames and zero declines; mandatory
`flock /tmp/wine-build.lock bash tools/build.sh` PASS. Both fixture runs and
build used module SHA-256
`7118b4dbc2a5414e52d8f38bb90ef3f749e15919e2e87e75b25e871579de8750`.
An initial fixture-authoring assertion incorrectly expected Release to return
zero while the creator reference remained; it failed on the linear control.
That harness error was corrected to expect the remaining external reference
count. Its closed failed scope and log are retained, not counted as an emulator
failure. The final ownership getter also receives the full guard comparisons.

Evidence under the named ignored run includes logs, finite native-supervise
receipts, loaded module and compiler facts, unchanged-getter hashes, relevant
Git/binary diffs, and exact new-file patches. Only this test and note are ready
for independent publication; no shared source file is staged. All scopes close
without tracked leaks. No box was created: box ID/state/expiry/stop receipt are
null. No workers, game route, browser, Wine reference or deployment was used.
