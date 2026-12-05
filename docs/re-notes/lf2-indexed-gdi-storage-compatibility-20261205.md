# Stock LF2 advances through indexed GDI loading to character selection

Run: `scratch/runs/lf2-indexed-gdi-storage-compatibility-20261205T221805/`.
The authentic stock index reaches character selection at returned batch 4506.
Personally inspected `stock3/arena-a.png` and `stock3/arena-b.png` show the
computer-player count changing from 1 to 2. Those inherited filenames do not
describe the screen: neither is an arena or combat capture. No gameplay,
canonical snapshot, WARP, performance or full-roster combat claim is made.

## Compatibility change

`gdi_bitmap_create_owned` formerly required pixel and palette storage to fit
the fixed DIB arena, although an owned Windows bitmap can use addressable
system storage. The existing indexed constructor needed 110 pages for an
800x560 8-bpp sheet while only 81 pages remained. That is finite exhaustion,
not evidence of allocator corruption or incorrect live-object retention.

The constructor now retries its existing bounded request on the existing
system heap. It accepts only an affine span covering both pixels and palette,
clears the storage, and records heap ownership in bitmap flag 0x20 independently
of the owned-storage bit 0x04. RLE decode failure, palette-copy failure, handle
or host-surface creation failure, and DeleteObject all return the block to
its actual allocator. The fixed arena and per-bitmap size limit are unchanged.
Allocation still returns NULL if neither allocator can supply valid storage.

The consumer audit found canonical WASM pointers in raster descriptors,
palette lookup, selection, bitmap queries and GetDIBits. Public DIB pointers
use `w2g`, which already handles sparse heap storage; affine validation prevents
linear raster/presentation access across fragmented backing. DDBs keep
bmBits NULL. Generic page-write observers operate on WASM pages, not an arena
address test. Host presentation and snapshot surface descriptors already retain
the supplied bits/palette pointers. Snapshot memory carries ownership records
and heap metadata; instance globals carry allocator state. No global, region,
snapshot format or host import was added. Existing DirectDraw storage and
foreign mirror/helper/recorder changes were preserved.

## Evidence

The production regression builds an independent 800x560 indexed BMP, reserves
16,047 pages through the real allocator, and reproduces the old refusal with
81 pages free on the prior module. The patched module verifies all 448,000
pixel bytes and 1,024 palette bytes, stride and guest pointer, a real BitBlt
to a 32-bpp destination, GetDIBits indexed readback, guest pixel writes,
selected-object deletion refusal, deletion/reuse, malformed-RLE rollback,
host-surface refusal rollback, DDB pointer privacy, and restored allocator
ownership using the production full-memory/all-mutable-global serializer.
This focused one-instance ownership test is not a canonical replay claim.

The original stock scope mounts the recovered 3,445-byte index before its
first batch, SHA-256
`e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`.
API #7180 now returns HBITMAP 0x00410076 for `sprite\sys\rudolf_0.bmp`.
Its subsequent sheets, weapon and smoke images also succeed. All 245 observed
CreateSurface calls succeed and all 243 traced DeleteObject calls succeed.
At batch 4506, 245 surfaces remain live, 134 heap-backed; the DIB arena has
16,127 used pages and one free page. This is retained sheet storage, not a
demonstrated leak. Named resource first-attempt file misses remain normal
fallbacks; the run reaches the menu without an art-surface error.

Exactly two stock originals ran. The first deliberately bounded loading
window ended at batch 1509, `hunter.dat`, before the old boundary; it is not
evidence for the fix. The second showed `broken_weapon.dat` at batch 4009
then character selection at 4481/4506. Both closed by ordinary quit, native
exit zero and both EOFs. A fresh Node 24 fixture first verified the exact
persistent nonce/atomic ACK control path, balanced consumed keys/buttons and
at most five total batches per step. No UNKNOWN or stale endpoint retry.

The new regression, LoadImage DIB-section test, selected-bitmap lifetime,
indexed GetDIBits, DirectDraw offscreen fallback, system-memory blits,
snapshot refusal allowlist, and locked full build pass. An initial regression
fixture passed guest pointers to an internal GetDIBits helper that requires
WASM pointers; that failed fixture is retained and the corrected test passes.
The audit's final patch-export command initially treated git diff's normal
exit 1 as an error; the patch was then saved with its expected status checked.

All 518 media pins, installed reduced profile, canonical 0ed643c1e and
S1254/S2495 remain unchanged. No installer rerun, asset reduction, depth
override, guest patch or Wine reference. Guest tracing here only identifies
Windows APIs the emulator needs to run the original game; it targets no real
systems or real-user input. No workers or remote boxes were created; box
ID/state/expiry/create/delete/stop receipt are null. Native scopes and slots
are closed, and evidence includes module identity, source diffs, atomic ACK
logs, original closure receipts and compact result.json written last.
