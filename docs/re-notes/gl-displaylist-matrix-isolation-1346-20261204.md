# Display-list texture matrix isolation — 2026-12-04

No defect reproduced. Production remained read-only. This Windows 98 emulator
compatibility test uses public guest x86 calls to compile one texture matrix
push/change/draw/pop list, execute it later, and draw with the restored caller.

Existing suites inspected before implementation: `test-opengl-display-lists.js`
already checks compile-only translation deferral and list draw/material capture;
`test-gl-matrix-stacks.js` and `test-gl-matrix-observer.js` check internal stack
and observer state. `test-opengl-double-matrix-transforms.js` covers public
texture stack values and untextured list pixels separately. The immediate
`test-gl-texture-matrix-stack-1335.js` and
`test-snapshot-gl-texture-matrix-1335.js` cover texture sampling restoration,
without display-list compilation. None combines this sequence; no additional
transform, texture-unit, list-mode or renderer matrix was added.

The contract is OpenGL display-list COMPILE deferral and selected-stack
push/pop preservation: [OpenGL 1.2.1 specification, sections 2.10 and 5.4](https://registry.khronos.org/OpenGL/specs/gl/glspec121.pdf).
Queries and ReadPixels execute immediately during compilation. Production
`gl_list_intercept` runs before `gl_mtx_observe` and returns after capturing
COMPILE commands; playback re-enters the encoder. Matrix operations therefore
execute only at playback and PushMatrix saves the then-current caller matrix.
Public export table identities and stdcall arity are checked by the fixture:
NewList 4345/2, EndList 4257/0, CallList 4212/1, PushMatrix 2924/0,
LoadIdentity 2919/0, Translatef 2927/3, PopMatrix 2923/0, GetFloatv 2899/2.

The new test resolves exports with guest LoadLibraryA/GetProcAddress and
executes authored x86 through the interpreter, using ordinary WAT-owned WGL
and software rasterization. Unexpected host GL command batches throw.
Texture data is an authored 2×2 RGBA8 image: R=(211,31,53,255),
G=(47,193,79,255), B=(61,83,229,255), Y=(239,173,23,255).
NEAREST, REPEAT and REPLACE produce literal pixels on a 4×4 framebuffer.
Modelview and projection remain identity; sampling centers avoid boundaries.

Compilation starts with texture T(0,.5). The list contains PushMatrix,
LoadIdentity, Translatef(.5,0,0), a textured quad, then PopMatrix. Public
queries after the recorded push/change must still return stack depth 1 and
the complete original matrix. ReadPixels after the recorded draw must return
16 opaque black pixels. EndList must preserve the same matrix/depth. Before
CallList the caller changes to T(.5,.5), so restoration cannot accidentally
reuse the matrix from definition time.

| Checkpoint | Literal bottom-to-top rows |
|---|---|
| Compile-only draw | KKKK / KKKK / KKKK / KKKK |
| Playback draw with T(.5,0) | GGRR / GGRR / YYBB / YYBB |
| Following draw with restored T(.5,.5) | YYBB / YYBB / GGRR / GGRR |

Public queries also check the complete restored matrix and stack depth after
playback. All 48 RGBA pixels, full matrix/integer/name outputs and their guards
are checked. Every call checks all 4096 caller stack bytes (including actual
argument/return words), EBX/ESI/EDI/EBP, complete immutable input and code
allocations with guards, bounded return, stdcall ESP, and zero active spans.
Cleanup deletes/verifies the list and texture, unbinds/deletes the context,
releases the DC, destroys the window, unloads DLLs and frees guest allocations;
span overflow must remain zero.

Evidence: `scratch/runs/20261204-refill-1346-gl-displaylist-matrix-isolation/`.
The new test passed 133 public calls. The existing display-list control passed.
The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed; its
wall-time warning is not a performance result. The final new test and existing
immediate texture-stack control are recorded in `focused-final.log`.
Tested canonical module SHA-256:
`23af183798377320dd476597d208cf6ff9da134929b54df8ec4ad20b757b97de`.
Evidence records Git identity and relevant foreign working-tree binary diff;
foreign edits were preserved. No production fix or source ownership was needed.

Limits: synthetic direct software GL, default texture unit, COMPILE only;
no browser/GPU, game, snapshot, native Windows, Wine or performance claim.
No Boat box was created: box ID/state/expiry/create/stop receipt are null.
Publication and resource disposition are recorded in result.json, written last.
