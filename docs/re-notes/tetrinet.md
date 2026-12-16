# TetriNET

`test/binaries/candidates/tetrinet/TETRINET.EXE`, app id `tetrinet`. A Delphi
VCL program: every screen is a `TForm`, and the text boxes are `TEdit` (WAT EDIT,
class 2). The server listens on 31457. The game is played across two emulator
processes in one virtual-LAN room (`test/test-vlan-tetrinet.js`).

## Windows (single-process run, `--batch-size=25000`)

| hwnd | what |
|---|---|
| 0x10002 | TForm1, the main form (partyline, setup screens) |
| 0x10020 | a TEdit on the main form (parent chain 0x1001e -> 0x1001d -> 0x10002) |
| 0x10011 | TForm2, "TetriNET Playing Fields", **top-level**, no EDIT child |

Numbers differ in the two-seat run: there the partyline chat TEdit was 0x10043.
Read them with `--input=B:dump-windows:label`, not from this table.

Reaching the fields form alone: `--app=tetrinet --batch-size=25000
--input=1200:click:319:284,1500:click:57:455`. The first click dismisses the
first-run dialog, the second opens Playing Fields. Focus is 0x10011 from batch
~1505 on. No game is running in one process, so nothing falls.

## Keyboard

The fields form takes the game keys itself (verified: Left moves, Space
hard-drops). **Fixed 2026-10-10 (f5fa852b6):** every arrow
key used to move the focus to the main form's first TEdit. The renderer's
`_findWatEditTarget` asked WAT's `edit_command_target()`, and that export
`set_focus`es the first visible EDIT in any window before it returns.
`check_input_hwnd` then said `keyboard -> focus 0x10020` (or `0x10043` on the
two-seat route), and the piece did not move. If keys stop working again, look
for something that moves focus between `renderer.handleKeyDown` and the guest's
poll. `exports.get_focus_hwnd()` read in a frozen control session before and
after `renderer.handleKeyDown(37)` tells that apart from guest behaviour in one
eval.

## Two-seat gameplay A/B (server side)

`test/test-vlan-tetrinet.js`, with `VLAN_AB_VK` set to 37 (Left, default and
checked), 32 (Space) or 0 (no key). The server, bob, clicks Start New Game at
GAME=5300100. At GAME+5 it raises Playing Fields, at GAME+12 it focuses the
form, and at GAME+19 it takes t0. Six presses follow at GAME+22.., and t1 is
taken at GAME+41. The client runs at `--tick-ms-per-batch=20`. Otherwise its
untouched pieces top out and the match ends before the window.

Result on a 4 vCPU boat, two rounds, identical pixels each round
(`scratch/runs/20261010T1035Z-tetrinet-focus-ab`). The piece is measured as the
coloured-pixel box in the own field at x 21..212, y 47..398, in 16 px cells:

| arm | t0 | t1 |
|---|---|---|
| none | col 5, rows 79..110 | col 5, rows 159..190 |
| Left x6 | col 5 | **col 0** (against the wall), rows 159..190 |
| Space x6 | col 5 | pieces stacked at the bottom, rows 47..398 |

## Frame counter

There is no BitBlt and no SetTimer. The loop is PeekMessageA plus timeGetTime.
Each field is drawn one 8x8 cell at a time by StretchBlt from a tile sheet:
return address **0x419f7b** (1053 of 1057 StretchBlt calls).
InvalidateRect at return **0x41680d** covers the six field windows. Count both
with `--count=0x419f7b,0x41680d` and read them at fixed batches with
`--input=B:hit-counts:label`. Do not read them through a control eval:
its timing follows the wall clock, and on the boat it landed 100k+ batches after
the match had ended.

Over batches GAME+45..GAME+345 (60 guest-s at 200 ms/batch): none 4.40 cell
blits/guest-s, Left 4.33, Space 7.57 (InvalidateRect 0, 0, 18). TetriNET draws
only on change: a row step of the falling piece (about 1.1 rows/guest-s),
a landing, or a peer's field arriving off the wire. So this rate depends on
input and on the peer. It is not a fixed frame rate.

## Default browser, private local two-seat control (2026-12-12)

Run `tetrinet-local-browser-first-piece-control-runtime-fix-20261212T4136`
proves one Left down/up moves an actual falling piece in a started match.
No emulator fix was needed. This is separate from the historical CLI A/B
above: no batch-clock override, six-key sequence, hard drop, or full round.

The original `tnet113.zip` was recovered from the manifest's exact archive.org
URL, SHA-1 `f60a155c3a7f5ba775b4d7bd1b32a066dd5ce647`. Recovery compared
survivors and wrote only missing archive members and the missing browser
manifest. The original README was read first; its Server/Client instructions
were followed. Misc. Settings visibly confirmed **Move Piece Left: LEFT**
and **Sound Effects Activated**. Originals, notices and manifest were pinned;
generated nicknames/settings remained in each run's VFS.

Both registered `tetrinet` launches used Chromium with `defaultViewport:null`
(1092×703 CSS viewport), the published module `5eb0633b…`, Worker execution,
and the default deadline clock. The retained module's 158 compiler inputs
matched published commit `86d284356`; served source bytes were pinned to Git.
All served tracked bytes and compiler inputs also matched `65abfbc5f`, the
latest published main before this fresh launch (its added IT decoder was
outside this app's delivery graph).
There was no clock, capacity, backend, optimizer, RAM or audio override.
The ordinary audio context was running at 44100 Hz after the Left input;
this test does not establish audible music or sound correctness on both seats.

Networking used a fresh `tools/dev-server.js` in-memory signaling service
bound to `127.0.0.1` on an ephemeral port, restricted to the two own browser
identities. A unique private room and `iceServers:[]` kept the virtual LAN
local; page requests outside that origin were refused. Through the original
UI, `bob` clicked Start Server and `ann` connected to guest address
`10.0.0.1`. The maintained room assigned `.1` and `.2`; the original player
list showed both names. No protocol messages or gameplay were fabricated.
The server clicked Start New Game once and opened Show Fields. The large
field labeled `1. bob` contained the falling green piece, beyond merely
opening the fields window. The client also processed the start, showing its
next-piece preview and active level; its captured start frame preceded its
first own-piece draw, so that frame alone is not claimed as client control.

The fixed own-field interior in the browser screenshots is x87..278,
y219..570, with 16 px cells. `piece-control-proof.json` measures screenshot
pixels only, excluding next-piece and remote fields:

| Observation | Green piece bounds | Leftmost column | Top row |
|---|---|---|---|
| Earlier autonomous fall | x167..198, y315..362 | 5 | 6 |
| Immediately before Left | x167..198, y491..538 | 5 | 17 |
| After the single release | x151..182, y491..538 | 4 | 17 |
| 676 ms later | x151..182, y507..554 | 4 | 18 |

The identical four-cell shape and 848 green pixels shifted **16 px left
without changing row**, then fell one row with its new column retained.
The border/background stayed fixed. DOM evidence records exactly one trusted
ArrowLeft down/up, held 101.695 ms; the input queue was empty afterward.
The ordinary Worker slice reported focus HWND 65553 (Playing Fields) before
and after; no forced SetFocus or private game-state reads were used. Lines
remained zero, level one. Both guests were stopped immediately after the
release observation at 14:01:08 UTC, before a completed round. Each
acknowledged memory release and room closure; both browsers exited 0 with
both pipes at EOF, the local service closed, and owned temporary files were
removed. Native supervision retained deadlines, disk guarding and own signal
audit; no historical signal sender is inferred.

One earlier startup scope was closed with **zero gameplay keys** after the
box's Chrome wrapper was observed launching its external timezone probe.
Delivery of that lookup is unknown; that scope is not local-only acceptance.
The wrapper's supported `--bw-timezone=Etc/UTC` flag suppresses the lookup
and was supplied before launching the fresh successful scope. This is browser
setup, not an emulator/game-clock fix. Both scopes and their closure evidence
are retained separately. No stale endpoint was reused, no game executable
was patched, and no new Windows RET/reference-behavior claim is made.

Required Node 24.18.1 PATH, locked full build, eleven focused checks (virtual
LAN wire/RTC/star, Worker input slots, foreground public/thread routes,
deadline/input/service clocks and both LoadPE caller guards) all passed.
The screenshot-shape/translation, unchanged background, pinned originals,
published delivery equivalence and both-scope cleanup checks also passed.

## Compatibility list screenshot (2026-12-15)

The compatibility page uses an earlier reviewed picture. The bounded capture commands and observations are recorded in `scratch/runs/20261215-compat-screenshots/inventory.json`.
