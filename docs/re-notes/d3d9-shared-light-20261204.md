# D3D9 allocated shared pointlight, 2026-12-04

Run: `20261204-refill-d3d9-shared-light`.

This is guest Windows API compatibility work for Wine Assembly. The existing
`test-d3d9-light-state.js` tests direct-memory handler wrappers, defaults,
DWORD indices, state blocks and retirement. The GPS lighting fixtures use
linear input. Neither covers public x86 COM SetLight/GetLight with legitimate
allocated HEAP_SHARED D3DLIGHT9 input/output. The viewport `051548ea1` and
scissor `fd6cd8be3` fixes already establish the authority-span pattern.

The one new regression, `test/test-d3d9-shared-light.js`, creates its window,
D3D9 device, shared heap and two 120-byte allocations through public APIs.
HeapSize/HeapValidate confirm both allocations. Each light occupies the middle
104 bytes, with eight exact guard bytes on either side. One DWORD index
`0xf1234567` holds a pointlight. Two complete literal structures distinguish
every color, signed position/direction, range, falloff, attenuation and cone
field. The linear control, shared-input-only, shared-output-only and shared
round trip compare every byte. HRESULT, x86 stdcall stack cleanup, four
nonvolatile registers and zero outstanding guest-span bytes are checked on
every public return. Undefined-light and invalid-type rejection preserve
memory/state and release spans. Public heap/window/COM teardown completes.

Baseline module `3d55df5fe4f3d84a659fb69ccd5d773c1e30d74a4e9986ea89e3f8f83fd9d500`
passes the linear control but independently throws ESHAREDHEAP_LINEAR_ACCESS
in SetLight and GetLight. The error is a host authority check, not an OpenAI
automatic review rejection. Both finite runtime scopes closed normally after
reporting the expected regression failure.

The repair touches only `$d3d9_light`: shared SetLight/GetLight gather 104 bytes
with guest_span_in; successful GetLight writes back and releases; setters and
all early failure exits release the input span. Existing linear validation and
LightEnable/GetLightEnable behavior remain in place. No renderer or
material/transform/viewport/scissor/state_bytes edits belong to this task.

Candidate module `513af2256d5cf9bf825a60e0c688d4eee8e93921a3c837efc9d015dd3fb9a8f7`
passes the public 27-call regression. Existing light-state tests and native
directional/point/spot lighting tests (43 pixel cases plus malformed descriptor
and retirement checks) pass. Mandatory locked full builds were attempted;
initial failures were foreign host-audio ownership review and GDI union-gate
attribution failures. Full-build final status is recorded in the run result.

The shared resources source contains concurrent foreign material, transform
and clip-plane changes. The light repair and its regression stay uncommitted;
only this independent note is published. The run retains `light-only.patch`,
the new-file regression patch, exact relevant Git diff, compiler facts, tested
modules and finite supervision receipts. Recover from the recorded HEAD plus
the retained patch; the loader PE is the existing `test/binaries/calc.exe`,
SHA-256 `cb71fcc9726f756421519a215c39cf89efd930c9ae0fa5bbb59b64050faef52b`.
Apply the light-only patch before running the new test against a fresh build.

No game/browser route, Windows/Wine reference, benchmark, download, worker,
deployment or Boat box was used. Box ID/state/expiry/stop receipt are null.
