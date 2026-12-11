# GetWindowThreadProcessId and a retired local target

The [Microsoft contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowthreadprocessid)
returns the creating thread ID, optionally writes the creating process ID, and
returns zero with unchanged PID storage on failure. This is the documented
contract, not a measured Windows 98 VM reference. No numeric LastError rule is
inferred for Windows 98.

Actual CreateWindowExA/DestroyWindow calls reproduce an interval where the local
row is marked retired but the real renderer publication has not yet been
deleted. The previous handler accepted the publication's PID, wrote it to the
caller and returned the retired creator TID. Suppressing PID mirroring at the
host boundary also reproduced success through the still-present local row.
Both creating threads and both querying threads reproduce it. The renderer
delete interception is a deterministic lifecycle observation/reentry seam;
it does not establish concurrent Windows race behavior. No retirement or owner
metadata is injected.

The only production change is an early `wnd_lookup_retired(hwnd)` check in
`handle_GetWindowThreadProcessId`, before the host PID query and optional PID
store. Failure returns zero and consumes the existing 12-byte stdcall frame.
Global registry, lookup helpers, retirement sequencing and local creator
publication are unchanged. NULL/unknown handles retain their previous policy.
Live rows retain host-PID precedence and local-process fallback. Creator TID
continues to come from local creation metadata independently of caller and
WNDPROC; unavailable creator metadata retains historical fallback 1. This
adds no authority to discover foreign-process thread IDs.

`test/test-window-thread-pid-retired-target.js` loads the full production module
and a PE, resolves public API thunks through GetProcAddress, and checks guest
continuations, ESP, nonvolatile registers, complete query frames, output
canaries, unrelated output storage and window state. It covers optional NULL
output, all DWORD alignments in linear/shared-heap memory, all three DWORD
splits across noncontiguous sparse pages, custom/native/zero-WNDPROC windows,
hidden/child/owned windows, live WM_DESTROY/WM_NCDESTROY queries, shared-memory
guest threads, actual slot reuse and a fresh lifetime at the same numeric HWND.
A separate two-process desktop test preserves the existing foreign PID and
unknown-creator fallback without mutating either process's window state.
The original local-creator suite separately retains nested callbacks, WNDPROC
changes, renderer-only foreign queries, zero creator metadata and conflicting
host PID cases. Its tiny `.cjs` fixture adds only a read-only retirement seam
returning zero; its 76 existing assertions are unchanged.

The final original module and exact guard-disabled control each fail 280
assertions and pass 456; the candidate passes all 736. Public calls complete
normally and cleanup passes in all three runs. Only one Wasm function body
changes; the disabled control matches all decoded standard sections and code
bodies of the original. Thirteen focused regression commands pass, including
local creators, foreign-thread destruction, lifetime, geometry, placement,
IsWindow, desktop and actual NE USER.47/far destruction callbacks.

There is no Win16 GetWindowThreadProcessId adapter or call to this handler in
the Win16 bridge. Existing USER.224 GetWindowTask is a separate task-identity
path and remains unchanged. Nearby actual NE tests are regression coverage,
not Win16 parity evidence for this API. No Wine or Windows reference run was
used. This work concerns guest USER compatibility in the Windows 98 emulator,
not real input capture or security research.

Validation used Node 24 and the locked canonical build. Evidence, exact modules,
source patches, compiler input hashes and finite native-scope receipts:
`scratch/runs/windowthreadpid-retired-target-fix-20261211T3308/`.
