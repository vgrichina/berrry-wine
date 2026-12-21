# Castle of the Winds Part I: File / Exit boundary (2026-12-20)

Run: `scratch/runs/castle-exit-cause-10276-20261220/`. Guest API, input and
original binary inspection are solely Windows 98 emulator compatibility work.
The original complete ten-file 10252 distribution remains unchanged. No Wine,
guest patch, save/configuration seed, injected quit or last-window autoexit is
used. The USER.101 and GDI.160 fixes remain independent prerequisites.

## Original application semantics and return boundary

The retained 10264 ordinary File / Exit / No run removed every window but
remained live at batch 1560, EIP `00100170`, AX 1, quit flag 0, guest thread 1.
This is the return from USER.108 GetMessage in the application's main loop,
not an unfinished WinMain return or successful termination. The extra 200
batches did not change it. Host quit was subsequent cleanup only.

The original segment 1 window procedure reads its message at BP+12. Its
WORD jump table at 0x1cc maps WM_DESTROY (2) to 0x2b8 and WM_CLOSE (16) to
0x3aa. WM_CLOSE may show USER.1 MessageBox at 0x3f9. The original No result
(7) differs from Cancel (2), so it reaches the default path at 0xb54 and
USER.107 DefWindowProc at 0xb61. This is application confirmation semantics,
not evidence that No means keep running. WM_DESTROY performs cleanup and
calls USER.6 PostQuitMessage(0) at 0x2f7.

GetMessage returns to 1:0x170; AX zero branches to 0x174 and eventually the
ordinary RETF 10 at 0x198. The NE startup segment 3 calls WinMain via movable
entry 0x56 at 3:0x77, passes its returned AX to the CRT at 3:0x149, and reaches
INT 21h/AH=4Ch at 3:0x1c8. The existing emulator DOS termination path owns the
host exit. None of these caller returns needs replacement to fix lost window
notifications.

## Demonstrated lifetime mismatch and repair

The [Windows 3.0 SDK](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#destroywindow)
defines default WM_CLOSE handling as DestroyWindow and specifies delivery of
WM_DESTROY and WM_NCDESTROY. Its
[PostQuitMessage description](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#postquitmessage)
places the quit request in the application, which exits its message loop when
GetMessage returns zero. This supplies a historical contract without treating
window count as a termination oracle.

Source inspection and the fresh original trace agree: `win16_DefWindowProc`
delegates WM_CLOSE to `handle_DefWindowProcA`, which calls
`wnd_destroy_recursive`. In Win16 mode `wnd_send_message_inner` can only post
far window callbacks from that native path. `wnd_destroy_recursive` purges
the HWND queue before guest dispatch can consume those notifications. The
existing Win16 DestroyWindow adapter already has a stack-owned far notification
walk designed for precisely that boundary; default close currently bypasses it.

The repair routes Win16 default WM_CLOSE through that existing destruction
continuation, using its invocation-owned return record with ten Pascal argument
bytes and a LONG zero result. It adds no quit policy and changes no application
return address. The five existing metafile union-checker site anchors move by
nine lines; their variant attribution is unchanged.

## Fresh original before and after

Bermuda 10272 published `d263e1f6b` and explicitly released source, module and
runtime before this worker ran or changed production code. The baseline was
canonical module SHA-256
`358c1674143cec8de5155fbf3f7512fd3f7854b37792454fb779bb03c39c66c8`.
All 163 compiler source inputs matched at launch; the original ten distribution
files matched the retained recovery hashes. The `before2` scope used ordinary
copyright dismissal, Start New, character OK, Learn Spell, right arrow,
File / Exit and No, with maintained Win16 API, input, scheduler and host traces.

At batch 840 No resumes the original USER.107 call returning to `1:0xb66`.
The trace records posted WM_DESTROY/WM_NCDESTROY notifications for retiring
HWNDs, but never USER.6. At batch 960 and again 1160 every window is gone,
thread 1 remains at `1:0x170`, AX 1, quit 0. The main and focused windows in
the preceding snapshot belong to process 1000, thread 1. This is lost delivery
within the owning task, not a foreign-thread quit or unfinished WinMain return.
The subsequent host quit is labeled cleanup and is not natural-exit evidence.

The repaired module SHA-256 is
`589ab6681fe2674bf36b61de67726670adac6edaef0ed04b30a5f196459ea21e`.
The separate fresh `after` scope takes the same ordinary route. Its selective
trace records the application's USER.6 PostQuitMessage(0), returning to
`1:0x2fc`, then USER.108 returning WM_QUIT/AX zero at `1:0x170`. The normal
startup cleanup reaches INT 21h/AH=4Ch and `[Exit] code=0`, at batch 842.
The native receipt has exit 0, no termination request, no signal and no leaks.
No host quit was sent in this scope.

Natural termination closes the in-flight control step's socket. The control
driver therefore records UNKNOWN for that transport request and stops contacting
the endpoint; it does not report a successful step. The independent guest exit
trace and native receipt establish natural termination. The two selected after
screenshots also show Learn Spell's success text and a right-arrow move from
the path tile at x≈435 to x≈467; 1,164 playfield pixels change within
`[421,234]..[484,265]`.

The first scope, `before`, executed zero batches: a trace window hid the
control-ready log and the route was started before the readiness guard passed.
It was closed by its supervisor with no leaks and never reused. `before2`
started separately after a successful maintained frozen/batch-zero ping.
Future launch readiness keeps the startup log outside trace suppression.

## Regression and validation

`test/test-win16-defwindowproc-close.js` is discovered in the unit tier and
loads authored NE bytes through real USER imports into the whole production
module. Before the fix it fails with zero destruction callbacks instead of two.
After the fix, direct DefWindowProc and a far guest procedure forwarding
SendMessage both deliver root/child WM_DESTROY and WM_NCDESTROY before retiring
their HWNDs. Assertions cover live HWNDs during callbacks, nested far calls,
DX:AX zero, ten-byte Pascal cleanup, preserved registers, task 1 and actual
GetMessage. A last-window case whose guest never posts quit remains live and
posts/consumes a filtered thread message through NULL PostMessage; it does not
depend on idle-pump behavior. Another case posts quit while an unrelated
top-level window survives. The initial RED caught the same missing callback
count before the negative case was strengthened with that real posted message.

Both normal and compatibility modules pass this regression plus existing modal
destruction/reentrancy/handle-reuse, custom SendDlgItemMessage, SetMetaFileBits
and default-stack/heap tests: ten focused commands. The legacy detached modal
test needed its host `_helpCtx` initialized before getImports; its assertions
and module are unchanged. The first attempted neighbor run records that
pre-instantiation harness failure honestly. The full Node 24 build uses
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`.
No extracted source, custom module, module copy, configuration/save/registry
seed, Wine reference, browser, worker or benchmark box was used. Scope receipts,
launch identities, commands and corrections are retained in the run directory.
