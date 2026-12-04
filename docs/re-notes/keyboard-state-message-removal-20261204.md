# Keyboard state at message removal — 2026-12-04

Source review found maintained coverage of the requested synchronous timing.
The task explicitly says to document that boundary and stop when it already
exists. No new guest, duplicate Peek/Get confirmation, production fix, emulator
execution, or build was made. This is Windows API compatibility for guest game
input inside the emulator, not capture of real-user input. No LF2/game run,
disassembly, Wine reference, browser session, worker or Boat box was used.

## Documented contract

[Microsoft GetKeyboardState](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getkeyboardstate)
documents a calling thread's keyboard state changing when keyboard messages are
removed, rather than when queued or retrieved by other threads (with the stated
AttachThreadInput exception). Its high bit represents down.
[Microsoft keyboard input](https://learn.microsoft.com/en-us/windows/win32/learnwin32/keyboard-input)
describes GetKeyState as the virtual state updated by queue removal and
distinguishes immediate physical GetAsyncKeyState.
[PeekMessageA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-peekmessagea)
defines PM_NOREMOVE as leaving the message queued. These are documented API
semantics, not a new Windows 98 reference observation; no Windows VM comparison
was needed for this source-review conclusion.

## Maintained assertions and their limits

`test/test-getkeystate-queue-sync-keyboard.js:19-57` instantiates the shipped
module and executes public x86 thunks through `e.run(200)` with stack arguments
and a zero return sentinel. Its ordinary A down/up pair has no synthetic
`keyStateSnapshot`. Both physical edges occur before guest retrieval:
`pokeKeyDownState` publishes device state, while `raw()` explicitly pushes
ordinary hardware-shaped events to the renderer FIFO. This is an authored
host-producer seam, not a real browser key event or the complete production
check_input wrapper: the test overrides that import to use `renderer.takeInput`.

| Existing assertion | Literal expected result |
| --- | --- |
| Initial physical and synchronous A | both up |
| PeekMessageA PM_NOREMOVE | WM_KEYDOWN (0x100), GetKeyState down bit remains 0 |
| PeekMessageA PM_REMOVE | WM_KEYDOWN (0x100), GetKeyState down bit 0x8000, GetKeyboardState[A] 0x80 |
| GetAsyncKeyState after both physical edges | physical up, press latch 1 then 0 |
| PeekMessageA PM_NOREMOVE | WM_KEYUP (0x101), GetKeyState remains 0x8000 |
| GetMessageA removes release | WM_KEYUP (0x101), scalar down bit and snapshot byte both 0 |

This already distinguishes nonremoving observation from removal and proves the
maintained GetMessage release-state expectation. Additional assertions in the
same file cover forwarded hardware: owner PM_NOREMOVE leaves D up, owner
GetMessage removes WM_KEYDOWN, then both public queries report down. Those
checks use an explicitly authored queue entry, not another physical pair.

The A down is removed with PeekMessage PM_REMOVE, not GetMessage. The ordinary
case checks only `MSG.message`, masks GetKeyState to 0x8000, and reads only the
target snapshot byte. It does **not** assert all 28 MSG bytes, BOOL return from
GetMessage, or both public state APIs at every PM_NOREMOVE checkpoint. It does
not establish an exact full-MSG down/GetMessage witness, browser input delivery,
or original LF2 retrieval. Those stronger observations remain unproven here.
This note does not combine separate fixtures into a claimed single execution.

`test/test-native-peek-get-confirmation.cjs` already executes ordinary
Peek/Get/Dispatch in a real Worker with the production RPC broker and native
USER handlers. It records the first four MSG words, removal receipt, dispatch
count and quit behavior, but never calls GetKeyState/GetKeyboardState. It is
not synchronous keyboard-state proof and was not duplicated or rerun.

`test/test-getmessage-hardware-input-filter.cjs` extracts production fetch,
routing, flagged queues and confirmation, with literal MSG/filter assertions.
Its fixture stubs both `input_sync_note` and `input_sync_keyboard_note`; it
cannot prove keyboard-state updates. Thread/toggle and snapshot contract tests
execute production state helpers but use direct helper calls rather than
message retrieval. These are complementary boundaries, not missing LF2 proof.

## Production boundary inspected

`src/09a-handlers3-sync.wat` stores private per-instance keyboard down bits;
`handle_GetKeyState` reads those bits and `handle_GetKeyboardState` replaces
host keyboard down/toggle bits with that thread's synchronous table, retaining
the existing separate mouse handling. Neither query consumes the async latch.
`input_sync_keyboard_note` handles ordinary/system key transitions.

In `src/09a5-handlers-window.wat`, the GetMessage hardware path clears the
pending entry and calls `input_sync_note` before return. The corresponding
Peek path does so only under `arg4 & 1`. For forwarded hardware,
`keyboard_hook_from_queue` updates state only for removal (`ncode == 0`);
PM_NOREMOVE passes 3. This state update occurs even without a keyboard hook.
Ordinary posted key-shaped messages lack the hardware flag.

## Evidence and disposition

Evidence: `scratch/runs/20261204-keyboard-state-message-removal/`.
The run retains inspected HEAD, source hashes and relevant foreign binary
diffs, review assertions, this note's new-file patch and publication receipt.
It is **source review only**, with no new runtime PASS or observed defect.
Existing assertions were inspected, not freshly executed. No code/test files
were changed; focused emulation and a locked code build are therefore not
claimed. Workers 944976/946268 and `test/run.js` were left untouched.
No emulator slot/process was created; box ID, state, expiry and stop receipt
are all null. Disk was above 6 GiB. Ownership is released after publication;
`result.json` is written last. Single-task stop condition is satisfied by the
maintained synchronous timing coverage, with the stronger MSG/LF2 limits above.
