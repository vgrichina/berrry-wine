# GetFontData public transport qualification (FontData5208)

Run: `scratch/runs/fontdata-public-transport-20261213T5208/` (ignored).
This is authored public Win32 emulator compatibility engineering. No original
assets, games, private binaries, Wine, remote boxes or Windows reference run.

Source inspection found that `handle_GetFontData` already uses page-bounded
`guest_span_in`/`guest_span_writeback` for the output. The previous shared-output
repair is present; no transport helper or copy loop needed replacement.

The independent baseline instead exposed an omitted raster-provider case.
`GetStockObject(SYSTEM_FIXED_FONT)` selects Fixedsys without a dynamic object
record. With an authored Fixedsys FNT mounted, public `GetTextMetricsA` reports
`TMPF_TRUETYPE` clear and `GetTextFaceA` reports Fixedsys. Nevertheless,
GetFontData returned 8739 bytes from the fallback Arial sfnt's F520 table rather
than `GDI_ERROR`. The retained full-build baseline reproduces this failure
before the semantic edit. Microsoft's
[GetFontData documentation](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getfontdata)
requires an error for a non-TrueType font.

Only `handle_GetFontData` changes: recordless stock font handles return the
existing error before substitution lookup, except CP950 UI stocks that already
select scalable faces. The dynamic-raster guard, selected-font state, table
lookup, offset/count behavior, output page copies, ESP/EAX initialization and
fault publication order remain in their original positions. The new authored
PMingLiU control proves the CP950 scalable-stock path still returns its own
literal raw sfnt and table bytes; it also passes on the baseline.

`test/test-font-data-public-transport.js` contains its own CC0 sfnt tables and
standalone FNT as literals. A long odd-sized F520 table, its reversed second
face, sfnt directory/checksums and a deliberately truncated variant are authored
in the test. No production font parser constructs expected data. The test uses
an authored PE, checks `checkLoadPeEntry(e.load_pe(n))`, and executes x86
PUSH/CALL/RET through public import thunks. Expected output and guards are
literal bytes; actual output is inspected through independent authority storage
or raw translated pages.

The matrix covers raw sfnt/table data, zero/exact/overlong lengths, offsets
including the end and beyond, NULL sizing, missing table, standalone `ttcf`
rejection, truncated table/file, stock and dynamic raster rejection, separate
DCs, indirect Unicode font selection and SaveDC/RestoreDC. These offset and
zero-count assertions preserve the existing emulator contract; no undocumented
Windows precedence or Windows parity is inferred. Every output byte and full
surrounding canary/tail/physical-decoy range is checked across ordinary memory,
shared authority, noncontiguous sparse pages and valid adjacent shared blocks.
ABI, LastError, selection, span release and overflow checks accompany calls.

Both canonical and compatibility builds pass 2376 cases and 153491 checks each.
Each uses actual TIDs 1–16 in two independent 512 MiB memories, fresh TID 16
rejoins, and cross-process shared-authority output with the owner's private
memory hash unchanged. Two emulator slots are held together for each run.
Explicit `--fault=read:N` / `--fault=write:N` modes use fresh processes and
host-only inspection after a terminal authority refusal; these qualify existing
page-gather/writeback prefixes rather than promising array atomicity.

The first new-harness failure was an undersized sparse observation range;
a second attempt never launched an emulator because its slot wait expired.
A public face-length assertion was corrected from 9 to the existing returned
count 8 before the final authored-raster baseline RED. These outcomes are
retained separately. An initial mutation compiler harness supplied unprepared
source to a protected overlay and failed before guest launch; the corrected
harness uses the normal source-closure preparation path. One fault-trace oracle
needed unsigned normalization of imported i32 addresses. A pending mutant
slot waiter was explicitly terminated before emulator launch to release the
build lock for another worker; the final mutation checks run outside that lock.
Read-only source recovery first needed a larger Git output buffer and then the
correct base commit after the resource worker published its independent fix.

Twelve fresh fault scopes pass on baseline and candidate. Exact function
reversion is byte-identical to the retained baseline module and fails the
raster assertion. Three additional mutants fail independently: removing the
CP950 exception, rejecting dynamic scalable fonts, and copying one byte short.
Unchanged reconstruction is byte-identical to the tested candidate; all 160
compiler inputs are recoverable from Git plus the retained source patch.
The final locked Node 24 full build, eight existing focused font checks
(shared output, mapping, indirect input, selected-font lifetime, TTC, font
objects, public font APIs and Big5 GDI), and the LoadPE caller gate pass.

Qualification is bounded to this API contract. Kerning implementation remains
awaiting the separate Windows reference. No CI, Windows parity or performance
claim is made. Box ID/state/expiry/create/delete/stop receipt are all null.
