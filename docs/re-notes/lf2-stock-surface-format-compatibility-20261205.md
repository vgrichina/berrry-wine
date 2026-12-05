# LF2 offscreen fallback fixed; indexed GDI bitmap is the next blocker

Evidence: `scratch/runs/lf2-stock-surface-format-compatibility-20261205T215927/`.
The authentic stock index advances beyond its former surface-76 refusal.
All 119 observed DirectDraw surface creations now succeed. Stock loading still
stops before the menu at `sprite\sys\rudolf_0.bmp`: `LoadImageA` returns NULL
before LF2 calls CreateSurface for that sheet. No stock menu, arena, combat,
quiet gameplay checkpoint or playability claim follows from this work.

## Demonstrated DirectDraw defect

LF2 starts windowed: the actual SetCooperativeLevel call requests
DDSCL_NORMAL (8). No SetDisplayMode or GetDisplayMode call occurs in either
observed stock scope. Guest startup disassembly at 0x401000 distinguishes the
windowed branch (cooperative flags 8, no mode request) from fullscreen
(flags 0x11 followed by the separate mode call). This is compatibility work
on the unchanged original Windows game, solely to determine emulator API needs.

The sheet descriptors specify flags 7 (CAPS|HEIGHT|WIDTH), caps
OFFSCREENPLAIN (0x40), and no DDSD_PIXELFORMAT or memory-location constraint.
CreateSurface correctly defaults to the current desktop format, matching
GetDisplayMode/GDI: 32 bpp, pitch 3200 for an 800x560 sheet. No 16-bit guest
request was ignored. The 63 MiB arena's prior 309 free pages could not satisfy
438 pages, so the former failure did not demonstrate an allocator bounds bug.

The defect was treating this unlocated plain offscreen request as requiring
video storage. Microsoft's [IDirectDraw::CreateSurface documentation](https://learn.microsoft.com/en-us/previous-versions/ms785028(v=vs.85))
describes system-memory storage when video memory is exhausted. The production
handler now retries an eligible plain offscreen request on its existing
system-memory allocator after video allocation fails, and reports
DDSCAPS_SYSTEMMEMORY. Explicit video/local/nonlocal placement, primary/back
buffers, flip/complex, texture, overlay, Z-buffer and 3D-device resources keep
their existing paths. This changes neither the DIB arena nor pixel depth.

The regression exhausts video memory with real production CreateSurface calls.
Before the change an unlocated full sheet fails; afterward it succeeds in
system memory at both 32 and 16 bpp. Lock verifies dimensions, pixel masks,
truthful location caps, and DWORD pitch (including odd width); a real Blt
preserves a pixel at a nonzero row/column. Explicit VIDEOMEMORY still fails,
and releasing all surfaces permits a new video allocation. No allocator-state
fabrication or false allocation success is used.

## Exact remaining stock boundary

The second stock trace observes all 119 CreateSurface calls succeeding,
including API #4795 / creation 76 from the previous failure. At the later
boundary all 119 surfaces remain live, 26 use heap storage (45,280,000 pixel
bytes), and no selected surface Release occurs. The 117 traced DeleteObject
calls succeed. These observations agree with intentional retained sheets;
there is no demonstrated surface lifetime leak.

LoadImageA API #7180 requests the original `sprite\sys\rudolf_0.bmp` with
flags 0x2010 (LR_LOADFROMFILE|LR_CREATEDIBSECTION) and returns zero. The game's
resource fallback (#7182, flags 0x2000) also returns zero, then #7183 displays
“Couldn't create art surface.” Guest code at 0x43991c/0x439935 tests both
LoadImage results and returns before reaching the CreateSurface call. The
first scope's personally viewed capture shows that error while loading
`data\rudolf.dat`. The second capture is black before dialog presentation;
it is not menu or gameplay evidence.

This original bitmap is 800x560, 8 bpp, BI_RGB. Its indexed constructor needs
800*560 + 256*4 = 449,024 bytes / 110 pages, including its palette. The arena
has 16,047 occupied pages, only 81 free total, and a largest free run of 58.
`load_image_bitmap_file` calls `gdi_bitmap_create_owned`, whose pixel/palette
storage uses `dib_alloc` directly, with no system-memory fallback. That request
cannot fit even without fragmentation. `analysis.json` retains the exact API
results, BMP header calculation and surface census. GDI storage is the next
engineering boundary; no arena expansion, asset reduction or bpp override is
justified here.

A run-local production-constructor witness reserves the measured 16,047 pages
through the real DIB allocator, then supplies this exact BMP's header, palette
and pixels to the same GDI constructor. It returns NULL with 81 pages free
without changing ownership. After releasing the reservation, the identical
bitmap succeeds, consumes exactly 110 pages, and DeleteObject reclaims them.
This establishes the storage boundary without a third original game scope.

## Validation and preservation

The recovered 3445-byte stock index, SHA-256
`e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`,
is mounted at the exact guest path before the first batch. No installer is
run. Both original stock scopes close by ordinary quit, native zero, both
EOFs, with balanced consumed input and nonce IDs. The Node 24 driver reads
atomically published immutable ACK files sequentially; each step spends at
most five total batches. No UNKNOWN is resent. Admission/runtime/overall
bounds are 180/600/780 seconds through global weighted flock slots, with
more than 1.5 GiB free on /home.

All 518 old media pins remain identical, including the installed reduced
profile. Canonical 0ed643c1e, S1254/S2495 and original media are not replaced.
Foreign DirectDraw mirror hunks, helper/recorder/note WIP and the canonical
recipe are preserved. The allocation-caps fixture also needed its required
DDSURFACEDESC size initialized and its primary flip-chain expectation updated
to include FRONTBUFFER; neither changes production flip behavior.

The new fallback regression, the GDI boundary witness, all six focused tests
(GetDisplayMode depth, restored format, pixel-format output, GDI 16-bit layout,
system-memory blits and allocation caps), and the locked full build pass.
Earlier fixture errors (a missing JS read16 export and malformed run-local WAT)
and source-change-during-compilation refusal remain recorded as failed attempts;
they do not count as passing verification or additional original scopes.

No WARP, CPU measurement, Wine reference, worker, remote box or deployment.
Box ID/state/expiry/create/delete/stop receipt are null. See the run's build,
regression, focused-test, audit and native closure receipts; result.json is
written last after cleanup.
