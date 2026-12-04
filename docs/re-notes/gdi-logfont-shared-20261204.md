# Public GetObjectA/W allocated shared LOGFONT output

Run: `20261204-refill-1001-gdi-logfont-shared`.

`test/test-gdi-logfont-shared.js` establishes one emulator guest font layout
contract through public loader/API thunks executed by compiled x86 instructions
against the ordinary built module. It creates one unselected font with
`CreateFontA(-19, 0, 0, 0, 700, 0, 0, 0, 0, 0, 0, 0, 0, "Arial")`.
It uses no DC, rendering, selected-font lifetime or bitmap route.

The documented [LOGFONTA](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-logfonta)
and [LOGFONTW](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-logfontw)
layouts contain five LONGs, eight BYTEs and 32 CHARs/WCHARs: 60 and 92 bytes.
[GetObject](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getobject)
returns the bytes stored and returns LOGFONT for an HFONT. Both exact-size
queries run with independent linear storage and with a live public
HeapCreate(HEAP_SHARED)/HeapAlloc allocation validated by HeapSize/HeapValidate.

Each complete output is checked against an independent literal oracle:
height -19, weight 700, ASCII face Arial (UTF-16LE for W), every other field
zero, and the unused face tail zero. Each 124-byte destination receives a
distinct byte pattern before the call; comparison includes the entire buffer,
with a 16-byte prefix and at least a 16-byte suffix directly adjacent to output.
Every public call checks stdcall ESP, argument/stack guards, EBX/ESI/EDI/EBP
preservation and a released guest-span cursor. Cleanup deletes the unselected
font, verifies handle retirement, frees/destroys the shared heap, unloads the
DLL and frees all fixture allocations.

Inspection found no equivalent public allocated-shared LOGFONT test: font
mapping tests use linear output; the straddled output test calls a private
GetObjectA handler for a BITMAP; the completed shared LOGPEN test covers a pen.
Those tests and foreign selected-font/bitmap lifetime work are preserved.

All four cases (28 public x86 calls) pass on the existing implementation.
No production defect or production edit is claimed. The mandatory locked build
and existing GDI state regression also pass. Evidence retains module identities,
logs, relevant Git diffs, new-file patches and finite supervision receipts under
the run directory. Each short emulator fixture takes one free weighted slot;
the build runs without an emulator slot. No Wine reference or game route is used.

Run after building, inside a free emulator slot:
`node test/test-gdi-logfont-shared.js [optional-module-path]`.
