# DK2: runnable Surface4 Unlock reference probe — 2026-12-18

The original demo's first texture-population failure is documented in
[the 8232 investigation](dungeon-keeper2-textures-8232-20261218.md): an explicit
full-rectangle Surface4 Lock succeeds, the guest fills its RGB565 system texture,
Unlock(NULL) fails, and BltFast returns SURFACEBUSY. Choosing the correct older
DirectDraw behavior still requires a real Windows reference. No emulator or
game contract is changed here.

## Run on real Windows

Evidence and the deliverable archive are in
`scratch/runs/coordinator-dd4-reference-20261218T1709Z/`. The archive contains
`DD4REF.EXE`, its C source, build inputs, decoder and instructions. It contains
no game media or Microsoft binaries. EXE SHA-256:
`a9f93ee216c791516f91dd07e3d8c3d5fd1f20003434d24dcdf0a5d9bc0ae1da`
(6,144 bytes).

1. Extract into a fresh writable folder on the Windows 98 reference machine.
2. Run `DD4REF.EXE` there. It writes `DD4REF.TXT` in the current directory and
   exits. It uses an ordinary window and DDSCL_NORMAL, with no display-mode,
   registry, driver or game changes. No administrator access is required.
3. Return `DD4REF.TXT`, including failures or partial output, and identify the
   Windows/DirectX version and display driver. The file records raw GetVersion,
   loaded DDRAW path and available file-version fields. The raw GetVersion high
   word is deliberately not labelled as a build number.

CREATE_NEW preserves any prior report: exit10 means an existing report or
another file-creation failure; use a fresh directory. Exit11 means setup was
incomplete; exit12 means report I/O failed. Exit0 means the finite probe
finished, **not** that any tested operation succeeded. A driver may refuse
video textures; those cases explicitly say SKIP and cannot establish the
video-texture contract. Keep a partial report if a driver stalls during WAIT.

## Cases and observations

The probe queries actual IDirectDraw4 and IDirectDrawSurface4 interfaces.
Each case creates fresh 128×128 RGB565 textures, initially clears both via
NULL Lock/Unlock, and writes a deterministic pattern into the source. It
immediately follows the tested Unlock with `BltFast(0,0,source,NULL,WAIT)`.
It records CreateSurface, QueryInterface, GetSurfaceDesc, initialization,
Lock/Unlock, copy and readback results. Actual caps, format, pitch, pixel
miscompare count and pixel hash distinguish successful copies from zero data.
Any matching Unlock used for cleanup occurs **after** the attempted copy and
pixel observation; it cannot conceal a held source lock.

Each row runs with VIDEO|TEXTURE destination caps0x5000 and separately with
SYSTEM|TEXTURE caps0x1800. The source always requests caps0x1800.

| Kind | Lock rectangle | Tested Unlock argument |
| --- | --- | --- |
| 0 | NULL | NULL |
| 1 | [0,0,128,128] | NULL — original game sequence |
| 2 | [0,0,128,128] | Same RECT pointer |
| 3 | [16,16,48,48] | NULL |
| 4 | [16,16,48,48] | Same RECT pointer |
| 5 | [0,0,128,128] | Different pointer, equal RECT values |

Run `node decode.cjs DD4REF.TXT` on the returned report. The decoder requires
the final END marker and all twelve unique case identities, while retaining
hardware-unavailable SKIPs. That is report completeness, not a verdict about
Windows behavior. Do not substitute emulator output or Wine for Windows.

The ABI constants and Surface4 method order were checked against
[Microsoft's ddraw.h](https://raw.githubusercontent.com/microsoft/win32metadata/main/generation/WinSDK/RecompiledIdlHeaders/um/ddraw.h).
Compile-time assertions enforce 32-bit pointers, 124-byte DDSURFACEDESC2,
pixel-format offset72, caps offset104 and pixel pointer offset36. Current
[Surface7 Unlock documentation](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-unlock)
does not settle the earlier Surface4 runtime's tolerance for this sequence.

## Build and local validation

Source: [surface4-unlock.c](../../tools/v86-reference/probes/surface4-unlock.c).
The delivered `build.cjs`, `kernel32.def` and `user32.def` preserve the exact
compile/link arguments in `build.log`. From the repository root, copy those
three build inputs into a fresh output directory and run its `build.cjs` with
Node. Keep the existing sealed evidence directory unchanged.
Requirements are clang, llvm-dlltool and lld-link; this box's lld-link path is
recorded in that script. No Windows SDK headers, CRT, SSE or MMX are required.
Import libraries are generated from these declarations with
`llvm-dlltool -m i386 -k`; the PE imports only native undecorated KERNEL32 and
USER32 names. It dynamically resolves DirectDraw and optional VERSION exports.
The PE is i386 GUI with OS/subsystem4.0. Link timestamps can differ on rebuild;
record the new digest rather than assuming byte identity.

Emulator-only smoke uses the retained Myst8224 publication module and a
canonical Git source view at `ddb4952a1`, excluding foreign WIP. The final
`native3` run exits through actual guest ExitProcess0 at batch1365, with twelve
completed cases, eight exact pixel-copy controls and four reproduced NULL
Unlock/SURFACEBUSY failures. Truncation, duplicate-case and missing-case decoder
controls reject malformed reports. Native exit0/noLeaks and all tracked PIDs
absent are verified. No timing or game-playability claim follows from this.

The first 500-batch smoke is retained as truncated evidence; its native0 did
not mean probe completion. The second complete smoke predates the added actual
GetSurfaceDesc reporting; its exact v1 executable/source are retained. The final
source was rebuilt and the complete third smoke rechecked. An initial missing
module filename failed before any probe ran and is recorded in `preflight.json`.
The locked canonical full project build also passes (`full-build.log`).

**Real Windows result: pending.** No DirectDraw implementation fix, gameplay
proof, snapshot, WARP or performance gain is asserted by this reference input.
