# Nested saved brush origins (2026-12-04)

This Windows 98 emulator compatibility case exercises public GDI APIs through
interpreted x86 calls and production DLL resolution. Production files stayed
read-only; no defect reproduced in the initial focused run.

Coverage inspected first: `test-brush-origin-mapping.cjs`,
`test-gdi-brushorg-shared.js`, `test-gdi-brush-origin-previous-1258.js`,
`test-gdi-pattern-brush-saved-colors-1338.js`, and the saved-state section of
`test-wat-gdi-state.js`. Mapping and saved-pattern tests have one saved origin;
the new test adds only the missing nested temporal sequence.

`test/test-gdi-saved-brush-origin-restoration-1440.js` uses one 7×5 top-down
32-bit DIB, one asymmetric 8×8 monochrome pattern and fixed text/background
colors. It draws with origin (2,1), saves level 1, draws at (1,2), saves level 2,
and draws at (3,4). Relative `RestoreDC(-1)` restores (1,2); absolute restoration
of level 1 restores (2,1). Each restoration preserves the existing pixels until
the next PatBlt. Five hand-written whole-image expectations check all 15 drawn
pixels and the remaining 80 sentinel bytes. No rasterizer-derived oracle is used.
An empty-stack restoration fails and preserves origin and pixels.

Every call checks bounded x86 return, stdcall ESP, argument bytes, stack guards,
EBX/ESI/EDI/EBP and released guest spans. Whole BITMAPINFO/source inputs and
guards, the exact DIB pointer output, and complete guarded POINT outputs are
checked. Cleanup restores saved levels and original selections, deletes all
three GDI objects and the DC, unloads GDI32 and frees guest allocations.

Contract references: [SaveDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-savedc),
[RestoreDC](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-restoredc),
[SetBrushOrgEx](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-setbrushorgex),
and [CreatePatternBrush](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-createpatternbrush).
RestoreDC consumes the restored save record; negative levels are relative and
positive levels identify a saved instance. Origins here are in-range device
coordinates, so this case makes no claim about out-of-range normalization.

Evidence: `scratch/runs/20261204-refill-1440-gdi-saved-brush-origin-restoration/`.
Final validation and exact module identity are recorded in its `result.json`.
The focused run passed 52 public calls against module
`945c15bf374bb0d846d064b6fa4276eee88d77c87ace43790b45c68e3403bbdb`.
The required locked build attempt was stopped by its disk guard at
5,996,175,360 free bytes, below the 6,000,000,000-byte floor. Its terminal
receipt records SIGTERM and `leaked:false`; the build log was empty, so build
lock acquisition and build execution are not asserted. There is no build PASS,
post-build focused PASS or adjacent runtime PASS. No retry was made. The test
remained uncommitted WIP at that release; only the investigation note was published.
The whole-task disk floor was not maintained despite sampled guards. The task
adds under 8 MiB; the fleet's 80 MiB reservation is a constraint, not a measured
fleet-wide allocation result.
No Windows VM reference, browser presentation, game route or performance claim
is made. Shared source/host WIP prevents an atomic clean-source provenance claim;
the run retains relevant binary Git diffs and owned-file patches, with module
hashes only (no module copies, per task constraint). No Boat box was created:
box ID, state, expiry and stop receipt are all null.

Completion evidence: `scratch/runs/20261204-refill-1714-gdi-saved-brush-origin-restoration/`.
The released fixture and independent literal whole-image oracle were adopted
byte-for-byte, verified against the earlier retained patch. No duplicate test,
additional cases or production changes were added. A fresh
`flock /tmp/wine-build.lock bash tools/build.sh` passed, followed by the focused
test (52 calls), `test-gdi-pattern-brush-saved-colors-1338.js` (48 calls), and
`test-gdi-brush-origin-previous-1258.js` (42 calls). All three used module
`29bb6f7440bebd14fe88c474bb9957f5e76d0f129da7a45b1b12cb751f93d5b8` and
passed their complete outputs, guards, ABI and resource cleanup checks.
The recorded source/tool/harness input hashes matched before and after the
validation sequence; this sampled agreement does not establish atomic provenance
for the shared dirty checkout. The module is identified by hash, with no copy.
All four supervised scopes exited zero with `leaked:false`; the disk guard used
the 6,000,000,000-byte floor. The global evidence checker reported historical
foreign-run errors, so there is no global evidence PASS. The earlier disk-stopped
attempt remains recorded above. Final publication and sampled disk minima are
in the completion run's `result.json`. No Boat box was created; its ID, state,
expiry and stop receipt are null. No Windows, game-route or performance claim
is made.
