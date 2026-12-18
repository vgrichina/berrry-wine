# JA2 Surface2 whole-lock reference request

2026-12-18. This is Windows 98 emulator compatibility engineering. The original
JA2 demo's first source-surface Lock succeeds at `0044a65d`: Surface2,
OFFSCREENPLAIN|SYSTEMMEMORY (`0840`), NULL rectangle, 108-byte descriptor,
flags zero, returned pixels `7ef60004`. Its Unlock at `0044a6c7` passes
`074ffdec`, an address containing a zeroed descriptor, and returns
`80070057`. The retained lock then makes later BltFast calls return SURFACEBUSY.
Worker 8360 retains the original owning-CPU trace. This identifies the
argument mismatch; it does not establish a Windows-compatible repair.

[Microsoft's legacy Unlock documentation](https://learn.microsoft.com/en-us/previous-versions/ms785098%28v%3Dvs.85%29)
describes the returned pixel pointer as the pairing argument. It does not
establish native Windows 98's tolerance of this mismatched whole-lock case.
Do not replace it with Surface4/7 RECT semantics or force-unlock the game.
The [earlier Surface4 probe](dk2-surface4-reference-20261218.md) concerns a
different interface and argument shape.

The authored [Surface2 probe](../../tools/v86-reference/probes/surface2-unlock.c)
uses native DirectDraw2/Surface2. Its GUIDs and method order were checked
against [Microsoft's header](https://raw.githubusercontent.com/microsoft/win32metadata/main/generation/WinSDK/RecompiledIdlHeaders/um/ddraw.h).
Compile-time assertions enforce 32-bit pointers, 108-byte DDSURFACEDESC,
pixel-format offset72, caps offset104 and pixel pointer offset36.

Run `DD2REF.EXE` once in a writable real Windows 98 directory without an
existing `DD2REF.TXT`; it uses CREATE_NEW. Return that report and the DirectX
and display-driver identity. The corrected v3 probe uses BltFast flags zero, matching the newly identified
original slot7 call; v2 used WAIT and is superseded. The report retains raw OS version, DDRAW path
and version, actual surface caps/format, Lock/Unlock HRESULTs, the immediate
BltFast result, pixel readback and matching cleanup. No DirectDraw operation
is inserted between the tested Unlock and BltFast. Fresh source/destination
objects are used for each of sixteen cases: eight Unlock variants across
system-memory and video-memory destinations. The source matches the game's
system-memory offscreen caps. Normal cooperative mode is used; this probe
does not reproduce the whole game's primary/flip-chain configuration.

Whole-lock cases pass NULL, exact pixels, a zeroed descriptor, the filled Lock
descriptor, pixels+2 and a RECT address. Partial-lock controls pass exact pixels
or a zeroed descriptor. Unsupported creation/format cases remain SKIP.
`node decode.cjs DD2REF.TXT` checks report structure/completeness, not Windows
behavior. Keep actual caps and skipped cases when interpreting a result.

Recovery and build inputs are in
`scratch/runs/coordinator-dd2-reference-20261218T1944Z/`: source, build.cjs,
KERNEL32/USER32 import definitions, executable, decoder and README. Build with
Node from the repository root using a fresh output directory and those inputs;
clang, llvm-dlltool and lld-link are required. The i386 GUI PE targets
OS/subsystem4.0 and requires no CRT, SSE or MMX. Link timestamps may change
its digest on rebuild.

The native executable compiles with warnings treated as errors. PE architecture,
subsystem, and three malformed-report controls pass; the canonical locked full
build passes. Those checks use synthetic report text, not native behavior.
The v3 emulator-only mechanics run completed all sixteen cases on the retained
canonical 18add module/map: six exact pixel-copy controls and ten rejected
Unlock/SURFACEBUSY pairs. Guest ExitProcess0 and native0/noLeaks are recorded.
These observations validate the probe/report path and reproduce the current
emulator contract; they do not supply a Windows reference. No Wine run or
real Windows result is claimed. Native behavior,
a generic emulator repair, tactical gameplay and clean JA2 Quit remain open.
