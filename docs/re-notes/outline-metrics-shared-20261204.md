# GetOutlineTextMetrics shared output, 2026-12-04

Run: `20261204-refill-1125-outline-metrics-shared`.
Purpose: Windows 98 game rendering/API compatibility in Wine Assembly.
All executable calls are authored x86 inside the emulator. No real-user input,
Wine reference run, Windows reference run, game/browser route, or remote box.

## Coverage inspection and bounded contract

Inspected the existing tests before authoring a fixture:

- `test/test-outline-text-metrics.js` calls exported handler wrappers with
  `guest_alloc` output and a bundled Arial substitution.
- `test/test-outline-metrics-mapping.cjs` resolves public exports, invokes the
  dispatcher from WAT, and covers linear/sparse output, every byte split, and
  authored sfnt metrics. It does not execute x86 HeapCreate/HeapAlloc calls or
  allocate HEAP_SHARED output. Its own comment limits its oracle to existing
  project metric/name policy.
- The other GetOutlineTextMetrics test reference is in the WordPad route.
  No equivalent public compiled-x86 actually allocated shared-output fixture
  was found. No existing test was edited.

The new fixture uses only the existing 7,996-byte CC0 authored outline-only
`test/fixtures/ttc-ebdt/complex.ttf`, SHA-256
`719404b7ccf42626db10cd2fb7939f0536a8ddb279619e564f776c70ae7409e7`.
Its provenance and original geometry are documented in that directory's README.
The test does not run its historical Python generator. It independently checks
the pinned bytes, standalone sfnt checksum, table bounds, outline-table presence,
absence of embedded bitmap tables, source roman angle/caret slope/PANOSE, and
English name records. Public GetFontData returns the exact selected font bytes.
Only this font is mounted; no system or bundled fallback fonts are mounted.

Independent contracts:

- Microsoft's [GetOutlineTextMetricsA documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getoutlinetextmetricsa)
  supplies NULL-output sizing and output-capacity semantics.
- Microsoft's [A structure](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-outlinetextmetrica)
  and [W structure](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-outlinetextmetricw)
  document fixed structure size, PANOSE, vertical caret slope 1/0, zero roman
  italic angle, and four name offsets relative to the structure beginning.
- Microsoft's [OpenType name specification](https://learn.microsoft.com/en-us/typography/opentype/spec/name)
  identifies family, subfamily and full-name records. The pinned English
  records independently contain `Fixture Complex`, `Regular`, `Fixture Complex`.
  The face-name contract also corresponds to the supplied LOGFONT face.

The selected numeric subset is deliberately small: fixed size 212/216,
PANOSE ten zero bytes, caret rise/run 1/0, and roman angle zero. Each returned
name offset must be beyond the fixed structure, fit its independently encoded
NUL-terminated literal inside the returned extent, and be aligned for W.
The test does not prescribe offset placement, string duplication or total-size
policy. Observed required lengths are A=268 and W=328.

All remaining payload bytes are compared between linear and shared transports,
after these independent checks. This is not an independent Windows oracle for
scaled dimensions, em-square scaling, font-box coordinates, rounding, raster
results, font substitution, other styles, or arbitrary TrueType fonts. No
system-font numeric values are guessed. Four fills cover one 24-pixel regular
font, A/W, and linear/shared output; there is no new font/size/split matrix.

## Reproduction and narrow repair

The initial compiled module passed the A linear metrics/referents/guards, then
returned zero instead of success for an actual shared allocation. The labelled
fresh reproduction confirms that distinction; both failed scopes completed
their resource cleanup and exited 1. No shared linear-access trap was observed.

The shared helper `gdi_outline_text_metrics` preflight called only
`guest_addr_mapped`, which answers for linear/sparse backing, not the separate
shared-heap authority. Valid allocated shared addresses were rejected before
the existing gathered-span path could read and write them.

After the exact disjoint board claim, the only production change allows
`shared_heap_address` as an alternative in that helper's per-byte preflight.
The existing gather reads the entire shared span through the authority before
any output write; the existing writeback uses guest stores and releases the
span. No metric/name arithmetic, generic mapping helper, host heap authority,
or public wrapper was changed. Non-shared invalid-span validation remains.
This task makes no new invalid/freed shared-pointer error-policy claim.

The helper was checked against HEAD plus precisely this replacement; its public
A/W wrappers are unchanged. The GDI file also contains unrelated foreign edits,
including another owner's GetFontData repair. Those edits were preserved.
Therefore the mixed source and dependent new test remain **uncommitted WIP**.
The evidence contains a reverse-checked isolated `repair.patch`, the new test's
creation patch, relevant full Git binary diffs, and the initial/final module diff.
Only this independent note is published. Recovery requires the recorded source
commit, relevant patch and test patch; the font remains in Git.

## Validation and limits

- Final normal and compatibility modules: each PASS, four fills, 45 public
  compiled-x86 calls. Actual HeapCreate(HEAP_SHARED), HeapAlloc, HeapSize and
  HeapValidate establish storage provenance. The complete 392-byte active
  allocation, inactive allocation, unrelated 73-byte shared allocation, and
  entire 4,096-byte stack are checked. Every call checks stdcall ESP,
  EBX/EBP/ESI/EDI, finite guest return and zero retained/overflowed spans.
- Public GetCurrentObject preserves selection. Cleanup restores selection,
  deletes font/DC, frees shared allocations, calls HeapDestroy/FreeLibrary,
  frees all harness guest allocations, removes the owned VFS font and stops
  host audio. The shared heap itself has system lifetime.
- Existing mapping test: PASS, 28,872 queries, 29,114 calls, zero mapping/control
  failures and zero decoy corruptions. This is existing regression coverage,
  not an expansion of the new fixture's independent metric claims.
- Existing outline-text-metrics test: **FAIL** at line 155, deleting its
  still-selected font (0 versus expected 1), after its metric/name assertions.
  Existing selected-object lifetime behavior is outside this repair; neither
  that test nor the lifetime code was edited. Its process scope closed.
- Initial locked build: deadline terminated after lock contention and beginning
  gates; no build PASS claimed. Final mandatory
  `flock /tmp/wine-build.lock bash tools/build.sh`: PASS, wall-time warning only.
  All 152 recorded compiler input hashes matched the tree when checked.
- Final module SHA-256:
  normal `ce878dd0e692855a29dc94c06741457324d3709169fa6802e8d550551b7aea42`;
  compatibility `87c494b1216098e369c4f7f110932a7960aec65d69041bc478971c43b2e6ad47`.

All subprocess scopes use finite native supervision and disk guards. Emulator
fixtures take one free weighted emulator flock; no build waits hold an emulator
slot. Evidence stays below the task's 64 MiB reservation and actual /home free
space stays above 6 GiB at recorded samples. No source tree or media was copied.
Final receipts and resource/box fields are in the run's `result.json`, written
last. No remote box was created; its ID/state/expiry/create/stop receipt are null.
