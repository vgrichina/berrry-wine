# SetWindowLong retired target, 2026-12-11

Win98 guest USER API compatibility; normal CreateWindowEx/RegisterClass,
SetWindowLongA/W and DestroyWindow calls with allocated guest metadata and
valid generated guest procedures. No Windows VM reference, Wine, arbitrary
memory probing, input collection, game run or security research.

## Public failure and repair

DestroyWindow makes the HWND known-retired before removing its retained
metadata row and host window. SetWindowLongA previously reached USERDATA,
STYLE, EXSTYLE, ID, registered extra-byte and procedure setters at both the
host-published and retained-row teardown observations. Public setters returned
stale previous values, and a repeated setter returned the newly written value.
Diagnostic metadata/state hashes independently confirmed mutation. Those
observations occur after real guest WM_DESTROY and WM_NCDESTROY callbacks.

The only production change is an entry guard in `handle_SetWindowLongA`:
`wnd_lookup_retired(hwnd)` returns zero and performs the existing 16-byte
stdcall cleanup before any setter. SetWindowLongW still delegates to A.
This deliberately admits live destruction callbacks, including temporary
procedure changes, and retains existing absent/unknown/desktop/host-only policy.
Shared metadata, class registration, storage, lifecycle, procedure and encoding
helpers are unchanged. No LastError parity with Windows 98 is claimed; the
fixture checks preservation of the emulator's inherited error marker.

## Verification

`test/test-setwindowlong-retired-target.js` loads the complete production
module and a synthetic PE, resolves public USER32 exports and executes real
x86 API thunks and valid callbacks. It checks full-width previous values,
queries, repeated setters, state/host effects, stdcall continuation and
nonvolatile registers. Only custom registered windows with 28 allocated extra
bytes receive positive-offset setters (0, 4, 8, 12, 24).

The final public matrix has 2,357 assertions / 2,098 calls:

- Original handler: 1,909 PASS / 448 FAIL, exclusively retired observations.
- Disabled guard: the same 448 failures.
- Candidate and locked-build module: 2,357 PASS / zero FAIL.
- An inverted live admission mutation fails 1,134 assertions.

Live WM_DESTROY/WM_NCDESTROY callbacks use both A/W setters to change, query and
restore metadata and valid procedures. Coverage includes hidden custom windows,
STATIC/BUTTON native controls, trackbar's retained native-procedure policy,
Unicode class/window creation, zero class/window procedures, live guest
subclass CallWindowProc forwarding, parent/owner queries, row reuse and a new
window lifetime deliberately receiving the same numeric HWND.

A generated NE executes actual USER.136 setters and USER.135 queries through
far Pascal frames: 15 cases cover full DX:AX results, negative and positive
indices, parent/owner narrowing, far procedures, live destruction changes and
restoration, register preservation and stack cleanup. Both original and fixed
modules pass. This does not claim retired far-procedure parity: the independent
Win16 mapping/builtin-procedure fallback remains unchanged.

Thirteen focused tests pass: window extra bytes, common-control class info,
unregister class, dialog subclass erase, edit subclass key queue, control ID,
GetDlgCtrlID/GetDlgItem retirement, ANSI/Unicode SendMessage text in both
directions, title-table lifetime, owned-form activation and Win16 window-long
callbacks. `flock /tmp/wine-build.lock bash tools/build.sh` passes under
Node 24.18.1. The built and candidate modules have identical code bodies and
ABI; each negative differs from the candidate only in body 2467 (SetWindowLongA).

## Evidence and retained incidents

Run: `scratch/runs/setwindowlong-retired-target-fix-20261211T3380/`.
The run retains exact compiler input hashes, Git provenance/patch, module
hashes, ABI/body comparisons, logs and finite native-supervisor receipts.
The compile included the concurrent SetClassLong guard, subsequently published
as `9f89d1cd84750fcdf8499a309a7919e47468419d`; that foreign hunk is not part of
this change. The shared SetWindowLong source is verified as HEAD plus only its
named handler guard before staging.

Initial fixture incidents are retained honestly: a callback attempted setters
before metadata seeding during creation (ESP assertion; scope closed), two
host-only STYLE previous-value expectations assumed renderer state rather than
the existing zero setter result, and the expanded NE callback outgrew a short
branch (fixture assertion before NE loading; scope closed). The final fixture
limits setter callbacks to destruction messages, preserves host-only policy,
and uses a near branch. No production changes were made for these incidents.
No external box was created; box ID/state/expiry/stop receipt are null.
