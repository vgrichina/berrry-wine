# GetWindowPlacement caller DWORDs across shared allocations

`GetWindowPlacement` used `gl32` for the input length and `gs32` for all
eleven output DWORDs. The shared-heap authority admits a scalar access only
within one live allocation. Adjacent independently live allocations can
therefore provide all 44 readable/writable bytes while a crossing DWORD is
rejected. Independent byte stores and reads precede every positive query;
these are valid caller buffers, not deliberately invalid fault cases.

The API now reads a shared input length as four bytes and sends every output
field through the existing, unchanged `getwindowrect_store_long`. That helper
admits four shared bytes before writing any of them, in ascending byte order.
Each completed DWORD remains visible if a later DWORD faults. There is no
whole-structure prevalidation. Nonshared pointers retain the existing scalar
path. Target admission, supplied-length rejection, foreign geometry and show
state, child coordinates, desktop handling, LastError and stdcall behavior
remain unchanged. No global memory helper, allocator, host import or other
API was edited.

The maintained public-PE test is
`test/test-getwindowplacement-foreign-whole-api.js`. Its bounded matrix covers
all eleven DWORDs at cuts 1, 2 and 3, adjacent and rounded allocation extents,
two independent 512 MiB process memories, actual TIDs 1–16 and fresh worker
receiver joins. It checks ordinary/local/foreign/child/desktop targets,
public show-state changes, real retirement and numeric reuse, length and
handle rejection, byte guards, caller code/stack, nonvolatile registers and
error preservation. Cross-process allocation access is also exercised in both
directions without a process-private shared-memory mirror.

Missing-byte cases use fresh process scopes and inspect only the external
authority after the terminal exception. They check input-read order and the
completed-field prefix with no partial failing-DWORD writes. Read-only and
unowned sparse controls are separate: public pointer probes establish their
lack of write authority. The pre-existing hot scalar path still writes through
read-only page metadata; an unowned pointer still reads the zero sink length
and rejects the call. Baseline and candidate preserve those policies. Neither
control is counted as positive RW storage, and this repair does not introduce
a general permission check or claim Windows parity for invalid pointers.

The frozen baseline passes ordinary cases and fails valid shared cuts in the
input length and each subsequent output field. Exact source reversion produces
the byte-identical baseline module and is RED. Targeted mutations cover the
length reader, each output store, partial-DWORD writes, field order, eager
structure validation and length rejection. Candidate tests and focused
placement/geometry regressions accompany the locked Node 24 full build and
`tools/check-load-pe-callers.js`.

Evidence, exact hashes, native receipts, mutation results, retained failed
harness attempts and recovery patches:
`scratch/runs/getwindowplacement-valid-shared-splits-20261213T4836/`.
Two harness assumptions were corrected before final validation: maximization
uses the current 640×480 rectangle, and a fresh main-thread initialization is
not a worker receiver rejoin. No original game, browser, performance experiment,
Boat box, Wine run or real Windows VM reference was used. CI is unverified.
