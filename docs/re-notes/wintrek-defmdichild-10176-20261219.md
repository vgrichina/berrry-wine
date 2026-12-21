# WinTrek USER.447 default MDI child processing — 2026-12-19/20

Evidence: `scratch/runs/wintrek-defmdichild-10176-20261219/`.
This task began at 23:55 UTC on December 19 and crossed midnight. Guest windows, input,
structures, callbacks and original-binary inspection were solely Windows 98
emulator compatibility work. No Wine, real-user capture, guest patch, fake
handle, skipped callback, forced state, download or deployment was used.

## Primary contract and implementation

Microsoft's [Windows 3.0 SDK DefMDIChildProc reference](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#defmdichildproc)
specifies HWND, WORD message, WORD wParam, DWORD lParam and a message-dependent
LONG result. Its calling-convention section and [Microsoft C 6.0 Advanced
Programming Techniques, section 12.8](https://www.pcjs.org/documents/books/mspl13/c/cadvprg/)
establish left-to-right Pascal arguments, callee cleanup and DX:AX for LONG.
The far return occupies four bytes and the arguments ten bytes. These are
primary documented contracts, not real-Windows reference measurements.

`win16_DefMDIChildProc` implements USER.447 through the ordinary USER switch,
static by-name dispatch and the existing GetProcAddress name table. The name
table's declared capacity grows from 640 to 672 bytes for its 18-byte entry;
the generated mirror changes only that size/end and its layout hash. Every
region base, including its next neighbor, remains unchanged. Five GDI union
site anchors move by 153 lines; their variant attributions are unchanged.

Ordinary defaults delegate to the actual Win16 DefWindowProc bridge, retaining
handle/string conversion and its suspended callback machinery. In particular,
NCCREATE is answered by the shared native default procedure, not an added
message-specific success shortcut. The original far CREATESTRUCT16 and its
original far MDICREATESTRUCT16 remain intact for the caller. Invalid,
unallocated and retired HWND arguments return zero without walking the empty
window-table slot; the general handle translator retains its strict invariant.

MDI registration/activation, focus, next/previous navigation and destruction
use the shared client state, IDs and child tree, with the existing synchronous
far MDI activation and destruction continuations. Close completes real
DESTROY/NCDESTROY callbacks before returning. Native MDI maximize geometry and
menu invalidation remain shared. Iconic restore/maximize asks the guest's
QUERYOPEN synchronously, honors a zero veto and accepts a high-word-only LONG;
a permitted MDI maximize uses the client geometry. MINMAXINFO16 is written as
five narrow POINTs through its selector:offset, preserving the reserved POINT
and surrounding bytes. Frame menu forwarding retains Win16 parameters and the
far frame procedure's complete DX:AX result. This repair inherits the existing
native MDI slice; it does not claim complete Windows menu/arrangement parity.

## Callback inventory and review

No new continuation selector, host-retained callback, Worker, timer or exported
invocation boundary is added. The callback census remains at 494 unchanged
boundaries. This is not a hash-only ownership exemption.

The new activation entry consumes exactly its original Pascal frame and places
an invocation-owned sixteen-byte `{client, child, old, phase}` record above the
existing six-byte return record. The existing continuation advances its phase
before guest entry, checks current active child and immediate parent after each
return, and only focuses a still-live destination. Numeric window handles are
not reissued by this allocator. Nested USER.447 calls have independent records;
destruction during the old child's deactivation cannot resume activation of a
retired destination. Destruction uses the existing tree-walk frames and final
menu/active-reference retirement. Close's retained result is zero, independent
of guest destruction callback return values.

Far frame-menu forwarding tail-enters the current frame procedure with the
original return destination, so its RETF 10 returns the full LONG directly and
no singleton stores that result. QUERYOPEN retains the existing invocation's
`{hwnd, command}` stack frame and consumes it once before applying show state;
a callback that destroys the HWND cannot resize that dead window. Structure
translation has no retained host span. The authored tests exercise nested
returns, create rejection, explicit self-destruction, destruction during
activation and zero/high-word/negative LONG answers. General invocation
ownership remains pending as before.

## Validation

`build-3.log` records the required full
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
passing every gate. The first build exposed only the shifted GDI anchors;
the second caught an extra closing parenthesis before compilation. Neither
failure was suppressed. The final source and module hashes are in
`build-receipt.json`; all 163 compiler inputs match at the original launch and
completion. No module copy was made.

The final new unit-tier `test/test-win16-defmdichildproc.js` runs the full
production module and authored NE far imports, without new exports or source
replacement. Per normal and compatibility module it passes:

- Thirty real MDI creation/lifecycle cases across direct SendMessage, saved
  native CallWindowProc and a real subclass. NCCREATE and CREATE forward to
  USER.447; packed structures, nested creation, rejection, self-destruction,
  menu publication/removal and sibling activation remain asserted.
- Thirty-three direct ordinal and thirty-three direct by-name cases: valid,
  nonchild, native, unallocated and retired handles; creation/query defaults;
  activation/focus/navigation; full menu LONGs and reentry; guarded far text
  buffers; guarded twenty-byte MINMAXINFO16 at data/stack offsets; native
  maximize/restore/minimize and QUERYOPEN veto/high-word acceptance.
- Two additional activation/destruction reentry cases. No activation callback
  is delivered to the retired destination, and it is not left active.

Tests assert Pascal stack cleanup, full nonvolatile registers, selectors,
caller stack guards and argument-source preservation, plus flags/CX on defaults
without a guest callback. Guest callbacks retain the ordinary volatile-register
and flags behavior. `tier-discovery.json` confirms default unit discovery.
`final-focused-results.json` records fourteen passing test processes: the new
suite, existing thirty-case MDI creation, MDI system accelerators, queue status,
null Dispatch, MCI send-string and DefFrameProc, each in normal/compat mode.
`neighbor-results.json` records the shared MDI defaults and Win16 window-position
checks. These do not weaken the older fixture failures recorded by task 10168.

The initial canonical RED logs predate refinement of the fixture's frame
forwarding. `corrected-baseline-red.log/json` additionally execute the final
fixture with only 09e reverted to unchanged pre-repair HEAD in RAM, in both
compiler modes. They reach the real authored MDI child before trapping at the
missing USER.447. Canonical files/artifacts remain unchanged. Fixture-development
failures are retained; only the final passing logs are GREEN evidence.

## One ordinary original run: eleven children; next GDI.28

After RIVAL10172's explicit 00:04:44 release, the unchanged original five-file
`test/binaries/candidates/wintrek-original-100/` package ran once in place.
The run held the build lock and weighted emulator slots 2/3, retained control
stdin and used `tools/native-supervise.cjs` with finite run/cleanup deadlines.
`launch.json`, package hashes, the exact runtime binary diff and terminal native
receipt preserve the route and identities. Modules were unchanged at exit.

Ordinary File/New, briefing Continue now proceeds beyond USER.447. The original
creates and reaches ShowWindow for all eleven MDI windows: Short Range Scan,
Long Range Scan, Navigation, Photon Torpedoes, Phasers, Shields, Damage Report,
Computer, Status, Messages and Controls, HWND32 0x10005–0x1000f. Controls also
creates eight real button children, HWND32 0x10010–0x10017. This is actual game
initialization progress beyond task 10168's first-child NCCREATE trap.

The next actual failure is **GDI.28 RoundRect**, unimplemented at batch **1180**,
far return **007f:0511**, linear **001e0511**. It is a different API contract,
so this task did not add an unrelated GDI repair or run the original again.
The process scope closed with exit 1, termination null and `leaked:false`.
No stale endpoint was contacted. Complete rendering, a player/world consequence
and ordinary guest Quit remain unproved; supervisor retirement is not Quit.

Git plus `owned-change.patch` and `foreign-runtime-diff.patch` are the source
recovery recipe; evidence and screenshots are ignored, never committed. No
workers or boxes were created: box ID/state/expiry/stop receipt are null.
Foreign WIP, manifests, holds, donors, 8UT proof, private original generations,
archives, maps and recovery helpers were preserved. `result.json` is written
last after tested publication, Telegram receipt and ownership release.
