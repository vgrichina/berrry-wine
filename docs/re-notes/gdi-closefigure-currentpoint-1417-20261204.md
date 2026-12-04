# CloseFigure current-position investigation

Stopped at the reference prerequisite; no defect reproduced, no production
change, and no new test. This is guest GDI compatibility work for the Windows
98 emulator. Evidence: `scratch/runs/20261204-refill-1417-gdi-closefigure-currentpoint/`.

## Existing coverage inspected

- `test/test-wat-gdi-path.js`: the typed-point test records MoveToEx(2,2),
  LineTo(12,2), LineTo(12,10), CloseFigure, EndPath and expects types [6,2,3].
  It checks no painting during recording, but has no subsequent LineTo or
  public current-position output. Its StrokePath test uses Rectangle.
- `test/test-wat-gdi-geometry-handlers.js`: checks current position through
  private field exports for LineTo/PolylineTo and PolyBezierTo. Its mixed
  PolyDraw test explicitly expects PT_CLOSEFIGURE to return to the start.
  That is a different API from CloseFigure.
- `test/test-gdi-path-shared.js` and
  `test/test-gdi-get-path-output-span.cjs`: CloseFigure/GetPath coordinate,
  type and output-span coverage, without the requested following connector.
- `test/test-gdi-path-clip-save-restore-1325.js` and
  `test/test-gdi-fillpath-nested-hole.js`: closed-figure clip/fill coverage.
- `test/test-gdi-polybezierto-currentpoint-1410.js`: public thunks, literal
  POINT bytes, full small-DIB connector images, stack/input/output guards,
  stdcall/nonvolatile checks and cleanup provide a suitable harness pattern.
  Its Bezier contract does not establish CloseFigure behavior.

No equivalent combined public CloseFigure POINT/LineTo/StrokePath case was
found in these suites. A missing test alone is not a reproduced defect.

## Contract boundary

[CloseFigure](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-closefigure)
documents a closing segment to the figure's start and a new figure for the
next added line or curve. It does not explicitly specify the resulting DC
current position. [Path Creation](https://learn.microsoft.com/en-us/windows/win32/gdi/path-creation)
lists the bracket operations without resolving that value.

[Line and Curve Attributes](https://learn.microsoft.com/en-us/windows/win32/gdi/line-and-curve-attributes)
gives a general naming rule for line/curve functions, with Arc, Polyline and
PolyBezier as preservation examples. Applying that rule to the path operation
CloseFigure would be an inference, not an explicit CloseFigure guarantee.
[GetCurrentPositionEx](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getcurrentpositionex)
defines logical POINT output, but does not identify what CloseFigure leaves
there. The modern documentation is not a Windows 98 execution reference.

In contrast, Microsoft's [MS-EMF Point enumeration](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-emf/01b63e3f-19d6-437c-8fc6-2758884bc08d)
explicitly specifies a current-position update for PT_CLOSEFIGURE. Transferring
that rule to the separate CloseFigure API would also be an unsupported oracle.
[LineTo](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-lineto)
defines destination exclusion and position update;
[StrokePath](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-strokepath)
requires EndPath and does not implicitly close open figures. Neither settles
the starting position of the post-CloseFigure connector.

Static source inspection finds `gdi_dc_path_close_figure` marks the final
record and the ended-figure flag, without updating DC current position;
`gdi_dc_path_record_line` uses DC current position when starting the next
figure. This describes the current implementation only, not Windows truth.
Production files contain foreign WIP and remained read-only.

## Required reference and limits

Owner-provided real Windows VM evidence is needed before choosing literal
expected POINT values and exact connector pixels. A useful small reference is
a top-down 7x6 32-bit DIB with a solid one-pixel pen: BeginPath,
MoveToEx(1,1), LineTo(4,1), CloseFigure, GetCurrentPositionEx,
LineTo(4,4), GetCurrentPositionEx, EndPath, StrokePath. Retain the POINT bytes,
the complete DIB and API return values, with surrounding output guards,
stdcall/nonvolatile checks, and object/DC/allocation cleanup. The start and
pre-close end differ; the connector exposes which position was retained.
This is a proposed reference input, with no asserted Windows outputs.

No Wine reference, emulator run, build, pixel assertion, guard/ABI execution,
resource-cleanup execution or performance measurement occurred. No test file
was created. Only this investigation note is committed. No Boat box was
created: box ID/state/expiry/create/stop receipt are all null; no emulator
slots were acquired. Actual free disk was sampled above 6,000,000,000 bytes;
the evidence is below 8 MiB and no module, media or source tree was copied.
