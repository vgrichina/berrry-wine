# GetTextFaceA/W buffer review — 2026-12-04

Outcome: equivalent maintained public-call coverage already exists. No new
fixture or emulator repair is warranted by this bounded review. No runtime was
started and no test/build pass is newly claimed.

This concerns guest game font selection in the Windows 98 emulator.

The primary Windows contracts are
[GetTextFaceA](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-gettextfacea)
and
[GetTextFaceW](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-gettextfacew).
They identify the selected typeface, specify byte capacity for A and WORD
capacity for W, include the terminator in the required length returned for a
null destination, and require terminated, truncated output when necessary.
The non-null, zero-capacity behavior in the existing test is explicitly a
compatibility control; negative counts and invalid HDCs are outside its scope.

`test/test-text-face-mapping.cjs` already exercises the requested matrix:

- Public GetModuleHandleA/GetProcAddress resolution and Win32 dispatch, with
  arity, stdcall stack cleanup, register, stack-byte and unrelated-memory checks.
- CreateFontA Arial and Courier New, CreateFontW Times New Roman, and public
  GetStockObject System (13) and Fixedsys (16), selected into independent DCs.
  Expected names are independent literals, so a universal stock fallback
  cannot satisfy these assertions.
- Both query encodings, twice per face, with capacities 0, 1, 2, 4, name length,
  name length plus one (exact fit including terminator), and 32. Every capacity
  also has a null-buffer query expecting name length plus one.
- Non-null positive capacities expect the first min(name length, capacity-1)
  characters and a literal terminator, with the corresponding copied-character
  return value. W writes two bytes per code unit.
- Full backing-memory snapshots surround direct outputs and every possible
  byte split across adjacent and nonadjacent guest pages, including split
  WCHARs, physical decoys and the null sentinel. These cover leading/trailing
  guard bytes and the unused tail of an oversized destination.
- Independent DC identity and SaveDC/RestoreDC selection checks, plus existing
  public TextOutA/W rendering controls. This review adds no rendering work.

The test was introduced by maintained commit
`8ab3f3f79d0190e8081ddfbc1836571cff825124`, whose recorded subject reports its
public controls, original font regressions and default build passing. That is
historical evidence, not a fresh execution result.

Also read `test/test-wat-gdi-font-objects.js` (Arial null sizing, truncated A,
full W, object identity) and the public font creation/input mapping tests
`test/test-font-indirect-mapping.cjs` and
`test/test-font-face-input-mapping.cjs` (complementary font/query coverage).

Production inspection found both public handlers delegate to
`$gdi_font_write_text_face` in `src/10f-gdi-dc.wat`. It obtains the DC's selected
font, resolves its mapper face, returns length+1 for a null destination,
reserves a terminator for bounded output, and writes A/W output through guest
stores. No reachable documented defect was established. No production function
span was claimed or edited; unrelated GDI/pens/brush work remains untouched.

Evidence: `scratch/runs/20261204-refill-gdi-textface-buffer/` holds the inspected
file hashes, base HEAD, exact relevant pre-existing Git diff, this new-file
patch, publication receipts and final `result.json`. The reserved
`test/test-gdi-textface-buffer.js` was deliberately not created. No downloads,
game/browser/emulator execution, Boat box, source-tree copy or worker was used.
