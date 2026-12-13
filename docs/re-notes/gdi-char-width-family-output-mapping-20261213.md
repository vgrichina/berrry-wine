# GetCharWidth family INT output mapping — 2026-12-13

`GetCharWidth32A/W` and legacy `GetCharWidthA/W` share
`gdi_font_char_widths`. Its `gs32` output call refused an INT split between
independently live shared allocations even when every destination byte was
writable. Twelve fresh authored public-PE baseline processes reproduce the
three scalar cuts through all four entrypoints; sixteen control processes
pass, including ordinary, unsplit shared, aligned element cuts and sparse
backing.

The change replaces that one call target with the unchanged
`getcursorpos_store_long`. Shared output admits all four scalar bytes before
writing any. Completed characters remain visible when a later scalar faults;
there is no whole-array validation or gather. Ordinary and sparse output
still use the existing `gs32` path. The font provider, ANSI/wide conversion,
selection, strike/cache behavior, range/count/NULL admission, arithmetic,
return, LastError and resource lifetime remain unchanged. The alias handlers
and global memory helpers are unchanged.

`test/test-gdi-char-width-family-output-mapping.js` loads an authored MiniPe
with `checkLoadPeEntry`, then executes compiled x86 calls through its public
IAT. Font creation and selection use public GDI APIs. The existing CC0
`bitmap.ttf` independently specifies 9px embedded advances, a 7px outline
advance for F, and a 4px space. Ordered A..G ranges therefore expose repeated,
wrong-stride and reordered output errors. Stock Terminal and explicit
Fixedsys controls add 8px/16px cells and mapping scale; there are no private
font-record writes.

Coverage includes single/multiple characters, each shared scalar cut,
nonadjacent sparse backing with a physical-neighbor decoy, maximum count,
ANSI byte truncation and the non-ASCII wide fixture mapping, invalid ranges,
NULL and missing/deleted DCs. Actual TIDs 1–16 and rejoined instances use
stock cells while authored face caches stay on their owning instance. Two
independent 512MiB emulator process memories share the system heap authority;
twelve cross-process calls verify output ownership without modifying the
owner's linear memory. Each pair acquires two global emulator slots together.

Fresh terminal scopes check missing suffix bytes, injected refusals of live
scalar bytes, shared-pool crossings, scalar atomicity and completed-character
prefixes. Readonly/unowned sparse mappings and an INT starting beyond the
shared pool document existing emulator behavior, without a Windows-parity
claim. Terminal receivers are never resumed.

Evidence: `scratch/runs/char-width-aw-alias-output-mapping-20261213T5088/`.
Exact reversion reproduces the baseline module byte for byte. Four mutants
are rejected for wrong stride, repeated first character, bytewise stores
without scalar preflight, and eager whole-array admission. Binary comparison
restricts the change to `gdi_font_char_widths`; every non-code section is
identical. Recorded Git revisions, source/new-file patches, compiler facts
and module hashes provide recovery without source-tree snapshots.

Validation: Node 24 locked full build; 19 fresh public-PE modes with 187
successful cases and twelve ordered terminal faults; thirteen focused
GDI/font regressions and the checked-load-PE gate. An additional
`test-font-face-input-mapping.cjs` fails its `GetTextExtentPoint32A` control
identically on the unchanged baseline and candidate; both failures and the
baseline artifact provenance are retained, and that test is not claimed to
pass. CI is unverified. No
original game, browser, performance, native Windows, Wine, Boat or deployment
run is claimed. No external box was created; box ID/state/expiry/stop receipt
are null.
