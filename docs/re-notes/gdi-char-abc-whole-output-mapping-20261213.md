# GetCharABCWidthsA/W output mapping — 2026-12-13

Both ABC loops used three `gs32` calls per character. A LONG split between
independently live shared allocations failed despite every destination byte
being valid and writable. The baseline reproduces this through A, B and C in
each API; ordinary and unsplit shared controls pass.

The change replaces exactly those six call targets with the unchanged
`getcursorpos_store_long`. For a shared starting address this helper admits
all four bytes before writing any; ordinary/sparse outputs retain `gs32`.
The loops still write A, B, C, then advance to the next character. A fault
retains completed fields and characters and leaves its scalar untouched.
There is no array preflight or output gather.

ANSI still measures each byte through `host_measure_text`, returning
`(0, width, 0)`. W still uses its selected bitmap/TrueType glyph provider,
scaling and `(A, B, advance-A-B)` formula. Range, NULL, font/DC admission,
conversions, return values, LastError and resource lifetime are unchanged.
Neither the dispatcher nor any provider/global memory helper changes.

`test/test-gdi-char-abc-whole-output-mapping.js` loads an authored MiniPe via
`checkLoadPeEntry`, then calls the public IAT thunks with compiled x86. Its
expected ABCs come from the existing CC0 `bitmap.ttf` fixture's authored
metrics (`W=(-1,5,5)`, `A=(0,9,0)`) and established stock/explicit Fixedsys
cells. It checks full destination guards, all eleven cuts through a record,
nonadjacent sparse backing and its physical-neighbor decoy, single/multiple
characters, ANSI 256-count admission, W's final code point and wide alias,
byte truncation, mapping scale, missing/deleted DCs, actual TIDs 1–16,
independent 512MiB process ownership and rejoined receivers. Fresh fault
scopes cover every field in two characters, injected valid-byte preflight
refusals and shared-pool ends. Terminal scopes are never resumed.

The initial test incorrectly expected outline ink at a 24px selection that
uses an advance-only path, and mixed authored font caches between newly
joined Wasm instances. Those harness failures are retained in the evidence.
The final test uses the owning instance for authored signed metrics and
stock fonts for thread/rejoin cases; no font engine change was made.

Evidence and recovery: `scratch/runs/char-abc-widths-aw-whole-output-mapping-20261213T5076/`.
It retains baseline/candidate modules, exact Git/diffs, compiler facts, native
receipts, baseline failures, exact-reversion and selected-mutant results.
The selected mutations restore each of the six raw field calls individually,
reverse A/B order, or eagerly admit the next character; all are rejected by
the intended checks. Reversion reproduces the baseline module byte for byte.
The binary comparison restricts changes to the two ABC function bodies;
every non-code section is identical.

Validation passed: Node 24 locked full build; 28 fresh public-PE processes
with 194 successful cases and 24 ordered faults; 13 focused GDI/font
regressions; and the checked-load-PE gate. The expanded baseline has 18
valid shared-split failures and 10 passing controls. The final injected
refusal cases target live scalar bytes, separately from allocation-end
faults. CI is unverified. No original
game, browser, performance, native Windows, Wine, Boat or deployment claim.
No external box was created; box ID/state/expiry/stop receipt are null.
