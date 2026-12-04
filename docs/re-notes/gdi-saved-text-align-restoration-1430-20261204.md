# Nested saved text alignment, 2026-12-04

No defect reproduced. Production remained read-only. The released fixture and
independent literal whole-image oracle were adopted byte-for-byte, then passed
fresh focused and adjacent checks after a successful mandatory locked build.

Completion evidence: `scratch/runs/20261204-refill-1714-gdi-saved-text-align-restoration/`.
Earlier evidence: `scratch/runs/20261204-refill-1430-gdi-saved-text-align-restoration/`.

## Completion verification

`flock /tmp/wine-build.lock bash tools/build.sh` passed in this task, followed by
fresh executions of the unchanged focused test on the canonical and compatibility
modules. Both passed 53 public calls, four unique literal whole images, seven
independent POINT checks, guards, stack/register ABI checks and resource cleanup.
Fixture SHA-256 remains
`d61065633a797a002c1b5346d44d59c911ebe074e0ed99509ef516de7a40a590`.
No duplicate fixture or matrix expansion was added.

The existing adjacent tests also passed on the canonical module:
`test-gdi-text-alignment-pixels.js` (27 calls),
`test-gdi-updatecp-sequence-pixels.js` (34 calls), and
`test-gdi-save-text-character-extra-1417.js` (saved spacing and successive draws).
The compiler's 152 recorded input hashes matched the checkout when inspected.
Each runtime scope used one global emulator slot; the build held no emulator
slot. All six supervised scopes exited successfully without leaked processes,
under finite deadlines and a 6,000,000,000-byte free-disk guard. Module hashes,
receipts, relevant binary Git diff and the exact new-file patch are in the
completion evidence. No source, module or media copies were made.

The earlier disk-stopped build below remains an unsuccessful historical attempt;
its focused pass was not used as evidence of this completion's build pass.

## Coverage inspected

- `test-gdi-text-alignment-pixels.js`: public OEM right/baseline draw, no save.
- `test-gdi-updatecp-sequence-pixels.js`: public OEM successive CP advances, no save.
- `test-gdi-save-text-character-extra-1417.js`: restored spacing and successive
  CP draws with an authored font; alignment is never changed.
- `test-wat-gdi-state.js`: nested private state restoration, no public alignment
  change followed by independently expected text pixels.
- Saved background mode, selected font lifetime, bitmap selection, and text
  face/charset suites cover other saved attributes, not this temporal sequence.

No equivalent public nested alignment/update-flag pixel test was found.
Stock bitmap fonts and the prebuilt module were present.

## Contract and focused result

[SetTextAlign](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-settextalign)
defines left/right reference edges, previous-setting returns, explicit references
with NOUPDATECP and current-position references with UPDATECP.
[SaveDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc)
pushes DC state;
[RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc)
restores relative or absolute saved states and consumes the restored state and
newer saves. The test exercises the emulator's Windows 98 GDI compatibility.

`test/test-gdi-saved-text-align-restoration-1430.js` uses only public x86 thunks
resolved through LoadLibraryA/GetProcAddress for GDI operations. It selects
OEM_FIXED_FONT and a top-down 25x17 BI_RGB 32-bit DIB. Host text rendering and
measurement imports throw. Literal A masks use the documented ANAKRON substitute
in `docs/bitmap-font-review.md`: 8x12 cell, advance 8, seven ink rows.
The glyph is an open substitute, not Microsoft Terminal artwork.

One bounded sequence saves LEFT|UPDATECP at (2,2), then RIGHT|NOUPDATECP at
(19,4), mutates to LEFT|NOUPDATECP at (5,3), draws at explicit (6,2), restores
the inner state and draws right-aligned at explicit (22,2), then restores the
outer state and draws twice using deliberately off-surface explicit references.
Four unique literal whole images and an additional failed-restore preservation
check cover every visible color byte and every untouched BGRX byte. Independently
specified POINT bytes check (5,3), (19,4), (19,4), (2,2), (10,2), (18,2), (18,2).
Neither restore repaints the existing pixels. Both saved levels are consumed.

The focused run passed 53 public calls. Every call checks the complete stack
allocation, arguments, stdcall ESP, EBX/ESI/EDI/EBP, thunk bytes, input buffers
with 16 guard bytes and established output buffers with 16 guard bytes. Cleanup
restores selections, deletes the bitmap and DC, unloads GDI, checks span cursor
and overflow, and frees owned guest allocations. The stock font is not deleted.

Command: `node test/test-gdi-saved-text-align-restoration-1430.js`, under one
nonblocking `/tmp/wine-emu-slot-{1,2,3}.lock`, supervised by
`tools/native-supervise.cjs` with a finite deadline and 6,000,000,000-byte disk guard.
Focused receipt: exit 0, `leaked:false`.
Loaded module SHA-256:
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.

## Earlier build stop and limits

`flock /tmp/wine-build.lock bash tools/build.sh` was attempted without an emulator
slot. Its supervisor stopped it with SIGTERM on a sampled free-space value of
5,988,573,184 bytes. Receipt: `terminated:"disk low space"`, `leaked:false`.
There was **no build pass**, post-build runtime pass, or test commit in that earlier task.
No retry followed this terminated process scope. The shared disk floor was not
maintained throughout the task; the guard stopped owned work on detection.

The focused run used an existing module; its exact original compiler-input
snapshot is unknown. Recorded Git revisions and relevant dirty diffs describe
the shared checkout at observation times, not an atomic source provenance proof.
No module, media, or source-tree copy was made. Tracked tests do not read evidence.
Ink's unused BI_RGB high byte is unspecified and deliberately unconstrained;
all untouched bytes, in-DIB border pixels, output spans and their allocated guards
are checked. No claim is made for memory outside the DIB allocation, other font
providers, RIGHT|UPDATECP behavior, other vertical alignments, or native Windows
reference execution. No Wine reference, browser, game route or benchmark was run.
No Boat box was created: box ID/state/expiry/create/stop receipt are all null.

The earlier uncommitted test is recoverable from its owned new-file patch.
The completion above supplies the required fresh build and runtime checks for
publishing that exact fixture. Foreign WIP was preserved; no production repair
was needed or attempted. No Boat box was created by either task; box ID, state,
expiry and stop receipt are null.
