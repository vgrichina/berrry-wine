# SetCapture supported API lifetime batch, 2026-12-12

This change implements mouse capture for emulated Windows guest windows. The
fixtures use synthetic PE and NE programs and the emulator's renderer input
queue. They do not capture host input or monitor a real user.

Microsoft's [SetCapture contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setcapture)
requires a window belonging to the current thread and returns the previous
capture HWND. [GetCapture](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getcapture)
queries the calling thread's capture window.
[WM_CAPTURECHANGED](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-capturechanged)
notifies the losing window, including on ReleaseCapture, with the gaining HWND
in lParam. These current public contracts guide the tests; they are not a
measured Windows 98 VM reference. Microsoft advises against setting capture
inside this notification. The nested SetCapture cases below test emulator
robustness and preservation of a completed nested transition, not historical
Windows callback-order parity or recommended application practice.

The defect was an admission/lifetime mismatch. `handle_SetCapture` accepted a
local window-table row after `host.destroy_window` had retired that lifetime.
`capture_replace` then replaced a valid live capture and sent its old owner
WM_CAPTURECHANGED with the retired target in lParam. Both public GetCapture
and the shared renderer query rejected the newly published lifetime, leaving
no effective capture. A subsequent fresh window with the same numeric HWND
could not restore the transition that had already been lost.

SetCapture now uses `wnd_lookup_live` before checking creator-thread ownership
and before calling `capture_replace`. Retired targets return zero without
changing the capture serial, window/input state or callbacks. This is the only
production change. The existing capture publication, generation checks,
GetCapture, ReleaseCapture, native controls, renderer routing, foreground,
activation, focus, destruction and DirectInput implementations are unchanged.

| Cases audited together | Supported behavior checked |
|---|---|
| Custom A/W, builtin BUTTON A/W, subclass A/W | Public previous-HWND return, same-owner idempotence, capture state and actual old-owner notification |
| Top-level, child, grandchild, owned popup | Target identity retained rather than promoted to a parent/owner |
| Hidden, visible, iconic, enabled, disabled | Existing capture-state admission retained; no new foreground or background-input policy |
| NULL, nonsense, desktop, destroyed HWND | Existing rejection preserves capture and sends no notification; undocumented errors/NULL parity are not inferred |
| Retired local target, custom/builtin A/W, top/child/owned, enabled/disabled | Rejection before publication or notification, with whole window/input state and shared capture serial retained (repaired) |
| Same numeric HWND, fresh generation | Actual CreateWindowEx reuse; a fresh SetCapture request succeeds without inheriting the retired lifetime |
| Real guest TIDs 1–16 | Creator-thread admission, queue-specific GetCapture and ReleaseCapture, shared process routing owner |
| Known foreign process, shared renderer and ProcessDesktop | Existing refusal preserves both processes; retirement and numeric reuse do not grant authority |
| Callback redirects/releases/destroys/reuses old or new HWND | Outer previous-HWND result retained, nested winner preserved, no notification to a replacement generation |
| Left/right MOVE and UP after retired-target refusal | Production renderer queue → ordinary WineAssembly input imports → public PeekMessage/DispatchMessage → real guest WNDPROC; live capture and balanced button state retained |
| Actual NE USER.18/19/236 | Loaded far-thunk calls, previous narrow HWNDs, child capture, retired-child refusal, retained root capture, release, exact Pascal stack and nonvolatile/segment/data guards |

`test/test-setcapture-api-batch.js` loads an authored PE through a checked
`checkLoadPeEntry(e.load_pe(...))`, resolves public exports, and executes real
x86 PUSH/CALL stdcall thunks and RET 16 callbacks. Allocated code/data/stack
canaries, nonvolatile registers, a real caller continuation and synchronous
callback-depth checks guard the calls. The NE fixture uses loader relocations,
a real modeless dialog and native child, with host retirement strictly between
explicit guest checkpoints. No USER replacement or additional WAT export is
used by this test. Host retirement and numeric reuse are deterministic
emulator lifetime controls, not arbitrary concurrent-race experiments.

The final canonical module was built on main `3ce1088a3`, including its remote
GL changes. The matching baseline was compiled from exactly that source with
only the SetCapture admission expression restored. Whole candidate: **3,162
PASS / 0 FAIL**. Whole baseline: **2,932 PASS / 230 FAIL**. Those failures cover
false transfers, previous-HWND returns, actual notifications, capture state,
shared routing, generation recovery, MOVE/UP delivery and the NE boundary.
Three independently compiled causal negatives establish that the checks are
not satisfied by blanket refusal or missing behavior: reject every live target
(**1,688 FAIL**), admit the wrong creator thread (**150 FAIL**), and suppress
WM_CAPTURECHANGED (**614 FAIL**).

All ten complete neighboring batches passed: SetForegroundWindow,
SetActiveWindow, SetFocus, DestroyWindow, EnableWindow, ShowWindow,
SetWindowPlacement, SetWindowLong, SetWindowPos and SetParent (**333,816 checks**
in total). Focused controls passed for capture/reparent/destruction with actual
left/right input, stale capture retargeting, shared authoritative publication,
creator-thread capture, dialog caption dragging, drag masks, relative input,
foreground input routing, foreground DirectInput, held keyboard state, actual
NE focus/destruction, PE↔NE callbacks, synchronous ownership, timer retirement,
host stop and worker-host lifetime. Node 24 locked full builds and the LoadPE
caller gate passed. No original games, benchmarks or exact captures were run.

Earlier harness failures remain in the evidence: two missing callback result
stores; a missing WORD in the modeless dialog's far-template call frame; and
public input expectations initially run with render-helper's deliberately
unarmed input import. These were fixture errors, corrected before the final
comparison. An early blanket-refusal negative also exposed an undefined-value
formatting error in the test reporter; the final negative reaches all checks.
Previously reported WM_NCACTIVATE and supplemental DirectInput extraction gaps
remain untouched and are not this batch's baseline failures. AttachThreadInput,
foreign activation authority, undocumented LastError, full Win98 parity and
parked work 4439/4352 remain outside this repair.

Evidence and recovery scripts are in
`scratch/runs/setcapture-api-batch-fix-20261212T3776/`. They retain exact Git,
compiler input pins, the owned source/new-test patches, canonical and causal
module identities, the baseline/candidate binary delta, finite native receipts
and logs. `result.json` is written last. No Boat box was created.
