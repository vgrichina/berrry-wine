# Public sibling z-order traversal, 2026-12-04

Run: `scratch/runs/20261204-refill-1358-window-sibling-zorder-consistency/`.
Windows 98 emulator USER compatibility; guest window operations are inside
the emulator. No game, Windows/Wine reference execution, destruction callback
probe, browser route or performance measurement was used.

## Contract and existing coverage

Microsoft's [GetTopWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-gettopwindow)
and [GetWindow](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindow)
contracts select the highest child for GetTopWindow(parent) and GW_CHILD.
GW_HWNDNEXT selects the sibling below the argument; GW_HWNDPREV selects the
sibling above it. Missing relationships return NULL. FIRST/LAST select the
ends of the sibling group.
[SetWindowPos](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setwindowpos)
changes that order through TOP, BOTTOM or insertion after another window;
SWP_NOZORDER ignores the insertion argument. These are documented Win32
relationships; this task did not independently verify historical Windows 98.
Explicit positioning establishes the fixture order without assuming initial
creation order, activation, topmost-owner policy or traversal during callbacks.

Inspected current GetTopWindow child/desktop, SetWindowPos child-order and
dependency, desktop child-related, host-related, creation-bottom, and public
windowpos sibling suites. Existing rank and host traversal tests do not join
the public x86 GetWindow handler to public positioning. The prior 1346 task
was only a lead; its destruction callback probe was not run or accepted.

## Reproduction and narrow repair

The new public x86 fixture creates parent 0x10001, second parent 0x10002,
children A=0x10003, B=0x10004 (hidden), C=0x10005 (disabled), second-parent
child 0x10006, A's child 0x10007 and owned popup 0x10008. Public STATIC
creation, procedure replacement, GetProcAddress dispatch and finite x86
stdcall calls exercise the complete production module, with a quiet guest
procedure consuming notifications. There are no private registry writes.

Both the available prebuilt module `23af1837...` and fresh source compile
`f4b1dbfe...` reproduced the mismatch. After establishing A-B-C and moving
C to TOP, GetTopWindow returned C, while GW_CHILD returned A. The complete
FIRST/LAST/NEXT/PREV rows still described A-B-C: A=(A,C,B,NULL),
B=(A,C,C,A), C=(A,C,NULL,B). The failing scopes completed public cleanup,
guards and ABI checks before returning failure (95 calls each).

Only `src/09a-handlers3-sync.wat::$handle_GetWindow` was claimed and edited.
FIRST, CHILD and NEXT now use existing rank-based query helpers; LAST and
PREV select the lowest rank or nearest higher rank within the same parent.
Top-level/foreign host fallback, OWNER, ENABLEDPOPUP and stdcall epilogues
retain their paths. Internal slot-order tab/dialog helpers were not edited.
Removing the repaired function reproduces every byte of the file's retained
foreign WIP; `source-identity.json` records that check. The minimal
`implementation.patch` passes reverse `git apply --check --unidiff-zero`.

The source contains unrelated startup-info, keyboard and translation WIP.
The repair and dependent `test/test-window-sibling-zorder-consistency-1358.js`
remain **uncommitted**, with owned patches retained in the run. Only this
independent investigation note is published.

## Validation and limitations

Fresh candidate compile and locked production build module `e70847b0...`
pass 223 public calls. Full sibling rows are checked for A-B-C, C-A-B,
A-B-C, A-C-B, unchanged A-C-B under NOZORDER, and hidden B-A-C. Every row
checks FIRST/LAST/NEXT/PREV, including both NULL boundaries. Separate parent,
descendant, empty child group and owned-popup exclusion controls pass.
All eight complete rectangles remain unchanged by z-only operations.
The entire 4096-byte caller upper frame, lower stack perimeter, stdcall ESP,
EBX/EBP/ESI/EDI, callback-depth release, all input/code bytes and both 32-byte
rectangle output guards are checked. Public DestroyWindow/IsWindow verify
all eight windows gone, renderer registry empty and main HWND zero; all
authored heap allocations are freed.

`flock /tmp/wine-build.lock bash tools/build.sh` passed. The existing public
`test-windowpos-reentrant-sibling-1337.js` passed 112 calls, guarded nested
ABI, literal rectangles and cleanup. `test-desktop-child-related-order.cjs`
passed 15/15. Other requested controls were run and are **not all passing**:

- `test-gettopwindow-child-z-order.cjs`: 19 pass, 2 fail at line 137, where
  renderer-only initial child order expects C but obtains B.
- `test-setwindowpos-child-z-order.cjs`: 22 pass, 8 fail in independent
  renderer creation/rank-publication expectations.
- `test-host-window-related.js`: fails its hidden-popup expectation, obtains
  hidden enabled popup 410 rather than visible popup 400.

The two extracted closure suites do not include/read the modified source
fragment or GetWindow function; the host test does not execute WAT. Thus these
failures do not test this repair. They remain outside ownership, unchanged;
no overall control-suite pass or new acceptance is claimed. The first
control shell stopped after the GetTopWindow assertion, so the remaining
controls ran once in a separate fresh finite scope.

An initial supervisor invocation mistakenly supplied durations instead of
absolute epoch deadlines and was rejected before spawning a runtime; its log
is retained. All actual runtime scopes have finite supervisor receipts with
`leaked:false`. No failed scope endpoint was reused. One weighted emulator
slot was used per scope, no slot was held while waiting for the build lock,
and no workers or Boat boxes were created (ID/state/expiry/stop receipt null).
Task evidence stays below 8 MiB and actual free disk was checked above
6,000,000,000 bytes. Recovery uses the recorded Git head, relevant working
tree binary diff, owned new-test patch, untracked runtime-input patches and
compiler/input hashes; no module, media or source-tree copy is retained.
