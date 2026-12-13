# GetCharacterPlacementA/W counted input and results header (PlacementInput5196)

This is authored public-PE Windows emulator GDI compatibility work. Evidence
is in `scratch/runs/character-placement-aw-input-header-mapping-20261213T5196/`.
No original game, private binary, Wine, Windows reference, browser, performance
run, WARP, Boat box or deployment was used.

Before editing, two independent baseline calls reproduced valid adjacent
HEAP_SHARED allocation failures in W: a boundary inside cbSize and a boundary
inside an input WCHAR. W passed a between-WCHAR cut and a later header-field
cut. A passed 41 header/input boundary cases unchanged. The defect is scalar
transport, not sparse translation or glyph selection.

Only two calls in `handle_GetCharacterPlacementW` change. Admission reads
cbSize through unchanged `computer_name_load32`; nonaffine input staging reads
each WCHAR through unchanged `system_filetime_read16`. Both already assemble
shared scalars bytewise and retain ordinary gl32/gl16 behavior elsewhere.
There is no new helper, global primitive change, whole-input preflight, or
allocation/cleanup/publication reordering. The A adapter, canonical placement
loop, 5144 checked output transport and 5156 selected-cmap glyph values are
unchanged. Stack argument decoding remains the shared ABI.

The tracked regression has only tracked dependencies and pins literal CC0
cmap bytes and independently authored selected-face glyph expectations. It
covers ordinary and contained shared memory; every internal byte boundary of
the 36-byte header, including all pointers, capacity and cbSize; first, middle
and last WCHAR cuts and between-element controls; discontinuous sparse input
and headers together; read-only input; complete buffer canaries; input/output
and input/header aliases; zero, NULL, invalid and upper-bound counts; unsigned
capacities and cbSize. Actual TIDs 1–16 run in two independent 512 MiB memories,
with two rejoins and two cross-process authority cases. The pair is admitted
with two jointly held nonblocking emulator locks.

The final canonical and candidate compatibility suites each pass 247 cases /
20,318 checks in eleven fresh child processes. Ten terminal cases independently
check finite input read prefixes, unchanged public input/header/output bytes,
and authority-tail or injected-byte refusals. After any trap the harness uses
only host-side inspection and host cleanup. This does not promise zero internal
allocation mutation on input faults or strengthen per-array output atomicity.

Exact source-function reversion reproduces RED. Four mutants are caught:
reverted cbSize reader, reverted WCHAR reader, low-byte WCHAR reads and signed
cbSize comparison. During these compiles another worker added GL diagnostics,
so those modules differ from the original baseline graph. A separate read-only
Git-input reconstruction reproduces the original baseline module byte for
byte, without restoring or writing any foreign source. The original baseline /
narrow candidate pair differs only in the 240-byte W adapter body; every
non-code section and every other function is identical.

Node 24.22.1 locked full builds pass. Focused 5144 (200 cases / 20,334 checks),
5156 (73 / 6,692), GlyphIndices, LOGFONT, font mapping/lifetime, stock bitmap,
font objects and the LoadPE caller gate pass. Final canonical module SHA-256:
`1eee4523b2e6fc96b6d2d555397da6b86075744a47ed2d874364236715391622`.
Its 160 compiler inputs match the recorded shared tree, including subsequently
published GL diagnostics; those changes belong to their author.

The unchanged old 20,067-query mapping oracle remains **expected RED** with
1,034 failures, 361,213 comparisons and zero decoy corruptions. Read-only
instrumentation preserves its expectations and final failing assertion:
all 1,034 backing failures are obsolete outline character-code expectations,
with zero other backing failures. The new regression uses literal cmap values.
The foreign placement files retain their recorded hashes.

Harness failures are retained: an initial VirtualProtect request crossed
separate reservations (corrected to protect each reservation separately), a
signed-versus-unsigned host trace comparison, and one empty-log emulator-lock
denial before a test launched. The first read-only baseline reconstruction
omitted the canonical layout custom section; using the normal layout stamp
produced exact byte identity. None required a production change.

Direct Node scopes have no Worker Stop(memory) endpoint. Physical process
closure is checked in the retained supervisor receipts. External box ID, state,
expiry, create/delete times and stop receipt are all null. CI and real Windows
parity are unverified. Frozen actions and foreign WIP remain untouched.
