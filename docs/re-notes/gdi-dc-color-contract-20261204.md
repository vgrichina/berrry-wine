# Public DC brush/pen color prerequisite gap

Run: `20261204-refill-1005-gdi-textcolor-shared`.

This is emulator guest rendering compatibility. A search of `test/`, `docs/`,
`src/` and `lib/` found no equivalent public compiled-x86
GetDCBrushColor/GetDCPenColor scalar contract or DC_BRUSH/DC_PEN drawing proof.
Existing ordinary pen/brush drawing tests do not exercise these APIs.

The focused fixture `test/test-gdi-dc-color-contract.js` remains **uncommitted
WIP**, with its exact new-file patch retained in the run. Its public probe loaded
gdi32.dll, created a compatible DC, resolved all four getter/setter names, and
called GetStockObject for selectors 18 and 19. All four GetProcAddress results
and both stock handles were zero. The probe failed its capability prerequisite;
it did **not** execute the scalar color assertions or draw pixels. Its 14 public
compiled-x86 calls passed stdcall cleanup, stack guards, nonvolatile-register
preservation and zero outstanding guest spans. The DC, DLL and guest allocations
were released on failure. Tested module SHA-256:
`70cb7c042cdf1cfb0944635576d06be2731d1ffa4676e995628ef65530969d31`.

This is a missing requested capability, rather than a demonstrated shared-memory
output defect: these getters return COLORREF directly in EAX and take no output
pointer. No HEAP_SHARED allocation or broad output matrix belongs in this test.

The proposed contract has two asymmetric brush/pen color pairs:
`00563412/00c3a17f` then `00a46e29/0038b7d2`. It checks old-color setter returns
and current-color getter returns, selects DC_BRUSH/DC_PEN once, draws two small
rectangles, and checks six independently authored literal GetPixel/DIB samples
(two interiors, two outlines, two untouched pixels). This remains an unexecuted
oracle; no drawing proof is claimed.

Production stayed read-only. `handle_GetStockObject` currently accepts classic
Win98 selectors only, and `test/test-wat-gdi-state.js` explicitly requires 18/19
to return NULL. None of the four DC color APIs is in `src/api_table.json`.
Completing the requested drawing requires changing that existing selector
contract and adding DC color storage/raster integration, beyond editing a
disjoint getter handler. This task forbids changes to foreign GDI handlers and
selected-object lifetime, so no production claim was taken and the failing test
was not committed to main.

Microsoft documents the getters as scalar COLORREF returns (CLR_INVALID on
failure), and the setters as returning the previous color. Selected stock DC
objects use their DC's current color. The documented minimum client is Windows
2000; adding this surface is an extension of the current explicit Win98 stock
selector policy:

- [GetDCBrushColor](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getdcbrushcolor)
- [GetDCPenColor](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getdcpencolor)
- [SetDCBrushColor](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setdcbrushcolor)
- [SetDCPenColor](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setdcpencolor)

The mandatory locked build initially failed the foreign
`lib/storage.js:host-file` callback-census hash review. That failure was retained
and reported on the board; no foreign review or production file was edited.
The existing `test/test-wat-gdi-state.js` passed in a separate finite supervised
scope, including its explicit rejection of stock selectors 18 and 19. The run's
final metadata records process cleanup. Only this independent finding note is
published; the desired capability test remains failing WIP.
