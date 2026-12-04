# BltFast destination-key inspection, 2026-12-04

Stopped after static inspection: existing equivalent functional coverage and an
absent specific advertised capability. Production remained read-only; no new
test, runtime, build, repair, or Windows reference run was performed.

## Contract and advertised prerequisite

Microsoft's [BltFast contract](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-bltfast)
defines destination-key transfer, display-memory surfaces, and no clipping.
[SetColorKey](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/nf-ddraw-idirectdrawsurface7-setcolorkey)
places the destination key on the destination surface. No new key ownership
semantics are inferred here.
[DDCAPS_DX7](https://learn.microsoft.com/en-us/windows/win32/api/ddraw/ns-ddraw-ddcaps_dx7)
distinguishes general DDCAPS_COLORKEY from the specific dwCKeyCaps
DDCKEYCAPS_DESTBLT promise (replaceable RGB destination bits).

The inspected `handle_IDirectDraw_GetCaps` zeroes each accepted output and never
writes dwCKeyCaps at byte offset 12, for either HAL or HEL. General COLORKEY is
set, but the specific destination-blit capability is absent. The whole-output
oracle in `test/test-directdraw-caps-output.js` likewise expects offset 12 zero.
This is a source finding, not a newly executed GetCaps result.

## Existing coverage

`test/test-directdraw-key-clip-sprites.js` already calls published x86 COM slot 7
for `fast/distinct`, with destination-single, destination-range, and combined
source/destination modes. Its source pixels are 31+x and destination pixels
63+x (plus an unsigned high-bit bias at 32 bpp), so distinct surfaces are
asymmetric and destination admission is observable. All fit their native pixel
width. The unclipped full 7x6 route runs at 8/16/24/32 bpp through surface
interfaces 1/2/3/4/7. SetColorKey is public and the caller buffer is poisoned.
The oracle admits writes using old destination pixels and compares the entire
padded destination storage plus guards and the entire unchanged source storage.

The fixture checks published thunk identity, bounded guest return, exact
stdcall cleanup and caller RET. It unlocks surfaces, detaches clippers, and
releases queried interfaces, surfaces, clippers, and the DirectDraw object.
Those are inspected assertions/calls, not new runtime passes. It uses a scalar
whole-storage oracle with three literal predicate controls; it does **not**
provide literal whole tiny expected arrays, full nonvolatile-register checks,
or asserted final Release counts. These limitations do not justify duplicating
the existing destination-key matrix under the explicit stop instruction.

`test/test-directdraw-created-surface-keys.js` separately covers destination keys
through Blt, not BltFast. `test/test-directdraw-bltfast-admission.js` omits flag
2 from its valid-copy loop. The older `test/test-directdraw-ckey-blit.js` comment
that destination key is ignored is not an authoritative public contract.
Production BltFast currently translates flag 2 to common destination-key
selection and routes extended keys through the range-copy helper.

## Evidence and limits

Evidence: `scratch/runs/20261204-refill-1404-directdraw-bltfast-destination-key/`.
It records inspection hashes, relevant existing production WIP as a binary Git
diff, the new note patch, publication, and limitations; result.json is last.
No new test file was created. No defect or current pixel/ABI/cleanup pass is
claimed. No emulator slots, media/module/source copies, workers, or Boat boxes
were used. Boat id/state/expiry/create/stop receipt are null. Only this note is
committed; foreign shared WIP is preserved.
