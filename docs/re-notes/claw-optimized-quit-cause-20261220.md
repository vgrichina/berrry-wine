# Captain Claw optimized normal Quit: nested thread wait

Run: `scratch/runs/P1-claw-optimized-quit-cause-20261220/`.
This is original-game Windows emulator compatibility work: ordinary guest
input and read-only inspection of the original executable/DLL. No game data
or guest code is changed.

## Direct failed-call evidence

The fresh pre-fix scope reached La Roca, accepted movement/jump, generated
nonzero audio, and took the normal Escape / End Game / Yes / Quit / Yes /
six Space route. The last Space removed the window but left the process alive.
The failed scope was closed immediately after its bounded read-only samples;
its endpoints were never reused.

The selected existing import observer recorded **actual** `DestroyWindow`
entry, rather than inferring a caller from retained metadata:

- caller TID **1**, window creator TID **1**, HWND `0x10001`, WndProc
  `0x4ac040`, synchronous depth 0, optimized tier 1, debug tier guard 0;
- the native sender's existing `0xCADE5000` abandonment record: EIP
  **`0x63e3a6`**, yield **1**, message **2 (`WM_DESTROY`)**, that HWND,
  wParam/lParam zero;
- subsequent `DefWindowProcA(WM_NCDESTROY)` entry and API return at depth 1;
- outer `DestroyWindow` API return: TRUE, quit flag 0, window row/procedure
  removed, still tier 1 / guard 0. No `PostQuitMessage` or `ExitProcess`.

The main thread then polled `PeekMessageA`; the secondary thread had exited.
The trace ring did not overflow. This scope selected API/import logging from
launch and armed a bounded scalar ring before the final Space. That is a
diagnostic reproduction, not an ordinary successful qualification. No count,
instruction, shadow-stack, or trapping NULL diagnostic was armed. There is no
general instruction-level callback entry/return trace here: progress inside
the callback and its abandonment are established by the native sender's
existing record, while the two recorded returns are API returns.

The creator-thread rejection already present in `DestroyWindow` is correct
and was not changed. The actual call was same-owner. Earlier metadata
snapshots and the two already-passing guest reductions were not used as
causal evidence or repeated.

## Cause and generic repair

The DLL loader mapped original `mss32.dll` base `0x20000000` to `0x63d000`.
The abandoned block is therefore original VA `0x200013a6`. Read-only original
disassembly shows the shutdown sequence: signal an event, then call
`WaitForSingleObject(audioThread, INFINITE)`, then close the thread/event
handles. The console records the audio thread's creation at `0x63e2b0` and
its later natural ThreadProc return. The failed observation did not retain
the wait's actual handle argument; the audio-thread identity is a source/code
mapping inference, distinct from the direct caller/owner/yield evidence.

`wnd_send_message_inner` runs the WndProc recursively. It cannot preserve a
callback when a wait returns the scheduler sentinel `0xFFFF`: it retries its
bounded native loop, then abandons the callback and restores the caller.
`wnd_destroy_recursive` subsequently sends `WM_NCDESTROY` and removes the row.
The unexecuted tail of the game's `WM_DESTROY` handling contains its normal
Quit work.

Worker nested waits already park inside the native import for shared events
and semaphores. Thread handles have no signal in that table, so the existing
fallback used a blocking broker wait and returned `0xFFFF`. The repair in
`lib/guest-rpc.js` keeps that same recursive frame parked, uses the existing
broker's zero-time acquisitions, and leaves the existing `nestedWaitBegin` /
`nestedWaitEnd` sibling pump active until the Win32 wait completes. A single
absolute deadline covers finite waits. The End notification also runs on an
exception. Ordinary non-nested waits retain their scheduler behavior.

The Node finite-wait entry wrapper skips broker reservations for nested
waits, whose individual broker acquisitions have timeout zero. The existing
shared-wait helper accepts the already-computed deadline so the local path's
clock reads and diagnostic ordering remain unchanged. No new host import,
continuation framework, quit injection, windowless-process exit rule, or
tracing framework was added.

## Validation

The new unit-discovered `test/test-guest-rpc-nested-thread-wait.js` exercises
real Worker/import/broker calls against ThreadManager thread-handle state.
Before the repair its infinite nested wait fails with **65535 instead of 0**.
After the repair it covers thread exit, finite timeout, zero-time polling,
mixed wait-all/wait-any, exception cleanup, and unchanged non-nested yielding.
This targets the newly identified import boundary rather than repeating the
two earlier passing optimized guest reductions.

Existing nested wait, bounded diagnostic clock/order, import exception, and
error observer tests pass. An intermediate candidate's extra clock read
failed the existing diagnostic test; that failure is retained, and the final
shared-deadline correction passes it.

The final ordinary `flock /tmp/wine-build.lock bash tools/build.sh` passes
without a source-view preload (native exit 0, no leaks). The protected fourteen
foreign diffs are byte-identical before/after; none is adopted or committed.

The separately admitted **ordinary** original-game check passes. After strict
pull of `898a6dc8e576ab028e4fdc873ed61ed6e67a35db`, its fresh canonical compile
produced the 2,946,937-byte module with SHA-256
`2e3ca3776214b22a8a999c0cb3375b05c5e5b157219ed146f0f62af9b477e824`.
Only the owned `guest-rpc.js` repair was overlaid on published browser sources.
The module is unchanged because this is a host-side repair. All 119 served
source/module identities are audited in `audit.json`.

This check used default Workers and the original 640x480 presentation, with
API/instruction tracing disabled and no run-local trace overlay. Bounded
read-only gameplay samples of the actual Workers show TIDs 1 and 2, both
optimized tier 1 / guard 0 / NULL diagnostic count 0 / trace unarmed. Main's
optimized tier entry counter was 1,382,827. Movement and jumping moved the
camera and collected treasure, score 0 to 600; gameplay audio was running,
peak 0.1009290963, RMS 0.0355686251. The reviewed normal route was Escape,
End Game, Yes, Quit, Yes, and exactly six promotional Space presses.

After the sixth Space, original `ExitProcess(1)` ran and the retained state
showed process exited with code 1, running false, stopped true, no guest Worker,
and memory released. The cleanup helper observed an already-stopped runtime:
**stopRequested false / forcedRetirement false**. The browser scope closed
at 21:55:32 UTC with native exit 0 and no leaks. The helper's finish action
only verified natural retirement; it did not send a quit or stop. Its command
client reports “scope closed before acknowledgement” by design because finish
closes instead of writing an input ACK; no command was replayed.

Both browser scopes retain one nonfatal harness metadata error: generated
`build-info.js` is not a Git blob, so the pinned-source server returned an
error for that banner script. Actual source/module identities were checked
directly. The ordinary scope also logs late `sliceDone` messages during
retirement; native cleanup and the already-retired runtime state above pass.
Neither error is hidden or treated as a general lifecycle qualification.

The audit verifies all 174 recorded native/build processes absent, both
launchers absent, and both task-owned browser profiles removed. Ordinary
scope closure released all emulator locks for the pre-existing CivII queue.
No additional original-game scope or performance/full-game acceptance is
claimed. The earlier failed scope remains a failed reproduction in the run.

## Recovery and scope

Git plus the owned patch/test reconstructs source; the run retains the exact
canonical module and source-read manifests. Original media remains at the
registered `test/binaries/candidates/captain-claw-demo/installed/` paths;
`media-before.json` pins size/SHA-256 and the registration documents the
download source. No media or source-tree copy is retained. The protected
fourteen foreign diffs, CivII changes, and its original-game queue are
preserved. No worker, benchmark box, or deployment was created; box ID, state,
expiry, and stop receipt are all null. See the run's final `result.json` for
the published own-path commit, cleanup receipts, selected screenshots, and
the exact recovery patch.
