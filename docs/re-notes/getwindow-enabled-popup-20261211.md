# GetWindow GW_ENABLEDPOPUP resolver, 2026-12-11

Run: `scratch/runs/getwindow-enabled-popup-fix-20261211T3328/`.

This is guest USER popup/desktop compatibility in the Windows 98 emulator.
No real input, Wine reference run, security research or game capture is involved.

## Contract and cause

[Microsoft GetWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindow)
specifies the first enabled directly owned popup in GW_HWNDNEXT order and the
input window itself when none exists. There is no visibility predicate in that
contract. [Microsoft Window Features](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-features)
distinguishes ownership of top-level popup/overlapped windows from child
parentage. These documents define the modeled contract; this task makes no
claim to an independently measured Windows 98 result.

The existing untracked `test-getwindow-enabled-popup.cjs` reproduced exactly
31 PASS / 11 FAIL. Its 42 original assertions were independently audited and
retained, without changing an expected result. The host incorrectly rejected
hidden candidates. ProcessDesktop delegated local command-6 queries to the
renderer, losing foreign candidates and authority order; foreign command-6
queries fell through to zero.

Independent public loaded-PE GetWindow calls also demonstrated missing USER
metadata: CreateWindowExA writes ownership to WAT, without necessarily setting
renderer.ownerHwnd; EnableWindow updates WAT style, without a renderer.enabled
property. Thus simply removing the visibility filter cannot repair public use.

## Change

Only the host's command-6 branch reads the candidate's owning WAT exports for
live ownership and child/disabled bits, with the existing renderer-only model
as fallback. It skips retired, invalid or replaced publications without binding
or mutating them. Existing local rank sorting is unchanged.

ProcessDesktop handles command 6 directly using the accepted snapshot for both
local and foreign targets. It filters direct top-level ownership and enabled
state, keeps the existing order/z comparator, and returns the owner when no
candidate exists. The publisher's enabled field reads the current USER style
when available, so foreign EnableWindow changes survive publication.

The GetWindow3316 retirement guard, all WAT handlers, parent/ancestor helpers,
registry/lifecycle code, and global ordering policy are outside this change.

## Validation and controls

`test-getwindow-enabled-popup.js` is the mandatory unit entry. It also executes
the import matrix, extended with direct cycle, disabled chain, stale lifetime,
child/owner, invalid, NULL and desktop controls. Its public suite loads the
canonical module and calls actual public PE thunks. Desktop coverage uses two
real ProcessDesktop socket/Worker clients and the production authority.

Public HWND expectations are literals derived from assigned bases and creation
sequence, checked against actual CreateWindowExA returns and USER ownership.
Coverage includes hidden/visible and disabled windows, EnableWindow transitions,
owned overlapped windows, children, direct chains, destruction, numeric reuse,
local and foreign owners, accepted global rank, and session retirement. Queries
preserve USER/renderer relationship state, focus/capture, input, foreground,
LastError and nonvolatile registers; retired targets avoid the host import.

The corrected public suite gives 8 PASS / 27 FAIL with original Git imports,
35 PASS with the fix, and 7 PASS / 28 FAIL with a forced-self negative control.
It also runs against the original unchanged WAT module to isolate this JS fix
from concurrent foreign WAT work. The original 42 import assertions pass;
the expanded model matrix has 68 assertions.

Thirteen tracked focused suites pass: GetWindow (including 34 actual NE USER
calls), GetParent (14 actual NE calls), GetAncestor, owner distinctions, public
child/global order, sibling order, activation, hidden owner groups, foreground,
desktop-constructor retirement, invalid EnableWindow, and Win16 EnableWindow.
The required Node 24 `flock /tmp/wine-build.lock bash tools/build.sh` passes.

Three supplementary untracked extracted fixtures remain outside the patch:
GetTopWindow desktop order fails before instantiation on missing wnd_find_child_z;
desktop-child-related-order has 12 failures, and desktop-child-find-order has
11. Original-Git controls reproduce the rank failures. The original related-order
fixture additionally lacks its foreign method for command 6 (13 failures rather
than 12); this fix makes that command-6 case pass. No ordering expectation or
unrelated fixture was changed or promoted.

Initial public fixture attempts incorrectly assumed SetWindowLongA(-8) constructs
cycles and omitted the peer's post-batch publication. Those failures are retained;
cycles are covered in the explicit host model and the transport producer now
publishes normally. An initial expanded-model declaration-order error and an
original-source control's Git maxBuffer failure are retained and corrected.
Two build attempts hit the raw-address ratchet because a numeric window-style
mask coincided with VIRTUAL_BACKING_BASE; named bit flags express the API masks
without introducing a memory-address literal. No ratchet or allowance changed.
