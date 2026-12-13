# GetTextFaceA/W caller output mapping

Windows 98 emulator GDI compatibility, authored public PE only. No original
game tracing, Windows parity, gameplay acceptance or performance claim.
Evidence: scratch/runs/gettextface-aw-whole-output-mapping-20261213T5132/.

The shared-heap authority accepts scalar accesses within one live allocation.
gdi_font_write_text_face used gs16 for each W character and its NUL, so a
valid WCHAR crossing adjacent live shared allocations was rejected. Sparse
page splits already worked. A's existing gs8 writes already worked.

The fix changes only the two W store calls in that helper to the existing
computer_name_store with width 2. That private checked store validates both
shared bytes before publishing the unit, and preserves gs16 for ordinary
and sparse memory. It also checks the second byte against the shared
authority when a unit starts at the pool's final byte. The class-name WCHAR
helper was not used because its second gl8 would reclassify that address.
Neither helper nor the global scalar primitives were changed.

The realized mapper-face provider, requested LOGFONT, selected font/DC state,
31-byte scan cap, sizing forms, truncation, return counts, LastError and
stdcall epilogues remain intact. Characters are still emitted in order,
followed by NUL. Validation refusal preserves completed earlier characters.
A later store refusal can preserve an already-written byte of the current
WCHAR; the tests explicitly verify this. This is no whole-string or global
atomicity guarantee.

test/test-gettextface-whole-output-mapping.js loads an authored MiniPe with
checked load_pe, then executes public IAT calls through guest x86. Its
literal expected faces are Arial, Times New Roman, Courier New, System,
Fixedsys, and the existing FF_SCRIPT/FONT → Comic Sans MS mapping.
GetObject retains the requested FONT name. The compact table covers:

- Every byte boundary in the complete Arial A/W output, including NUL, across
  adjacent live shared allocations; contained, ordinary page and discontinuous
  sparse controls, with whole backing/decoy guards.
- NULL/count-zero sizing, count 1, truncation, exact/full capacities,
  LastError, complete call frames, nonvolatile registers, independent DCs,
  SaveDC/RestoreDC and requested-versus-realized names.
- Actual TIDs 1–16 in each of two independent 512 MiB guest process memories,
  two fresh rejoins and six representative cross-process authoritative writes.
- Shared allocation-end and pool-end prefixes, injected preflight and late
  store refusals, and existing sparse-unmapped/sentinel suffix behavior.
  Terminal receivers are never called again.

Baseline and exact reversion fail all six within-WCHAR cuts in the full
12-byte Arial W output; all five between-WCHAR cuts pass. The initial focused
baseline also proves A, ordinary, contained and sparse controls. Exact
reversion reproduces the baseline module byte for byte. Five mutants are
rejected for the intended reasons: data-only reversion, NUL-only reversion,
requested-face provider substitution, return-count increment, and unvalidated
byte output that publishes part of a rejected unit.

Node 24.18.1 locked full builds, the new full suite, fourteen existing
text-face/font-mapping/GDI regressions and tools/check-load-pe-callers.js
pass. The baseline/candidate binary comparison changes only function 15944,
gdi_font_write_text_face; non-code sections match. All 160 compiler inputs
and the compiler hash are reconciled; only 10f-gdi-dc.wat differs.

Preparation issues are retained: the initial Node path named an unavailable
version; the first draft incorrectly treated Helv as a realized-name alias;
adding two comment lines initially upset a later line-indexed union gate.
The oracle now uses the established FONT fixture, and the source keeps its
original line count. A run-only grouping also incorrectly expected the latest
baseline control group to pass after adding a shared count-1 W terminator
split; that new case correctly failed on baseline. Separate fresh regression
scopes continued. These were preparation/test issues, not extra emulator fixes.
Missing-font behavior remains outside this task.

Runs use the native supervisor, a 2500 MiB launch gate, two nonblocking
emulator locks acquired together, finite deadlines and a sampled 1.5 GB disk
guard. No Boat box was created: box ID/state/expiry/create/delete/stop receipt
are all null. CI status is unverified.
