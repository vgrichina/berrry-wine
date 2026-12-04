# Saved ROP2 pen pixels (2026-12-04)

No defect reproduced; production remained read-only. Added one public-thunk
compatibility test, `test/test-gdi-saved-rop2-pixels-1404.js`.

Inspected the existing WAT line, shapes, state, and public-metafile suites first.
They cover ROP2 arithmetic/rasterization, nested saves, and metafile replay with
temporary XOR. None draws before, during, and after a changed saved ROP2 through
public GDI calls with fixed pen/brush identities and a whole literal DIB oracle.
The saved-background-mode test supplied the public-call/cleanup harness pattern.

The new route uses a 7x5 top-down 32-bit DIB and an asymmetric six-pixel L made
from two endpoint-exclusive LineTo calls. Pen COLORREF 0x00332211 gives literal
BGRX 0x00112233; destination 0x005a96c3 gives XOR literal 0x004bb4f0.
All 35 words are compared in COPY, changed XOR, and restored COPY states.
The untouched border has a nonzero high byte. Brush, pen, and bitmap identities
are checked throughout; RestoreDC must leave existing pixels untouched and
consume the saved state. No object is replaced during the state transition.

Contract sources: [SaveDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc),
[RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc),
[SetROP2](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setrop2),
and [LineTo](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-lineto).
These document saved drawing modes, relative restore/consumption, COPY/XOR
mixing, and excluded line endpoints. This is a documented-contract emulator
test, not a newly measured native Windows 98 reference.

Validation: focused probe PASS before and after the locked full build; adjacent
`test/test-wat-gdi-state.js` PASS; `flock /tmp/wine-build.lock bash tools/build.sh`
PASS (wall-time warning only). Final focused module SHA-256:
`7f0c0b45a821da0955780fae7d0d2670d3da64d028e2c564eac2530b8b415024`.
Its 61 public calls check stdcall ESP, the entire prepared 256-byte stack,
EBX/ESI/EDI/EBP, released guest spans, complete input buffers with guards, and
the exact DIB pointer output with guards. Finally blocks restore selections,
delete objects/DC, unload GDI, free fixture allocations, and check span overflow.
All three supervised runtime receipts report exit 0 and leaked false.

Evidence: `scratch/runs/20261204-refill-1404-gdi-saved-rop2-pixels/`.
Logs, receipts, owned new-file patches, and shared-source binary diffs are
retained; no module/media/source copies were made. Concurrent source changes
mean the captured diff is an observation, not an atomic build-input archive.
The two focused module hashes differ because the required build incorporated
shared changes. No browser, GPU, game, performance, native Windows, or general
GDI acceptance is claimed. No Boat box was created (ID/state/expiry/stop receipt
all null). Task storage remained below 8 MiB; sampled /home free space remained
above 6000000000 bytes, with the three runtime supervisors enforcing that floor.
