# MDK2 Enter routing and the ordinary driver's shortened hold

Evidence: `scratch/runs/20261130-mdk2-menu-enter-routing/`. This task found
and repaired a concrete driver timing defect, but did **not** establish the
cause of the retained Quit failure or qualify the repair in a live menu.
The single fresh original closed at an earlier menu-readiness failure.

The retained `20261130-mdk2-tutorial-after-motion` Enter used the ordinary
`blood2-current-browser.cjs` delivery helper. Its `downAt` is recorded before
the callback's identity checks and CDP delivery. UP is scheduled at
`downAt + holdMs`, after awaiting DOWN. Actual times in that run were:

| Event | Unix milliseconds |
| --- | ---: |
| DOWN callback begins | 1796053383923 |
| Intended UP, 150 ms later | 1796053384073 |
| DOWN transport acknowledgement | 1796053384085 |
| Independent UP fires / acknowledgement | 1796053384090 / 4095 |
| Host dequeues DOWN / CHAR / UP | 1796053384103 / 4105 / 4108 |

Thus the requested 150 ms was already spent when DOWN completed. These logs
prove a scheduling defect and queue drainage after physical release. They
do not expose the actual DOM DOWN timestamp or the earlier original's DI
polls; they cannot prove that every DI poll missed Enter. The focused case
uses these measured times and the real renderer's physical DI query: the
old schedule returns zero at the later poll, and the repaired schedule
returns one before releasing. This is an offline counterexample, not a
reconstruction of missing guest state.

## Routing and original semantics

The executable is unchanged SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`.
The relevant production routing files match runtime Git `103b140470b6`.

* The driver sends `key:"Enter", code:"Enter", windowsVirtualKeyCode:13`.
  Browser input passes that physical code into `handleKeyDown`. The renderer
  produces Set-1 scan 0x1c, nonextended, repeat count one:
  DOWN lParam `0x001c0001`, UP `0xc01c0001`. Its physical owner distinguishes
  Enter DIK 28 from keypad Enter DIK 156. No wrong key payload is demonstrated.
* The host's input log prints the renderer event **before** USER routing.
  `host.js:check_input_hwnd` receives the actual polling guest's focus and
  calls `lib/host-window.js:inputEventHwnd`. Unaddressed keyboard input goes
  to that focus, then an owned visible-window fallback; WAT also handles a
  remaining zero via its main window. The retained worker reports focus
  65537. The log's HWND 0 is not evidence of a delivered null-window MSG.
* Original wndproc `0x451990` handles ordinary WM_KEYDOWN at `0x451a4f` by
  adding a wParam-derived code only for the extended bit. WM_CHAR at
  `0x451ab7` calls `0x454d50` with the character. Ordinary Enter's character
  13 is not the menu's scan-code binding 28.
* Original `0x455740` acquires the keyboard and calls vtable +0x24 with size
  256 (`0x45576e`, GetDeviceState). It tests each byte's high bit, appending
  held scan codes with float 1.0 to the 12-byte list at `0x4bb2d0` and count
  `0x4bcae8`. Scalar `0x454cd0` sums matching list entries. Command consumer
  `0x46cf30` compares raw +28 with previous +24 and dispatches callbacks.
* Original `defaultkeys.lua:58` binds COM_MENUSELECT to 28;
  `menuinit.lua:10` uses CON_BUTTON_RISE. The constants are RISE=2, FALL=4;
  the original consumer's physical press branch tests flags 5, while its
  release branch tests bit 2. Select therefore needs the observed press
  and subsequent release across native command sweeps. The names alone
  must not be interpreted as physical edges. `menuinit.lua:42` invokes
  `mdkMenuSelect`; `menu.lua` supplies the quit-confirm and difficulty routes.

There is no evidence here justifying an emulator or HWND-routing change.
The original also has menu freeze/animation and idle-demo predicates. Their
live values and the earlier Quit callback path remain unknown.

## Repair and bounded fresh result

`tools/mdk2-menu-key.cjs` provides a MDK2-specific selection helper. A passive
observer records the existing native DIK_RETURN query's return value without
issuing another query or altering input. The helper requires a new positive
query after DOWN before scheduling the already armed independent UP. DOWN
has a 250 ms bound; the whole input observation has a fixed 500 ms bound.
On failure it closes the input scope and still joins UP, preserving the
first error. A positive query is explicitly not a menu-selection receipt.
The run-local original driver integrates this helper; the shared Blood 2
driver is unchanged.

One fresh immutable original used retained module `9588e3339565e3e...`, with
all 277 original media pins verified. No fixture was rerun. The reviewed
title had legal text and closed icon wells. After one ordinary center-logo
click, the next reviewed capture showed HECTIC loading rather than selected
New Game. That first UNKNOWN menu-readiness checkpoint immediately closed
the scope. No Enter was sent. This does not establish an idle-demo branch,
difficulty selection, tutorial entry, aim, fire, or target consequence.
There was no retry, relaunch, stale endpoint contact or deadline extension.

Old helper: focused positive-poll assertion FAIL (0 versus 1). New helper:
five tests PASS, including seven invalid-read cases, physical-query observer
transparency, and first-error/release joining. Related MDK2 focused checks
and `test-keyboard-message-lparam.js` PASS; locked build PASS. An additional
unchanged `keyboard-physical-buffer.test.cjs` run has 8 PASS / 4 FAIL in its
numeric/reset FIFO expectations; this task does not change its files or
the renderer. That existing failure is retained, not reported as passing.

All fresh supervised processes are nonlive, with six actual child waits
and stdout/stderr EOF, no native supervisor leak, and task TMP/display
artifacts removed. No box was created (ID, expiry, stop receipt null).
No Wine reference was used. The remaining causal question needs a fresh
selected menu with native command/poll evidence; this task's single original
allowance is exhausted, so it stops without claiming the requested gameplay.
