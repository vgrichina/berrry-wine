# SetScrollPos live-target admission

Win98 guest USER scrollbar compatibility only. The production change is seven
lines in `handle_SetScrollPos`; it uses `wnd_lookup_live` before looking up or
accessing a scrollbar record. NULL otherwise selects an empty WND row, and a
retired window can retain its published row during actual destruction. Rejected
targets return zero, pop the existing twenty-byte stdcall frame, preserve numeric
LastError, and perform no scrollbar, paint, host or guest callback work.

Microsoft's [SetScrollPos contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setscrollpos)
identifies the target window/control, the horizontal, vertical and control bars,
the previous-position result, and the redraw argument. The new admission check
does not change range clamping, threading, standard-bar repaint policy or custom
control message routing. Existing live SB_CTL behavior is a regression contract,
not an added claim of Windows custom-control parity. GetScrollPos, SetScrollRange
and GetScrollRange are outside this repair; their concurrent owners' edits were
preserved. No Windows VM reference measurement or game-progress claim is made.

`test/test-setscrollpos-invalid-target.js` loads an authored PE into the whole
production module and resolves actual public USER imports. Real CreateWindowExA
calls provide custom, builtin, hidden, minimized, zero-procedure and horizontal
and vertical scrollbar controls. In-range zero, positive and negative positions
check old-position returns, the selected axis, redraw false/true, unchanged
LastError, guest continuations, nonvolatile registers, exact ESP cleanup, caller
frame/code canaries and all scrollbar records. Invalid calls compare full window,
scrollbar, update-region and paint tables, renderer state, guest callback logs
and every host import. Cases cover NULL with empty/partial/full/emptied tables,
an unknown HWND, actual DestroyWindow, row reuse, fresh numeric-handle lifetime,
and reentry while a retired row and its host mirror still exist. The retirement
observation uses a host deletion observer; it does not manufacture retirement or
seed WND/bar records.

The implemented Win16 USER.62 bridge shares this handler. `--win16` loads an
authored NE with real loader-relocated far Pascal calls, USER.41 windows,
USER.64 ranges and USER.53 destruction. It checks signed position narrowing to
AX, both control orientations, ordinary bars, NULL/unknown/destroyed handles,
SP/nonvolatiles, guarded data and continuation gates. This exercises the actual
adapter without changing it or inventing Win16 parity. A destroyed HWND16 can
map to NULL, so this is not a separate claim about a retained Win32 row there.

Evidence: `scratch/runs/setscrollpos-invalid-target-fix-20261211T3252/`.
The original and a fresh guard-disabled module are byte-identical (raw SHA-256
`342d5a5e8665ae4b886898f92bbb99a08dc5900d74560576d5b7b282a1703ec6`).
They fail 24 of 139 Win32 cases and 19 of 40 Win16 cases. The candidate passes
all 139 and all 40. Raw candidate SHA-256 is
`333c525a425750a39c8fb7616bb4ae728d4c994c643c415448fb7c866918bf17`;
the build adds only its inert region-layout custom section. Canonically stamped
candidate calls also pass. Node 24 builds use `flock /tmp/wine-build.lock bash
tools/build.sh`; final shipped-module and source identities are recorded in the
run rather than inferred from the concurrently changing shared build directory.
The final locked build also passes all 139 Win32 and 40 Win16 cases with the
other workers' scrollbar guards present. Twelve focused regressions pass:
Win16 scrollbar controls, SCROLLINFO axis selection and page clamping, native
child scrollbars, Win16 window-timer lifetime, ShowScrollBar/EnableScrollBar
target admission, GetScrollRange, GetScrollInfo and SetScrollInfo, all 9,904
shared-client queries, and BeginPaint erase callbacks. Four supplementary
failures below are retained separately; the whole broad batch is not green.

Failures retained without expansion of this task:

- The first Win16 fixture used an out-of-table mapped handle and hit the bridge's
  deliberate trap. That scope ended; a fresh fixture uses a small opaque HWND
  that passes through the existing bridge. The corrected original still fails
  the target-state checks, and the candidate passes.
- The supplementary untracked scrollbar WM_CREATE extraction reports 1,428
  failures; its selected functions exclude SetScrollPos, so this repair cannot
  change its extracted module. It was left untouched.
- `test-paint-work-counts.js` traps at its foreign-dirty setup (line 159), before
  its randomized sequence. A fresh module with only this guard disabled traps
  at the same line. Its synthetic WNDPROC path does not call SetScrollPos.
- The NC message-filter extraction fails its `nc_flags_set` import-wiring
  assertion before compilation. It reads other source fragments and excludes
  this handler; no fixture or paint-semantics changes were made.
- The supplementary synthetic thumb browser test uses committed HEAD rather
  than this candidate and timed out waiting for a native event. Its scope,
  browser and display closed; no stale endpoint was contacted. Including it
  without first inspecting its setup was a workflow mistake: its default
  transient directory used `/dev/shm` despite the task prohibition. Its finally
  removed that directory, which was verified absent. Small logs, unique guest
  and module, one initial compositor image and cleanup receipts are retained;
  the owned disk temporary directory was removed. It was not retried.
- An initial provenance assertion compared the candidate against a newer
  foreign shared build and correctly failed. The raw candidate and its stamped
  copy were kept distinct; no match was claimed from that failed comparison.

Reproduce the public checks with Node 24:

```sh
node test/test-setscrollpos-invalid-target.js build/wine-assembly.wasm
node test/test-setscrollpos-invalid-target.js --win16 build/wine-assembly.wasm
```

The run's compile-pair recipe removes only the exact admission guard in memory
for the disabled control, leaving the shared source tree unchanged. Evidence
contains Git identities and patches, module hashes, individual finite native
scope receipts, focused-test logs and final cleanup records. No Boat box was
created: box ID/state/expiry/create/delete/stop receipt are all null.
