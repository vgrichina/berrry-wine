# Moto Racer original: actual foreign Win16 dialog recipient

2026-12-18. **Repair incomplete; installation, solo racing, owned driving,
visible race progress and normal Quit remain UNREADY.** Evidence:
`scratch/runs/moto-racer-broadcast-8320-20261218/`. No emulator code changed.
This is Windows 98 emulator compatibility engineering.

Read the [original installer handoff](moto-racer-original-8296-20261218.md),
[package intake](moto-racer-package-intake-20261218.md) and
[Myst local broadcast repair](myst-demo-8272-20261218.md).
The first original failure remains USER.111 SendMessage(FFFF,C001,0,0),
preparation at 81%, before any broadcast delivery. This task identifies the
actual recipient and tests which existing delivery mechanism can be reused.
It does not claim a fixed-PASS regression or successful installation.

## Observed ownership and procedure type

A fresh ordinary Chrome original-installer scope used canonical Git
`94b7cdf3bb225306adb78fd649fd475a56850c41`, rebuilt under the build lock,
with the matching canonical generated map and default Auto threads/clocks/quality.
A passive run-local crash-import observer reads existing exports before invoking
the unchanged original import. It does not bypass the guard or change guest/API
behavior. `browser4/events.jsonl` retains the observation and canonical Wasm
stack. Its browser number is a controller filename inherited from the earlier
run; it is this task's **one** original browser scope.

The sender's current thread is 2. The first qualifying recipient, HWND 00010001,
belongs to thread 1. Its window-table procedure is FFFF0004, USER's native
DIALOG marker; its retained DLGPROC is the real Win16 FAR pointer **000f:3684**.
This is the original SETUP task's dialog, not a Win32 application callback or a
Program Manager substitute. The original NE has two segments, automatic data
and stack segment 2, code segment 1. The ordinary initial loader maps that code
segment to selector 000f. The next qualifying top-level window, HWND 00010009,
also belongs to thread 1 and has FAR WNDPROC **000f:0096**. Intervening controls
and logo/status windows have WS_CHILD and are excluded by the existing rule.
All tasks share one observed 536,870,912-byte guest memory.

The screenshot `browser4/fatal.png` visibly shows the genuine preparation
window at 81%. The observer records module/ordinal/isName = 2/111/0 and the
Wasm broadcast-start refusal. Source/module facts pin that identity independently
of the screenshot. No stale PKG or CRC failure was inferred.

## Real two-task NE controls

Run-local `foreign-ne.cjs` builds authored NE images with loader-relocated USER
and KERNEL FAR imports. A parent uses actual CreateWindow, GlobalAlloc,
CreateDialogIndirect and WinExec to create a second task. A separate production
Wasm instance boots the child through the genuine Win16 startup entry and
shares the parent's memory. The harness applies the scheduler's ordinary
per-thread HWND allocation partition; it does not overwrite the parent window.
No production guard is bypassed. Final receipts:

- `normal5`: public individual foreign SendMessage parks at yield 10 with tid 1.
  The existing owner-entry/return exports run the real RETF10 WNDPROC, record
  receiver DS/SS 0017/0017 rather than child 0037/0037, preserve payload
  1234/ABCD5678, and return full DX:AX **12345678**.
- `broadcast2`: the child issues HWND_BROADCAST. The unchanged owner guard
  traps before either parent recipient runs. This is a baseline failure of the
  requested delivery behavior; the diagnostic's exit 0 means the assertion of
  that known failure passed.
- `dialog2`: the same retained foreign FAR DLGPROC is never entered by the
  current receiver-side `thread_send_begin`. It reports immediate native
  completion with zero callback count. The public individual dialog send also
  does not park. This independently reproduces the actual recipient-type gap.
- `failure1`: an authored callback changes DS and executes an invalid opcode.
  The production cooperative `_dispatchCooperativeSend` returns zero and
  restores ESP/EIP, but receiver DS remains **000f instead of 0017**. The
  successful FAR return normally restores segments; an aborted callback does
  not take that return. This is a cleanup gap relevant to the requested repair,
  not an assertion that the original installer executed that invalid opcode.

Early fixture attempts are retained honestly: a raw-import harness failed to
partition HWND allocation and then a real-host harness lacked its child VFS
file. They are fixture failures, not emulator regressions. Final controls use
real host imports/VFS and the normal distinct HWND partition. The initial raw
fixture ran directly; subsequent fixture and regression scopes use weighted
locks and finite native supervision. They are diagnostics, not game acceptance.

The existing `test/test-win16-legacy-dde.js` passes unchanged on this canonical
module (`regressions1.log`), covering local hidden/disabled/owned eligibility,
child/dead exclusion, nested broadcast and ACK reentry, recipient destruction,
native STATIC translation, atom lifetime and FAR Pascal stack/register checks.
Atom/Toolhelp controls (`atoms1.log`) and all 39 unique FAR thunk-offset checks
(`thunks1.log`) also pass. The canonical locked full build passes
(`build-baseline.log`). No tracked
failing test or partial source repair was committed.

## Remaining causal implementation work

`win16_enter_wndproc` already parks ordinary foreign FAR sends and
`win16_thread_send_complete` resumes a sender FAR continuation. However,
`win16_thread_send_begin` reads only the window-table procedure and rejects the
DIALOG marker instead of resolving its retained FAR DLGPROC. Merely deleting
the broadcast guard would therefore still miss the first actual recipient.

The broadcast snapshot retains a generation, but the delayed scheduler request
currently carries only HWND/message/wParam/lParam/postKind. Receiver admission
has neither that expected generation nor the resolved procedure identity.
A check before parking cannot establish identity after another task destroys
and reuses the HWND while the sender waits. Failure restoration must also
restore Win16 segment state, as the real failure control demonstrates. These
requirements must be handled together with receiver dialog entry and nested
sends before the guard can safely be replaced. No private-message carrier,
qualifier framework, fake result, foreign-window omission or sender-context FAR
entry was introduced. The task's protected host/WIP files were untouched.

This is implementation work, not an uncertain-contract or permission gate.
The exact scope dependency is `lib/guest-thread-host.js`:
`resolveThreadSend` / `_dispatchThreadSendToLink` and
`_dispatchLocalThreadSend` must carry the sender's expected identity into
receiver admission. This file contains uncommitted birth/join changes originally
owned by SPELUNKY-CPU7492/7516 (released as inherited unchanged), while this task
explicitly excludes host-file edits. The corresponding cooperative request and
nested-request copies in `lib/thread-manager.js`, plus worker request and
nested-result copies in `lib/guest-worker.js`, need the same token contract.
The receiver must revalidate it before FAR/native dispatch; segment cleanup
must balance every successful, nested and failed receiver frame. An API-only
patch cannot supply those missing transport fields without introducing a
separate carrier. No partial production patch is presented as a completed
repair. The authorized post-fix original scope remains unused.

Microsoft's [Windows 3 SDK message chapter](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#1114--sending-messages)
specifies synchronous direct delivery and waiting for the receiver's processing;
its following deadlock section explicitly discusses cross-task sends and
ReplyMessage before yielding. This supports the requirement for actual delivery.
It does not justify treating an immediate queued/native zero as success. No
Wine reference was used, and no uncertain Windows98 contract is asserted as a
measured VM result.

## Recovery, provenance and closure

Reuse the single exact RAR and the earlier `staged.json` manifest. The same 16
members were recovered with unar, with every original length, RAR CRC and
SHA-256 retained; no additional RAR or host-expanded game payload was made.
`stage.cjs` recovers only those original setup members. The temporary setup
folder is retired after verification; restage before using the fresh-controller
recipe. Original installation choices, created launch icon, installed hashes,
solo race, acceleration/steering/progress and normal Quit remain unverified.

`canonical.wasm`, `canonical-facts.json`, `baseline-map.js`, the pinned
Git-source view and served-byte journal identify the actual inputs. The source
view excludes foreign shared-tree WIP and preserves the region-layout guard.
The original scope closed: native exit 0/no tracked leaks, Chrome exit 0/both
EOFs, temporary profile removed, guest retired and memory released with
forced=true. This is failed-scope cleanup, not guest Quit. All supervised
controls also closed. Browser admission was above 1.70 GB disk and 2.5 GB RAM;
small controls used 1.60 GB admission, with the same 1.55 GB running guard.
All owned locks are released. No external box was created: ID/state/expiry/
stop receipt are all null.

The [performance recipe](../perf/recipes/moto_racer_bmg_demo/broadcast-8320/README.md)
is preparation only: zero runnable measurements, no verified gameplay WASNAP
or WARP. The remaining cross-task broadcast repair is open.
