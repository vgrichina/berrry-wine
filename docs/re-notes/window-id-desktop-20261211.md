# GetWindowLong GWL_ID on the shared desktop

This is Win98 emulator guest USER API compatibility. Tests use ordinary
public APIs and valid allocated guest metadata; there is no real input
collection, external target, Wine reference or Windows VM parity claim.

GetWindowLongA/W(-12) previously read only the caller's CONTROL_TABLE. A live
foreign HWND therefore returned zero even when its owner and public
GetDlgCtrlID returned the literal full DWORD ID. The initial full-module
reproduction had 1,448 PASS / 290 FAIL. The final matrix adds a top-level menu
control: the original has 1,457 PASS / 290 FAIL, while the candidate passes all
1,747 checks. Both actual Worker/socket desktop clients and two independent
modules sharing a renderer reproduce the fault.

Only the GWL_ID branch in handle_GetWindowLongA changes. A non-NULL HWND with
no local window row uses the existing host_get_window_info selector 11,
published by 7cb5832a for authoritative GetDlgCtrlID. Local windows keep their
existing control-table read; the existing outer retired-HWND guard remains
first. GetWindowLongW already delegates to this implementation. No selector,
import, field, export, setter, shared helper, class conversion or lifecycle
change is added. Every other GWL branch, including EXSTYLE selector 10, remains
unchanged.

test/test-window-id-desktop.js loads the canonical full module and executes
public x86 imports. Independent owner GetDlgCtrlID, owner GetWindowLongA/W and
the retained owner ID DWORD are compared with literal creation/update values.
Observer GetDlgCtrlID and GetWindowLongA/W are checked separately. Cases cover
zero, WORD-sized, full-width and signed IDs; CreateWindowExA/W;
SetWindowLongA/W changes; hidden/visible builtin, custom, Unicode and
zero-procedure controls; duplicate IDs within/across parents; top-level menu
versus child ID meaning; existing popup ID policy; both query directions;
live WM_DESTROY/WM_NCDESTROY queries; retirement before surface deletion;
numeric HWND reuse; retired owners; live USER rows without a surface; and
NULL, unknown, desktop and renderer-only handles. Queries preserve caller and
owner metadata, callbacks, stack guards and nonvolatile registers. Existing
invalid-target tests observe inherited LastError without asserting new Win98
LastError parity.

Restoring only the original GWL_ID branch reproduces all 290 foreign
GetWindowLong failures. Disabling selector 11 reproduces those failures plus
145 independent GetDlgCtrlID failures. The paired canonical modules have
matching ABI and differ only in body 4939. All 157 original compiler inputs
match Git 25ae6d86; reconstructing that commit plus only the owned branch
produces the candidate module byte for byte.

The Node v24.18.1 build passes under flock /tmp/wine-build.lock. Its retained
artifact also passes all 1,747 public ID checks. Focused validation passes
GetDlgCtrlID (461 checks and twelve actual USER.277 NE cases), window-long
validity (3,084 checks and eleven actual USER.135 NE cases), setter validity
(2,357 checks and fifteen NE cases), GetDlgItem (719 checks and thirteen NE
cases), shared-desktop control ID and EXSTYLE, Unicode validity, class-info
(3,808 PE checks and four USER.404 NE cases), class mapping, unregister-class
ownership/lifetime, timer retirement and the actual OS-process desktop test.
The timer fixture holds two emulator
slots; the three-process desktop fixture reserves all three.

Evidence is in scratch/runs/window-id-desktop-fix-20261211T3424/. The first
expanded matrix included an unrelated GetMenu fixture assumption (zero versus
the created menu handle); that assertion was removed while retaining the
GWL_ID menu-versus-child control. Its failed logs are retained. A second
matrix launch reused completed supervisor directory names and was refused
before guest startup; fresh uniquely named scopes contain the accepted
matrix. The first Git-input reconstruction hit Node's default subprocess
buffer limit; the bounded larger-buffer run verified every input. These
fixture/tool incidents do not change production behavior. Frozen Unicode3404
cleanup and other coordinator-frozen actions were not touched. No bench box
was created.

One focused GetDlgItem run paired the concurrent worker's new transport-trace
oracle with the earlier isolated module lacking that import, yielding sixteen
trace-only failures. The fresh run with the matching locked-build module
passes every check; no GetDlgItem code or test was edited for this task.
