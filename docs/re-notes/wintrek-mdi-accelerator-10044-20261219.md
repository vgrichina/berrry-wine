# WinTrek USER451 TranslateMDISysAccel — 2026-12-19

Evidence: `scratch/runs/wintrek-mdi-accelerator-10044-20261219/`.
Prepared against published main `ccf4f69670957ff0a553568bd050d402ba0493c9`.
Guest keyboard, MDI, input and any binary inspection are solely Windows 98
emulator compatibility work; no security research, real-user input capture or
Wine reference run is involved. The complete original five-file WinTrek package
already retained by 9968/10032 is used in place, without downloads, extraction,
module copies or repeated intake/provenance work.

## Contract and implementation

The primary [Windows 3.0 SDK TranslateMDISysAccel reference](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#translatemdisysaccel)
specifies a BOOL result, HWND client, far MSG pointer and child WM_SYSCOMMAND
with high lParam word 1. Its calling convention section specifies Pascal
left-to-right arguments and callee cleanup. The
[SDK MSG definition](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/#msg)
and POINT definition give the packed eighteen-byte layout: HWND/message/wParam
WORDs at 0/2/4, full lParam/time DWORDs at 6/10, signed point WORDs at 14/16.
[Microsoft C 6.0](https://www.pcjs.org/documents/books/mspl13/c/cadvprg/)
sections 12.8.6–12.8.7 establish selector-before-offset far-pointer pushes,
far return CS:IP and AX for short/int returns. USER451 therefore reads client
at SP+8 and pointer offset/selector at SP+4/+6, then removes ten bytes total.

The adapter reads only the needed WORD message/key fields directly from MSG16;
it never reinterprets eighteen bytes as a Win32 MSG. The entire caller MSG,
including high lParam/time bits and signed point coordinates, remains untouched.
It maps HWND to the existing native MDICLIENT state and obtains modifier state
from the same guest keyboard helper used by USER's existing MDI handling.
Ctrl+F4 sends SC_CLOSE; Ctrl+F6/Tab sends SC_NEXTWINDOW, with Shift selecting
SC_PREVWINDOW. Key-up consumes the recognized accelerator without a second send.
No-active-child, invalid/non-MDI clients, non-key and unmatched keys return FALSE.
These invalid-input outcomes are runtime policy, not measured historical errors.

[Microsoft's MDI description](https://learn.microsoft.com/en-us/windows/win32/winmsg/about-the-multiple-document-interface)
and [keyboard guidelines](https://learn.microsoft.com/en-us/previous-versions/windows/desktop/dnacc/guidelines-for-keyboard-user-interface-design)
describe child close/navigation and Shift reversal. The SDK's accelerator
comments describe system-key messages for active frames without keyboard focus.
The adapter admits those Ctrl system-key forms when Alt is up. Alt combinations
remain for frame/system-menu processing. This task does not claim implementation
of the separate MDI child control-menu renderer or measured Windows parity for
all queued modifier-state combinations.

For a far child procedure, an invocation-owned continuation sends the command
synchronously and restores the API's TRUE independently of the child's LONG
answer. Native procedures use the existing sender and native window/MDI model.
No callback result is manufactured, and no queued send is reported as completed.
The five existing union-gate source attribution anchors move by the two added
USER switch lines; their types and policies are unchanged.

## Authored public tests

`test/test-win16-mdi-sysaccel.js` creates a real frame, MDICLIENT, three far-proc
children and an empty client in an authored NE executable. Actual imported far
USER451 calls exercise DS/SS pointers, odd alignment, full-WORD key rejection,
non-key, NULL/invalid/frame/empty client controls, key-up, Shift, system keys,
nested USER451 calls, synchronous command payloads and ignored callback LONG
results. It checks full eighteen-byte MSG and surrounding guards, nested MSG,
Pascal SP, selectors and nonvolatile registers. Guest child command handling
uses public native MDI navigation/DestroyWindow; focus and lifetime queries
verify actual activation, reversal and destruction. The unit tier discovers it.

Both existing canonical modules fail the final authored fixture at USER451,
module 2, establishing RED. RAM production normal and compat modules each pass
50 calls. Sixteen normal/compat runs cover this test, DefFrameProc, TimerCount,
MapVirtualKey, GetKeyNameText, MDI defaults, MDI client resizing and Win16
window-position/default processing. Ten deliberate RAM faults all produce the
expected assertion: lost accelerator marker, byte-truncated key, asynchronous
far send, wrong Pascal cleanup and incorrect BOOL, in both modes.

Exploratory fixture failures are retained: the initial WM_MDIGETACTIVE query
exposed its existing raw-handle result, so the final test uses public GetFocus;
ordinary sibling order is reverse creation order; one reverse-effect row needed
its missing Shift modifier. No production behavior was changed to satisfy these
fixture corrections. These RAM runs do not substitute for the required full
locked build or original WinTrek execution.

## Publication and original execution

The coordinator returned the exclusive Git/build/module lease at 20:42:02 UTC.
Complete build headroom was not restored. The initial
admission reading was 1,500,655,616 free bytes, below the required full-build
incremental peak (~4.6 MB above the unchanged 1.5 GB floor). Source/RAM test
preparation proceeded; no cleanup, settings/index change, custom build or
canonical module/Git mutation was used to bypass that constraint.

No new original process has yet been launched by this worker. The retained
10032 original baseline created the frame/client, then trapped at batch 17,
USER451, return `0010:0229`. Fresh New Game, controls and guest Quit remain
unproved until an admitted native run. No gameplay screenshot is offered as
proof. No worker, deployment or test box was created; box ID/state/expiry/
stop receipt are all null.

Final status: uncommitted source/test WIP; no full build, original launch or push.
The completed storage recovery still reported 1,497,874,432 free bytes, below
the unchanged floor. No retry or new resource polling was used. The final
stack/argument-source guards also passed in both RAM modes. All owned process
scopes are closed. Ownership returns to the coordinator; the existing prepared
full-build/native helpers remain available in the evidence directory.

## Adoption by 10060

Evidence: `scratch/runs/wintrek-mdi-implementation-finish-10060-20261219/`.
The successor verified the exact released source, test and union-gate hashes
against 10044's result before adopting them. The canonical module reproduces
the missing USER451 baseline. The three ordinary current-source MDI defaults,
client resize and Win16 window-position/default-procedure suites pass; no
assertion or gate was changed. Rival10056 acknowledged a source freeze at
20:56:51 UTC before the canonical build.

The single prebuild check at 20:57:27 UTC measured 1,516,883,968 free bytes.
The absent default `build/combined.wat` would add 28,842,631 bytes before the
roughly 4.6 MB compiler peak, exceeding the unchanged floor. The earlier
estimate used documented `WINE_SKIP_COMBINED_WAT=1`; explicit clarification
was requested before applying that option under this task's ordinary-build
constraint. No storage cleanup, capacity polling or source-view substitution
was performed.

10060 also ran the unchanged public fixture through the ordinary render
harness against current shared source: all fifty calls pass in each normal
and compatibility mode. These focused compilations do not substitute for the
required locked full build. The default build was not admitted because its
complete peak does not fit. No original-game process was started; New Game,
player consequence, guest File Quit and the next original unsupported contract
remain unobserved by 10060. No commit or push occurred. The tested implementation
and all foreign WIP remain in place; ownership and the canonical lease are
released. No test boxes were created (ID, state, expiry and stop receipt null).

## Standard full-build attempt by 10064

Evidence: `scratch/runs/wintrek-original-mdi-fix-10064-20261219/`.
10064 adopted and reviewed the released implementation, gate-anchor changes
and public NE regression without changing their behavior. The new test is
discovered in the unit tier. Rival10056 handed over the canonical lease at
21:09:09 UTC and froze its source. No overlapping canonical operation occurred.

The single admission check measured 1,510,518,784 free bytes. With explicit
coordinator authorization, the ordinary locked full build used documented
`WINE_SKIP_COMBINED_WAT=1`, suppressing only optional readable text. All normal
gates remained enabled and compilation used current shared source.

The build **failed before compilation** in `callback-census`:
`invalid feature review anchor lib/guest-thread-host.js:host-file`.
The untracked Spelunky review ending `~f.json` advances `af906580` to
`5676c490`, while the subsequent committed Moto review ending `~q.json` still
anchors `af906580` before advancing to `c5cecc8e`. The current host file also
differs from the stale Spelunky reviewed hash. This requires the producer
owner's review of current bytes and correct review ordering; no foreign review,
host implementation, gate or filesystem setting was changed by this task.
The coordinator was notified with the exact conflict. Both canonical module
hashes remained unchanged; the compiler-input receipt from this failed build
therefore describes the preceding canonical build, not a new candidate.

Fresh ordinary render-harness compilations of current shared source pass all
fifty USER451 calls in each normal/compatibility mode. The unchanged native MDI
defaults, MDI client resizing and Win16 window-position/default-procedure suites
also pass. These source-level runs do not substitute for the failed full build.
Source/input identities, the full build log and before/after module identities
are retained in the run.

No new original process was launched with the unchanged canonical module.
New Game, gameplay consequence, guest File Quit and the next unsupported API
remain unobserved by 10064. The historical USER451 batch-17 failure remains the
last original-game observation. No commit, pull or push was attempted because
the required full build did not pass. Tested WIP is preserved and ownership and
the canonical lease are released. No test box was created; its ID, state, expiry
and stop receipt are null.

## Review and capacity check by 10080 — 2026-12-19

Evidence: `scratch/runs/wintrek-game-implementation-10080-20261219/`.
10080 received the canonical source/build/module/Git/runtime lease after
published main `6695cc9023cfb1623a4487f2eb84d4a967653640`. Review confirmed
the released source and regression hashes supplied in the handoff; the only
tracked implementation changes remain USER451 dispatch/adapter and five
line-number attribution adjustments in the union gate. No guest patch or
generic unsupported-API fallback was added.

The single actual capacity check at 21:32:00 UTC measured 1,502,904,320 free
bytes, rather than the earlier coordinator observation of 1,512,931,328.
The complete estimated incremental peak is 5,525,112 bytes, including build,
regenerated compiler facts, Git indexes/objects/transport and bounded runtime
and evidence outputs. Only 2,904,320 bytes remain above the unchanged
1,500,000,000-byte floor: a 2,620,792-byte shortfall. Consequently the expressly
authorized ordinary build with `WINE_SKIP_COMBINED_WAT=1` was not started.
No repeated capacity polling, cleanup or resource setting change was used.
The historical facts archive and its restoration helper remain untouched.

Fresh current-source normal and compatibility harness checks are recorded in
this run, together with the existing MDI neighbor checks and unit-tier
discovery. They do not substitute for a full build. The original five-file
game was not launched against the preceding canonical module: new game,
gameplay consequence, FileQuit and the next unsupported API remain unproved.
No commit or push is permitted without the required full build. Reviewed WIP
is retained for the next worker; no box was created (ID, state, expiry and
stop receipt null).

## Publication adoption by WINROIDS10084

After WINTREK10080's explicit release, the coordinator authorized same-file
adoption at21:35:23. WINROIDS10084 reviewed and adopted USER451, this note,
the imported-NE regression and union attribution changes. Its required locked
full build passed all53 gates with the authorized combined-text skip; USER451
passed against both canonical normal and compatibility modules, and MDI/default
window neighbors passed. Evidence is in
`scratch/runs/winroids-directory-combo-10084-20261219/`. These checks permit
publication of the released implementation; no fresh original WinTrek runtime
claim is added and the historical capacity refusal above remains accurate.
