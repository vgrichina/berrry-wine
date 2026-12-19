# Deadlock system dialog class and BWCC attach — 2026-12-18, worker 8656

This work concerns only original Windows 98 game compatibility in Wine Assembly.
Evidence is in `scratch/runs/deadlock-ready-attach-8656-20261218/`.

## Authenticated original and build

Main was pulled first at `bf8448290d57251729cfaab17ce89ad618518761`.
The original 1.20 package from [8568](deadlock-demo-8568-20261218.md) remains
7,305,599 bytes, SHA-256
`fff4b2d08229bac59498a5dfc67571c7b8ce8c496da4925cdc615a1d5937b8b4`.
The retained 135-member catalog and all 13 installer file sizes/hashes were
reused. No download, alternate edition, fabricated installation/configuration,
guest patch or forced API success was used. The original README was read;
no reverse-engineering prohibition or account/registration gate was found in
the retained license audit. All original demo limits remain in effect. Its
CD-prompt Cancel route is expressly documented by that README.

All 162 canonical compiler input hashes, compiler/build sources, module/map
and published private-DLL search repair matched the retained passing build.
The baseline module SHA-256 is
`eb075a294e7f5595d93cc2801791b355b9571c2b05f94fc90597373bfe533a7c`.
The prepared 8632 observer was reused unchanged after checking its canonical
DLL-loader hash. Its 16 main and 16 actual Worker cases preserve receiver,
arguments, return and caller registers/stack/SEH/yield state. These controls
are authored tests, not a Windows reference run.

## Original baseline and causal finding

The fresh 600-second queue admitted the baseline at 23:39:50 UTC with
1,952,940,032 free disk bytes and sufficient RAM. All three emulator locks
were acquired ascending and nonblocking. Explicit Chrome was
`/opt/google/chrome/chrome`, Threads Auto, normal clocks and quality.
The genuine installer completed its default destination and created the
Deadlock Demo shortcut. That shortcut launched the original installed EXE.

A read-only inventory of the installer-created shortcut's actual VFS snapshot
identified `c:\windows\system\bwcc32.dll`: 211,488 bytes, SHA-256
`3ca20aa74055f2865c13bb61e177b4707c74b9b0924aa62e3ceb63f5f6a35907`.
The loader observer independently records that path/name/size. This resolves
the installed-path uncertainty in [8616](deadlock-installed-gameplay-8616-20261218.md).
The first prepared inventory reader returned a serialized function rather than
calling it; after invoking it correctly, exited hosts had released their VFS.
The retained read-only shortcut mount closure supplied the actual preserved
snapshot. This inspection neither changed nor replaced the installation.

Actual BWCC entry was `0x822000`, module `0x812000`, frame
`[return=0, hInstance=0x812000, reason=1, reserved=1]`, Worker TID 1.
Attach completed with EAX zero. The observer records restored parent EIP/ESP,
registers and yield state. Detach used reason/reserved zero, returned one and
restored the same context. Loader rejection and unwind are correct.

The first gating failure is BWCC's system-dialog-class query:
`GetClassInfoA(NULL, MAKEINTATOM(32770), output)`, return PC `0x824898`.
Its original function at `0x22861` starts EDI at zero. At `0x22898`,
`TEST EAX,EAX; JZ 0x22920` skips the dialog class registrations; the exit
at `0x22934` returns EDI. The caller's initializer cascade propagates that
zero into the attach return. The original trace includes the query, then the
unconditional window-message/bitmap initialization, with none of the query's
successful-path GlobalAddAtomA/LoadCursorA/RegisterClassA calls.

**Evidence limit:** the built-in browser API trace records arguments and
return PCs, not result DWORDs or every guest instruction. The zero result and
taken branch are inferred from that bounded call sequence, exact original
control flow and canonical handler behavior. An independent public USER32
regression returns zero for this exact query on the retained baseline module.
This is not a direct instruction-trace claim. Optional missing-symbol probes
seen earlier in attach are not confused with this gating failure.

## Narrow production repair and checks

The shared GetClassInfo A/W/Ex descriptor now recognizes the system dialog
class by atom 32770 and exact name `#32770`. It returns the existing real
DefDlgProc routing marker and DLGWINDOWEXTRA (30), allowing libraries to copy
and register dialog superclasses. Application registrations retain lookup
precedence. No BWCC-specific behavior or loader policy changed.

Microsoft documents [the system dialog class](https://learn.microsoft.com/en-us/windows/win32/winmsg/about-window-classes),
[system-class queries](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getclassinfoa)
and [copying its WNDCLASS with DefDlgProc and dialog extra bytes](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-defdlgproca).
The implementation uses the emulator's existing system-class metadata policy;
no exact Windows class-style oracle or Wine reference behavior is claimed.

`test/test-dialog-system-class.js` exercises public USER32 exports through
authored x86. Baseline FAIL/fixed PASS covers atom/name, A/W/Ex, complete output
canaries, unknown names/atoms, real superclass registration and actual
CallWindowProc default dialog processing. It is discovered in the unit tier.
The three existing browser-mounted-DLL, DLL-main load-context and nested-attach
controls pass under pinned source, before and after the change. The full
`bash tools/build.sh` passed under `/tmp/wine-build.lock` using canonical
Git inputs plus the owned WAT change; module/facts/map were copied before
releasing the lock. After main gained the separate DSOUND export repair, a
second full integration build passed against 5760eceb0 plus the owned
change. Its retained `integration.wasm` SHA-256 is
`ae063e77204329fc88d4fd19ec1e4959b6efbf10f0b81878ae044c0cf170dd07`; the expanded public API regression
passes on that module too. This integration module has no original-game run.
Foreign WIP and review/frozen-action files were preserved.

## Bounded repaired original outcome

The repair-only second original's fresh queue ran from 23:47:16 to 23:57:16
UTC and expired with exit 75, before any browser or guest launch. Its last
queue sample was 1,879,515,136 bytes, below the unchanged 1,950,000,000-byte
start threshold; RAM was sufficient. The runtime guard remained 1,750,000,000,
owner floor 1,500,000,000 and RAM 2,621,440 KiB. No extension, waiver or foreign
cleanup occurred. The repaired game's attach/menu/colony/turn/Quit are
**UNREADY**, not a repaired-original PASS. Only one original scope was used.

Baseline supervision ended with exit one, no leaks or incoming signal, Chrome
exit zero, both streams at EOF and its disk-backed profile removed. All 29
runtime PIDs, supervisor and watcher are absent. Minimum free disk was
1,827,708,928 bytes; the runtime guard did not trigger. The repaired queue
ended without leaks, browser/profile/input creation or held emulator locks;
its minimum was 1,877,823,488 bytes. Both independent watchdogs observed closure.
No failed/stale endpoint was contacted. Browser cleanup is not normal game Quit.

No gameplay checkpoint, verified restore, WARP or CPU measurement was
earned. The local perf-suite entry validates as zero measurement recipes and
one preparation; measurement explicitly refuses it. The [recovery recipe](../perf/recipes/deadlock_demo/ready-attach-8656/README.md)
remains UNREADY for measurement. No benchmark box was created; box ID, state,
expiry and stop receipt are null.
