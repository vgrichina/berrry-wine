# DirectDraw GetColorKey allocated shared output, 2026-12-04

This is Windows 98 emulator game/API compatibility work. The fixture executes
public compiled-x86 COM calls against one authored 2×2 RGB565 system-memory
offscreen surface. It performs no rendering and uses no Wine reference.

Microsoft's [SetColorKey documentation](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-setcolorkey)
defines DDCKEY_COLORSPACE as selecting a range and DDCKEY_SRCBLT as selecting
the source blit key. [GetColorKey](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-getcolorkey)
selects the requested key; [DDCOLORKEY](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/ns-ddraw-ddcolorkey)
contains low and high DWORDs. The fixture sets flags 0x9 and literal endpoints
0x1234, 0x3456, then requests flags 0x8 and checks exactly eight output bytes.

Before authoring, inspected `test-directdraw-getcolorkey-output.js`,
`test-ddraw-getcolorkey-nokey.js`, public source-key-range, created-surface-key,
keyed-sprite and mip-format coverage. These cover direct handlers, sparse maps
or public linear outputs; no equivalent public GetColorKey into an actual
HeapCreate(HEAP_SHARED)/HeapAlloc allocation was found. The existing actual
shared GetPixelFormat test exercises a different method.

Run: `20261204-refill-1203-directdraw-colorkey-shared`.
The retained baseline module returns DD_OK and the two literal DWORDs for
linear output, but E_INVALIDARG (0x80070057) for actual shared output. The
fresh guarded reproduction confirms failed output, inactive buffer, unrelated
allocation and inputs unchanged; ABI and full cleanup pass. Baseline module
compiler provenance is unknown; its exact bytes and relevant source diff are
retained. The baseline GetColorKey source matches HEAD.

Only `handle_IDirectDrawSurface_GetColorKey` is repaired: shared outputs probe
both DWORDs with authority-backed gl32 before either gs32 store; ordinary
outputs keep the existing full mapped-span validator. SetColorKey, key
selection, returned values and the other DirectDraw handlers are preserved.
Invalid shared authority accesses can throw under the existing shared-heap
policy; this task makes no new malformed-shared-pointer HRESULT guarantee.

The new fixture checks public export/COM identities, complete 64-byte active
and inactive allocations, unrelated 73-byte shared allocation, full descriptor
and key inputs, 4096-byte stack, compiled code allocation, stdcall ESP,
EBX/EBP/ESI/EDI, span balance, heap validation and cleanup of COM references,
shared allocations, heap, acquired DLLs and guest allocations. Normal and
compatibility modules pass two getters/35 calls each. A separate in-memory
HEAD WAT source closure plus only this handler repair passes the same fixture.
Original no-key and output-validation tests pass (the latter 3540 checks), as
does the original public source-range test.

The final mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes.
The retained final module bytes equal those used for the earlier normal,
compatibility and original public source-range checks. The first mandatory
locked build failed on another owner's storage callback review. The first evidence capture timed out waiting for the build lock,
which caused two missing-module setup failures before guest execution; a
second full-build attempt also expired waiting for that lock. These
are retained. A first relative-hunk reverse check failed, then absolute source
hunk positions reverse-checked successfully. Exact tested normal/compatibility
modules, compiler facts with 152 matched input hashes, source diff, own-file
patches and scope receipts are retained in the run directory.

The DirectDraw source file contains unrelated WIP. The handler repair and its
dependent new test remain uncommitted with a minimal reverse-checked patch;
this independent note is the only publication path. No boxes, workers,
browser/game route, deployment or Windows reference run were used.
