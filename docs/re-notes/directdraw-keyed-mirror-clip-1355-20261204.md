# DirectDraw keyed horizontal mirror with destination clipper

2026-12-04: no production defect reproduced. Production remained read-only;
foreign source and host WIP was preserved. The new test is
`test/test-directdraw-keyed-mirror-clip-1355.js`.

Inspected the horizontal/vertical mirror pixel tests, source-key range test,
key/clip sprite test, system-memory blits, and clipper list/ownership tests.
They cover the ingredients separately; none combines mirroring, source key
and destination clipper in one public Blt with a literal full destination.
The built module and existing `test/binaries/calc.exe` loader fixture exist.

The contract comes from Microsoft's [Blt documentation](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-blt),
[DDBLTFX](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/ns-ddraw-ddbltfx),
and [SetClipList](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawclipper-setcliplist).
The x86 DDBLTFX is 100 bytes, with dwDDFX at +4. Flags are
WAIT | KEYSRC | DDFX = `0x01008800`, MIRRORLEFTRIGHT = 2;
SetColorKey uses SRCBLT = 8. This is emulator compatibility engineering
for guest Windows 98 DirectDraw calls, without a Wine reference run.

One distinct-source 32bpp 5x4 caller-backed surface pair has 28-byte pitch.
Source and destination RECTs are [1,1,4,3]. Before clipping, the horizontal
mirror maps the source rows to [blue,magenta,red] and
[cyan,yellow,magenta]. Magenta is the source key. The attached clipper's
single valid RGNDATA rectangle [2,1,4,3] removes blue/cyan. The literal
20-pixel destination changes only (3,1) to red and (2,2) to yellow;
the other eighteen pixels remain `0x00123456`. This detects key testing at
unmirrored coordinates and reanchoring the mirror to the clipped rectangle.
There is no generated sampler or source-derived expected image.

Calls execute x86 indirect calls through published COM vtables, verify thunk
identity, HRESULT, exact stdcall stack movement, EBX/ESI/EDI/EBP preservation,
unused stack guards, code/input immutability and zero outstanding guest spans.
All allocations have guards. The complete source, complete destination pixels,
row padding and outside canaries are checked. Pointer outputs have exactly
four writable payload bytes; call results have exactly eight. Cleanup detaches
the clipper, checks final zero COM references, verifies caller storage again,
and frees all owned guest allocations, including on an assertion failure.
Unused stack outside the reserved call-frame area is guarded; transient
return addresses and pushed argument bytes are not asserted byte-for-byte.

Initial and final focused runs pass (14 public calls, one Blt), as do the
adjacent horizontal-mirror and source-key-range tests. Required
`flock /tmp/wine-build.lock bash tools/build.sh` passed; wall-time warning only.
The focused test passed again after build completion on module SHA-256
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.

Evidence: `scratch/runs/20261204-refill-1355-directdraw-keyed-mirror-clip/`.
The first launch mistakenly preceded test-file creation after a generator typo;
its module-not-found failure is retained, not counted as a pass. No emulator
defect was inferred from it. Subsequent runs used fresh supervised scopes.
One provenance serialization briefly exceeded the 8MiB task evidence limit
(8,937,387 bytes total) by including all compiler facts. It was immediately
reduced to compiler input hashes; retained evidence is below 1MiB. No module,
media, source-tree copy or /dev/shm was used. Actual free disk stayed above the
6,000,000,000-byte floor in observed checks and supervised runtime samples.

Limits: synthetic software surfaces only; no native Windows, browser, GPU,
gameplay, stretching, overlap, other formats, other mirror axes or performance
claim. The module is shared and includes foreign WIP; source commit, relevant
binary diff and compiler-input hashes are recorded, but exact module recovery
was not independently verified. No Boat box was created: box ID, state, expiry,
create time and stop receipt are null. No workers were spawned.
The global evidence checker exceeded its bounded output buffer (ENOBUFS,
SIGTERM) while listing historical fleet records; no global archive pass is
claimed. This run's artifact containment and schema are checked separately.
