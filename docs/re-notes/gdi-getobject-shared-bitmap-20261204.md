# Public allocated-shared BITMAP output

Run: `20261204-refill-1016-gdi-bitmapobject-shared`.

`test/test-gdi-getobject-shared-bitmap.js` checks emulator guest bitmap
compatibility through compiled x86 calls to loader-resolved public GDI exports.
The initial search found allocated-shared LOGPEN/LOGFONT output and
GetBitmapBits pixel readback, plus private BITMAP and sparse-page tests, but
no equivalent public allocated HEAP_SHARED BITMAP structure coverage.

One authored, unselected 3×2 BI_RGB 24-bit DIB supplies four queries:
GetObjectA/W into independent linear and publicly allocated HEAP_SHARED
buffers. Each query requests precisely the 24-byte Win32 BITMAP, rather than
the larger DIBSECTION. Every byte is checked: bmType=0, width=3, height=2,
stride=12, planes=1, depth=24, and bmBits equal to CreateDIBSection's returned
opaque pixel pointer. That pointer must be nonnull, aligned and usable for
the authored 24 pixel bytes; its numeric value is never a fixed oracle.

The test checks the exact INT return of 24, all 32 surrounding guard bytes,
the other allocation, unchanged BITMAPINFO and pointer-cell guards, and
unchanged authored pixels. Every public call checks stdcall stack/argument
guards, EBX/ESI/EDI/EBP and zero outstanding guest spans. Public BOOL cleanup
deletes the DIB, frees/destroys the shared heap and unloads GDI; guest
allocations are freed. A finally block also attempts closure on failures.
No bitmap is selected into a DC and no font is created.

All four cases passed on the retained module, with 28 public x86 calls.
Production remains read-only. This establishes one BITMAP output contract;
it makes no claim about additional API availability or selected-object lifetime.
Focused final verification and the mandatory locked build are recorded in
the run directory, along with exact patches and module/source identities.

References: [BITMAP layout](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-bitmap),
[GetObject return contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getobjecta),
[CreateDIBSection pointer contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-createdibsection).
