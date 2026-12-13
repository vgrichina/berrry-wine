# DirectDraw GetDC shared caller outputs (5372)

GetDC now accepts a valid caller HDC output in the system shared heap,
including a DWORD spanning independently live adjacent allocations. This is
Windows 98 emulator graphics compatibility work; all addresses, handles,
COM objects and pixels in the fixture are authored guest data.

The change is confined to `handle_IDirectDrawSurface_GetDC` in
`src/09a8-handlers-directx.wat`. The published attached-palette repair
`ffe2e6e543d8a66188ba73c9eb5d8cbdbaac1651` remains intact.

## Cause and repair

The old precheck asked `guest_addr_mapped` about the two endpoints. That
predicate checks process-local mappings, whereas HEAP_SHARED bytes belong
to the system authority. It rejected even a valid aligned shared allocation
with `DDERR_INVALIDPARAMS`, before allocation or writeback.

GetDC now reuses the existing DirectDraw `ddcaps_span_valid` validator for
the complete four-byte output before allocating a lock or changing GPU/GDI
ownership. Ordinary ranges are checked page by page. Shared ranges are
read-probed byte by byte through their authority before any mutation.
Shared publication uses four `gs8` writes: `gs32` requires one shared
allocation to contain the entire DWORD and therefore cannot publish across
two separately allocated blocks. Ordinary publication retains `gs32`,
including its non-affine page handling. No generic memory-manager,
ReleaseDC, reference, palette, DC-record or host-JavaScript change is made.

Existing ordinary NULL, unmapped, partial-page and wrapped-output failures
remain INVALIDPARAMS without partial output or DC allocation. Bad receiver
behavior and validation-before-repeated-acquisition ordering are preserved.
Malformed shared accesses use the validator's existing authority-fault
contract; this task establishes valid shared output behavior, not historical
Windows fault semantics or concurrent free/reallocation guarantees.

## Public authored evidence

`test/test-directdraw-getdc-shared-output.cjs` builds its own PE, resolves
DLL exports and executes real x86 stdcall calls through published COM
vtables. It uses no source replacement, extra WAT export, seeded DX record,
mapper mock or game media. The expected HDC is literal `0x200001`, from
the authored public creation order. Literal guarded output bytes are
`a5a5a5a5 01002000 a5a5a5a5`; attached-palette conversion produces literal
BGRA `cb2211001db13d00`, with source indices/padding `1112d7d7` unchanged.

On baseline module
`0cd4e21598c73cdb6ef863804ef149fbeb69d07e06027f2ed78d30baff2c6998`,
63 shared Acquire checks fail with INVALIDPARAMS. The final baseline fixture
completes 936 checks; it skips dependent success-only lifecycle checks after
those failed acquisitions. Candidate module
`52833600e9cb936ec7b96f81c111bc3cdd701091ff480b6005b2e8c5dcf23914`
passes all 1,575 checks, executing 619 public calls on the local CPU plus
the production guest Worker calls.

Coverage includes Surface1/2/3/4/7 views; ordinary, aligned/unaligned/last
shared DWORDs; all three splits across adjacent shared allocations and
non-affine sparse pages; repeated acquisition; invalid output while held;
foreign/wrong-HDC ReleaseDC; cross-view release and reacquisition; attached
palette upload and native GDI conversion; later public Lock/Unlock; and
balanced final DC/surface/palette retirement. Production `guest-worker.js`,
GuestThreadHost and GuestRpc execute acquisitions and blits with actual
public TIDs 1–16 and join through production Stop. All use one shared
512 MiB guest memory.

An exact whole-function GetDC reversion reproduces all 63 failures. Its
code/data bytes equal the baseline after removing the full build's layout
stamp custom section. Five semantic controls detect scalar shared writeback,
incorrect affine ordinary writeback, missing repeated-acquisition rejection,
missing lock-record publication and missing validation. The scalar-shared
control faults at the first public split acquisition rather than completing
the fixture; the other controls reach public assertion failures.

Nineteen focused DirectDraw DC/lock/reference/palette, GDI conversion/client,
Stop and snapshot regressions pass, as does the additional GetDC invalid-output
suite with `--fault-unmapped`. Node 24.18.1 locked full builds and
`node tools/check-load-pe-callers.js` pass. The later combined physical module
`f37a6fa47ea02e50244b1927e43ea0aedd8ae08171de9285f63445e692610acd`
separately passes the 1,575 GetDC checks and all 95 attached-palette checks.
It also includes concurrent handle/native-tree WIP; it is not substituted
for the qualified module used for the negative controls.

## Limits and retained failures

The initial candidate harness incorrectly read a split shared DWORD with
`guest_read32`; bytewise inspection corrected that fixture error. A second
exploratory fixture assumed final surface Release automatically disposes an
outstanding DC. Existing code retains DC state in that sequence. It is
unrepaired and outside this change: the accepted fixture balances ReleaseDC
before final surface Release and proves no DC/attachment leak on that route.
Both failed scopes are retained. The control compiler's initial small Git
output buffer failure is also retained.

Three focused preparations encountered concurrent foreign source edits
(provenance changed during compilation; incomplete WAT form). They closed
before guest execution. Fresh scopes after source coordination retain their
separate identities. Standalone `check-parens.js` without the build's fragment
mode reported macro branch labels; the required full build uses its proper
fragment checks. No failed endpoint was reused or timeout extended.

Evidence, module/source pins, focused results, publication, closure and
artifact seal live in
`scratch/runs/directdraw-getdc-shared-output-20261213T5372/`; `result.json`
is written last. Qualified and final physical build identities are recorded
separately. Shared frozen GDI/resource WIP and the unpublished 5356
`_presentBestDxOffscreen` guard/authority fixture remain outside this commit.
There is no clean-published-module, original-game, Icy postfix/overlay,
browser/GPU, performance, CI or historical Windows qualification here.
No agents, Codex workers, remote boxes, Wine, Python, Windows oracle,
Telegram or deployment were used.
