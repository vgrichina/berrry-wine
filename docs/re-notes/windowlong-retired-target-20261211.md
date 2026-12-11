# GetWindowLong known retired targets

Win98 guest USER metadata compatibility, using authored PE/NE guests and normal
API calls. No real input, security research, Wine reference, or game startup.
The [GetWindowLongA contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowlonga)
describes the indexed metadata and extra LONG values, and zero on failure.
This establishes no numeric Win98 LastError rule. The existing LastError policy
is retained.

Public CreateWindowEx/SetWindowLong/DestroyWindow reproduced nonzero stale
metadata during both renderer publication deletion and subsequent class
teardown. At these ordinary destruction boundaries, the row is explicitly
retired but its fields remain allocated. The original handler read those fields
without target admission. The corrected final-input baseline has 2,848 passing
checks and 236 failures, all in retained/published retired-target queries.

Only `handle_GetWindowLongA` changes: an existing read-only
`wnd_lookup_retired` check returns EAX zero and consumes the existing 12-byte
stdcall frame. W still delegates to A. Field accessors, procedure identities,
encoding, extra storage, and retirement timing are untouched. Absent rows keep
the existing desktop/host-only STYLE fallback and unknown/NULL policy. A
blanket live-row guard fails four checks, including host-only STYLE. NULL's
existing HINSTANCE answer after clearing all windows remains the image base.

`test-windowlong-retired-target.js` exercises the full production module through
loader-resolved x86 entrypoints. Its 3,084 checks cover A/W STYLE, EXSTYLE, ID,
USERDATA, HINSTANCE, child parent and popup owner, WNDPROC, and registered extra
LONGs at offsets 0/4/8/12/24; hidden, zero-metadata, zero-procedure, custom,
built-in and Unicode-class windows; A/W subclass changes; both retirement
boundaries; slot replacement and deliberate same-numeric-HWND new generations.
Actual x86 WM_DESTROY/WM_NCDESTROY callbacks still observe live metadata.
Queries preserve region/renderer/heap state, LastError, complete stack frames,
nonvolatile registers and a once-only continuation. Retired queries make no
host calls. The disabled guard reproduces all 236 failures. Original, disabled
and blanket variants differ from the final module only in function 4938
(`handle_GetWindowLongA`); all compared ABIs match.

The test also runs 11 actual loader-relocated NE USER.135 cases, with public
USER.57/41 registration/creation and USER.136 writes. They preserve LONG DX:AX,
Pascal cleanup, nonvolatiles, mapped parent/owner handles and far procedures,
including live far destruction callbacks. The existing NE callback suite also
passes with two full HWNDs sharing the same low word. Win16 mapping and
built-in WNDPROC-thunk fallback are unchanged; these checks do not claim
Win16 parity at a retained retirement boundary or a Windows reference trace.

Thirteen focused tests pass after updating exactly one obsolete stale GWL_ID
expectation in each of GetDlgItem and GetDlgCtrlID; their raw retained-field
checks and original API assertions remain. Coverage includes extra bytes,
classes, subclassing, IDs, A/W message text, lifetime and activation. Node 24
locked builds pass. The initial new fixture mistakenly used 40 registered extra
bytes, triggering the current >=30 dialog heuristic when writing offset 4.
It now uses 28 registered bytes and valid offsets; storage policy is unchanged.
The initial fixture failure, preserved NULL oracle correction, initial focused
GWL_ID failure, and an optional evidence-copy ENOENT are recorded honestly.

Evidence: `scratch/runs/windowlong-retired-target-fix-20261211T3364/`.
Source recovery uses the recorded Git commit and exact owned patches; modules,
binary comparisons, logs, compiler input pins and process-scope receipts are
retained there. No browser, capture, benchmark box or external endpoint is used.
