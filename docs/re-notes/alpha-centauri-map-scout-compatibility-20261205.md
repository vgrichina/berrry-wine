# Original Alpha Centauri map / Scout investigation, 2026-12-05

T5289186 / T797f7d86. Evidence: `scratch/runs/alpha-centauri-map-scout-compatibility-20261205T221526/` (ignored). This is Windows 98 emulator compatibility engineering; guest disassembly and input inspection explain guest API requirements, never real-user input capture.

## Observed useful progress

One fresh original-demo boot reached Gaia's Landing and selected Scout Patrol at (44,22). Balanced Arrow Right (VK39) down/up at batches 2620/2625 moved it to **(46,22)** by 2790. Personally inspected `game1/09-arrow-right.png` and pointer-withdrawn `10-scout-settled.png` at 2890 show the Scout east of the base and additional textured terrain. The coordinate changed and terrain was revealed; this is useful original-game progress, without a new emulator fix.

The retained historical `20261202-alpha-centauri-clean-gameplay/15-selected-east.png` also contains textured central terrain, coast, base and Scout. The broad description “main map black” overstates the capture. Black diamond grid surrounds drawn terrain in both historical and fresh captures. This investigation establishes neither a palette/surface defect nor whether every surrounding black tile is correct. UI mission-year panels disagree; do not infer exact turn state from one panel or from input consumption.

Balanced Numpad6 (VK102) at 2450/2455 left (44,22) unchanged. At 2890/2895 it left (46,22) unchanged. A later explicit down + WM_CHAR '6' + up at 3225/3230 also left (46,22) unchanged by 3330. Consumption alone does not establish that the game's selected-unit/order gate accepted movement. The intervening `keydown:102:54` request did **not** inject a character: the command parser ignores that third argument. `12-complete-keypad6.png` is therefore a misleading diagnostic filename, not a complete keypad sequence. Request logs and original traces are retained.

## Causal boundary and small reproducer

Read-only PE inspection identifies the guest direction decoder at 0x50b756..0x50bb70. Arrow Right and Numpad6 jump tables lead to the same direction-1 entry (0x50b7d9) **if reached**. Mode/selection/path gates precede the movement-order call at 0x51cab0. The guest framework at 0x5c0bfa / 0x5c0c47 calls MapVirtualKeyA(type 2); printable versus nonprintable returns take different paths. Actual gate values and execution path were not observed, so this is not proof of an emulator defect.

`input-reproducer.cjs` uses production `lib/renderer-input` and asserts literal down/up messages, scan codes and ordering for VK_NUMPAD6 versus extended VK_RIGHT, plus explicit WM_CHAR ordering. It also checks those message tuples in the original trace. PASS (`input-reproducer.json`). Existing `test/test-keyboard-message-lparam.js` passed, including its OS Worker PeekMessage fixture. No new tracked regression was invented without a demonstrated defect. Current MapVirtualKey type-2 Num6 -> ASCII '6' and type-0 -> scan 0x4d must not be changed merely to force this game down a different branch.

Next implementation target is conditional on a causal observation: instrument the guest framework's MapVirtualKey return and the mode/selected-unit gates before 0x51cab0, with identical arrow/keypad state. Enable probes **before saving** the diagnostic checkpoint so restore configuration matches. If Windows behavior is needed, request the same official demo/faction/selection at (44,22), explicit NumLock state, physical keypad6 message stream (including WM_CHAR), and resulting coordinate/order. No Wine reference or guessed keypad semantics.

## Provenance and bounded closure

Preflight Git `a1deafea1169b61b84cf9881a4e67c79db22a9c7`; all 153 compiler inputs and the built module matched compiler facts. Preserved module SHA-256 `613b8a3ed691958abcb7aecf253161b2f16402fbc3fc36e5993c380208f10cb6`, 2,637,434 bytes. All 512 original manifest entries were present, size-checked and hashed. `terran.exe` SHA-256 `de395aadf1d46ad49dcde4db8215b2c0bd8f4ab758e6c98789d27c9e8103d6e4`; manifest `726fb0beddcc6fa5bbf21a2ec0bc6bb199ebcaf96fa89a049c827d4fe55e93ea`. Git plus binary diffs/new-file patches retain source recovery; no source-tree or media copies. Runtime CommonJS cache paths were collected, but not every loaded file was hashed before load; shared host-source drift is not ruled out by the WASM preflight. Historical S4257 and its trace were unavailable; no historical snapshot compatibility claim.

Actual Node 24.18.1, immutable persistent nonce, atomic sequenced requests, at most five total guest batches/request. Balanced consumed authored fixture closed ordinary quit 0, both EOF before original. An earlier fixture controller syntax error exited before emulator startup; retained separately. Original scopes used fixed 512 MiB and weighted slot admission, native supervision, runtime 600s/admission 180s/overall 780s bounds and disk floor 1.5GB. First original closed ordinary quit 0/both EOF, no leaks; useful screenshots above were personally viewed.

Quiet diagnostic save returned actual **S3331**, status done, no last refusal. The second and final original process attempted one normal restore, but added `--value-probe --value-probe-records=64` flags changed the saved fingerprint. Strict admission correctly refused before restore/stepping, exit 1/both EOF, no leaks. This is a caller configuration mismatch, not a snapshot non-hermetic refusal bug. No bypass, retry, third original or stale endpoint contact. S3331 remains unqualified for restoration.

No emulator behavior changed, no code build/commit claim, no WARP or canonical endpoint qualification, no performance claim, workers, Wine or benchmark boxes. Box ID/state/expiry/create/delete/stop receipt: null. Existing canonical captures and exclusions are preserved. This closes with visible Scout progress and a precise remaining diagnostic blocker, not a published compatibility fix.

Postflight rehashed all 512 media pins and the preserved module successfully. Shared current compiler inputs subsequently differed in `10a-gdi-bitmap.wat` and `10e-gdi-metafile.wat` (another worker's owned work); the original ran the preserved preflight module. All native-receipt tracked owned PIDs were absent and the board watcher was stopped. Detailed closure and disk samples are in `audit-final.json`.

## Fresh producer/gate observation, 2026-12-11 (T3520)

Evidence: `scratch/runs/alpha-centauri-keypad-movement-runtime-fix-20261211T3520/`.
Fresh Node 24 locked full build from main `f9ea62b678`, module SHA-256
`fdd15b8f92827e25f0f5e87abeab6a9499a6335116dfa3062f14c9f7b78e483e`.
All 512 registered media entries were locally present and verified; no fetch.
Ordinary default clock, batch, threads, audio and media settings were retained
(screen 1024×768). Launch-configured read-only probes preceded guest execution;
no historical module, snapshot, guest patch or capability override was used.
Guest disassembly/input inspection serves only Win98 emulator compatibility.

The observed gate is now more specific than the old jump-table comparison:

- In fresh `ordinary3`, a selected Scout had index 0, mode 1, coordinates
  **(1,17)**, order 0 and movement spent 0. This is **not** the historical
  (44,22) state. All compared key sequences retained that same recorded selection/mode/coordinate/order/spent tuple.
- Bare Num6 down/up reaches the framework's **0x5c0d88** MapVirtualKey(type 2)
  return with EAX=0x36 and key=0x66. Its nonzero branch skips `0x5c0970`;
  the direction decoder and `0x51cab0` are not reached. The initially targeted
  sibling sites 0x5c0c00/0x5c0c4d have zero hits in this state.
- Queueing explicit WM_CHAR '6' with the keydown does not repair that route:
  the guest's own `0x5c7ac5..0x5c7ae6` loop calls
  PeekMessage(hwnd=0x10001, WM_CHAR..WM_CHAR, PM_REMOVE), removes
  `(WM_CHAR,54,lParam=0x004d0001)`, then returns empty. The WM_CHAR handler
  is never dispatched. Ordered probe records demonstrate this consumption.
- ArrowRight returns EAX=0 at 0x5c0d88, calls `0x5c0970(0,39)`, reaches
  0x50b756 and direction-1 entry 0x50b7d9. Mode=1, selection=0, modifier
  flags=0, 0x4d9cf0 result=0 and 0x519020 result=0 precede an actual
  `0x51cab0(0,1,0)` call.
- A **delayed** WM_CHAR '6', submitted after Num6's keydown handler/cleanup
  finishes (two ordinary batches), reaches `0x5c0970(54,102)`, the same
  direction-1 entry and **the same 0x51cab0(0,1,0) call**. Thus producer
  timing changes guest acceptance; tuple/scan correctness alone was insufficient.
  Neither this nor ArrowRight changed coordinates/order/spent in the bounded
  fresh state. These calls are **not movement proof**.

The earlier fresh mouse route remained at the founding tutorial: the renderer's
native pointer-arrival hold had elapsed but `polled=false`, while native USER
returned timers continuously; Close down/up stayed queued. No repair is claimed
for that separate obstruction. A fresh ordinary run used Enter plus its explicit
WM_CHAR to dismiss the tutorial and expose the comparison above. Screens were
inspected at Welcome, Quick Start, Planetfall, base naming and tutorial.

NumLock toggle parity was **not established**. No NumLock transition was authored;
no held modifiers were present. The emulator's current keyboard GetKeyState
implementation tracks down bits, so absence of a pressed VK_NUMLOCK is not proof
of a real Windows toggle state. Before changing MapVirtualKey or keypad delivery,
request a **real Windows VM** run of this same original demo: record initial
NumLock state and both toggle states, MapVirtualKeyA(102,2)/(102,0), physical
keypad6 WM_KEYDOWN/WM_CHAR/WM_KEYUP order (including messages removed inside
0x5c7adc), and resulting selected Scout coordinate/order. Include ArrowRight at
that identical selection. No Wine or guessed Windows mapping is acceptable.

This is a bounded causal observation, **not a completed compatibility fix** or a
reproduction of the historical successful arrow move. No emulator code/test
changed and no RED/GREEN claim. The first preexecution probe-eval error (zero
batches) and an ordinary1 read-only getter error are retained as failures; their
scopes were closed before separate fresh runs. All four scopes closed, both
pipe EOFs observed, supervisor receipts report no leaks and tracked PIDs are
absent. Build and load-PE caller checks passed. Shared host-JS edits by the
GetWindowLong worker may have loaded in later scopes; WASM identity is fixed,
but complete before-load JS hashing was not performed. No deeper turns,
combat, performance work, capture qualification, snapshots, workers or Boat boxes.
