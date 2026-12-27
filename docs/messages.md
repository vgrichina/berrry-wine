# Message / event handling

## Clipboard enumeration harness fixtures

`test/test-enum-clipboard-formats.js` puts its NUL-terminated API-name
fixture in allocated guest memory and translates it before calling the real
`lookup_api_id`. An inline WATX string literal interned another 21 bytes,
overflowing the production string pool (9296 > 9280) before assertions ran.
Runtime fixture storage preserves the generated name-to-ID lookup, append-only
API identity, enumeration order and formats, last-error and stdcall checks
without changing production limits or clipboard semantics. Normal and compat
harnesses, clipboard neighbors and deliberate lookup/enumeration/error/ABI
mutations are recorded in
`scratch/runs/enum-clipboard-harness-9712-20261219/`.

## Win16 GetMessage and PeekMessage bridge

Microsoft's [Windows 3.0 SDK Reference, GetMessage and PeekMessage](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#getmessage)
specifies window/child selection, NULL for the application's windows, inclusive
WORD message bounds, and zero/zero for no range filter. GetMessage returns
nonzero for an ordinary message and zero for WM_QUIT. PeekMessage additionally
documents -1 for messages posted without a window; that historical GetMessage
sentinel meaning is not established by this source.

The SDK's Windows Calling Convention section specifies left-to-right Pascal
arguments and callee stack cleanup. Microsoft's [C 6.0 Advanced Programming
Techniques, sections 12.8.6–12.8.7](https://www.pcjs.org/documents/books/mspl13/c/cadvprg/)
documents the four-byte far return address, segment-before-offset pointer
pushes, and AX for short results (DX:AX for longs/far pointers). Thus USER.108
has IP/CS at SP+0/+2, max/min/HWND at +4/+6/+8 and lpMsg offset/selector at
+10/+12. It returns past fourteen bytes in total. USER.109 adds the removal
WORD nearest the return address and returns past sixteen bytes.

`win16_GetMessage` reads those unsigned WORDs and maps HWND before the call32
bridge replaces ESP, as `win16_PeekMessage` already does. The shared Win32
handler owns filtering; the adapter narrows the resulting MSG to eighteen
bytes and keeps the existing low-WORD return and empty-query WM_NULL bridge.
That idle bridge is existing emulator behavior, not a Windows blocking parity
claim. Invalid-HWND/error ordering and undocumented Win16 sentinel outcomes
are not extended here.

`test-win16-getmessage-filter.js` runs the full production source module through
far USER thunks, checking HWND/child and high-WORD endpoint filtering, retained
FIFO order, excluded timers, scoped idle reporting, quit, guarded MSG writes
and Pascal stack/register restoration. Its `.cjs` companion checks actual
adapter arguments and result narrowing through an explicit handler seam.
The timer-lifetime extraction fixture also needs its real filtered helper and
current dependency signatures. Once compiled, five existing assertions expose
a separate dependency: direct `wnd_table_remove` does not cancel timers,
including the modal `win16_destroy_finish` route and numeric-reuse cleanup.
Those assertions remain unchanged; fixing that production lifetime behavior
is handled by the window-timer retirement fix below. Wiring-only evidence:
`scratch/runs/win16-message-regressions-20261211T2996/`.

## Win16 mouse activation and filtered retries

Microsoft's [Windows SDK GetMessage contract](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#getmessage)
restricts retrieval to the requested inclusive message range, with zero/zero
meaning no range filter. The [WM_MOUSEACTIVATE contract](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-mouseactivate)
makes MA_ACTIVATEANDEAT (2) activate and discard the triggering mouse message;
MA_NOACTIVATEANDEAT (4) discards it without activation. Neither changes the
caller's retrieval filter or discards a later button-up. Consequently a
down-only GetMessage cannot return the up after eating the down. A range that
includes the up can retrieve it on the same invocation's retry.

`win16_mouseactivate_start/continue` preserves the full DX:AX answer across
far procedures and default forwarding. `win16_mouse_input_continue` retains
the removed MSG and answer in its invocation's 48-byte stack frame, releases
that frame, and retries GetMessage/PeekMessage using the original Pascal
arguments still above it. GetMessage's NC synthesis must respect those range
bounds before scanning or clearing WM_NCCALCSIZE/WM_NCPAINT work, as PeekMessage
already does. Client-paint filtering is separately scoped by the pump wrapper.
This fix changes only the two GetMessage NC range guards; it does not extend
the existing NC HWND selection policy.

The former `test-win16-windowpos-defproc.js` assertion requested only 0x201
and expected 0x202 after MA_ACTIVATEANDEAT. Its corrected oracle expects the
existing Win16 idle WM_NULL bridge, then explicitly retrieves the retained up.
That bridge is emulator behavior, not a claim that Windows GetMessage returns
WM_NULL instead of blocking. Independent controls cover both eat answers,
down-only and down-through-up ranges, retained NC83/85 and client damage,
admitted NC and paint delivery, zero/zero retrieval, two distinct ups and posted
messages in FIFO order. Existing full DX:AX, callback reentry, nested destination
and Pascal frame assertions remain in place. Evidence:
`scratch/runs/win16-mouseactivate-filter-20261211T3008/`.

## Win32 DispatchMessage and WM_NULL

Microsoft's [DispatchMessageA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-dispatchmessagea)
and [DispatchMessageW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-dispatchmessagew)
contracts deliver to the window procedure and return its LRESULT.
[WM_NULL](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-null)
explicitly reaches WindowProc; the recipient normally returns zero. This does
not authorize DispatchMessage to suppress delivery or overwrite a procedure's
result. The former message-number-zero shortcut did both. Removing it lets
WM_NULL follow the same registered, native, builtin, dialog and subclass routing
as other messages. DispatchMessageW continues to delegate to the A implementation.

A NULL HWND ordinary thread message still has no window procedure. The existing
WM_TIMER/nonzero-lParam TIMERPROC exception runs before that guard, including
thread timers. Nonzero lParam on WM_NULL is opaque payload, never a TIMERPROC.
No invalid-HWND error contract is inferred here, and the independent Win16 fix
is unchanged. These are documented API contracts, not measured Windows VM results.

`test/test-dispatch-null-message.js` loads a synthetic PE into the full canonical
module and calls public A/W imports, registered A/W window classes, actual x86
WNDPROCs and RET 16, guest continuations, nested dispatch, native controls and
subclass chains. It checks full-width results, opaque payloads, const MSG,
nonvolatile registers and exact stack cleanup, with independent ordinary-message,
ignored-thread and TIMERPROC controls. The `.cjs` companion checks extracted
routing seams; it is supplementary and does not execute the x86 interpreter.
Evidence: `scratch/runs/win32-wm-null-dispatch-20261211T3040/`.

## Win16 DispatchMessage and WM_NULL

Microsoft's [WM_NULL reference](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-null)
specifies delivery through WindowProc; unused parameters do not suppress that
delivery. The [Windows 3.0 SDK DispatchMessage contract](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#dispatchmessage)
forwards MSG to the specified window and returns its LONG result. Its Pascal
calling convention and the [Microsoft C return convention](https://www.pcjs.org/documents/books/mspl13/c/cadvprg/)
require callee stack cleanup and DX:AX for LONG. The historical SDK does not
list a separate WM_NULL exception; this is not a measured Windows VM claim.

A registered nonzero HWND with message zero therefore enters its retained
procedure just like another message. The empty-query idle MSG bridge has no
HWND/procedure and returns without a callback. Likewise, ordinary
[thread messages](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-postthreadmessagea)
have no target window. DispatchMessage's documented WM_TIMER/non-NULL lParam
exception may supply a TIMERPROC even with NULL HWND; an opaque far-looking
lParam on WM_NULL or another message never supplies a callback. Invalid HWND
tests establish absence of callbacks, without claiming a documented historical
error return. Malformed far callback pointers are outside this repair.

`test-win16-dispatch-null-message.js` loads the whole canonical module and a
generated NE executable. Real RegisterClass/CreateWindow calls establish the
WNDPROC, and loader-relocated USER.114 calls exercise actual far Pascal frames,
RETF 10, nested dispatch, zero payloads and untouched eighteen-byte MSG16s.
Synthetic WNDPROC return sentinels verify zero, high-WORD-only, mixed and
negative LONG results; WM_NULL's normal handled result remains zero. Independent
thread/invalid HWND and ordinary/callback timer cases distinguish the routes.
The maintained `.cjs` companion adds modeless DLGPROC and native call32 boundary
checks with explicit seams and modeled returns. Before the guard repair its
original assertions report 22 PASS / 16 FAIL; after it they all pass.
Evidence: `scratch/runs/win16-wm-null-dispatch-20261211T3020/`.

## Win16 modal TIMERPROC dispatch

Microsoft's [Windows 3.0 SDK, DispatchMessage and SetTimer](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#settimer)
specifies that a callback-bearing WM_TIMER calls the callback instead of the
window procedure, permits timers without an associated window, and defines a
far Pascal callback with HWND, WORD message, integer ID and DWORD current time.
The [TIMERPROC reference](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nc-winuser-timerproc)
defines that time in the GetTickCount millisecond domain.

The Win16 modal pump reaches `win16_dlg_route` through the shared GetMessage
bridge, bypassing USER.114 DispatchMessage. Its TIMERPROC exception must precede
HWND lookup, dialog selection and native dispatch, including for NULL HWND.
The route recognizes the same nonzero far-selector callback representation as
USER.114, samples `host_get_ticks` once, and reuses `win16_dlg_send` and its
invocation's modal continuation. The existing entry narrows HWND/ID to WORDs
and pushes the tick DWORD; the guest's RETF 10 removes the Pascal arguments.
Callback-free window timers and opaque non-timer payloads retain their routing.

`test-win16-modal-timer-routing.js` loads a generated NE guest into the whole
canonical module without added exports or source replacement. Actual far USER
calls exercise queued NULL/dialog/child callbacks, a generated NULL-HWND timer,
GetTickCount comparison, nested DispatchMessage callback entry, RETF cleanup,
EndDialog and register restoration. Ordinary dialog/child timers and thread
messages without callable callbacks are negative controls. The `.cjs` companion
retains the original routing/frame assertions and adds NULL/no-procedure
controls. Before the fix no TIMERPROC runs and callback-bearing window timers
reach WNDPROC; after the fix both suites pass. The separate legacy WM_NULL
DispatchMessage fixture remains unpromoted with its failures unchanged.
Evidence: `scratch/runs/win16-modal-timerproc-20261211T3012/`.

## Window timer retirement

[DestroyWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-destroywindow)
destroys window timers. [SetTimer](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-settimer)
identifies each window timer by HWND and ID, while NULL-HWND timers belong to
the calling thread. [KillTimer](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-killtimer)
does not retract already-posted WM_TIMER messages, and DispatchMessage may
still invoke a TIMERPROC from a message already retrieved by the application.

`wnd_table_remove` owns final timer retirement for every removal route,
including Win16 modal completion and direct dialog-frame teardown. It ignores
NULL, cancels the matched HWND's registrations before host teardown can pump
messages, then cancels registrations rearmed during teardown before releasing
the window slot. The final sweep precedes unpublication and slot reuse; it
cannot cancel timers belonging to a later generation. No host import runs
under the timer lock. Existing destruction queue purges retain their own
semantics; retirement adds no queue purge and preserves unrelated windows and
thread timers. This tests deterministic same-thread reentry, not an arbitrary
concurrent SetTimer/destruction race or a real Windows reference trace.

`test-window-timer-retirement.js` runs the whole canonical module without WAT
replacement or additional exports. Public x86 SetTimer/KillTimer/DestroyWindow
and existing host dialog teardown exports cover direct and recursive removal,
readiness, host rearming, slot generations, deliberate numeric HWND reuse,
retained callbacks and posted messages. A generated NE guest uses actual far
USER.10/218/88 thunks for two modal lifetimes with reused narrow HWNDs, child
timers, ID zero, a TIMERPROC and WM_DESTROY rearming. The handed-off extraction
fixture also retains all nine original behavioral assertions. Before the fix,
the shipped module emits dead-HWND timers in the direct, reentrant and Win16
modal cases; after the fix these pass. Evidence:
`scratch/runs/win16-window-timer-retirement-20261211T3004/`.

## WaitMessage observes new work

[Microsoft WaitMessage](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-waitmessage)
requires new work after a queue check: an unread message already checked by
PeekMessage(PM_NOREMOVE) must not repeatedly wake WaitMessage. WaitMessage
observes without removing work, keeps its four-byte stdcall return frame while
parked, and rechecks on resume. Scheduler readiness probes do not acknowledge
work. GetMessage retains its separate occupancy predicate and HWND validation.

USER keeps per-thread shared publication/observation epochs for posted work,
paint and cached input, plus independent observations of each due timer period.
PostMessage and PostThreadMessage publish with their payload under LOCK_WND.
Moving already observed input or a generated timer into the FIFO preserves its
old status; a compare/exchange prevents that move from acknowledging a newer
post. Cached input is retained before polling again, preserving FIFO order.
Queue selectors observe immediately before scanning, so a post from a later
guest hook stays new. Observation performs no guest callbacks under the lock.
The state lives in ordinary module memory and needs no snapshot exception.
Every Get/Peek runs this observation, so its idle answer must stay O(1): NC
readiness (`$user_queue_nc_pending`) answers from the exact shared per-bit NC
counts before walking the window table; `test-api-idle-peek-cost.js` pins both
the answer and the early-out.

Get/Peek observe queue work; GetQueueStatus and MsgWait observe the requested
QS classes. This change leaves existing GetQueueStatus low-word reporting and
MsgWait readiness behavior intact. Exact filtered-range observation and live
foreign-thread HWND parity are not established by these tests.

`test-waitmessage-new-work.js` uses the full production module and public x86
API thunks: stale/new posted work, successive waits, input retention, independent
timers, overflow ordering, shared-memory threads, hooks, nested waits, quit and
paint. It checks stack/register/queue retention and positive new-work wakeups.
An occupancy-only mutation fails the stale-work case; an always-park mutation
fails the new-work case. Evidence:
`scratch/runs/crusaders-waitmessage-new-work-20261211T2980/`.

## Explicit GetMessage HWND errors

GetMessage rejects a nonexistent or destroyed explicit HWND with `-1` and
`ERROR_INVALID_WINDOW_HANDLE` (1400), unwinding its 20-byte Win32 frame without
writing MSG, consuming queued/input/timer work, acknowledging idle, or entering
WH_GETMESSAGE. NULL and -1 remain the all-messages and thread-only selectors.
The entry validates before pumping; fetch rechecks after synchronous callbacks
can destroy the query window. A parked Win32 call retains HWND/min/max in its
original stack frame, which `resume_message_wait` reads on re-entry. Win16's
call32 bridge cancels its wait before discarding its scratch frame.

[Microsoft GetMessageA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmessagea)
documents the invalid/destroyed-window error, current-thread requirement, child
inclusion, and both special selectors. The
[system error list](https://learn.microsoft.com/en-us/windows/win32/debug/system-error-codes--1300-1699-)
defines 1400. Neither source establishes the exact error for a live foreign-thread
HWND or invalid-HWND versus pending-WM_QUIT precedence. Those Windows outcomes
remain unproven pending an owner real-Windows VM reference; the current early
validation leaves pending quit state intact, without claiming Windows parity
for that combination. This change adds no foreign-thread outcome rule.

`test-getmessage-invalid-hwnd.js` runs the whole production module through public
x86 API thunks with a valid guarded MSG, real CreateWindowExA/DestroyWindow and
a guest WH_GETMESSAGE callback. It checks stale/nonsense handles, live main and
child queries, NULL/-1, queue/hardware/timer retention and exact ESP cleanup.
A controlled reentrant idle host callback destroys a child through the public
API before parking; normal resume must then finish with the error. This is a
deterministic lifetime seam, not an actual concurrent Windows race reference.
Evidence: `scratch/runs/crusaders-invalid-hwnd-20261211T2968/`.

## GetMessageA delivery order

GetMessageA in `09a5-handlers-window.wat` delivers messages in a priority-based phased sequence. This list was last checked against the code on 2026-12-02 (symbol names only, not the full order); read `$handle_GetMessageA` before relying on a detail.

1. **WM_QUIT** — if explicit calling-thread quit is pending; a separate local teardown marker may unwind GetMessage
2. **Pending child WM_CREATE** — queued during CreateWindowExA for child controls
3. **Pending child WM_SIZE** — follows child WM_CREATE
4. **Post queue** (`$post_queue_count`, per-thread `$LOCAL_POST_QUEUES` partition) — drained FIFO, 64 slots of {hwnd, msg, wParam, lParam} 16-byte entries per thread. PostMessageA and TranslateAcceleratorA write here. Host diagnostics use the exported queue base, not a fixed address.
5. **Pending main WM_SIZE** (`$pending_wm_size`) — set by CreateWindowExA, consumed after post queue drain
6. **Startup phases** — sequential one-shot messages: WM_ACTIVATEAPP → WM_ACTIVATE → WM_SETFOCUS → WM_ERASEBKGND
7. **Host input poll** — `$host_check_input()` returns packed `(wParam<<16)|(msg&0xFFFF)`, with hwnd/lParam via separate imports
8. **WM_PAINT** — if `$paint_pending` is set for main window
9. **Child paints** — per-hwnd paint flags (`$paint_flag_*`, seeded by `$paint_seed_child_paints`); this replaced the older `$paint_queue_pop` queue
10. **Timers** — `$TIMER_TABLE` walk, delivers WM_TIMER
11. **WM_NULL** (idle) — returned when nothing is pending

## Non-client work is shared state, never a per-instance global

WM_NCCALCSIZE and WM_NCPAINT are not queued messages: they are bits 2 and 0
of the window's `NC_FLAGS` word, which GetMessage/PeekMessage turn into a MSG
and the dialog pumps drain. In browser Threads mode two wasm instances run
over one memory: the page's (renderer, `nc_post_paint`, host imports that
create or show a window) and the guest's own in the Worker. Bits the page sets
must be seen by the Worker's pump, so every "is any NC work pending" test reads
the shared per-bit counts in `PAINT_WORK_COUNTS` (`$nc_flags_bits_pending`,
kept exact by `$nc_flags_xchg`). A per-instance `$nc_flags_count` used to gate
those pumps: the page bumped its own copy, the Worker's stayed 0, and the
guest never got WM_NCCALCSIZE/WM_NCPAINT, so Little Fighter 2 and Spelunky
Classic showed a blank caption bar only with Threads on (fixed 2026-12-14;
`test/test-paint-work-counts.js` sets the bits the way the other instance
does and asserts PeekMessage delivers both). Any new pump gate on paint or NC
work must use the shared counts, not a mutable global.

## Synchronous sends

**ShowWindow** delivers WM_SIZE synchronously by redirecting EIP to the wndproc (not via the message queue). This happens inside `$handle_ShowWindow` when the target is `$main_hwnd` and `$pending_wm_size` is non-zero.

**SendMessageA** (`$handle_SendMessageA`) dispatches synchronously: pushes wndproc args on the guest stack, sets EIP to the target wndproc, and uses a CACA0005 continuation thunk to resume the caller when the wndproc returns.

## UpdateWindow and painting

**UpdateWindow** consumes existing damage without creating or expanding it; a clean window sends no paint. `$update_window_prepare` owns common damage checks and visible unsubclassed native-control painting. Win32 `$update_window_now` sends WM_PAINT through `$wnd_send_message`; BeginPaint sends any pending WM_ERASEBKGND with the clipped paint DC and derives fErase from the callback result. Nested sends and guest subclasses preserve the outer guest context. Win16 `$win16_update_window_start` uses an invocation-owned guest-stack continuation for synchronous far WM_PAINT; its BeginPaint adapter owns a separate stack-resident canonical PAINTSTRUCT and far WM_ERASEBKGND continuation, interpreting the full DX:AX result. Both are used by their MoveWindow(TRUE) completion, after position notifications. BeginPaint snapshots and validates consumed damage before callbacks; EndPaint releases its DC without discarding newer invalidations. The sender does not erase an unhandled update. A subclass may replace painting or chain through CallWindowProc to the native painter. This ordering prevents later deferred paint from overwriting work the app draws immediately after the call (Taipei's splash screen). Special native tab/status-bar paint interceptors remain separate exceptions. `test-parent-child-paint-order.js` covers Win32/native/subclass painting; `test-win16-windowpos-defproc.js` covers real far callbacks, partial BeginPaint regions, nested UpdateWindow and positioning, target destruction, and stack restoration.

## Input injection (test harness)

`test/run.js` supports `--input=BATCH:ACTION:ARGS,...` for keydown/keyup/keypress/click/dblclick/post-cmd/png and more. `BATCH:dump-mem:0xADDR[:LEN]` hexdumps guest memory *at that batch* — reach for it instead of `--dump=`, which only fires at exit, by which time a scratch buffer has usually been freed and reissued and its contents are a picture of whatever moved in afterwards (that reads convincingly as corruption). Output format matches `--dump`, so `tools/dump2png.js` parses either. The renderer's `inputQueue` feeds into `check_input()`. For the full action list, read the `--input` parser in `test/run.js` (search for `kind === 'dump-mem'`; it moves, so don't trust line numbers).

## Native coordinate-hover pump completion

A proven empty GetMessage/PeekMessage query publishes its native thread, HWND
filter and message range through `input_pump_idle`. The renderer acknowledges
only live windows in that memory/thread whose WM_MOUSEMOVE is admitted by the
query. A nonzero HWND includes that window and native WS_CHILD descendants;
owned top-level popups, siblings and thread-only (-1) queries do not qualify.
Mouse-excluding ranges cannot finish hover. PM_NOREMOVE emptiness qualifies,
while a successful repeated peek does not acknowledge exhaustion or remove MSGs.
The existing pointer generation, window object, process lifetime and hover time
floor still apply. Worker batching collapses only identical complete scopes;
CLI observers forward all arguments. `test-disciples2-native-hover-pump.cjs
--unit` covers real API/callback/button ordering and scoped/lifetime negatives.

## Win16 KillTimer result

Microsoft's [Windows 3.0 SDK KillTimer reference](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#killtimer)
returns nonzero when the timer is killed and zero when no matching timer exists.
[SDK data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/#71-data-types)
define BOOL as 16 bits. The [Win32 KillTimer contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-killtimer)
also returns zero on failure and requires the original HWND/ID pair, or the
returned SetTimer ID for a NULL HWND.

`timer_kill` already returns matching/removal status under its existing lock,
and `handle_KillTimer` propagates it to EAX. `win16_KillTimer` must normalize
that full DWORD to zero/one after the call32 bridge, rather than overwrite it
with success or truncate a potentially nonzero high WORD to zero. This changes
only the returned BOOL; matching, owner checks, registration and retirement
remain in the shared helpers.

`test-win16-killtimer-result.js` runs the full canonical module through an NE
guest with loader-relocated USER.10/12 far calls and public Win32 thunks. It
covers absent/live/repeated cancellation, wrong HWND/ID, window ID zero, NULL
automatic IDs, high WORD IDs, Pascal/stdcall stack cleanup, register preservation
and retained posted WM_TIMER. It also runs the companion `.cjs` cancellation
assertions for owner/lock behavior and noncanonical nonzero BOOL results.
The historical Win16 SDK describes removing pending WM_TIMER, whereas Win32
explicitly preserves posted messages. This Win98 compatibility fix preserves
the existing shared Win32 queue behavior; the older queue description is not
used as its oracle. No real input capture or external system is involved.

## SetTimer capacity and result

The Microsoft [Windows 3.0 SDK SetTimer reference](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#settimer)
and [Win32 SetTimer reference](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-settimer)
require zero when no timer can be created. Win32 also permits replacement of an
existing HWND/ID timer or a matching NULL-HWND timer. Window success is nonzero;
cancellation and delivered messages still use the original window ID.

`timer_set_id` returns a public-compatible result after publication under the
existing lock: zero on capacity failure, the thread timer ID on success, or a
nonzero window success value (one for stored ID zero). `handle_SetTimer`
propagates it directly. The former unconditional ID return reported success
without a record; the handler's former zero-to-one conversion also hid HWND
allocation failure. Neither the i32 helper signature nor the Win16 WORD bridge
changes. Production callers are `timer_set` (discarded result) and
`handle_SetTimer`. The KillTimer extraction setup now expects the helper's
nonzero success value while retaining its stored-ID cancellation assertions.

`test-user-timer-capacity.js` exercises the full canonical module via public
Win32 thunks and real NE USER.10/12 far calls. It checks full-table failure,
replacement (including ID zero), record/owner/count preservation, queued
WM_TIMER, cancellation and slot reuse, plus stack and register preservation.
Its companion `.cjs` retains all sixteen original capacity/owner/lock checks.
Independent public ID-zero delivery/cancellation controls validate the setup;
no capacity assertion was relaxed. Compiled controls restoring the old helper,
the old handler, or both demonstrate why both result changes are needed.
Automatic ID candidates may be skipped on failure; no consecutive-ID promise
is asserted. This preserves current ID allocation/ownership behavior and does
not implement other modern SetTimer validation or interval rules.

Evidence: `scratch/runs/user-settimer-capacity-20261211T3028/`.

## DestroyWindow invalid and retired handles

The Microsoft [DestroyWindow contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-destroywindow)
returns zero on failure and exposes extended error through GetLastError. The
[window destruction description](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features#window-destruction)
states that destruction invalidates the handle. The
[system error list](https://learn.microsoft.com/en-us/windows/win32/debug/system-error-codes--1300-1699-)
defines ERROR_INVALID_WINDOW_HANDLE as 1400. These support failing NULL,
never-valid, retired and already-destroyed HWNDs before any teardown effects.
No foreign-thread error mapping is inferred here.

`handle_DestroyWindow` validates before focus/main succession, notifications,
timer/queue cleanup or host destruction. A live local row remains valid even
with zero WNDPROC. An explicitly retired row is rejected even while its renderer
publication remains; an absent row can still have a legitimate registered
renderer lifecycle. The failure writes BOOL zero, sets error 1400 and consumes
exactly the one-argument stdcall frame. The existing valid destruction and focus
continuation are unchanged.

`test-destroywindow-invalid-window.js` exercises the full canonical module via
loader-resolved Win32 thunks, real registered guest WNDPROCs and native controls.
It checks failure atomicity, public GetLastError, preserved queues/timers,
focus/capture, host-retirement reentry, native/guest/renderer lifetime controls,
descendants, explicit quit and main/focus succession with zero callback result.
Its legacy `.cjs` companion retains all 53 original assertions; only dependency
wiring was extended for the new read-only lifecycle queries and error state.
Evidence: `scratch/runs/destroywindow-invalid-hwnd-20261211T3032/`.

## DestroyWindow guest-thread ownership

The [DestroyWindow reference](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-destroywindow)
forbids a thread from destroying a window created by another thread and specifies
BOOL zero on failure. It does not specify a numeric error for this condition.
The emulator rejects a known foreign creator after lifetime validation but
before focus, activation, main succession, recursive notifications, timer/post
cleanup or host teardown. This path leaves last-error untouched as an emulator
choice, without asserting that Windows preserves it or returns 1400. The
invalid/retired/NULL guard still sets 1400. Zero creator metadata remains the
existing compatibility path, including registered renderer-only lifetimes.

`test-destroywindow-foreign-thread.js` uses two canonical-module instances with
shared guest memory, ordinary `init_thread`, and the scheduler's disjoint HWND
allocation ranges. Each creates its own windows through loader-resolved public
x86 thunks; actual WNDPROCs return TRUE for NCCREATE, count notifications and
record GetCurrentThreadId. Existing read-only `get_window_thread` verifies the
published creator: at the reproduction baseline, public GetWindowThreadProcessId
returned a placeholder 1, so it could not serve as the ownership oracle. No HWND creator is
rewritten. Initial harness attempts caught the missing separate allocation range
and that placeholder before they could qualify as ownership reproductions.

Both caller directions reject guest trees and native controls while preserving
tree links/generations, focus/activation/capture, timers/posts, main/quit state,
host publications and pending host input. Same-thread tree/native destruction,
real notifications, main/focus succession with zero callback results, guest
WM_DESTROY reentry and host-retirement reentry cover BOOL, exact stdcall cleanup,
callee-saved registers, caller identity and callback depth. The invalid-handle
suite separately retains renderer-only and zero-WNDPROC success controls.

The legacy `.cjs` companion retains 87 checks, with dependency wiring for the
earlier invalid guard. Two former fixture cases assigned foreign child identities
and asserted their recursive destruction without a validated public Windows
oracle; they now test the same traversal using same-owner trees. Rejection tests
prove that a foreign root's descendants remain live. This fix leaves internal
recursive teardown unchanged and establishes no rule for destroying a same-thread
parent with a foreign-thread child. No real Windows reference trace or Win98
numeric foreign-thread error mapping is claimed.

Evidence: `scratch/runs/destroywindow-guest-thread-20261211T3044/`.

## DrawMenuBar target admission

`handle_DrawMenuBar` validates the target lifetime before reading or publishing
menu snapshots, painting chrome or invalidating the host frame. NULL is not a
window even though `wnd_table_find(0)` locates an empty slot. Retired local rows
are rejected; live rows and existing renderer-only registrations remain
supported, including windows without menus. Public guest lifecycle and changed
menu controls precede the supplementary extraction checks. See the
[contract, reproduction and fixture corrections](re-notes/drawmenubar-invalid-window-20261211.md).

## Child positioning and scoped host z-order publication

A child SetWindowPos publishes its committed sibling insertion to the renderer
and refreshes retained GDI sibling clips. The shared host import selects the
child's sibling group; observing a call does not prove a global reorder. The
MoveWindow fixture now requires independent public enumeration, owned-popup,
global-order, renderer, pixel and retained-clip controls alongside its original
geometry/paint checks. See [the semantic boundary and reproduction](movewindow-child-zorder-contract.md).

## PostQuitMessage exit code and queue lifetime

[PostQuitMessage](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-postquitmessage)
posts to the calling thread and returns immediately. Its signed 32-bit argument
supplies the complete bit pattern of
[WM_QUIT.wParam](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-quit).
WM_QUIT has no window. The documented
[GetMessage](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmessagea)
and [PeekMessage](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-peekmessagea)
message-range exception retrieves it through A/W entry points even when the
range excludes WM_QUIT. GetMessage returns zero and removes it; PeekMessage
returns nonzero, retaining it under PM_NOREMOVE and removing under PM_REMOVE.

The former producer discarded the code and the two consumers wrote zero and
the main HWND. Explicit Win32 quit now occupies the calling thread's shared
queue-status row at +864 (pending) and +868 (exit code), after the independent
USER/MM timer observations. The existing process-epoch guard and row allocation
retain it across a same-process instance rejoin and discard it on process
reload. The existing ThreadManager queue-reset export clears it on thread exit
and TID reuse; instance rejoin does not clear it. Readiness, queue-category
observation, host diagnostics and the modal
pump read the same explicit state without allocating. The message writer
returns a NULL HWND, the full code and zero unused lParam. It leaves the
existing time/point behavior unchanged; no new timestamp or cursor contract is
inferred for this synthetic message.

The local teardown marker remains separate. It retains its existing
GetMessage launcher-unwind behavior and cannot become an explicit PeekMessage
quit during RollerCoaster window recreation. Explicit quit survives unrelated
window destruction/creation. Host exit, ExitProcess/ExitThread and scheduler
retirement are unchanged. Legacy Win16 quit remains outside this Win32 repair.
Repeated posts while a quit is already pending, their coalescing/priority and
ordering relative to other eligible work are not established here; a real
Windows owner reference is required before changing those rules.

`test/test-postquitmessage-api-batch.js` loads a generated PE with checked
load_pe results and executes public x86 imports in the whole canonical module.
It covers real TIDs 1..16, simultaneous distinct codes, zero/sign/high-word
values, A/W retrieval and filters, retention/removal, queue observations,
WaitMessage, new-instance rejoin, live HWND/window lifecycle, separate process
memories and reload. Guest continuations write actual result buffers; guarded
MSG/stack/allocation checks verify ABI completion and bounded writes. The same
fixture is run against baseline and candidate, with causal mutations retained
in `scratch/runs/postquitmessage-api-batch-fix-20261212T3936/`. This is documented
API evidence, without a Windows VM reference or an original-game route claim.

## Win16 DS_SETFONT association and usable HFONTs

[DS_SETFONT](https://learn.microsoft.com/en-us/windows/win32/dlgbox/dialog-box-styles)
selects the requested template font and sends WM_SETFONT to the dialog and
controls. [WM_GETFONT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-getfont)
returns an HFONT usable by GDI, or NULL for the system default. The Win16 loader
previously skipped template font creation altogether. Enabling creation alone
exposed a second boundary in the same contract: native SendMessage returned the
canonical HFONT as an ordinary LONG, so AX was its unusable low word. Even an
explicitly associated, valid stock font failed that round trip independently
of dialog creation. SendDlgItemMessage also lacked font argument/result mapping.

Win16 templates now use the existing font creation, measurement, propagation
and dialog-owned lifetime path, including an explicit 8pt MS Sans Serif request.
The no-font Win16 8x16 default and the Win32 stock-face shortcut are unchanged.
The dialog's WM_SETFONT receives the mapped HFONT before WM_INITDIALOG; pending
initialization lives on its invocation's stack across nested dialog creation.
Only native WM_GETFONT results are narrowed through the existing handle table;
far guest procedures keep their own DX:AX results. No general handle-conversion
rule is relaxed.

`test/test-win16-font-association.js` generates an independent NE executable
with resource dialogs, actual far Pascal callbacks and public USER/GDI imports.
It checks requested LOGFONT face/height, selection, text metrics and extent,
control dimensions, guarded output buffers, caller registers and stack, stock
font round trips through SendMessage and SendDlgItemMessage, wrong-but-valid
association, owner/sibling isolation, nested creation and font retirement.
Each real init_thread TID 1–16 receives the NE loader's actual initial register
context; selecting a different register bank alone does not migrate that
context. A separate Win32 PE checks full canonical HFONTs and no-font behavior;
a Win32 renderer shadow is explicitly distinguished from the active NE task.
The focused controls are STATIC and EDIT. A development BUTTON probe exposed
its pre-existing native omission of WM_SETFONT; that separate control behavior
is not repaired here.

Frozen baseline is RED and the candidate GREEN; independent creation, native
result, SendDlgItemMessage argument/result, notification, wrong-font and
lifetime mutations are RED. Evidence:
`scratch/runs/win16-ds-setfont-contract-fix-20261212T3980/`.
This generic API repair makes no claim about Lords2 System Test clipping or
historical prompt geometry. Its dynamic layout still needs a real Windows 98
VM reference; no original layout qualification was run for this repair.

## GetWindowPlacement shared caller storage

All eleven caller DWORDs, including the input length, support valid bytes
crossing independent shared allocations while preserving per-DWORD fault
atomicity and completed-field order. See the [cause, bounded public-PE matrix
and retained invalid-pointer limits](re-notes/getwindowplacement-valid-shared-splits-20261213.md).

## Touch: edge scrolling

Strategy games scroll while the cursor is on the last pixel of a side. For an
app with `touchControls.edgeInset` (`mouseStrategyTouch` in lib/apps.js, unless
`edge: false`), a direct touch behaves as follows (lib/browser-input.js):

| Touch | Guest sees |
|---|---|
| starts in the black bars | the cursor on the nearest side at once (a corner is two sides); never a button, however it moves |
| held still for 300 ms within 24 CSS px of the picture's side | the cursor on that side, instead of the long-press right click |
| shorter there, or moving | a click, or a drag, as anywhere else |
| lifts, is cancelled, or becomes a pinch | the cursor `edgeInset` pixels inside, so the map stops |

Sides are those of the whole guest screen (`guestScreenBounds`), also when Fill
shows a crop of it. `dpad.style: 'edge'` is the on-screen pad that does the same
through `holdCursorAtEdge`, for a game with no scroll keys (Caesar III).

## Empty input checks

A cooperative main slice can establish that the renderer queue is empty and
that every visible window has completed its native hover barrier. The first
empty poll must run the normal host checks. Once established, the instance's
`input_poll_quiet` flag lets GetMessage and PeekMessage skip checking the
same empty host queue, fetching its token and reporting exhaustion. They
still observe retained messages, posts, paint, hooks and timers. Enqueue
through the renderer wake path. Creating or revealing a window, taking
input, injecting paint or leaving the slice invalidates the flag.

In the main Worker, two consecutive identical unfiltered idle reports
can use a separate mode. The first acknowledgement is flushed before
the Worker enables it. GetMessage and PeekMessage atomically read the
published queue depth at THREAD_RPC slot 8. A nonzero depth or a narrower
query restores the ordinary import path. RPC flush, asynchronous output
and presentation also revoke this mode. Guarded observation, snapshot
clocks and open event metadata prevent entry. JS retains the FIFO and
publishes depth, while WASM answers repeated empty checks locally.

After a detected empty PeekMessage loop yields
15, the browser checks the input wake epoch again after clearing the yield.
A new wake during the round trip schedules reentry immediately. A stable
epoch permits the existing timer-bounded park. Ordinary empty peeks stay
nonblocking. See test-wasm-input-poll.js and test-worker-input-slice-wake.js.
