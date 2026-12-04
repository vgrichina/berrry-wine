# Captured child destruction, then sibling capture — 2026-12-04

No defect reproduced. Production remained read-only. This is emulated Windows
input compatibility for guest games; it never captures real users' input.

Evidence: `scratch/runs/20261204-refill-1325-mouse-capture-destroy-sibling/`.
The public authored x86 control is
`test/test-mouse-capture-destroy-sibling-1325.js`.

## Choice and contract

Inspected `test-mouse-capture.js`, `test-mouse-capture-retirement.cjs`, the
DestroyWindow invalid/foreign-thread controls, and
`test-enablewindow-reentrant-destroy-1318.js` before authoring. Retirement tests
cover capture clearing on ordinary child/tree destruction, and transfer before
destruction. 1318 moves focus and capture before destroying its callback target.
They do not cover the chosen destroy-then-acquire sequence within one callback.

The new control creates a parent and two same-thread STATIC children with public
CreateWindowExA, then subclasses them with public SetWindowLongA. One child starts
disabled and owns capture. EnableWindow(TRUE) synchronously calls its WM_ENABLE
procedure. That procedure calls DestroyWindow on itself, waits for its return,
checks IsWindow and GetCapture, calls SetCapture on the surviving sibling, then
checks GetCapture and the sibling's existence. It returns zero. All other
notifications return zero without side effects. The outer EnableWindow result
must still report the previously disabled state.

The API references are [EnableWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-enablewindow),
[WM_ENABLE](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-enable),
[DestroyWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-destroywindow),
[SetCapture](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setcapture),
and [GetCapture](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getcapture).
The assertion boundary is after DestroyWindow returns, not within destruction
notifications. No WM_DESTROY/WM_NCDESTROY/capture-notification ordering or counts
are prescribed. No capture is attempted from WM_CAPTURECHANGED; its
[documentation](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-capturechanged)
advises against doing that. Current documentation is a contract source, not a
claim of a real Windows 98 execution oracle.

## Results and scope

The locked mandatory build passed. Both finite tests used its canonical module
SHA-256 `cd05f63d3207f7acdad67fba08e4569dc59fff53ab6252014ddfd68bf647d578`:

```
node test/test-mouse-capture-destroy-sibling-1325.js build/wine-assembly.wasm
node test/test-enablewindow-reentrant-destroy-1318.js build/wine-assembly.wasm
```

The new control passed 48 public calls. Its complete ten-DWORD callback result
was `[1,target,1,0,1,0,0,0,sibling,1]`: one enable callback; original HWND,
TRUE wParam and zero lParam; successful destroy; target no longer a window;
no capture after destruction; SetCapture returned NULL; sibling held capture
and remained a window. Parent and sibling survived, sibling enabled/style/proc/
parent relationship stayed intact, and a synchronous sibling message returned.
The existing 1318 control passed its original 42 calls on the same module.

Every public call checks finite x86 return, stdcall ESP, EBX/EBP/ESI/EDI,
unwound synchronous-message depth, all 4096 caller-frame/upper-guard bytes and
4096 lower stack guard bytes. The entire 40-byte output is compared, with all
120 surrounding bytes guarded. All authored code and API strings stay unchanged;
a separate 256-byte allocation stays unchanged. Finally, ReleaseCapture
succeeds, all three HWNDs become invalid, renderer windows and main HWND are
empty, and all 20 test guest allocations are freed. The fixture entry point
never runs; USER is borrowed through GetModuleHandleA and public GetProcAddress,
so there is no library release debt. No private capture/window mutation or
test-only production exports are used.

Only this one transition was added, with no production repair or test matrix.
Results apply to the shared working-tree build and canvas-backed render harness.
Foreign WIP was preserved; source provenance and relevant diffs are retained in
the run. No Windows VM/Wine reference, browser or game run, physical input
routing, multithread scheduling, screenshot, timing or performance pass is
claimed. No module, game media or source-tree copy was made. Runtime scopes had
finite timeout watchdogs and one weighted emulator slot each, released before
return; no slot was held during the build. No worker or Boat box was created
(box ID/state/expiry/create/stop receipt are all null).
