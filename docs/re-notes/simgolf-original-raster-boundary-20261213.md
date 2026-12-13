# SimGolf draw / bitmap / GDI boundary (2026-12-13)

Run: `scratch/runs/simgolf-original-raster-boundary-20261213T4788/`.
**A real composition defect was reproduced and repaired, but SimGolf's actual
black course remains unresolved.** The one diagnostic original showed Walnut
Grove terrain; the one qualified postfix original showed Cinnabar Pines with a
black course, including after one Enter on the visibly verified welcome dialog.
There was no mouse click, tee placement, tutorial/cash consequence or further
original run. Different courses and source intervals prevent a visual A/B claim.

This is Win98 emulator compatibility work. Original observations used public API
wrappers, bounded scalar GL/GDI metadata and ordinary published canvases. No
original guest disassembly, private game-memory/buffer inspection, asset decoding,
patching, install, new EULA, network access or save import occurred. Authored PE
memory was inspected normally. The EA/local-only restrictions in
[simgolf-demo.md](simgolf-demo.md) remain unchanged. This follows the passing
[4772 controls](simgolf-bitmap-software-path-control-20261213.md) and the black
[4764 first-tee observation](simgolf-browser-first-tee-20261213.md).

## Original boundary evidence

A compact authored texture control first verified literal expected cells,
context/DIB identity and WGL draw → flush → GDI ordering through the actual
browser controller. Observer wrappers forward the same receiver, arguments and
return value. A separate bounded observer check verifies this forwarding and
suppression. No forced flush, readback or backend/GPS/optimizer change was used.
The original observer reads public API argument words, static API names,
emulator DC getters and numeric GL counters, never original vertex, texture,
DIB or other private buffers. Each worker retains at most 256 records, with
family quotas and scalar call counters; repeated alternating early blits used
up the 48-blit quota. Later source selection and clipping are therefore not
fully observed. There are no raw process/Event/OffscreenCanvas graphs in CDP.

The diagnostic original's real TID 1, endpoint 1, window 65537 has context 1
bound to HDC `0x310008`, selected HBITMAP `0x410008`. Its top-down 800×600
RGB555 DIB has stride 1600 and masks 31744/992/31. Other observed cache DCs
are `0x310007` / bitmap `0x410007` and `0x310009` / bitmap `0x410010`.
Public calls include GL_TRIANGLES / glArrayElement and glFlush, full-size
SRCCOPY StretchBlt between bitmap/cache DCs, then BitBlt from `0x310007`
to window DC `0x310001`. Observed mapping mode is 1 with zero origins.
The original StretchBlt observer initially mislabeled source metadata using
argument 7 rather than 5; raw call arguments are intact. A bounded contemporary
read-only correction, while that primary scope was still live, recorded current
DC selections only. It does not reconstruct historical selection. The corrected
observer was subsequently qualified against the authored call shape.

Diagnostic counters reached 33,000 glArrayElement calls, 11,865 glEnd calls,
10,989 software triangles, 1,118 clipped, 2 culled, 576 lines and 599 flushes.
Matrix error/untrusted counters were zero; GPS decline 7, zero readbacks and
zero texture uploads do not establish a fault. Triangle counters prove dispatch,
not colored fragment writes. Ordinary final page PNG review showed terrain;
a 60×60 published-canvas ROI had 3,600 nonblack pixels, 3,248 green-dominant.
There were zero guest key/mouse inputs in this diagnostic scope.

The postfix black course still submitted 6,616 glBegin/glEnd calls and 19,728
glArrayElement calls: 6,024 software triangles, 906 clipped, 17 culled,
38 flushes, 3,172 StretchBlt calls and 1,580 BitBlt calls. Context 1 remained
associated with HDC `0x310008` / bitmap `0x410008`; retained BitBlt returns 1
and names bitmap `0x410007` as its source. Matrix counters remain zero,
GPS decline 7 / zero readbacks. The normal window presentation is 800×600,
32bpp, uploaded, flushCount 1580, with **no DX frame layer**. A central 60×60
ROI of the final published page canvas is entirely black. UI and palette draw.
Thus absence of GL submission and a private DX overlay are excluded at these
observations. The missing colored write versus cache/source selection/clipping
before the final GDI publication is still unresolved; no original fragment
write/color, complete late clip history or per-frame cache provenance was proved.
There is no basis here for inventing a further raster or GDI fix.

## Independently reproduced composition defect

The new authored fixture uses literal owned client-array triangle positions and
green colors, a top-down 800×600 RGB555 WGL DIB, three full-size SRCCOPY cache
transfers and a final window BitBlt. A GDI-only blue SetPixel lies outside the
triangle. This reproduces the observed public call shape without game code or
assets. All three native DIBs contain green `0x03e0`; the window's native 32bpp
surface and its canonical host cache contain full green 255 and the blue cell.
Nevertheless the baseline's ordinary final canvas shows green 125 and loses
the blue cell.

The cause is display eligibility: the borrowed GL bitmap descriptor has the
DirectDraw offscreen flag 4. The normal host dirty-slice presenter selects it
as a fallback DX frame above the correct GDI window, interpreting RGB555 through
a legacy RGB565 path and replacing GDI-only pixels. Clearing just that flag
makes the private depth surface win instead, producing white. That failed
candidate is retained. The minimal final fix marks both borrowed bitmap and
private GL depth storage nondisplayable (flags 0), preserving the application's
GDI publication. No admission counter, host selection heuristic, flush policy,
backend or original media is changed.

`test/test-gl-bitmap-fallback-composition.cjs` and its independent MiniPE helper
check native literal pixels and the normal renderer after the actual fallback
selector. Baseline RED and exact two-flag reversion RED both produce green 125 /
blue black; final candidate GREEN produces four full-green cells and blue 255.
Exact reverted module bytes match the baseline. The actual browser/controller
candidate also passes the literal cells, correct three-cache source identities
and ordering, released input and Stop. These prove this composition repair;
they do not prove SimGolf's remaining black source is repaired.

## Pins, tests and closure

The diagnostic source is `69d316a99f8dd5a479b7fe016b63733b28ed8e27`, module
`75d5ef1bcafeb3e37294891d15ee6a116484b68f752ccb770f0f89970aca27ab`.
The qualified candidate is published source
`09c14b9a0a4d06901795cb08028217f1697e7c1d` plus exactly the two owned GL
flag hunks, module
`984d061bc614461006e92683b5fac9ef491b06c400b741732e30d0d2824c1e28`
(2,806,545 bytes). Both sets of 160 compiler inputs and all 1,763 media files
plus manifest were verified; served Git/module hashes match their pins.
Candidate baseline/reversion SHA is
`7d3ed54463d4898917688ad53028696207b14418cd7cb55cb6ba43248a9eba10`.
The full Node 24 locked build passed twice; the final build completed before
ClientRect4796 began its source edits. An isolated compile of published inputs
plus these owned hunks, including the normal layout stamp, matches the final
full-build candidate exactly. Foreign work was neither adopted nor reverted.

Twelve focused checks pass, counting expected REDs: baseline/candidate/exact
reversion, GL/GDI composite ordering, native bitmap boundary, native WGL copy
context, software raster, retained DirectDraw primary, explicit black primary,
forced DirectDraw presentation, terminal Stop and LoadPE caller gate. Browser
fixtures use real TID 1 and checked PE entry. Initial authored harness mistakes
(loop count, SharedArrayBuffer name decoding and sample geometry) were corrected
and retested; their failed scopes remain recorded, not called product failures.

Both originals use the registered default app, run-only VFS, `defaultViewport:null`,
normal Worker/deadline clock, 512 MiB and running audio. Requested WebGL follows
its ordinary software fallback. Diagnostic logging can change timing/layout;
this is not an observer-free comparison. No original settings/assets were saved.

All ten browser scopes closed: Stop acknowledged stopped/memoryReleased with
memoryPinned null; Chrome exit 0 and both EOFs; controller/native inherited
pipes both EOF; server closed and private profile removed. Six authored scopes exited 1 during harness correction or retained RED
diagnosis; four successful scopes exited 0. No scope leaked or received a
cancellation/signal. All 318 recorded runtime PID observations are absent.
Separate render/audio ACKs were not observed (null); separate native-only EOF
was not sampled because it inherits controller pipes. The finite auxiliary
board tail expired 124 separately, with PID unrecorded; it never governed the
primary lease. No Boat box was created (ID/state/expiry/stop receipt null).
Ignored `result.json` is sealed last with hashes and publication/CI status.
