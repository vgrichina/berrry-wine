# DirectDraw source-key inclusive range — 2026-12-04

Run: `20261204-refill-0944-directdraw-source-key-range`.

`test/test-directdraw-source-key-range.js` establishes one public x86 COM
contract on two caller-backed system-memory RGB32 surfaces, each 5×1 with
24-byte pitch, four padding bytes and 16-byte guards. It sets source range
`[0x00345660, 0x00345680]` using `DDCKEY_SRCBLT | DDCKEY_COLORSPACE` (`0x9`),
then performs one equal-size `Blt` using `DDBLT_KEYSRC | DDBLT_WAIT`
(`0x01008000`), NULL rectangles and NULL effects.

| Source position | Source pixel | Initial destination | Literal result |
| --- | --- | --- | --- |
| Below lower | `0x0034565f` | `0x00112233` | `0x0034565f` |
| At lower | `0x00345660` | `0x00223344` | `0x00223344` |
| Interior | `0x00345670` | `0x00334455` | `0x00334455` |
| At upper | `0x00345680` | `0x00445566` | `0x00445566` |
| Above upper | `0x00345681` | `0x00556677` | `0x00345681` |

All pixels are read through public `Lock` output pointers using its returned
pitch. Public `GetColorKey` confirms the stored endpoints. The fixture checks
success HRESULTs, published COM slot identities, exact stdcall stack cleanup,
EBX/EBP/ESI/EDI preservation, zero outstanding guest spans, descriptor and key
input preservation, guarded outputs, source preservation, destination padding
and guards. Finally it unlocks surfaces, checks final COM releases and frees
all fixture guest allocations.

Inspection first found related coverage:

- `test-directdraw-key-clip-sprites.js` exercises setter ranges over truecolor
  endpoints, but derives expected copies with a predicate and coordinate model
  inside a broad format/interface/clip/overlap matrix.
- `test-directdraw-created-surface-keys.js` exercises creation-descriptor ranges
  with a generated oracle; its setter calls remove keys after those checks.
- `test-directdraw-keyed-sprite-pixels.js` has literal RGB565 single-key pixels,
  without distinct range endpoints.
- `test-directdraw-getcolorkey-output.js` checks key state/output rather than
  this literal public pixel contract.

The new fixture supplies the missing small, literal five-position oracle; it
adds no format matrix. Baseline passed all 18 public calls, including the three
final releases, so no production defect was demonstrated and no production
span was claimed or changed. Foreign mirror and GetPixelFormat work is outside
this contract: DDBLT_DDFX is absent and GetPixelFormat is never called.

Microsoft's [SetColorKey documentation](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-setcolorkey)
defines COLORSPACE as the range selector and SRCBLT as the source blit key.
[DDCOLORKEY](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/ns-ddraw-ddcolorkey)
defines the low/high range members and the equal-endpoint single-color case.
[Blt](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-blt)
defines KEYSRC, WAIT and NULL full-surface rectangles. Inclusive endpoint
behavior is the explicit emulator regression expectation demonstrated here;
this run makes no claim of a real Windows measurement and uses no Wine run.

Reproduce: `node test/test-directdraw-source-key-range.js [module.wasm]` under
one free emulator-slot lock and finite native supervision. The run directory
retains logs, supervisor receipts, exact relevant dirty diff, owned new-file
patches and tested module identity. Mandatory locked full build and the original
literal RGB565 keyed-sprite control both passed before publication. No game,
browser route, worker or benchmark box was created.
