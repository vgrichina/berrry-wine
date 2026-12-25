# Deus Ex ordinary Quit: retained thread identity correction, 2026-12-25

Evidence: `scratch/runs/P1-P2-deusex-threaded-quit-20261225/`.
This bounded investigation read the permanently closed guardian-natural-exit
`prepared-v3` original. No endpoint was contacted, runtime allocated, guest
state changed, native fixture campaign run, or production code edited. Original
EXE inspection was solely to identify the Windows API behavior required by this
Windows98 emulator. No Wine or Windows reference run was used.

The retained original still **failed ordinary Quit**. Responses 052–055 report
`running=true`, process `exited=false`, code 259, `memoryReleased=false` and
512 MiB input-owner references. The personally reviewed
`prepared-v3/ordinary-quit-result.png` shows the desktop with the game window
gone, the shell still running one app, and the runtime log. It does not show
successful process termination. The actual awaited finish failed at
`retained alias capability: wasm` before the complete census; native exit 1,
client exit 0 and launch exit 1/watchdog exit 0 are separate receipts. The
controller was killed and native supervision swept descendants. Browser close
is explicitly UNKNOWN/no replay. Normal retirement, complete census and normal
whole joins remain unproved. The parent's postclose audit records physical
absence and lease release, not ordinary guest shutdown.

## The reported exited thread is not main

The retained caller's `browser.cjs:stateExpression` enumerates only
`[...w.threadManager.threads.values()]`, returning each record's `tid` and
`state`. It omits `threadManager._mainThreadState`. In the production manager,
main is a distinct record with scheduler tid 0 and Win32 tid 1. Secondary
scheduler tid N receives Win32 thread ID N+1. RPC slot, scheduler tid, public
thread ID and thread handle must not be interchanged.

The actual browser log establishes this sequence:

| UTC | Event |
| --- | --- |
| 22:31:16.933 | CreateThread handle `0xe1000`, start `0x109010b9` |
| 22:31:17.260 | Spawned secondary scheduler tid 1, RPC slot 1 |
| 22:31:43.946 | CreateThread handle `0xe1001`, start `0x11f3d340` |
| 22:31:43.985 | CreateThread handle `0xe1002`, start `0x17a069e8` |
| 22:31:44.194 | Secondary scheduler tid 1 returned DWORD 0 through the recognized ThreadProc return sentinel |
| 22:31:44.246 | Secondary scheduler tid 2 started in RPC slot 2 |
| 22:31:44.449 | Secondary scheduler tid 3 started in reused RPC slot 1 |
| 22:36:38.055 | Window title changed to `Deus Ex (Exiting)` after reviewed Quit Yes |

Controller `ctl-15` already reports secondary tid 1 exited at the logo/menu
stage. It precedes Training and Quit. Thus the retained `[1 exited, 2 active,
3 active]` array means secondary Win32 IDs 2, 3 and 4; **it does not establish
main ExitThread, main completion, or main state at all**. The parent report and
ROOT/task shorthand describing this as main-thread exit must be read with this
correction. Remaining secondary records are real; their existence alone does
not explain why main has not completed process shutdown.

## Static terminal path and its evidentiary limit

The original on-disk `deusex.exe` preferred base is `0x10900000`; its PE entry
is `0x109214c6`. At `0x109215f5` it calls the thunk at `0x10901366`, which jumps
to the WinMain body at `0x10908a30`. The normal WinMain tail calls Core
`appExit` through IAT `0x10957b84` at `0x10909b77`, then returns with `ret 16`
at `0x10909ba2`. The entry saves the WinMain return DWORD, pushes it and calls
MSVCRT `exit` through IAT `0x10957ee4` at `0x109215fe`. The EXE also imports
KERNEL32 ExitProcess and MSVCRT `_exit`; its static import table has no
ExitThread. That does not rule out a DLL or dynamically resolved ExitThread.

The exited secondary entry `0x109010b9` jumps to `0x109018a0`; this is separate
from the PE entry and WinMain. The log independently certifies that secondary's
recognized return. These static addresses describe the identified original
file, not hardcoded emulator memory regions or a measured post-Quit EIP.

The emulator's paths remain distinct: ExitThread records the calling thread's
intent and completes only after its owning scheduler's detach/publication
boundary; last-thread completion can then stop the process. ExitProcess and
`_exit` call the process `host_exit` import. CRT `exit` drains callbacks first,
then `crt_callback_complete(mode=1)` calls `host_exit`; `_cexit` returns.
The existing main-ExitThread browser, registry, return-sentinel, thread-exit
cleanup and retirement tests encode those separate contracts. None proves the
specific game's post-Quit path. No expectations, census, retirement join or
Windows thread-lifetime behavior were changed.

## Missing evidence and bounded outcome

There is no established production defect to patch from this retained scope.
The missing local observations are:

- Main's distinct record, explicit exit intent/code, and owning final
  slice EIP/yield/registers at and after Quit.
- Caller-correlated ExitProcess/ExitThread/CRT exit entry and return records,
  including any outstanding CRT cleanup callback and its owning boundary.
- The active secondary records' final waits, wait targets, critical-section
  owners and scheduler activity, alongside main's actual wait/return path.
- A retained runtime module mapping for secondary start `0x17a069e8`.

Those observations would distinguish a guest cleanup stall, a host service
wait, lost terminal notification, and actual thread/process completion. The
closed original cannot supply them through another endpoint request. A future
fresh diagnostic original needs separate explicit authorization and its own
unchanged resource/custody bounds; this task did not consume or prepare one.
If a disputed Windows98 API behavior emerges, request a real Windows VM
reference rather than deriving it from the exited secondary or using Wine.

The run-local `analyze-retained.cjs` checks the actual reader expression,
manager identity mapping, early secondary return, four final responses, static
exit IAT and failed finish/joins. It passes offline; input byte lengths and
SHA256s, selected events and the narrow static listings are retained. Git is
the source archive. Only this report is committed; no production build or
native acceptance is claimed. No box was created: box ID/state/expiry and
stop receipt are all null. Ownership is released after publication and the
final evidence seal.
