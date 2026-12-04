# GL RGB unpack alignment investigation, 2026-12-04

No compatibility defect reproduced. Production remained read-only; no fix is
claimed. Run: `20261204-refill-1308-gl-texture-unpack-alignment`.

Inspected the public API entries, `09a8b-handlers-opengl.wat` validation,
`gl_2d_upload`, row widening and canonical storage; `09a8e-gl-state.wat`
pixel-store validation; `09a8c-gl-encoder.wat` pointer lengths and emission;
`09a8t-gl-texture.wat` finished RGBA8 records; software texture consumption,
and `lib/gpu-stream-webgl.js` upload consumption. Public uploads use context
unpack state to read guest rows and emit tight canonical texels. Raw opcode
45/47 borrowed-length behavior alone is not evidence that the public route
misreads guest RGB rows. The retired JS GL frontend is not a production route.

Existing `test-opengl-texture-copy-readback.js` checks RGB row length/skips and
alignment with literal readback, BGRA subimages, and guarded outputs.
`test-opengl-client-attrib.js` checks restored unpack state and canonical bytes.
`test-opengl-wat-encoder.js` checks borrowed raw uploads and RGBA subimage
snapshots across alignments; `test-opengl-command-stream.js` checks canonical
transport payloads. None inspected implements this exact narrow sequence.

The new test uses compiled x86 CALLs through public LoadLibrary/GetProcAddress
thunks, real WGL creation/binding and GL texture calls. Only window registration
uses the existing harness fixture. A 1x2 texture is a legal odd-width GL1.1
image; the subimage updates column 1 of a 2x2 image. Source bytes are
`11,23,37,41,53,67,79,83`, with eight-byte guards on either side.

Literal observed RGBA texels:

| Call | First row | Second row |
| --- | --- | --- |
| Default alignment 4 image | 11,23,37,255 | 53,67,79,255 |
| Alignment 1 image | 11,23,37,255 | 41,53,67,255 |
| Alignment 1 subimage column | 11,23,37,255 | 41,53,67,255 |
| Restored alignment 4 subimage column | 11,23,37,255 | 53,67,79,255 |

All 48 output bytes, all 24 source bytes, the full integer query allocation,
the 4096-byte call stack, unrelated allocation, stdcall ESP and nonvolatile
registers are checked. The untouched column remains the emulator's zero-filled
NULL-allocation contents; this is a local preservation check, not a claim that
OpenGL specifies NULL texture contents. Texture, context, DC, DLL references
and owned guest allocations are released; span cursor/overflow are zero.

Focused command: `node test/test-gl-texture-unpack-alignment-1308.js` (under one
global emulator flock). Module SHA-256:
`687e671f72ba66b822e40570d1146457ec0787bc96510153cd5b41486b76cfd7`.
The initial locked build and focused test passed. A second locked build also
passed after the test was authored. Concurrent foreign changes produced module
`4e70f7c32f4f965424459c5315891578e31b0ae2c6267a41a21fe3ebfb1ca4ca`;
the focused test was rerun on that module and passed the same 48 calls.

Limits: software WAT-owned WGL with GPS disabled, synchronous glGetTexImage
readback; no browser/GPU rendering, Windows reference, game run, performance
measurement, sparse-page fixture, or independent transport payload assertion.
Existing related tests were inspected, not rerun. No function ownership or
production patch was warranted by this passing reproduction attempt. Foreign
WIP was preserved. No boxes were created (ID/state/expiry/stop receipt: null).
