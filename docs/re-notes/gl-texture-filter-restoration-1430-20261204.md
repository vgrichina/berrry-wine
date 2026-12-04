# Same-bound OpenGL texture filter restoration

Windows 98 emulator compatibility task; production stayed read-only. The new
`test/test-gl-texture-filter-restoration-1430.js` exercises public DLL exports
through guest x86 calls, not internal sampler exports.

## Contract and missing coverage

[Microsoft's OpenGL texture parameter contract](https://learn.microsoft.com/en-us/windows/win32/opengl/gltexparameterf)
defines NEAREST as nearest-element sampling and LINEAR as a weighted average
of four neighboring elements for a 2D texture. Both filters are valid for
MIN_FILTER and MAG_FILTER. The bound texture's parameters are observable through
glGetTexParameteriv.

Inspected the public texture-environment transition, texture-matrix stack,
alpha-attrib restoration and GPS caps suites, plus software raster,
multitexture and mipmap suites. These cover related sampling and state paths;
none contains the same-bound asymmetric 2x2 RGBA NEAREST → LINEAR → NEAREST
public x86 draw with independent exact RGBA expectations. The existing software
mipmap filter transition uses solid-color levels and internal observer calls;
it cannot discriminate this within-level interpolation or alpha restoration.
No additional matrix was added.

## Independent literal oracle

One upload, one generated texture and one binding remain throughout all three
phases. The RGBA texels, ordered bottom row then top row, are:

| Texel | R | G | B | A |
|---|---:|---:|---:|---:|
| A | 16 | 32 | 48 | 64 |
| B | 80 | 96 | 112 | 128 |
| C | 144 | 160 | 176 | 192 |
| D | 208 | 224 | 240 | 0 |

Four constant-coordinate quads cover a 4x2 viewport. Their coordinates are
(3/8,3/8), (5/8,3/8), (3/8,5/8), (5/8,5/8). All coordinates are exact binary
fractions. For a 2x2 image, the fractional positions of `2*s-1/2` and
`2*t-1/2` are 1/4 or 3/4. The corresponding bilinear numerators over 16 are
(9,3,3,1), (3,9,1,3), (3,1,9,3), (1,3,3,9).

Nearest produces A, B, C, D. Linear produces (64,80,96,96),
(96,112,128,96), (128,144,160,128), (160,176,192,64). For example the first
alpha is `(9*64 + 3*128 + 3*192 + 1*0)/16 = 96`. Every channel numerator is
divisible by 16, so no rounding tolerance or implementation-derived oracle is
needed. Each quad occupies two pixels, and all 32 readback bytes are literal
expectations. REPLACE takes texture RGBA; blending and alpha testing remain
disabled. A magenta clear makes missing coverage visible.

Both filter parameters are set and queried at each phase, and the binding is
queried without rebinding. All output allocations and surrounding guards are
checked in full. Every call checks bounded return, stdcall ESP cleanup,
EBX/ESI/EDI/EBP, the full caller stack, immutable input/code allocations and
their guards, and zero guest-span cursor. Cleanup deletes the texture and
checks its disappearance/default binding; unbinds/deletes the context;
releases the DC; destroys/checks the window; unloads DLLs; checks span overflow;
and frees all guest allocations.

## Validation and limits

Evidence: `scratch/runs/20261204-refill-1430-gl-texture-filter-restoration/`.
Initial focused test passed on module SHA-256
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`:
224 public calls, twelve quads and three complete RGBA readbacks, including
guards, ABI and resource cleanup. No defect reproduced.

The required `flock /tmp/wine-build.lock bash tools/build.sh` was interrupted
by the supervisor's disk guard at 5,999,620,096 available bytes, below the
owner's 6,000,000,000-byte floor. Its terminal receipt records SIGTERM and
`leaked:false` for tracked processes. This is not a build pass, nor evidence
of a source regression. The sampled whole-task floor was not maintained.
No build/runtime retry, post-build test or adjacent runtime test was performed.
The test remains uncommitted shared-tree WIP because its code-commit prerequisite
did not pass; only this investigation note is ready for publication. The run
retains the owned new-file patch and initial focused output.

This is the synchronous WAT software path with GPS disabled and a prebuilt
module. Constant coordinates exercise within-level magnification; setting and
querying MIN_FILTER does not independently prove a minified raster path. It
does not test GPU/browser/worker replay, mipmaps, performance or any game route.
No Windows VM or Wine reference was used. No production repair was warranted.
Source/module provenance is recorded as observed; a shared-tree build is not
an atomic snapshot of all concurrent writers. Disk minima are sampled, not
continuous guarantees. No Boat box was created (ID/state/expiry/stop receipt:
null).
