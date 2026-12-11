# Local GetWindowThreadProcessId creator identity

The primary [Microsoft contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowthreadprocessid)
returns the creating thread, optionally writes the process ID, and returns zero
without changing PID output on an invalid handle. This is a documented contract,
not a measured Windows VM reference or a claim of full Win98 parity.

`wnd_table_set` publishes `current_thread_id` into the parallel creator table
before the HWND publication word. Updating an existing WNDPROC preserves that
creator. `wnd_table_remove` unpublishes the HWND and clears its creator before
releasing the slot. `wnd_get_thread` and the read-only `get_window_thread` export
already expose that metadata. The query handler previously ignored it and
returned a constant 1 even for a live local window created by thread 2.

The handler now returns `wnd_get_thread(hwnd)` when nonzero. Its PID policy is
unchanged for nonzero handles: host registry PID first, then current process ID
for a local record, including standalone PID 1000. `lib/host-window.js` reads
renderer `processId`; `lib/process-desktop.js` reads foreign registry rows.
Neither protocol supplies an authoritative foreign thread ID. A successful
PID lookup with unavailable creator metadata retains historical thread result
1 as compatibility fallback; this is explicitly not foreign-thread parity.
No host registry protocol or owner metadata changes are made.

A separate invalid-input defect was proven at this same API boundary:
`wnd_table_find(0)` intentionally finds an empty slot. The query handler must
exclude NULL before treating that slot as a local window. It now returns zero
and preserves optional PID storage. The shared table helper remains unchanged.

`test/test-window-thread-id-local.js` executes the whole canonical module with a
synthetic PE and loader-resolved public x86 thunks. Two independently initialized
runtime instances share guest memory and create windows under guest identities
1 and 2, using the scheduler's disjoint HWND allocation ranges. No creator
metadata is written by the test. The expected owner comes from the independently
validated creating actor; the read-only creator and generation exports are
additional publication/immutability controls.

The matrix covers both callers, omitted/guarded PID output, actual cross-thread
WNDPROC updates and restoration, real nested x86 WNDPROC SendMessage callbacks,
public destruction and allocator slot reuse, native controls, invalid handles,
and exact guest continuation, stdcall cleanup and nonvolatile registers. A
minimal-host seam suppresses only PID mirroring for real local windows. Another
independent memory/module instance queries a real renderer window with no local
creator record and verifies the retained foreign fallback. Final teardown
removes all renderer rows. This tests deterministic guest execution, not a
concurrent destruction race or thread scheduler fairness.

The original `test/test-window-thread-id-local.cjs` remains byte-for-byte
unchanged and is adopted as a supplementary 76-assertion extracted closure.
Its artificial owner values, record retirement, numeric HWND reuse, zero-owner
and conflicting host PID cases remain explicit seams, not runtime proof.
The runtime test independently proves local creation, WNDPROC preservation,
real slot reuse, invalid output preservation and host-only fallback.

Evidence: `scratch/runs/window-thread-local-creator-20261211T3052/`.
The final exact historical-handler control fails 14 runtime checks while 19
independent checks pass; replacing the creator getter with current caller also
fails 14 checks with 19 passing. The original extracted test fails 49 assertions
before the change and passes all 76 after it. Initial exploratory failures
included a cleanup cascade; finally-based WNDPROC restoration and temporary
window destruction removed that cascade before the final baseline, without
relaxing any identity assertion.
