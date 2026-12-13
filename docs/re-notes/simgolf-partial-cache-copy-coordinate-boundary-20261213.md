# SimGolf partial-cache copy coordinates — 2026-12-13 (5128)

**The black-course rendering root cause remains UNKNOWN.** Authored public
GDI controls reproduce the nonzero copy/clipping path correctly. Diagnostic
support is published in `8274e78b82b47e05bfde3ef4698aa8ad21c38ab2`;
this commit changes no renderer operation. The one authorized original closed
on a startup fault before reaching GL or the requested cache boundary.

Evidence: `scratch/runs/simgolf-partial-cache-copy-coordinate-cause-20261213T5128/`.
This is Windows98 emulator rendering compatibility under the existing
[EA/local-only restrictions](simgolf-demo.md). No original disassembly,
private RAM/stack/opcode/pixel-buffer inspection, asset decoding, game/config
patch, save/import/reroll, media download, new license acceptance, external
game network, Wine, Windows reference, performance/WARP/Boat or deployment
occurred. All frozen actions and the independent 4788 fix remain untouched.

## Source inspection and independent authored controls

`gdi_raster_stretch_blt_fast32` retains source offsets when destination bounds
or rectangular clips remove pixels: its source row uses `sy` plus the original
scaled traversal offset, and the unscaled row copy starts at `sx+x0`. Its
same-storage overlap guard falls back to the snapshot path in
`gdi_raster_stretch_blt`. Inspection alone does not establish correctness;
public-API tests supply the independent check. `viewport_draw_textured_span`
and GL raster selection were inspected without changing their operations.

The new authored fixture initializes an 800×600 top-down RGB555 DIB with four
literal colors through `SetDIBitsToDevice`. Its public GDI sequence checks:

- Full cache saves and partial restores at destination `(64,40)`, with source
  `(0,0)` and `(64,40)`, pitch1600 and nonoverlapping storage.
- A rectangular clip `[80,55,700,500]` that retains the original source map.
- Same-storage overlapping copies in both directions, downscale/upscale and
  the implemented source-XOR-destination ROP, followed by another full save.
- Final public BitBlt conversion to a 32bpp window, including its copy metadata.

All 480,000 destination pixels are compared after **each of eleven transfers**.
The expected mapping enumerates the destination area owned by each source
texel, using a pre-operation image for overlaps; it does not follow renderer
row pointers, clipped traversal offsets or its sampling accumulator. The
literal-color initialization and expected mapping are independent of WAT's
pixel readers. No wrong coordinate or overwrite operation was reproduced.

## Default-off scalar export and actual Worker control

The existing guarded `render_observe_blit` calls now pass their already
resolved source/destination coordinates, extents and ROP. The helper retains
30 scalar fields: these arguments, descriptor dimensions/pitch/bpp/orientation
and origins, clip rectangle counts and the intersection of clip bounding
boxes. `render_observe_copy_field` returns zero while observation is disabled.
Existing storage identity and computed-store banks remain in use. Bounding
boxes do not describe the holes of complex clips; counts are retained to
expose that limitation. This is diagnostic support, not a rendering fix.

The run-only Worker observer reads these exports. It reserves up to256
ordered GL-flush/clear/copy records during the first64 observed GL frames,
reports suppression and preserves the previous family/tail/pair bounds. It
never rereads original pixels, assets, guest arguments or stack. Copy mapping
is known when the actual successful SRCCOPY was observed; original content
and intervening unobserved writes remain UNKNOWN. Scalar color totals count
store events, not surviving unique pixels or complete write coverage.

Before the original, the actual exported Worker observer ran an authored
**green GL → cache save → late black GL → partial green restore with both
origins `(64,40)` → full cache save → presentation** sequence. It retained
both GL generations and all four StretchBlt calls, including the nonzero
arguments. Observer-off/on whole public-canvas PNGs are byte-identical. Both
scopes fetched zero original media/manifest files and reached ordinary Worker
readiness with real TID1. Required Worker/module/PE HTTP200 completions were
checked. Optional metadata, bundle, icon and unavailable standard-type-library
404s are retained explicitly; they did not prevent readiness or the controls.
All five selector modes, fourteen malformed selectors, denied original-media
paths, finite observer bounds, forwarding and disable behavior pass.

The locked Node24 full build and the new regression pass, as do GL fragment
provenance/4788, GL composition, GDI overlap, fast-blit, nearest-map and
`tools/check-load-pe-callers.js`. Authored PEs use
`checkLoadPeEntry(e.load_pe(n))`; real TIDs are checked in1..16. The pre-change
module fails the new diagnostic regression because the export is absent;
that is a diagnostic RED, **not** a renderer RED or causal reversion.

The raw pinned compiler output equals the complete retained full-build module
through raw EOF; only its37-byte layout custom section follows. The on control
used that raw output and the off control/original used the retained full build.
An initial canonicalization check against mutable `build/wine-assembly.wasm`
failed because another worker had rebuilt it. The retained own tested module
passed the exact prefix check against all160 published source inputs instead.
No original was launched on an unreconciled module.

## The sole original and closure

The original pinned the published commit above, all160 source inputs and all
1,763 local media files plus manifest. The canonical module is2,810,340 bytes,
SHA-256 `a42678477882caa1e1ec95c4a0380e968f44ee95988ac418f70192d1c713e3e6`.
It used the normal512MiB Worker, expanded cache, default clock/CPU/backend and
`defaultViewport:null`. No renderer/audio/settings override or guest input
was issued. GL/software-fallback execution and running-audio state were not
reached/qualified in the retained startup observation.

At about19.4seconds the harness received
`[fault] unmapped guest access 0x7ef60000 from eip=0xc1d04a` and closed the
scope. These addresses are the existing public fault message, not a new
private-memory/opcode inspection. The fault cause is unassigned. The retained
initial snapshot contains one full800×600 RGB555 SRCCOPY with zero origins and
one RGB555→XRGB window conversion computing480,000 black stores, before any
observed GL flush. Its black startup canvas is **not a course observation**.
There is no captured initial partial restore/full-save boundary from this run.
No restart, postfix original, placement, stale endpoint contact or cross-course
causal comparison occurred.

The fixed lease remained12minutes plus30seconds cleanup reserve. Native
exit1 and outer exit1 have null signals; Chrome exit0, Stop memory release/no
pin, server closed and private profile removed are recorded. Eight native
scopes, including the expected diagnostic baseline failure, are closed with
`leaked:false`; recorded process identities are absent. Individual render/audio
ACKs remain null. No timeout extension or unexplained cancellation occurred in
this original. This does **not** alter 5116's separate outer-wrapper SIGTERM
after native0 receipt, whose sender remains UNKNOWN.

The historical5116 source origin/scale/ROP and intervening overwrite coverage
remain UNKNOWN: these new exports cannot retroactively fill them. No production
renderer RED/GREEN/rootfix, exact renderer reversion, affected-course success
or tee placement is claimed. CI is unverified. Box ID/state/expiry/create/
delete/stop receipt are all null. Evidence is sealed with `result.json` last.
