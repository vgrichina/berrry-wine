# LF2 original guest input path, 2026-12-04

**The inspected keyboard gameplay path is message-fed game-local state.**
It is not an S-key GetKeyState polling path. No DirectInput call occurs in
this chain. This is original Windows game compatibility analysis for Wine
Assembly. It establishes code behavior, not execution of that behavior during
the retained checkpoint1131 pulse. That pulse's guest retrieval, loaded S
binding and attack acceptance remain **UNKNOWN**.

Evidence: `scratch/runs/20261204-lf2-guest-input-polling-path/`.
Original local `installed/lf2.exe` SHA-256 remains
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
All addresses below are original PE VAs (image base `0x400000`), not emulator
region addresses. `imports.txt` and aligned raw-byte `bounded-path.txt` pin
the findings; exploratory listings with mid-instruction starts are explicitly
excluded from inference in `scope.json`.

The [previous trace](lf2-single-pulse-dispatch-trace-20261204.md) already
proves host dequeue/focus `0x10001` for both S edges at batches 1139/1141,
with zero dispatch-input records. It contains no GetMessage exit witness.
Those observations are reused without another launch.

- **Retrieval:** USER32 IAT `0x442140` is PeekMessageA; `0x442144` is
  GetMessageA. At `0x4392ba–0x4392c7`, LF2 calls
  `PeekMessageA(&MSG,NULL,0,0,0)` (**PM_NOREMOVE**). Only a nonzero result
  reaches `0x4392cd–0x4392d8`, calling
  `GetMessageA(&same_MSG,NULL,0,0)`, return `0x4392da`.
  The stack-local MSG is `[esp+0x10]` at the loop's resting stack pointer.
  Nonzero GetMessage returns lead to TranslateMessage at `0x4392e3` and
  DispatchMessageA at `0x4392ee`, then back to the peek. Imports alone do
  not establish that these calls ran during the pulse.
- **Game state update:** wndproc entry `0x438770` loads message into EBP
  at `0x438776`. The `0x100` comparison/branch at `0x438798/0x4387a4`
  reaches `0x43889c`. After a conditional helper call, `0x4388b9` loads
  wParam from `[esp+0x1c]`; `0x4388c4/0x4388c8` writes **100** to
  byte `[0x44ae9c+wParam]`. WM_KEYUP `0x101` branches at
  `0x438a00/0x438a05` to `0x438a83`; `0x438a87` writes **117** to that
  same byte. For S the address is `0x44aeef`.
- **Action sampling:** helper `0x41bc70` works on a context's player
  pointers beginning at `this+0x194`. A nonzero stack argument skips input
  rebuilding at `0x41bcf3–0x41bcf9`. In the rebuilding path it clears
  action bytes, accepts player/control-row indices 1..4, and computes
  `row=0x447d44+index*0x50` at `0x41bd4b–0x41bd57`.
  `row[0]==0` selects keyboard; otherwise it branches elsewhere.
  Seven DWORD bindings at row offsets `+4..+0x1c` index the game key table
  and set action bytes `+0xcd..+0xd3` when the selected byte equals 100.
  Specifically `0x41bdb9` loads binding `row+0x14`, `0x41bdbc` tests its
  key byte, and `0x41bdc7` sets object byte `+0xd1=1` on success.
  This identifies the fifth action slot's mechanism; file-column naming
  does not prove that the restored P2 row contains S or uses keyboard.
- **Keyboard API distinction:** the three direct IAT references to
  GetKeyState (`0x442134`) load it at `0x416fd1`, `0x41705a`, and
  `0x4249c1`. Their inspected calls pass literal **0x14 (Caps Lock)**
  and inspect AX, beside Shift-table checks and character case conversion.
  No GetAsyncKeyState/GetKeyboardState/DirectInput import exists in this
  EXE. This corroborates the message-fed chain; it does not exclude every
  dynamically resolved or alternate device path, which was not surveyed.

One existing observation point is the **GetMessageA API-exit trace for caller
return `0x4392da`**: `--trace-api=GetMessageA`. Current
`test/run.js:4231` observes EAX before the caller resumes and decodes the
entry-saved output pointer; `src/api_table.json:2394` marks `msg` as
`LPMSG,out:true`; `lib/api-format.js:706` decodes its fields. Require a
positive return and output MSG `{hwnd:0x10001,message:0x100,wParam:0x53,
lParam:0x1f0001}`. That is guest **retrieval/removal** of the S attack
candidate, beyond host queue/dequeue. It does not prove wndproc completion,
loaded attack binding, action sampling or a swing. Current USER's analogous
boundary is `input_sync_note` in GetMessage at
`src/09a5-handlers-window.wat:6023`; PM_NOREMOVE only caches the candidate,
whereas PeekMessage's PM_REMOVE branch at line 6420 advances it. Current
WAT is explanatory source, not a reconstruction of the retained module.

**Next assignment:** one separately authorized short restore of the same
qualified checkpoint/module, with the existing GetMessageA trace enabled only
for batches 1138–1145. Reuse the finite released8/down/step2/up/step2/step2/quit
route and fixed deadlines, with exactly one balanced S pulse. Retain the
GetMessage caller/positive-return/output-MSG records beside the existing host
edge records. Stop after that window whether present or absent; no repeat,
new probes, binding assumption or damage claim. Absence leaves retrieval
UNKNOWN; a match advances only the retrieval boundary.

No game/browser run, tests/build, probes, production edits, binary copies,
Wine reference, performance work, workers or boxes were used. Only this note
is published; canonical LF2 notes and foreign WIP remain untouched. Box
ID/state/expiry/create/stop receipt: null. Evidence and publication receipts
precede `result.json`, written last; release ownership and stop.
