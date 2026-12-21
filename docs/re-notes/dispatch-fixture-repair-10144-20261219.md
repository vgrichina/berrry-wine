# Win16 DispatchMessage extracted fixture — 2026-12-19, task 10144

The existing `.cjs` fixture failed compilation at `win16_msg_wparam32`;
10120's reverted partial repair next failed at `win16_metafile_stream`.
The fixture now extracts the real message-wParam classifier/converter,
metafile handle/stream lookups, GDI metadata lookup and crash helper. It
extracts four production constant declarations and relocates the zero-filled
256-entry metadata table into unused fixture memory. Heap allocation, guest
translation and host crash imports fail if reached; no substitute behavior is
implemented. The existing identity-memory and callback seams remain explicit.

All fixture execution, assertions and catches from `fixture()` onward are
byte-identical to the baseline. No production or extraction-framework changes.
This tests guest Win98 API compatibility, without Wine or real-user capture.

Node 24.18.1: baseline exit 1; repaired **38 PASS / 0 FAIL**. Existing canonical
normal and compat modules each pass all **17 named public NE checks**, the
38-case extracted companion, modal TIMERPROC tests (including 110 extracted
checks), and Win32 DispatchMessage (38 public plus 70 extracted checks).
All six supervised scopes exit 0, leaked false, no termination cause.
One RAM-only restoration of WM_NULL suppression gives **22 PASS / 16 FAIL**.
No production defect was observed. No full build was needed for these two
non-production paths; existing canonical modules were only read.

Evidence: `scratch/runs/dispatch-fixture-repair-10144-20261219/`:
`baseline.log`, `repaired.log`, `checks.json`, six focused logs/receipts,
`closure-audit.json`, `negative-control.json`, owned patches and `result.json`.
