# Public memory-DC viewport origin pixels

Run: `20261204-refill-gdi-dc-origin-pixels`.

Read `test/test-gdi-origin-validation.cjs`, mapping/pixel coverage, and
`test/test-wat-gdi-state.js` before running. Existing coverage exercises signed
origin getters, independent DC state, mapping and SaveDC/RestoreDC, but no
maintained test called OffsetViewportOrgEx or checked the viewport setters'
returned prior POINT together with restored literal pixels.

Added `test/test-gdi-dc-origin-pixels.js`: public LoadLibrary/GetProcAddress and
executed x86 stdcall calls on one memory DC with a 7x6 top-down 32-bit DIB.
Three differently colored pixels form an asymmetric L. The fixture checks
every DIB DWORD under viewport (-2,-1), after offset (1,-1), after setting
(0,0), and after RestoreDC(-1). Each drawing checks three exact colors and
39 untouched neighbors, including their sentinel high byte. Five setter/offset
calls verify both signed old POINT fields and eight guard bytes on each side.
Zero offset after RestoreDC independently observes the restored origin.
All calls check stdcall stack cleanup, stack guards, argument bytes and
EBX/ESI/EDI/EBP preservation. Bitmap deselection precedes cleanup.

The focused fixture passed 36 public calls and 168 exact pixels, including
156 unaffected pixels. The mandatory `flock /tmp/wine-build.lock bash
tools/build.sh` passed. No origin defect was demonstrated; no production
repair, deletion-lifetime edit, font work, game/browser route or reference
Wine run was needed. Evidence retains the tested module, compiler facts,
relevant working-tree binary diffs, new-file patches, logs and finite process
receipts. No Boat box was created (ID/state/expiry/stop receipt all null).

Existing `test/test-gdi-origin-validation.cjs` also passed: 264 public calls,
228 queries, zero failures. Its first attempt stopped before instantiation
because another worker changed compiler inputs during compilation; that failed
scope closed without leaks and a separate fresh run passed. Both logs and
receipts are retained. The two exercised origin handler bodies match HEAD;
the new test requires no foreign pending repair.
