# Diablo pre-release demo (August 1996)

## Fresh published-main functional regression, 2026-12-20

[Current report](diablo-public-regression-20261220.md), evidence
`scratch/runs/P1-diablo-20261220/`: fresh Git-HEAD module
`5c0e5f7ab8fe70ac3b38d7701bb02e986394c9ad0f44221c316f8b02711adacf`
excludes all preserved P0 proposals. Ordinary NEW GAME → Warrior → GAL →
Tristram, visible ground movement, inventory, nonzero recorded DirectSound
and actual guest Quit/advertisement/Exit(0) pass cooperatively. All four original
payload identities and all 163 compiler inputs were checked. Existing
December 14 perf-suite measurement recipe validates; it was not restored
against the new module. Browser startup failed at the unchanged 15-second
WS bound before a page or guest, and that scope is closed. No fresh browser
or busy-scene performance acceptance follows. The public desktop is the
distinct Shareware version; its result is separately identified in the report.

`lib/apps.js` id **`diablo_demo`**: `DIABDEMO.EXE` with its own `STORM.DLL`,
the `diablo.exe` archive mounted at `c:\` and `z:\`, and
`asyncMultimediaTimer: true`. On the CLI, pass `--async-mm-timer` to match
the page: the loading loop waits on `timeSetEvent` without pumping the
window queue. Saves go to `C:\Save\Game00.sav` plus `Level*.sav`. This is a
different binary from `diablo_shareware` (`diablo-shareware.md`).

## Route to Tristram (CLI, 2026-10-10)

`--batch-size=200000 --tick-ms-per-batch=50 --repaint-every=20`:

| batch | input | screen |
|---|---|---|
| 1500 | move/down/up on 320,265 | NEW GAME -> Choose Class |
| 1730 | move/down/up on 320,310 | WARRIOR -> Enter Name |
| 1960-2005 | G, A, L: each `keydown`+`keypress`+`keyup`, 20 batches apart | name typed |
| 2030 | **`keypress:13`** (WM_CHAR 0x0D) | Tristram by ~3100 |

Clicks are mousemove, mousedown, a 20-batch gap, then mouseup.

**The name field reads WM_CHAR, not WM_KEYDOWN.**
- Enter is accepted only as WM_CHAR 0x0D. Backspace deletes only as WM_CHAR
  0x08.
- A `keydown:13` / `ctl.js key VK_RETURN` is delivered, but the game ignores
  it and stays on Enter Name forever. That is the "dark transition after name
  entry" reported on 2026-10-03.
- `ctl.js type` sends a whole word inside one batch; the field keeps only the
  last letter.
- The page posts WM_CHAR 13 for Enter (`charCodeFromKeyEvent` in
  `lib/browser-input.js`), so Enter works there. It deliberately sends no
  WM_CHAR 8 for Backspace (the WAT edit deletes on WM_KEYDOWN), so on the page
  Backspace cannot edit this name.

## Control and frame counter

Two runs of one command differ only in two clicks. Run A clicks the ground at
(450,230) and the bottom-left INV button at (40,378).
- All captures through the town (b3100) match byte for byte.
- Run A: the warrior walks off and the Inventory panel opens.
- Run B: he stays by the cottage door.

**Frame counter.** The game never Flips or Blts. Each frame is one `Lock`
(returns to `0x40cd84`) / `Unlock` (returns to `0x40d18f`) of the primary
`0x08011008`, which is present-distinct slot 1. It is the same **20 Hz loop**
as the shareware build. At a 25 ms tick every frame is exactly 2 batches
(50 ms) apart: 400 over 19.95 guest-s. At a 50 ms tick the timer and the batch
edges drift and 45 frames in 400 batches drop (17.8 per guest-s), so measure
at 25 ms.
Evidence: `scratch/runs/20261010T0625Z-diablo_demo-control-frames`.

## Source provenance check, 2026-12-05

[Bounded read-only source verification](diablo-prerelease-source-provenance-20261205.md)
confirmed the recorded `diablopr.zip` SHA-1 and new SHA-256, exact installed
`DIABLO.EXE` equality, and exact named MPQ decoding of `STORM.DLL`.
Complete provenance remains unresolved: ZIP-method-6 `DIABLO.TXT` was not
decoded, and named MPQ decoding of `DIABDEMO.EXE` differs only in the final
4,096-byte sector (installed tail equals archived ciphertext; decoded tail
is zero). Original extraction semantics for that tail were not established.
All four installed files and source records were preserved. No guest or
emulator was run; this adds no current startup or gameplay claim.

## Original extractor final sector, 2026-12-05

[Fresh static derivation](diablo-original-extractor-final-sector-20261205.md)
resolves the DIABDEMO tail: the original loader clamps its last uncompressed
sector's decryption length to `fileSize & (sectorSize - 1)`, which is zero
for this 204-sector file, but writes the full read bytes. An independent
JavaScript transcription of that original path reproduces the installed
DIABDEMO and STORM byte for byte entirely in memory. The generic MPQ reader
requires no change. ZIP-method-6 `DIABLO.TXT` remains unresolved; no four-file
readiness or current startup claim follows. Payload/source records are unchanged.

## ZIP implode text and complete recovery recipe, 2026-12-05

[Four-file static recovery](diablo-zip-implode-four-file-recovery-20261205.md)
resolves the remaining text identity: UnZip 6.00 and 7-Zip 23.01 independently
expand the authentic 603-byte ZIP method 6 stream to the same 848 bytes,
CRC32 `0b036a3c`, SHA-256
`f6a326015986968e0c49d8da996a503fc3be70c54ff3efa4253da98dde827487`,
with full installed byte equality. Together with the resolved original-loader
sector rule, all four installed files are exactly derivable from the pinned
archive. The [maintained record](diablo-prerelease-recovery-20261205.json)
and linked recipes preserve that derivation without running the extractor.
The local source preparation text now distinguishes this static recipe from
its earlier instruction to run the original loader. The historical method
that created these installed files is still unknown; no current startup,
gameplay or readiness result is claimed. Installed payloads, generic MPQ
semantics, fixture registration and foreign work remain unchanged.

## Verified original startup, town movement and inventory, 2026-12-05

Run `scratch/runs/diablo-verified-original-town-gameplay-20261205T234229/`
used the registered `diablo_demo` manifest and all four byte identities in the
maintained recovery record. One fresh ordinary run reached Tristram at batch
3100, walked from the cottage toward the river after ground click `(450,230)`,
and opened the inventory with `(40,378)`. The town, walking/settled scenes and
equipment/backpack panel were personally inspected. This establishes those
controls and that route, without a combat or broader playability claim.

Current module SHA-256:
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
All 153 recorded compiler inputs matched; 225 transitive runtime source pins
included `lib/midi-service-write-set.js` and excluded unrelated tests. Exact
Git identity, source diffs, source/media hashes, requests and receipts are in
the run. Node 24.18.1, fixed 512 MiB, cooperative threads, `--async-mm-timer`,
`--batch-size=200000 --clock=batch --tick-ms-per-batch=50 --repaint-every=20`
were used with `--no-build --control-stdin --frozen --quiet-api --quiet-blocks
--no-close --trace-input-dispatch`.

The earlier route still works: NEW GAME at 1500, WARRIOR at 1730; separate
numeric keydown/keypress/keyup edges produced the complete name `GAL` by
2020; **keypress 13 at 2030** submitted it. Captures bracket ground movement
at 3100/3125/3210 and show inventory at 3280. Each command advanced at most
five total batches. Before the original, an authored harmless window fixture
proved numeric VK 39 down/up plus balanced mouse down/up consumption and
DispatchMessage entry, immutable nonce checks and ordinary quit. Both fixture
and original quit normally with native exit 0, closed stdout/stderr and no
tracked leaks. No emulator fix, new snapshot or replay was needed.

## Early quiet normal town checkpoint, 2026-12-05

Run `scratch/runs/diablo-town-checkpoint-cathedral-entry-20261205T235426/`
reproduced the verified original NEW GAME → WARRIOR → GAL (WM_CHAR 13)
route and personally inspected Tristram at batch 3100. Its sole
`--snapshot-control` save succeeded quietly at **3101**, within the
controller's finite 100-batch slide budget, with no refusal, guarded input
ticket or scene lease. `town.wasnap` is 16,028,718 bytes, SHA-256
`c33cbd6d08246dd7678ccd5e85b97989064b06b2b8ef19d5e41cbcf59f743001`.

The run's `resume-exact.json` records the complete Node 24.18.1 argv,
registered mounts, four original media identities, matching execution
fingerprint, module and runtime recovery metadata. Use the same current-tree
module `d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`
only after checking its 153 compiler inputs and the 225 runtime pins. Resume
with those flags plus `--snapshot-load=<run>/town.wasnap`, in a fresh
supervised frozen process with the global weighted emulator slot and disk
floor. No original restore was attempted here. All snapshot chunk hashes
and the trailer were verified offline, and the resume fingerprint agrees;
this is not an executed restore-equivalence test.

Cathedral approach was blocked before any movement order: the native
supervisor received incoming SIGTERM at 23:58:10.858Z, about 149 seconds
after launch and before its 600-second deadline. The initial sender is
unknown. Native and guest-host exit were 0, both output streams closed and
all six fixture/original tracked PIDs disappeared; the original did **not**
receive ordinary quit. The next local capture/movement plan was refused by
the closed-scope guard before transport. No stale endpoint contact, resend,
second original or dungeon-entry claim followed. The numeric39/balanced
mouse fixture had already proved consumption and DispatchMessage entry and
ordinary quit. The saved early town checkpoint remains available.

## First executed S3101 restore and bounded town route, 2026-12-06

Run `scratch/runs/diablo-restored-town-cathedral-approach-20261206T001746/`
restored that checkpoint once with its exact `resume-exact.json` argv and
the same module. All 153 compiler inputs, four original payload identities
and 233 transitive runtime pins matched, including dynamic build facts,
compiler stages and the MIDI helper; unrelated tests were excluded. The
normal restore passed its host-part digests. A read-only observer also
verified every byte of the 512 MiB memory and all 4,411 saved mutable globals
of each of three instances immediately after their restoration. The initial
frozen ping was S3101; the town capture at S3105 was personally inspected.

Twelve ordinary balanced destination clicks, each followed by 100 batches
in commands of at most five total steps, visibly walked from the cottage
along the river, across a wooden bridge to **THE WITCH**, then upstream and
back across another bridge to a stone wall beside cattle. This is town
navigation, **not verified cathedral approach or entry**. The first bridge
route led to Adria. Click 11 `(510,8)` left the bridge scene visibly unchanged;
click 12 `(230,65)` moved again. The exact first task blocker is the exhausted
twelve-click route limit at **S4305**, with no cathedral entrance identified;
these observations do not establish an emulator pathfinding defect. There
was no dungeon transition, combat, guest patch, new checkpoint or second
restore. The complete coordinates and retained named captures are in the run.

The harmless numeric-VK-39/balanced-mouse fixture proved dequeue consumption
and DispatchMessage entry before the original. Fixture and original both
received ordinary quit, exited native/guest-host 0 with both streams closed,
and left no tracked processes or held slots. All actual runtime loads were
pinned (134 fixture files, 139 original files); no UNKNOWN, resend, stale
endpoint contact or signal occurred. No maintained emulator code changed.

## Original town map and verified cathedral entry, 2026-12-06

Run `scratch/runs/diablo-town-map-cathedral-route-20261206T003525/` first
located the entrance offline in the **prerelease's original map**, without
changing payloads or guest state. `tools/mpq.js` decoded the four named
`Levels\TownData\Sector*s.DUN` sectors and Town TIL/MIN/CEL/SOL/palette in
memory. Original `DIABDEMO.EXE` code at `0x45841f` expands sector tiles;
`0x45854c` places sectors 1/2/3/4 at `(46,46)/(46,0)/(0,46)/(0,0)`.
The town hover routine `0x451e71` recognizes tiles
`716,715,719,720,721,723,724,725,726,727` as **Down to dungeon**, then
selects `(25,29)`. Those tiles occur only around `(22..27,28..30)` in
the original assembled town. The original dialogue also directs the player
along the path between the tavern and blacksmith. The independently rendered
static map is route evidence, not an emulator capture; it omits NPCs,
lighting and animation and has incomplete upper-tile compositing.

One strict normal restore of S3101 passed all 512 MiB of memory, every one
of 4,411 saved mutable globals in each of three instances, and 19 host parts.
Node 24.18.1, the checkpoint's fixed-512-MiB/cooperative/batch-clock recipe
and module `d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`
were unchanged. All 153 compiler inputs, four original payloads and 233
fresh runtime pins matched, including the MIDI helper, dynamic facts and
compiler stages. Actual fixture/original loads (134/139 files) were covered.
The numeric39/balanced-mouse fixture proved consumption and DispatchMessage
entry before the original, with immutable nonce and at most five total
steps per command.

Starting at S3105, eleven balanced destination clicks each settled for 100
batches (20 down, 5 after up, 75 additional). Exact screen coordinates:
`(320,79), (64,47), (288,31), (448,79), (224,31), (192,15), (320,15),
(224,31), (256,47), (448,47), (384,79)`.
Read-only camera observations confirmed the first ten map destinations:
`(72,65), (64,65), (59,61), (58,56), (52,53), (45,50), (40,45),
(34,42), (29,39), (27,33)` from spawn `(75,68)`. This route stays on
the town side of the river, passes between tavern and smith, then reaches
the churchyard opening and red-lit doorway with a wounded townsman outside.
The eleventh click targets the identified entrance `(25,29)`.

Personally inspected S4130 shows the warrior at that doorway; S4205 shows
the cathedral loading screen. After 300 additional bounded batches,
**S4505 shows the dungeon interior**, warrior beside entrance stairs,
stone rooms and burning torches. This verifies ordinary movement, identified
cathedral access and actual scene transition. Combat was not attempted.
No new snapshot, second restore, WARP or emulator fix was needed. Fixture
and original both quit ordinarily with native/guest-host exit 0 and both
output streams closed; all owned processes, watchers and slots were released.

## Immediate cathedral checkpoint and bounded encounter attempt, 2026-12-06

Run `scratch/runs/diablo-dungeon-checkpoint-first-combat-20261206T005331/`
prepared the proven eleven-click camera-aware route offline, then executed
one strict normal S3101 restore with the exact town recipe and unchanged
module `d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
All 153 compiler inputs, four media files and 236 transitive runtime pins
matched, including MIDI helpers, dynamic facts and compiler stages. The
restore verified every byte of 512 MiB and all 4,411 saved globals in each
of three instances; the normal loader verified 19 host-part digests.

At S4505, immediately after the proven loading interval and before manual
review, the controller queued its sole normal dungeon checkpoint. It saved
quietly at **S4506**, one batch into the finite 100-batch slide, with no
refusal. `game/dungeon.wasnap` is 21,697,736 bytes, SHA-256
`081668635f46895534c2233aef0176bc4b3af5632f1ea1e11af7ce0891872bd3`.
All 23 container chunks and the trailer verified offline. The run's
`resume-exact.json` records the exact Node 24.18.1 argv, media identities,
module and source recovery references, and execution fingerprint. Use that
recipe with the same fixed-512-MiB/cooperative/batch-clock settings, weighted
slot and native supervision; no second restore was performed.

The arrival capture personally showed the warrior by the entrance stairs.
Three grounded ordinary actions followed: floor clicks `(420,245)` and
`(200,280)` visibly moved through the torch-lit chamber; a click on the
visible sarcophagus at `(61,92)` highlighted it but produced no visible
approach or interaction after 100 batches. Both mouse edges were consumed
and entered DispatchMessage at S4707/S4726. The warrior and camera remained
in the previous settled position. This unresolved distant-object interaction
is the first bounded route blocker, so no additional input was guessed.
No enemy, attack, damage or defeat was verified; object reachability and
root cause remain unknown, and no emulator defect or fix is claimed.

Before the original, the harmless fixture proved numeric VK39, balanced
mouse consumption/dispatch, the finite-slide snapshot helper and ordinary
quit. Every request used immutable nonce checks and at most five total
advance batches. Fixture/original actual loads (135/139 files) were pinned.
Both runs quit ordinarily with native/guest-host exit 0, both streams closed
and no signals or tracked leaks. All runtime PIDs and owned watcher were
absent, and slots released. The sampled /home minimum was 1539563520
bytes, above 1.5 GB. No second original, guest patch, WARP, media/module copy,
worker, remote box or Wine reference was used.

## Grounded encounter review stopped before runtime, 2026-12-06

Run `scratch/runs/diablo-dungeon-grounded-encounter-20261206T010605/`
personally inspected the four retained dungeon captures before any transport.
The two earlier movements establish traversability along their actual routes.
The upper-left sarcophagus highlights in the third capture, but its connected
approach remains unproved: visible floor is not a collision/occupancy map,
and no adjacent approach or interaction was demonstrated. A future admitted
run must reobserve the restored camera and test adjacent floor before a distant
object; these observations do not establish an emulator pathfinding defect.

Offline verification matched the exact S4506 recipe, module
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`,
all 153 compiler inputs, all 236 prior runtime pins and four media identities.
The S4506 snapshot SHA-256
`081668635f46895534c2233aef0176bc4b3af5632f1ea1e11af7ce0891872bd3`
and all 23 chunk hashes/trailer verified offline, with 512 MiB memory metadata,
three instances and 19 decoded host parts. This is not a live restore proof or
fresh dynamic-closure qualification. The initial offline decoder used the shell's
Node 20 and refused zstd; the recorded Node 24.18.1 successfully decoded it.

The first runtime admission check found **1,518,510,080 bytes** free on /home,
only 18,510,080 above the owner's 1.5 GB floor and below the predecessor
launcher's unchanged **1,520,000,000-byte admission threshold**. Per the task's
insufficient-space instruction, work stayed offline. Zero fixture/original
runs, restores, transports, guest actions or new checkpoints occurred. No new
room, reward, enemy response, damage or defeat is claimed. No emulator code,
module/media copy, WARP, remote box or worker was used; no runtime supervisor
signal occurred and no sender identity is inferred.


## Offline cathedral collision route, 2026-12-06

Run `scratch/runs/diablo-dungeon-collision-route-diagnosis-20261206T011854/`
decoded only the existing S4506 MEMM chunk in RAM, without a guest run,
new snapshot, full memory output or guest mutation. This is original Windows
98 guest compatibility investigation; no modern retail data layout was used.
The saved local player index is zero (`0x61bd60`), player tile is
`(73,50)` (`0x60b804/08`), and camera agrees (`0x513068/6c`).

Original step checker `0x48a55c` calls `0x491ff5` and checks player
occupancy. The latter indexes `x*112+y`: tile pieces at `0x5193d0`
(dwords), piece solidity at `0x4fcb08` (dwords, also routine `0x465d80`),
creatures at `0x593a10` (dwords), and signed object occupancy at
`0x59fe10` (bytes). Objects use `abs(occupancy)-1`, stride 116,
solid flag `0x4d0640`; player occupancy is `0x501b30` (bytes).
These are guest addresses, not allocator-placed emulator regions.

The original full-size cursor projection (`0x4056e9`) predicts the two
already demonstrated walk endpoints as `(77,51)` then `(78,56)`.
Both are clear and connected in the saved grid. Independent retained-PNG
comparison finds the predicted scenery translations `(-96,-80)` and
`(+128,-96)` are the best matches among 25 nearby translations each.
These endpoints are inferred from input/projection and corroborated by camera
translation; post-walk coordinate memory was not retained.

One short route is `(73,50) -> (72,50) -> (71,50) -> (71,51..57)
-> (72,57)`: ten cardinal steps. Every destination has a nonzero tile,
zero solidity and zero creature/object/player occupancy in S4506. Its
directions are 3, 1 and 7 in the original direction tables; the extra corner
checks for directions 2/6 do not apply. This ends adjacent to solid object
107, type 48, anchor `(72,59)`, footprint `(72,58)/(72,59)`.
Its identification with the left sarcophagus is consistent with the retained
scene/projection; interaction success and current object behavior are unproved.
The old distant click may select a sprite away from its raw floor tile;
this evidence does not explain its failed interaction or prove a defect.

Next ordinary experiment, in a separately authorized run: reobserve the
restored player/camera and panel/scroll state, hover the adjacent floor tile
`(72,50)`, confirm cursor tile and no object selection, then issue one
balanced click and settle while observing the tile and camera. With the saved
`(73,50)` camera, zero scroll and normal view, its screen point is
`(288,160)`. Recompute after each movement; do not reuse old screen
endpoints or advance the route if this first adjacent step fails. No route
execution or object interaction is claimed by this offline task.

## Grounded adjacent dungeon movement and hover blocker, 2026-12-06

Run `scratch/runs/diablo-grounded-adjacent-dungeon-route-20261206T013707/`
used the absolute recipe runtime
`/home/user/.nvm/versions/node/v24.18.1/bin/node` throughout. Its actual
version, executable SHA-256 and zstd round trip passed before transport.
The unchanged module, matching build facts, all 153 compiler inputs, four
media files and 234 transitive runtime pins passed, including the MIDI helper.
All actual fixture/original loads (135/139 files) were covered.
The harmless fixture proved numeric VK39 and balanced mouse consumption
and DispatchMessage entry, then ordinary quit. Offline strict-check tests
covered all 512 MiB and rejected zero-page/final-byte changes and changed
globals in each of three instances; fixture data stayed in RAM.

The sole normal S4506 restore verified every byte of 512 MiB and all 4,411
saved globals in each of three instances; the loader checked 19 host parts.
Fresh player/camera were (73,50), scroll zero, full-size view, panels closed.
The first hover (288,160) resolved to clear unoccupied (72,50), without
object selection. Eight ordinary balanced clicks, each preceded by fresh
projection/hover/live passability checks and followed by 100 settle batches,
reached (72,50), (71,50), then (71,51..56). Each settled player/camera
coordinate and scene was personally reviewed. First two screen points were
(288,160); the next six were (288,192), recomputed from each fresh camera.
All eight mouse down/up edges were consumed and entered DispatchMessage.

**First blocker at S5351:** from (71,56), the next raw floor projection
(288,192) for (71,57) instead resolves to cursor tile (72,58), selecting
object 107. The personally reviewed scene labels it **SARCOPHAGUS**.
The hover guard stopped before a ninth click: the object sprite selection
overlaps this projected floor point. This does not invalidate saved
passability, establish a collision/pathfinding defect, or identify another
safe screen point. The endpoint (72,57) was not reached, so no adjacent
interaction was attempted. No enemy, attack, damage or defeat was verified.
A future separately authorized route must ground a floor hover that avoids
object selection before proceeding.

Both runs quit ordinarily with native/guest-host exit 0, both streams closed
and no signals, UNKNOWN requests, resends or stale contacts. Every command
advanced at most five total batches. All six runtime PIDs and the owned
watcher were absent, releasing the weighted slot; sampled /home free space
stayed above 4.30 GB. No guest patch, maintained emulator fix, second
original, new checkpoint, WARP, full-memory output, module/media copy,
worker or remote box was used. Existing checkpoints remain unchanged.

## Grounded sarcophagus overlap and ordinary operation, 2026-12-06

Run `scratch/runs/diablo-sarcophagus-pick-and-interaction-20261206T014911/`
traced the exact prerelease guest, solely to determine expected emulator
behavior. The cursor routine's diagonal object test at `0x406dd8..0x406e8f`
checks `(rawX+1,rawY+1)` after creature selection and accepts selection
flags at least 2. At raw floor `(71,57)`, signed occupancy -108 at `(72,58)`
therefore selects object 107, flag 3, and replaces the cursor coordinates.
This exactly explains the previous S5351 hover; it is expected overlap
priority, not evidence of an emulator failure.

The ordinary far-click path `0x445612..0x44577d` computes a route with
`0x492557`, stores the selected cursor destination and queues action 17 with
the object index. Path search `0x492248..0x492296` exempts that exact target
from collision rejection. The queued-action processor `0x49160c..0x49179e`
operates when both coordinate distances to the selected footprint cell are
less than 2. Type 48 dispatches through `0x43245d` to `0x4309d7`, which
clears selection at object+64, enables animation at +16 and sets delay +24
to 3. Thus an ordinary object click from `(71,56)` is a grounded next test;
requiring that pixel to remain a floor hover would incorrectly block it.

The sole original S4506 restore passed every byte of 512 MiB, all 4,411
saved globals in each of three instances, and 19 host parts. Seven ordinary
moves were verified to `(71,55)` at S5241; the eighth balanced click toward
`(71,56)` was consumed and dispatched, but its final position was not read.
An incoming supervisor SIGTERM at 01:57:30.139Z ended the process during
settling (last raw step ACK S5301). Its initial sender is UNKNOWN; neither
the 600-second deadline nor disk floor triggered. The last published host
request (223) lacks an outer reply, although its raw step ACK is retained.
The closed-scope guard stopped locally; no resend, stale endpoint contact,
second original or interaction occurred. Object 107's last observed state
remains closed/selectable (flag 3, animation disabled), before that eighth
movement. No combat or reward is claimed.

The absolute Node 24.18.1 executable SHA and zstd admission passed. A first
fixture controller refused changed shared `test/run.js` before spawning a
guest; its evidence remains. A distinct fresh fixture proved numeric39,
balanced mouse consumption/dispatch, all planned command shapes (including
read-only `action:snapshot`), max-five total advances and ordinary quit.
Shared watchpoint work changed `test/run.js` again before original admission;
the original used fresh exact pins, while the fixture's earlier source
identity and in-memory recovery proof are retained separately. Therefore the
fixture is not an exact-source qualification of the later original runtime.
All actual fixture/original loads (137/139 files), 234 runtime pins including
the MIDI helper, 153 compiler inputs, four media files and unchanged matching
module were recorded by reference. An unnecessary two-slot original queue
expired without launching a process; the actual non-bigMemory 512-MiB app
then used one slot, in a distinct scope, for its only original restore.

All owned runtime PIDs and watcher were absent and slots released; free
space stayed above 4.18 GB. Fixture quit normally; the original closed both
streams with native/guest-host exit 0 after the incoming signal, without an
ordinary quit. No code change, guest patch, new snapshot, WARP, full-memory
output, module/media copy, worker or remote box was used. Next separately
authorized experiment: qualify commands against the final pinned runtime,
repeat the eight proven moves, reobserve `(71,56)` and object107 hover at
`(288,192)`, then balanced-click once and inspect approach to an adjacent
cell plus the handler's flag/animation changes and visible opening.

## Actual frozen-runtime full-state pair through 1735 (2026-12-09)

[The 2460 continuation](diablo-exact-capture-suffix-through1735-20261209T2460.md)
extends ordinary emulated Tristram walking with ORIGINAL and independent
RECORD 1719..1727..1735, without rerunning completed 1703..1719. The accepted
prefix has 31 authentic publications, 327822 crossings and 8326834 guest
milliseconds. Full 512 MiB including zeros, 3 actual instances, 4466 twin globals
(base 4465), 19 hosts, 23 snapshot chunks, crossings, input coverage, unchanged
queues and actual same-process frame-layer copy receipts compare exactly.
These are frozen 2fb host / 48de626 tools captures recovered from Git+patch with
Node 24.22.1, not current-main captures or evidence for later rendering fixes.
The preserved invalid fixed 8-publications inspection assumption was resolved
by fresh retained-file inspection; actual final segment has 7 publications.
No guest rerun, weaker field check or redraw was used. Recovery/resume lives
in unique2460; whole 1847 / 100 publications / native 5 d8 + 5 SM remain incomplete.
No deeper achievement, capture-CPU timing or prefix-native performance claim.

## Actual frozen-runtime full-state pair through 1751 (2026-12-09)

[The 2476 continuation](diablo-exact-capture-suffix-through1751-20261209T2476.md)
seals ORIGINAL and independent RECORD 1735..1743..1751, indices 4/5, without
rerunning completed 1703..1735. Each phase starts its own 1735 save and joins
its own new 1743 endpoint. New suffix: 16 authentic publications, 144458
crossings and 4331616 guest milliseconds. Joined prefix: 47 publications,
472280 crossings and 12658450 guest milliseconds. All 512 MiB including zeros,
3 actual instances, 4466 twin globals (base 4465), 19 hosts, 23 snapshot chunks,
crossings, input coverage, unchanged queues, all publication fields and genuine
same-process copy receipts compare exactly. Counts are ledger-derived; the
ordinary 1748 release remains unchanged. Four guest and four finite inspection
scopes closed 0/null/no leaks on distinct sequential quiet boxes, with SHA/fsync
retention before archive. Frozen 2fb host / 48de626 tools / canonical7c3d / twin2666
/ oldmap / Node24.22.1 remain distinct from current main and later rendering fixes.
Recovery/resume is in unique2476. Whole1847/100 publications/fullcorpus/native
5 d8 + 5 SM remain incomplete; no new performance claim or worker.

## Actual frozen-runtime full-state pair through 1767 (2026-12-09)

[The 2492 continuation](diablo-exact-capture-suffix-through1767-20261209T2492.md) seals ORIGINAL and independent RECORD
1751..1759..1767, indices 6/7, from separate own1751 saves and own1759 joins,
without rerunning completed 1703..1751. New suffix: 15 authentic publications,
144044 crossings and 4395549 abstract guest milliseconds per phase.
Joined prefix: 62 publications, 616324 crossings and 17053999 guest milliseconds.
Full512 including zeros, 3 actual instances, 4466 live/4465 base globals,
19hosts, 23chunks, all crossings/inputcoverage/publication fields, genuine
same-process copy receipts and exact queues pass. Ordinary1752 press/1772 release
remain unchanged; no boundary release or fixed publication count. Four guest and
four finite inspection scopes closed 0/null/no leaks on distinct sequential quiet
boxes after SHA/fsync retention. Frozen2fb/48de626/terminalpatch/7c3d/twin2666/oldmap/
Node24.22.1 remain distinct from current main. Recovery/resume is in unique2492.
Whole1847/100pub/fullcorpus/native5d8+5SM remain incomplete; no new performance claim.

## Actual frozen-runtime full-state pair through 1783 (2026-12-09)

[The 2500 continuation](diablo-exact-capture-suffix-through1783-20261209T2500.md) seals ORIGINAL and independent RECORD
1767..1775..1783, indices 8/9, from separate own1767 saves and own1775 joins,
without rerunning completed 1703..1767. New suffix: 15 authentic publications,
163486 crossings and 4198153 abstract guest milliseconds per phase.
Joined prefix: 77 publications, 779810 crossings and 21252152 guest milliseconds.
Full512 including zeros, 3 actual instances, 4466 live/4465 base globals,
19hosts, 23chunks, all crossings/inputcoverage/publication fields, genuine
same-process copy receipts and exact queues pass. Ordinary1772 release/1776 press
remain unchanged; no boundary release or fixed publication count. Four guest and
four finite inspection scopes closed 0/null/no leaks on distinct sequential quiet
boxes after SHA/fsync retention. Frozen2fb/48de626/terminalpatch/7c3d/twin2666/oldmap/
Node24.22.1 remain distinct from current main. Recovery/resume is in unique2500.
Whole1847/100pub/fullcorpus/native5d8+5SM remain incomplete; no new performance claim.

## Actual frozen-runtime full-state pair through 1799 (2026-12-09)

[The 2512 continuation](diablo-exact-capture-suffix-through1799-20261209T2512.md) seals ORIGINAL and independent RECORD
1783..1791..1799, indices 10/11, from separate own1783 saves and own1791 joins,
without rerunning completed 1703..1783. New suffix: 16 authentic publications,
164478 crossings and 4050839 abstract guest milliseconds per phase.
Joined prefix: 93 publications, 944288 crossings and 25302991 guest milliseconds.
Full512 including zeros, 3 actual instances, 4466 live/4465 base globals,
19hosts, 23chunks, all crossings/inputcoverage/publication fields, genuine
same-process copy receipts and exact queues pass. Ordinary1796 release
remains unchanged; no boundary release or fixed publication count. Four guest and
four finite inspection scopes closed 0/null/no leaks on distinct sequential quiet
boxes after SHA/fsync retention. Frozen2fb/48de626/terminalpatch/7c3d/twin2666/oldmap/
Node24.22.1 remain distinct from current main. Recovery/resume is in unique2512.
Historical2328 input recovery is INCOMPLETE (four local files disappeared); exact pair/runtime retained, continuation DISABLED pending original SHA-pinned recovery.
Whole1847/100pub/fullcorpus/native5d8+5SM remain incomplete; no new performance claim.

## Exact historical input recovery and paired suffix through1815, 2026-12-10

[Task2520](diablo-recover-exact-inputs-and-capture-through1815-20261210T2520.md) recovered allfour exact historical2328 inputs from a NEW bounded file-only fork of successful owned archivedRECORD, preserving the source archive. A NEW complete proof passes all original checks and pins before gameplay; old2512 failed result/resume continuationReady=false remain immutable. ORIGINAL+independentRECORD own1799..1807..1815, indices12/13, are sealed with all full512/3instances/4466liveglobals/19HOST/23chunks/joins/crossings/inputcoverage/allrawpublications/prior2328prefix/genuinecopy/exactqueues and ordinary1800press unchanged. NEW16b=15pub/147020crossings/4290431abstractguestms each; joined1703..1815=108pub/1091308crossings/29593422abstractguestms. Frozen2fb/48de626/terminalpatch/7c3d+twin2666/oldmap/Node24.22.1 unchanged. Unique2520 recovery/resume and retained exactinputs protected; allnew scopes0/null/no leaks and boxes archived after SHA/fsync. No prefixrerun/newCPU/workers. Whole1847/fullcorpus/native5d8+5SM remain incomplete.

## Actual frozen-runtime full-state pair through1831, 2026-12-10

[Task2532](diablo-exact-capture-suffix-through1831-20261210T2532.md) seals own1815..1823..1831 ORIGINAL and independentRECORD, indices14/15, without rerunning completed1703..1815. NEW16b=15authenticpub/139420crossings/4385056abstractguestms each; joined1703..1831=123pub/1230728crossings/33978478abstractguestms. Full512zeros/3instances/4466live4465base/19HOST/23chunks/alljoins/crossings/inputcoverage/allrawpubfields/prior2328prefix/genuinecopy/exactqueues pass. Ordinary1820release/1824press unchanged. Frozen2fb/48de626/terminalpatch/7c3d+twin2666/oldmap/Node24.22.1 unchanged; exactFour2520 shared+retained copies preserved, old2512 failed outputs immutable. Distinct sequential new boxes archived after SHA/fsync; all capture/inspection scopes0/null/no leaks. Unique2532 recovery/resume retained. No prefixrerun/newCPU/workers/Heroes2528 edit. Whole1847/fullcorpus/native5d8+5SM remain incomplete.

## Full-route native replay attempt2560, 2026-12-10: incomplete

[Task2560](diablo-full-route-native-cross-engine-replay-20261210T2560.md) ended
before native execution: NEW file-only installer9157 exited1 before extraction,
closed/no retry. Static review found shell-quoting error; exact remote exception
UNKNOWN. Native full-route samples remain0/5d8+0/5SM, intervals0/180; corpus
INCOMPLETE, CPU/medians null. Sealed2552 full18interval capture remains unchanged.
All exactinputs/minimal frozen tools/38SHA-pinned transport parts are retained;
no capture, prefix replay, gameplay change, workers or Heroes2556 edits.
NEWownedquiet bx_53w5u2q4 archived08:58:30.214Z after SHA/fsync retention,
unforcedstop_c3977c1933a4cbad completed, expiry11:55:04.997Z/deleteTime=null.
Lockedbuild+three PINNED24 gzip/accounting/custody tests PASS. Separate file-only
tar recovery refused unsupported type/no retry, so original parts are preserved.
Local resume.cjs verifies exact recovery inputs and reports next unattempted
d8/sample1/index0; a later assignment needs a reviewed fresh file-based installer
and NEWbox. No native performance/readiness or full acceptance is claimed.

## Sealed actual frozen-runtime full-state pair through1847, 2026-12-10

[Task2552](diablo-final-capture-suffix-through1847-20261210T2552.md) seals own1831..1839..1847 ORIGINAL and independent RECORD, indices16/17, on distinct sequential NEWquietboxes without rerunning completed1703..1831. NEW16b=16authenticpub/160558crossings/4122032abstractguestms each; joined18segments1703..1847=139pub/137distinctpixels/1391286crossings/38100510abstractguestms. Entire prior2328 walking publication payload ledger, full512zeros/3instances/4466live4465base+runDepth0/19HOST/23chunks/alljoins/crossings/inputcoverage/genuine advancing sameprocesscopy/exactqueues pass; ACTIVE>=100+ordinarygameplay capture criteria PASS. Ordinary1844release/1848stop unchanged; end1847 keeps exact futurestopqueue. Frozen2fb/48de626/terminalpatch/7c3d+twin2666/oldmap/Node24.22.1 unchanged; exactFour2328shared+2520recoverycopies and old2512 failed metadata/2532 diagnostics immutable. SHAfsync beforearchive, allguest/inspection0nullnoleaks, lockedbuild+focusedtestsPASS. Local nonexistent-test-path and post-successful-remote-install wrapper143 diagnostics retained/closed/no rerun; NEWread-only preflight passed beforeguest. Unique2552 recovery/resume/suite + exact18interval native replay recipe retained. No prefixrerun/newCPU/workers/Heroes2548/sharededit. Fullnative5d8+5SM/corpus INCOMPLETE; priorprefix2+2 is not full5+5/captureCPU is not performance.

## Installer quoting fix and sealed native replay2564, 2026-12-10

[Task2564](diablo-installer-quoting-fix-and-native-replay-20261210T2564.md) fixes the named file-installer shell quoting defect with locally tested argument quoting and uploaded .cjs files, retaining actual stdout/stderr. Native replay COMPLETE: 5/5 d8 + 5/5 SpiderMonkey, 180/180 clean full-hash interval receipts. d8 medianUSER 68730.459ms (64391.116..71341.967), USER/139 494.464ms; sm medianUSER 36017.570ms (35310.566..43084.916), USER/139 259.119ms. CPU sums18 whole engine processes per route, including compile/restore/full verification; prepared2328 remains separate. FPS=guestFps=139/38100.51 publications/abstract guest second, with service-clock/physical/logical-frame caveats. Sealed2552 full-state proof/frozenruntime/all old inputs and38parts unchanged; no capture/prefix rerun/deepergameplay/workers/Heroesedit. NEW bx_84anp7tb archived after SHA/fsync copyback, unforced stop stop_7e806a87d34d9b35, expiry 2026-12-10T12:14:51.880Z, deleteTime=null. Unique2564 retains raw receipts, five-sample summaries where complete, recovery and lifecycle evidence.

## Fresh default browser: first controlled town movement, 2026-12-12

Run `scratch/runs/diablo-default-browser-first-movement-runtime-fix-20261212T4348/`
used one fresh default browser launch of registered **`diablo_demo`**, with a
temporary browser profile and fresh VFS. NEW GAME → default WARRIOR → separate
ordinary name keys **DIABLO** → Enter reached actual Tristram. No save, snapshot,
old module, CLI clock recipe or historical endpoint was loaded. The four installed
files matched the maintained recovery record, including executable SHA-256
`a3fa860165b4fe1add7b89f46173328e33b251087e7b240268f62c13fab0c872`.
Fresh read-only original-sector derivation reproduced DIABDEMO/STORM from the
exact installed DIABLO.EXE archive. Source metadata and serialized registered
manifest were pinned; no file recovery, candidate mutation, substitute DLL or
new terms acceptance occurred. The outer ZIP identity is the maintained
authenticated receipt, not a new network fetch.

Two personally inspected neutral views showed the warrior stationary beside
the cottage, with idle sprite animation and unchanged camera: cottage roof and
door regions each had zero changed pixels. No autonomous NPC movement was
visible or credited as player movement. One balanced 60-ms left click on nearby
clear ground at page `(354,432)` / observed guest `(368,203)` produced visible
southeast movement. Cottage, tree and river shifted northwest relative to the
centered warrior; a subsequent view retained the displacement after release and
pointer movement outside the game. A roof comparison estimates camera translation
`(-45,-23)` then `(-60,-30)` display pixels; these are image comparisons, not
guest-coordinate measurements. The controller immediately stopped after those
first-response/persistence observations. No second movement, dialogue, combat,
quest, loot or dungeon route was attempted. **No loading/render/input blocker
was reproduced, so no emulator code change was warranted.**

The tested current-tree module is SHA-256
`6c42311675ec65be3271647fa7dff9df836a9e2cf77ae2be94903687ae11dafb`.
Base HEAD was `8c4afbfada4db493b91995f1a40b2cec87320601`; the build included
foreign DriveType and PocketRamp WAT changes, preserved in `source.patch` and
compiler facts. This is not a clean-HEAD build claim. All 589 served files matched
the run's preflight pins. Registered render/audio/thread/clock/CPU defaults were
unchanged: 512 MiB, main/guest Workers, browser deadline clock, Auto slice.
DirectDraw CPU/Canvas2D composition was observed. Chrome reported ANGLE/Mesa
**llvmpipe software rendering**, with software GPU composition and WebGL disabled
despite the default WebGL selector. No hardware-GPU, FPS, performance or
audio-quality claim follows.

Node 24 locked full build, five focused input/clock/Stop/load-PE checks and
authored capture, prearmed mouse release, stale-endpoint refusal, primary-lease
and exception-collector controls passed before the original. All three mouse
pairs had release transport ACKs and guest WM_LBUTTONUP trace; final keys/buttons
were up and input queues empty. The page's document listener did not observe
mouseup because the existing window capture handler consumes it; release proof
uses the guest trace, transport ACK and renderer state. Seven name/Enter key
pairs were trusted and balanced. An initial offline audit incorrectly required
document mouseup events; its failure and corrected audit are retained, without
another game run.

Original/controller/native browser scope exited 0 without a signal or native
leak. Browser stdout/stderr reached EOF; ordinary host Stop acknowledged stopped
state and released memory. Three guest Worker terminations were observed and
the collector flushed with zero observed exceptions; independent renderer/nested
helper retirement ACKs remain unrecorded. All 89 PIDs recorded across five native
runs were no longer live, and the slot, server and temporary profile were released.
No box was created (ID/state/expiry/stop receipt all null). Selected named PNGs,
exact identities, patches, receipts and final `result.json` are in the run.

## Branch-clock6932 observer prerequisite negative, 2026-12-16 task

[Fresh6932 bounded negative](diablo-branch-clock-6932-20261216.md) stopped before any original: maintained lifecycle controls, unit checks and Node24 locked build passed, but the sole authored raw-global observer failed before START. Its missing Worker exit/join evidence is retained explicitly. No repair, retry, new snapshot/WARP or branch-clock qualification followed; batch-clock6276 and closed UNKNOWN6288 remain unchanged.

## Observer repair and fresh branch-clock snapshot, 2026-12-17 task 6940

[6940 repair and bounded capture negative](diablo-observer-fix-6940-20261217.md) proves the old ordinal lookup defect, actual binary export identities, and real scanner retirement with awaited joins on six paths. The current-source Node24 locked build and full512 authored START/MARK/END/FULL/GHASH/FP regression pass. A fresh branch-clock-from-boot town snapshot passed maintained verification, with healthy walking gameplay. The single subsequent capture closed before recorder creation: the unchanged wrapper does not export 1,852 immutable globals, so strict all-global observation refuses it. Snapshot preparation is retained; no active WARP or Tier-A corpus qualification was earned. No closed original was retried; 6276/6288/6932 artifacts remain unchanged and the old6288 sender remains UNKNOWN.

## Actual immutable-global observation, 2026-12-17 task 6952

[6952 observation and original qualification](diablo-global-observation-6952-20261217.md) adds exports of actual hidden global cells to the maintained snapshot wrapper. Every original declaration, initializer, index, export mapping and non-export section is preserved. The legacy guard is reproduced; the new wrapper exposes all 7,003 cells, including 1,852 read-only immutable globals. Legacy WASNAP production import, actual-cell A/C/R comparisons, authored full512 START/original MARK/actual END/FULL/GHASH/raw FP, scanner lifecycle controls, discovered tests and Node24 locked build pass. The fresh original uses the same branch-clock route, input and 3100..3280 window, pinned to canonical Git at boot plus its explicit observation patch. See the dated note for its retained outcome and precise source identity; historical outcomes and old6288 UNKNOWN remain unchanged.

The 6952 corrected original now qualifies the [Diablo 3100..3280 branch-clock corpus](../perf/recipes/diablo_demo/branch-clock-6952/README.md): maintained snapshot verification, full512/all7003 globals in three actual instances at START/original MARK/actual END, FULL/GHASH, native HOST/API/GPS/PNG/fixed work and actual Worker closure pass. Its zero native FP crossings are recorded honestly; authored positive FP coverage passes separately. The later-main publication build repair covers the output-only present-recording journal. No CPU/FPS, gate sweep or app-default claim follows.

## Per-app gate qualification, 2026-12-17 task 6976

[6976 bounded comparison](diablo-uopgate-6976-20261217.md) re-earns canonical module/importer/observer/layout compatibility against original6952, then compares fresh retranslating branch-clock default/null/gate arms. Original fixed work, PNG, GPS and actual HOST parts match; default/null match full512/all7003x3 raw state. Gate remains **UNQUALIFIED**: 1,084,446 END bytes and 150 instance/global values differ, including eleven unclassified globals and raw lazy-flag operands. No new mask or caller/liveness exemption was added, no old Claw negative reopened, and no PMU, quiet box or Diablo default change follows. The residuals do not establish a game regression.
