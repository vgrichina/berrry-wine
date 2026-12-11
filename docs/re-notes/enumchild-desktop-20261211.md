# EnumChildWindows with a live foreign parent (2026-12-11)

This is Win98 emulator guest USER compatibility, using normal public API calls
and valid allocated x86 callbacks. No host input, game binary, Wine reference,
Windows VM reference, or native ordering/LastError parity claim is involved.

The full production module proved the fault before the fix. Two independent
512 MiB guests attach to the actual ProcessDesktop Worker/socket authority.
The owner creates an explicit parent, immediate children, grandchildren,
siblings, owned popups and popup children. Its public EnumChildWindows and
creation records agree; observer IsChild and GetDlgItem agree too, but observer
EnumChildWindows produces no callbacks. The original scan has no candidates:
mode 2 scans only this instance's USER slots despite authoritative foreign
parent links. A shared-renderer, independent-memory pair reproduces it too.

The repair changes only the named mode-2 candidate path and its exact new
get_window_info adapter selectors 23/24. Selector 23 builds an invocation-owned
guest-heap snapshot of descendants from live USER identities (published rows
on ProcessDesktop, registered lookup contexts on a shared renderer). It stores
full 64-bit generations for the parent and every candidate. Selector 24 validates
one retained identity against current live metadata. The walker rechecks identity
and IsChild ancestry before dispatching its existing x86 WNDENUMPROC frame.
A retired/reused numeric HWND cannot inherit a pending callback from its former
lifetime. No renderer surface, visibility, WNDPROC or ownership link is required.

Mode 2's unused thread field holds the list pointer; the existing 36-byte frame
saves/restores it across nested enumerations and callback reentry. Finish frees
the current list on exhaustion and FALSE before restoring the outer state. No
new import, global, region, thunk, callback scheduler, lifetime mechanism,
registration, SetParent or shared helper is introduced. Local mode 0 EnumWindows,
mode 1 EnumThreadWindows, local mode 2, NULL policy and mode-2 BOOL behavior are
preserved. Existing selectors including peer 21/HINSTANCE and 22/class style
remain byte exact. The three changed callback-producer hashes have a narrowly
anchored review; the query-local Map is classified transient for snapshot coverage.

`test/test-enumchild-desktop.js` executes literal public API thunks and actual
x86 RET 8 WNDENUMPROCs, checking opaque LPARAMs, callback frames/ESP, stdcall
cleanup, nonvolatiles, continuation, high-bit nonzero BOOLs, early FALSE, nested
local/foreign enumeration, and a local callback reentering foreign enumeration.
It covers hidden/custom/builtin/Unicode/zero-proc/native windows, no renderer,
live WM_DESTROY/WM_NCDESTROY queries, recursive retirement, ordinary HWND reuse,
and retirement/reuse during a callback. Membership assertions do not impose an
order on native windows. The extracted local callback regression fixture adds
only explicit dependency seams; all existing callback/frame/BOOL oracles remain.

Evidence is in `scratch/runs/enumchild-desktop-fix-20261211T3464/`:

- Final original: 769 PASS / 102 foreign FAIL; candidate and locked build:
  871 PASS / 0 FAIL. Disabled-WAT and suppressed-query negative controls each
  reproduce 769 PASS / 102 foreign FAIL.
- Original and candidate modules recover byte-for-byte from recorded Git inputs
  and patches (157 inputs). ABI is unchanged; only enum_child_finish,
  enum_child_dispatch and enum_window_walk_begin bodies differ (4544/4545/4547
  code-body indices in this ordinary module). The disabled candidate changes
  only the snapshot-request expression in body 4547.
- Focused callback/BOOL/reentry/thread-filter tests (including their independent
  negative controls), public desktop child order, IsChild/GetDlgItem desktop and
  retirement, registration, Unicode, class mapping, title lifetime and Worker
  callback retirement pass. Available nearby actual NE USER.48/91 paths run;
  there is no implemented EnumChildWindows Win16 bridge to invent or claim.
- Node 24.18.1 `flock /tmp/wine-build.lock bash tools/build.sh` passes. The first
  builds failed the expected callback-census/snapshot-coverage metadata gates;
  those narrow metadata changes fix the gates.

Retained intermediate failures are explicit: the initial fixture incorrectly
required sync depth zero while already inside a destruction callback; another
local-no-query assertion included intentional nested foreign calls. The first
candidate's shared adapter mixed a BigInt generation with Number bit operators;
its scope closed, then a fresh candidate used full 64-bit identities. One scope
expired before acquiring its two locks and started no guest. Initial recovery
attempts hit git-show's default buffer limit and omitted the recorded peer-22
patch; the corrected recovery proves exact bytes. Failed scopes are closed and
their endpoints are never reused. All runs are finite and weighted within the
three emulator-lock cap; no benchmark box is created.

The required actual three-OS-process desktop test also passes in its own
three-lock scope. Its first queue attempt expired before any guest started;
the fresh successful scope used new endpoints and closed cleanly. The committed
staged JS plus the staged module pass all 871 public checks; the 157 staged
compiler inputs recover the pinned candidate byte-for-byte, excluding peer WIP.

A supplementary preexisting untracked `test-enumthreadwindows-owner.cjs` remains
untouched. An in-run dependency adapter lets it compile, but its obsolete
`esp+12 == RET` expectation predates the maintained invocation spill frame:
2 cases pass and 46 fail identically with both original Git and changed walker
sources. These are retained supplementary failures, not passing regression
evidence. The maintained tracked extraction and the full-module actual x86
thread/enumeration/reentry suite pass without changing those frame oracles.
