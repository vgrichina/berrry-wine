# Age of Empires (1997 shareware demo)

`lib/apps.js` id **`aoe1`**, exe `test/binaries/shareware/aoe/aoe_ex/Empires.exe`
(1,607,680 bytes, `imageBase` 0x400000). All VAs below are **original** VAs —
what `tools/disasm_fn.js` prints for the file on disk.

## Current Granary construction order (2026-12-04)

One fresh current registered Homelands run verified Granary tooltip **120 wood**,
ordinary placement **250 → 130 wood**, a foundation and the **Builder** panel.
The bounded controller repair passed offline tests and a fresh locked build;
the 450-batch briefing advance completed with 29 small ACKs in 49.498 seconds.
A later fixed-budget observation expired while advancing; completion and HP
remain unknown. See [the full result and checkpoint recovery](aoe1-bounded-granary-20261204.md).

## Tool Age offering and ordinary prerequisite construction (2026-12-01)

One fresh registered Homelands run,
`scratch/runs/20261201-aoe1-tool-age-research`, selected the Town Center at
(297,183), showing **Hatti Town Center 600/600**, Stone Age. Hovering its
lower command at (130,450) displays **Advance to Tool Age: Requires 2 Stone
Age buildings (Food: 500)** (11–12). Starting stocks are food 300, wood 250.
No age-research debit, progress, completion, changed age label or newly enabled
command was established.

The selected villager's basic Build menu offers **Granary (G), Wood: 120**
(15). Its ordinary valid preview at (440,235), then placement, debits wood
**250 -> 130** and changes the villager to Builder beside the foundation
(16–17). By batch 6416 the completed Granary sprite is visible (18), still
present at batch 7120 (23); it was not selected for an HP reading. The same
menu offers **Storage Pit (S), Wood: 120** (19). Ordinary preview/placement
at (180,250) debits **130 -> 10** (20–21); its completed sprite is visible
in 23. The research tooltip was not checked again after these buildings, so
their satisfaction of the two-building prerequisite remains unverified.
Food stays 300. Another villager received one northwest ground order; no new
food target, gathering or delivery was established before closure.

Only accepted prebuilt `20261130-directdraw-caps-output/baseline.wasm`, SHA-256
`855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`,
published provenance `6a22dc4d449`, ran with `--no-build`; source DIVERGES.
The corrected expiry-safe caller and dependencies were reused byte-identically
with exact passing receipts; changed AoE arguments and input plans passed the
production parser/evaluator, renderer.canvas PNG/schema checks before launch.
Adaptive observed coordinates were additionally validated before publication.
Node was the same absolute pinned 24.18.1 throughout; memory fixed 512 MiB.
Frozen rejected GetCaps/current-module work and the AoW lane were untouched.

At 04:35:25.780 UTC the supervisor received SIGTERM, sender **UNKNOWN**.
The caller refused further work when the watcher disappeared; the pending
advance never completed. No restart, adoption, extension, sender hunt or stale
endpoint contact followed. Actual outer wait exited 1; runtime exit 0 with
both EOFs, release SIGTERM, driver/supervisor 1, watcher 0, leaked false,
all recorded PIDs absent and task TMP removed. This is failure closure,
not an ordinary successful quit. All 23 full captures were personally
inspected. No code change/build, guest writes, cheats, seeded saves, media
copies/acquisition, workers, Wine, Python, SHM, boxes or deployment occurred.

## Storage Pit complete; stone mining and deposit unverified (2026-11-30)

Original `scratch/runs/20261130-aoe1-stone-mining` was adopted in
`scratch/runs/20261130-aoe1-stone-live-adopt` without another runtime.
Before contact, all five original PID identities, parent/process-group custody,
6112 input pins, 129 media pins and module hash matched; requests 1–8 each
had a complete reply, with no pending request or competing writer. Adoption
was acknowledged on the board before request 9. Original worker exit 143 has
UNKNOWN sender, absent launcher result and empty final. The native session
retained its original deadline **2026-11-30 22:54:56.271 UTC**.

From the selected villager in original 09, ordinary Build (130,405), hover
(260,405) showed enabled **Build Storage Pit (S) (Wood: 120)** in adoption
11. Valid preview (440,235), then ordinary placement, debited wood
**250 -> 130** and made the villager a Builder beside the foundation (13).
Selecting the completed building at batch **16312** shows **Hatti Storage
Pit 350/350** (14). Final selection at batch **30618** still shows 350/350
(44), **14306 batches later**.

The requested stone-mining goal was **not achieved**. Ordinary villager moves
and minimap navigation explored northwest/north/east ridges and west/south
shoreline. The tan rock clicked in 19 produced no resource selection panel;
it was not accepted as a stone target. Eastward orders hit trees, producing
a Woodcutter and actual wood deliveries (wood 140 in 24, 150 in 29,
eventually 230 in 44). A separate idle Builder then explored south, west and
north. All personally inspected adoption captures 10–44 show global stone
**0**. No selected stone resource, stone carry growth, automatic stone deposit
delta or durable stone increase was established. The explored routes do not
prove that this scenario lacks stone. No emulator fault was established.

Tested module SHA-256 is
`4b1c6fea31b2a007676c3c24a869479562b91c444f733ac38ebf517e46d7d498`,
Git `d5f7cfcbd4bdcd12f3fa60306898e61d3549e1a0` plus retained original dirty
binary patch. Twelve unchanged helpers, seven prerequisite pins and retained
offline command-schema/publication/independent-release gates were reused.
All actually loaded runtime inputs match the frozen pins; later checkout
changes are disclosed by postflight and are not the tested runtime.

Requests 1–42 replied once; request 43 was normal quit. All individual steps
were <=32, with 59 independently prearmed finite UP ACKs. Runtime exit/close
0, both EOFs, release 0, driver 0, actual supervisor wait 0, no leaks, all
five original PIDs absent and original TMP removed were verified. Scope closed
at **22:53:04 UTC**, before its unchanged deadline. The noninherited launcher's
own wait status is UNKNOWN; supervisor wait is retained separately. No restart,
guest writes, cheats, imported saves, workers, Python, Wine, SHM, boxes or
deployment. No code change or build was needed. These endpoints are closed.

## Coastal Dock, Fishing Boat and automatic food delivery verified (2026-11-30)

One fresh finite native Homelands run in
`scratch/runs/20261130-aoe1-dock-fishing`; every prior process remained closed
and untouched. Select villager (340,220), basic Build (130,405), hover
(305,405): enabled **Build Dock (D) (Wood: 100)** (11). The first preview at
the western fog edge was red, so cancel and move the villager to (66,184).
One left-arrow gesture pans the revealed shore into view. Reopen Build/Dock
and preview (459,200): valid coastal placement (16). Ordinary placement
debits wood **250 -> 150**, leaves a foundation and changes the villager to
Builder (17–18). Selecting the completed building at (460,198) shows
**Hatti Dock 350/350** by batch 17274 (19).

Hover the Dock's first icon (130,405): enabled **Build Fishing Boat (F)
(Wood: 50)** (20). One click debits wood **150 -> 100**, with training
**13% -> 45% -> complete** (22–24). Select the new boat at (380,210):
**Hatti Fishing Boat 45/45**, carrying zero food (25). Ordinary right-click
(390,262) moves it south on the lake (26–27); another water move reaches
the western lake (29). The small green water target at (433,262) is real
**Fish - Shore**, selected with **300 food** in 28, despite its tiny sprite.
No alternate scenario was needed.

From the selected boat, right-click that actual fish. Without further orders,
the carried-food panel shows **3 -> 8 -> 13 -> 14**, while global food stays
**300** (30–33). Capture 34 (batch 19624) shows **315 food and empty load**
after automatic Dock delivery. The boat resumes gathering, carrying 2 then 5
(35–36), then 12 (37). The next automatic delivery raises global food to
**330** by batch 20264 (38), with 2 food already gathered into its next load.

The attempted S key did not halt gathering: 40's filename is not evidence
that it stopped. Fish selection 41 shows 261 remaining. The subsequent ordinary
water move separates the boat from the fish (42); final selection shows
**12 carried**, and final fish selection shows **258 remaining** (44–45).
Thus 42 removed = 30 delivered + 12 aboard. The completed Dock remains
350/350 (43); global food stays **330** through final batch **21954**,
**1690 batches after the second-delivery frame**, with wood 100. Starting
food, bird/water animation and carried goods were not counted as deliveries.
Full captures plus enlarged final selection panels were personally inspected.

The tested module is
`a2ed9d3a3a82c7080d1e28336e5a67b1162fc1b9e03dfcaba8b30198ce319099`,
Git `3710afd9b983500b03c4aeae47dd2795c5e477d0` plus retained dirty binary
diff. Inputs were frozen before launch: 6108 input pins and 129 media pins;
all 108 actually loaded inputs match, media unchanged. Twelve unchanged
helpers and seven prerequisite pins matched the accepted group-run checks;
their passed offline publication/release/schema checks were reused. Later
GetClipper/current checkout builds were not the tested module.

All 24 requests were claimed once; 23 complete replies then quit. There were
683 individual steps, maximum 32, and 31 independently prearmed finite UP
ACKs. The run lasted 8m38s within its original 20-minute deadline. Runtime
exit/close 0, both EOFs, release 0, driver 0, actual supervisor wait 0, no leaks,
all five PIDs absent, watcher stopped and task TMP removed. Detached launcher
own exit status remains UNKNOWN without parent wait. No emulator fault,
code fix, guest writes, cheats, seeded/imported saves, second runtime, workers,
Wine, Python, SHM, boxes or deployment. Endpoints are closed and never reused.

## Four-Clubman group movement and Elephant death verified (2026-11-30)

Original `scratch/runs/20261130-aoe1-group-combat` was continued only in
`scratch/runs/20261130-aoe1-group-live-adopt`. The five original argv matched;
predecessors 3963028/3963038 were absent (exit 143, sender UNKNOWN), no terminal
receipt or competing writer existed, and claim 3 already had its successful
reply. It was never replayed. Startup continued with original requests 4–8.
Twelve unchanged helpers, seven prerequisite pins and the existing offline
schema PASS were reused. This tested **GetDC build 46c95fc3ffb221719814497606d5c5bacbb6875c8d974c059150b547f932dadb**,
Git `0dc4a608c3d151f65b25096c0c72b20306e88cc1` plus retained original dirty
patch. It differs from the earlier attack's `eaef88a2` module. Later GetPalette
and GetPixelFormat commits changed checkout WAT/test files during the run;
all 108 actually loaded runtime inputs matched the original frozen pins and
all 129 media pins remained unchanged. The current build was not tested here.

Ordinary construction produced Barracks 350/350 (original 18) and a house
(adoption 24, wood 125 -> 95). Four separate Clubman productions debited food
300 -> 250 -> 200 -> 150 -> 100, with completed units visible in original 23
and adoption 25–27. Double-click selected only one unit (28); it did not prove
group selection. A normal drag over (380,195)–(565,280) selected four Clubmen:
four rings and full health bars in 29. The representative panel reads 40/40;
its red command buttons are not unit-count icons. Ctrl+1 assigned the group.
One shared right-click (140,60) moved all four northwest, visible underway in
30 and at the destination in 31. Subsequent camera/minimap navigation and one
shared ground order brought the same group to the nearby Elephant (34).

Full-size 35 shows selected Elephant **45/45**, food 300, batch 21616.
Group recall (36) and ordinary right-click (398,239) initiated combat (37).
Selected target HP fell to **18/45** (38, batch 21842), then **12/45**
(39, 21874). By 40 (21970) the Elephant had fallen and its selection panel
cleared. Frame 42's corpse click also has an empty panel: no selected 0/45
reading is claimed. Two surviving Clubmen recalled and moved away together
(43, 22418), separating them from the Elephant and fallen Clubmen. The bodies
remain, then decay to skeletal remains in 44 (22930), **960 batches after
the first dead-Elephant frame**, while the two survivors retain vision.
This establishes animal death and durable visible aftermath, not harvesting.

Held clicks/keys used the unchanged independent finite UP helper (33 ACKs).
The drag and Ctrl+1 chord were synchronous ordinary renderer input edges,
each including its UP in the same eval; they were not separately held gestures.
No guest-memory writes, cheats, seeded state, imported saves or synthetic units
were used. All 24 requests were claimed once; 1–23 replied and 24 was quit.
All 1045 individual steps were <=32. Runtime exit/close 0, both EOFs, release
0, driver 0, actual supervisor wait 0, no leaks, all five PIDs absent, watcher
stopped and original TMP removed were verified. Launcher own exit remains
UNKNOWN without a parent wait. No emulator fault or code change was needed.

## Ordinary Clubman attack and durable animal damage verified (2026-11-30)

The original `scratch/runs/20261130-aoe1-clubman-attack` was adopted in
`scratch/runs/20261130-aoe1-attack-live-adopt` without starting another runtime.
Exact five live argv, absent predecessor workers, no terminal artifacts or
competing request writer, complete replies 1–12, and unchanged helper/input/
media pins were checked before contact. The predecessor's exit 143 has an
UNKNOWN sender. Twelve helpers and seven prerequisite source pins matched;
the existing offline command-schema PASS was reused. The valid tick control
was `{cmd:'tick-ms:50'}`.

Ordinary training debited food 300 -> 250, completed production, and produced
a selected Hatti Clubman 40/40 at (529,230), captures 20–23. Northwest movement,
a brief west camera pan and nearby movement revealed Gazelle 8/8 with 150 food
(27). Its ordinary pursuit did not establish damage; the Clubman was stopped
and returned toward the nearby Elephant, without a new scenario or save.

Full before frames show selected Elephant **45/45**, food 300 (35), and
selected Clubman **40/40** (36). Ordinary right-click (398,239) orders the
attack. Frame 37 shows the Clubman at 30/40 in combat. Selecting the Elephant
then shows **36/45**, with the Clubman's corpse beside it (38, batch 21010).
The Elephant survived; no animal death is claimed. Its selected panel remains
36/45 in 39–41, including batches 21138, 21650 and 21906: **896 further
batches** after the first observed damage, with no further attack orders.
The corpse remains visible in 38–40 and has decayed by 41. The area becomes
fogged after losing the Clubman's vision, so these final frames establish the
retained selected HP panel and aftermath, not continuing visibility of all
animal activity. No cheats, guest-memory writes, seeded state, imported saves,
synthetic units or emulator repair were used.

All 25 requests were claimed once; 1–24 replied and 25 was normal quit.
Individual steps stayed <=32 with independent finite UP releases. The original
run retains its tested Git, binary diffs, module/media/loaded-input hashes and
command journal; the adoption retains full before/after captures and gates.
Runtime exit/close 0, both EOFs, release 0, driver 0, actual supervisor wait 0,
no leaks, all five PIDs absent and original TMP removed were verified. The
launcher's own exit status remains UNKNOWN without its parent's wait. No code
change or build was needed.

## Ordinary Barracks construction and Clubman production verified (2026-11-30)

Northwest fog reveal is now verified in the original
`scratch/runs/20261130-aoe1-clubman-fog-reveal`, continued in
`scratch/runs/20261130-aoe1-fog-live-adopt`. Adoption checked the exact five
live argv, absent predecessor workers, no terminal artifacts or competing
route writer, replies 1–6, and unchanged helper/input/module/media pins.
No second runtime was launched. Earlier worker exit 143 has an UNKNOWN sender.

Ordinary Homelands construction again debited wood 250 -> 125 and produced
selected Barracks 350/350 (18–19). Clubman production debited food 300 -> 250,
advanced 13% -> 45% -> complete (21–23), and added a fourth unit to the three
initial villagers. The new unit actually appeared at (529,230), rather than
the previous run's (499,252). Selecting its observed position proves Hatti
Clubman 40/40 in adoption frame 24, before movement. A unique read-only float
signature corroborates food 250, wood 125 and population 4; population 3
before training is established visually by the three initial villagers,
not by a pre-training memory sample in this run.

From adoption frame 25, ordinary right-click (140,60) moved the selected
Clubman northwest from beside the Barracks to approximately (165,50), exposing
previously black ground along the northern and northwestern frontier. Full
frames 26–28 show the selected Clubman 40/40 at that destination at batches
18270, 18782 and 19038: persistent across 768 further batches, with food 250
and wood 125 unchanged. No cheats, guest-memory writes, seeded state, imported
saves or synthetic units were used; no emulator defect was established.

All 20 requests were claimed once; 1–19 replied and 20 was normal quit.
Individual steps stayed <=32 with independent finite UP acknowledgments.
The seven unchanged prerequisite checks and offline command-schema PASS were
reused. Runtime exit/close 0, both EOFs, release 0, driver 0, actual supervisor
wait 0, no leaks, all five PIDs absent and original TMP removed are retained.
Launcher own exit remains UNKNOWN without a parent wait. Original Git/diffs,
module, media pins, loaded-input hashes, journals and recovery recipe remain
in the original run; adoption gates and full destination frames are in the
continuation. No code change or build was needed.

Later frontier attempt correction: the original
`scratch/runs/20261130-aoe1-clubman-frontier` and its
`20261130-aoe1-frontier-live-adopt` continuation do **not** establish trained
Clubman selection or exploration. Personally inspected full frames 15, 17–22:
Barracks 350/350 and food debit 300 -> 250 are visible, but training still
reads 17% in 18–19, and 20–22 have an empty selection panel. Their filenames
(`19-trained`, `20-clubman-selected`, `22-north-destination`) overstate the
evidence. The earlier completed Barracks-training run described below remains
separate evidence.

The adoption in `scratch/runs/20261130-aoe1-frontier-onward` verified the exact
original five live processes, absent prior workers, unchanged pins and replies
1–13 before contact. Its first new request (14) incorrectly sent
`{action:'cmd', command:'tick-ms:50'}`. The control protocol rejected that
format; use the existing string `tick-ms:50` or `{cmd:'tick-ms:50'}` when a
future scope is explicitly authorized. The driver closed on this operator
error before the requested advance, selection or capture. No emulator defect
was established, no exploration was achieved, and no new runtime was started.
Runtime exit/close 0 with both EOFs, release 0, driver/supervisor 1, no leaks,
all five PIDs absent and original TMP removed are retained. The closed scope
was never contacted again. Prior worker exits 143 retain unknown senders.

One fresh original `aoe1` Homelands process in
`scratch/runs/20261130-aoe1-barracks-training`: select the initial villager at
(340,220), basic Build (130,405), then hover (175,405). The enabled tooltip
is **Build Barracks (B) (Wood: 125)** in the Stone Age; no prerequisite
building or age advancement was needed. Ordinary placement at (440,235)
debits wood **250 -> 125**, with food 300 unchanged (captures 13, 15–17).
The villager becomes Builder and constructs the foundation. Selecting the
completed building at (445,233) shows **Hatti Barracks 350/350** by batch
16632, still complete at 17144 (captures 18–19).

Hover its unit icon (130,405): enabled **Train Clubman (B) (Food: 50)**
(capture 20). One ordinary click debits food **300 -> 250**, wood remains
125; production is visibly **13% -> 45% -> complete** (21–23). Population
changes **3 -> 4** only at completion. Select the new unit at (499,252):
**Hatti Clubman 40/40** (24). Ordinary right-click (365,283) moves it to a
distinct southwest position, approximately (387,277); it remains selected
there at batches 18142 and 18270 (25–26), food 250 and wood 125 unchanged.
A read-only scan found a unique resource signature at this process's WASM
offset 163025952; its float values corroborate both debits and population.
That offset is an observation, not a reusable address. No cheats, guest-memory
writes, seeded state, imported saves or synthetic units were used.

Startup used batch 10000 / tick 2000 / repaint 10, four sequential world
advances of 800, then tick 1 for 1600 batches to drain queued input, then
tick 50. All individual steps stayed <=32. Before launch, unchanged gated
helpers passed offline atomic exactly-once publication, independent finite
left/right/key UP including a stalled driver, production trace diagnostics
and focused control-session tests. All 26 full captures were personally
inspected. Eighteen serialized requests include seventeen complete replies
and quit; no request was duplicated. Two outer client wrappers returned 143,
sender **UNKNOWN**; the first had request 5 already claimed, which completed
before request 6, and the second had already retained replies 7–8. Exact
runtime argv and absence of terminal/failure artifacts were checked before
continuing the same healthy original; no closed endpoint was contacted.

Runtime exit/close 0, both EOFs, release helper 0, native driver 0, no leaks,
actual supervisor wait 0, task TMP removed and all five PIDs absent. The
detached launcher's own exit status has no parent wait and remains unknown.
The native run lasted 7m14s within its 20-minute bound. Tested Git, exact
binary diffs, module/media/loaded-input hashes, command journal and recovery
recipe are retained in the run. No emulator defect or code change was needed.

## Ordinary woodcutting and automatic Town Center deposit verified (2026-11-30)

One original `aoe1` Homelands process in
`scratch/runs/20261130-aoe1-lumber-recovery`, adopted without restart by
`scratch/runs/20261130-aoe1-live-lumber`. Select the eastern tree at (550,180):
**Tree Forest**, 40 wood (capture 10). Select the initial villager at
(340,220), **Hatti Villager 25/25**, then ordinary right-click (550,180).
It becomes **Woodcutter**, walks east, chops and carries **1 -> 7 -> 10**
wood (captures 12–15). With no further orders, stock increases
**250 -> 260**, and the worker returns to gather again (captures 16–17).
The filename `16-return-carry10.png` was chosen before observation; its
actual contents show the first deposit already completed, with empty load.

The second cycle captures 9 then 10 carried wood (18–19), the selected worker
carrying 10 beside the Town Center (20, batch 16342), then empty load and
global wood **270** (21, batch 16374). Stock remains **270** after another
256 batches (22), and after selecting **Hatti Town Center 600/600** and
advancing to batch 16760 (23): **386 batches** after the second deposit.
Read-only inspection found one resource signature at this process's WASM
offset 163025952: food 300, wood 250 before deposit, then wood 260 and 270;
food stayed 300 and population 3. This is a process-specific observation,
not a reusable address. No guest-memory writes, cheats, seeded state,
imported saves, manual deposit order or second runtime were used.
No emulator defect was established.

Before adoption, predecessor worker PIDs were absent and the registry recorded
outer wait 143, unknown sender, empty final and no result. Exact native argv
matched launch/ready; actual-wait, completion and native receipt were absent.
Its surviving serial client was still advancing requests 5–8. The adopter
waited for all eight complete replies and that client's exit before publishing
request 9. Nothing was duplicated. Startup used batch 10000 / tick 2000 /
repaint 10, four sequential world advances of 800, then tick 1 for 1600 batches
to drain input, then tick 50. Individual steps stayed <=32. Atomic publication,
exactly-once claims, independent finite left/right/key release under a stalled
driver, production trace diagnostics and focused control-session checks had
passed; unchanged helpers matched their pinned hashes at adoption.

All 23 full captures were personally inspected. Quit was request 16, after
15 complete request replies. Runtime exit/close 0, both EOFs, release helper 0,
native driver 0 with no leaks; launcher retained actual supervisor wait 0,
task TMP was removed and all five PIDs were absent. The launcher's own exit
status has no retained parent wait and remains unknown. Tested Git, binary
diffs, loaded-input/module/media hashes, original request/reply journal and
recovery recipe remain in the adopted run; adoption gates, selected new
captures and reconciliation are in the live-lumber run. Earlier food, house
and training evidence remains separate.

## Ordinary Town Center villager production verified (2026-11-30)

One fresh registered original `aoe1` process, explicit **Homelands**, in
`scratch/runs/20261130-aoe1-training-recovery`: select the Town Center at
(297,183), **Hatti Town Center 600/600**, hover (130,405): enabled
**Create Villager (C) (Food: 50)**. Ordinary click queues one villager.
Captures 29–32 and their command replies show food **300 -> 250**, production
**0% -> 47% -> completed**, and three initial villagers becoming four.
Select the new unit at (360,183): **Hatti Villager 25/25** (capture 33).
Ordinary right-click (420,250) moves it southeast; captures 34–35 show it
selected at about (407,224), durable across another 128 batches, with food 250.

The small food digits were initially misread as 100, prompting ordinary
Restart, a finer tick-1 observation, and ordinary Stop to cancel/refund that
second attempt. No production prerequisite was disabled. The first attempt
also completed and moved a new villager (captures 10–16). The final attempt
is the complete debit/progress/population/move chain. Read-only host `eval`
found a unique float resource signature; same-process guest address
`0x08529420` held food 300 before the final click and 250 after it; wood at
the next float stayed 250. Offset +44 changed **3 -> 4** only at completion,
corroborating the visible unit count. These addresses are observations of
this process, not reusable pointers. No guest-memory writes, cheats, seeded
state, imported saves, or additional game process were used. Earlier food-run
claims below remain their own recorded evidence; this run does not
revalidate their resource digits. No emulator defect was established.

Startup reused batch 10000 / tick 2000 / repaint 10, individual steps <=32.
World transition was four sequential 800-batch requests, then tick-ms:1 for
1600 batches, then tick-ms:50. Every client request completed; none was
duplicated. Offline atomic exclusive-writer exactly-once publication,
independent finite left/right/key UP under a stalled driver, production
input-state trace/exit gate, and focused control-session checks passed.
All 35 full captures were personally inspected. Detached finite launcher
retained actual supervisor wait **0**; runtime exit/close **0**, both EOFs,
release helper **0**, native driver **0**, no leaks, all recorded PIDs absent,
task TMP removed. Earlier house 20:04:37 and training 20:12:21 SIGTERM senders
remain **UNKNOWN**; no stale endpoints were contacted.

## Ordinary villager house construction verified (2026-11-30)

Registered original `aoe1`, explicit **Homelands**, one native-supervised
process in `scratch/runs/20261130-aoe1-house-recovery`: selected **Hatti
Villager 25/25** at (340,220), basic Build (130,405), enabled **Build House
(T) (Wood: 30)**. Starting wood was **250**. Click the House icon at
(130,405), then move to clear land at (440,235): capture 11 shows the house
preview with wood still 250. Ordinary placement there debits **250 -> 220**,
changes the selected unit to **Builder**, and leaves a foundation (captures
12–13). By batch 16374 the completed house is visible; selecting it at
(421,235) and advancing to batch 16504 shows **Hatti House 75/75**, with wood
still 220 (capture 15, named `15-foundation-selected.png` before its contents
were known). This proves persistence across 130 further batches and a new
selection; no longer redraw/reload durability check was completed. No alternate
scenario, guest-memory writes, cheats, seeded state or imported save was needed.

Reuse the food run's explicit Homelands menu route below. Startup remained
batch 10000 / tick 2000 / repaint 10, all individual steps <=32; the world
transition used 3200 batches, then host `tick-ms:1` for 1600 batches to drain
input, then `tick-ms:50`. That long transition exceeded the request client's
65-second wait, although the original driver continued acknowledging bounded
steps and eventually published its complete reply. No request was duplicated;
later gameplay requests used smaller advances. Prefer smaller world-transition
requests so each client's actual wait can finish.

After the final selected-house capture, launcher and native supervisor received
**SIGTERM at 20:04:37 UTC, sender UNKNOWN**. The intended additional 512-batch
and menu-redraw check was refused locally before request publication because
the scope was already closed. Runtime exit/close was 0 with both EOFs; release
helper received SIGTERM; native driver exited 1, receipt says `supervisor
SIGTERM`, no leaks. Actual launcher/supervisor waits, absent owned PIDs and
removed task TMP are retained. Earlier unknown cancellations remain unknown.
All 15 full captures were personally inspected. Offline atomic exactly-once
publication, independent left/right/key UP with stalled driver, production
input-state trace/exit gate and focused control-session checks passed before
the single fresh original. No emulator defect or code change was established.

## Ordinary villager food gathering/deposit verified (2026-11-30)

Registered `aoe1`, original media, one native-supervised CLI process in
`scratch/runs/20261130-aoe1-world-food-continuation`: ordinary campaign menus,
explicit **Homelands** selection, selected **Hatti Villager 25/25**, western
**Gazelle 8/8, food 150**, right-click hunting, selected **Hunter** carrying
7 then 10 food, and global food **100 -> 110 -> 120**. Food 120 persists
after returning the selected hunter to the Town Center and another 256 batches;
the final selected-unit panel has no carried-food icon. No guest-memory writes,
cheats, imported saves or seeded gameplay were used. Full captures 27–45 and
the exact command/reply journal retain the ordinary route and targeting errors.

The bounded startup used batch 10000, tick 2000 ms, repaint every 10, and
individual control steps <=32. Do not treat the first WORLD frame as proof
that mouse input has been consumed: with these clock settings the first
selection remained queued while the world advanced to enemy attacks. The
existing `tick-ms:1` host control let the queue drain; `tick-ms:50` was used
for subsequent menus and the successful Homelands gameplay. These are host
clock controls, not guest-state modifications. The process first visited
Battle of Kadesh, used ordinary Restart, then Quit Game -> Yes -> Aftermath
Close -> Summary Close -> Campaign. Click **Homelands (90,240)** explicitly
before campaign OK (190,455); the earlier route without scenario selection
had entered Battle of Kadesh. Briefing OK is (560,465). Identify the resource
through its selection panel: the initial apparent animal in Kadesh was the
cursor, and the red object at Homelands' center was part of the Town Center.

The successful run used the default pure-JS raster canvas. The old Skia comment
in `test/test-aoe-menu.js` is historical, not evidence of a current leak. Runtime
and release helper closed 0, both runtime EOFs were retained, and the native
receipt records driver 0 with no leaks. The outer launcher returned 143 with
unknown sender and no supervisor-wait file; this limitation remains explicit.
The earlier bounded-transition run's cancellation also remains unknown. No
emulator defect was established and no emulator code was changed.

### Earlier main-menu baseline

```sh
node test/run.js --app=aoe1 --quiet-api --max-batches=60000 --max-seconds=90 \
  --no-close --png=/tmp/aoe1.png
```

Measured 2026-09-20 on `main`: 60000 batches in 16.5s, 225,722 API calls, and
the capture is the full animated title screen with Single Player / Multiplayer /
Help / Scenario Builder / Exit. Two runs at 30000 batches produced a
byte-identical PNG, so the route is deterministic and usable as an A/B oracle.
`test/test-aoe-menu.js` drives it further, to gameplay and the in-game menu.

## "Could not initialize graphics system" — solved, do not re-investigate

That message box is **not** a DirectDraw problem, and chasing it through the
DirectDraw handlers is a dead end that has now cost two sessions. It was root
caused and fixed in **501e4133** (2026-09-19), pinned by
`test/test-virtual-free-mapped-view.js`.

The cause: AoE memory-maps its `.drs` archives and its allocator hands
**unaligned interior pointers into those views** to a "decommit these bytes"
helper, which calls `VirtualFree(ptr, size, MEM_DECOMMIT)`. On Windows a view is
released with `UnmapViewOfFile` and `VirtualFree` on one fails with
`ERROR_INVALID_ADDRESS` without touching a byte. Here it reached
`$virtual_map_decommit_zero`, which zeroed the interface shapes straight out of
the mapped `Interfac.drs`; the shape count then read 0 and the game blamed the
video card. Measured example from that dig: `0x7de5d197` size `0x183e`, inside
the guest `0x7d1b0000` view.

**The misleading trail.** Every address a trace shows just before the bail sits
in this allocator, and none of them is what it looks like:

| VA | What it actually is |
|---|---|
| `0x0046e810` | file-mapping wrapper — `CreateFileMappingA` at `+0x83` (ret `0x46e893`), `MapViewOfFile` at `+0xbb` (ret `0x46e8cb`) |
| `0x0046e69e`, `0x0046e7a0` | neighbouring allocator helpers. A trace hit here reads as "registry", it is the archive mapper |
| `0x0046ebb0` | arena/view list walk: for each node, `[esi]` vs `ebp` over a `0xc`-byte stride, `0` on miss. Only caller is `0x0046ecdf` |
| `0x0046ef00` | the decommit wrapper: `VirtualFree(ecx, eax, MEM_DECOMMIT)` through `[0x7735c0]`. Two callers, `0x00499ac9` and `0x00499af2` |
| `0x00499820` | the allocator body that owns both those calls — the "guest code at `0x00499a13`" a failing trace reports |

So a report of the form "registry op at `0x46e7f3`, guest code at `0x499a13` and
`0x46ec22`, then `LoadStringA` → `MessageBoxA`" is describing the *fixed* bug,
not a new one. Re-check the emulator build before digging.

The message text itself lives in the UTF-16 string table at `0x00785666`
(length word `0x6f`, text from `0x00785668`)
("Could not initialize graphics system. Make sure that your video card and
driver are compatible with DirectDraw."), next to the sound and communications
variants — `tools/parse-rsrc.js` truncates its dump, `tools/dump_va.js
<exe> 0x00785560 640` shows the block.

## Startup API profile (`--trace-api`, current build)

Roughly, by API call index:

- **#79–#96** — four `CreateFileMappingA`/`MapViewOfFile` pairs: the `.drs`
  archives (Interfac, Graphics, Border, Terrain). All succeed.
- **#253–#259** — `DirectDrawCreate`, `SetCooperativeLevel(0x11)`,
  `SetDisplayMode(800, 600, 8)`.
- **#333** — the first `IDirectDrawSurface_Blt`. This is where the old abort
  landed ("roughly 334 API calls in"); a healthy run walks straight past it into
  `HeapFree` traffic and then font `LoadStringA`s (ids 101–130, Copperplate
  Gothic Light / Comic Sans MS / Arial — the TTFs `lib/apps.js` mounts).
- **#479 onward** — `IDirectSound_SetCooperativeLevel`, then the menu's
  `SetEntries`/`Blt`/`timeGetTime` loop.

No DirectDraw call fails anywhere in this sequence.

## Invisible in-game cursor: wrong DDERR_NOCLIPPERATTACHED (fixed 2026-10-06)

On the menus AoE uses the system arrow (`SetCursor(IDC_ARROW)`). In
gameplay it switches to a software cursor: `SetCursor(NULL)`, a NULL class
cursor, and a 64x48 colour-keyed sprite surface. Each frame it saves the
render surface under the pointer (`Blt save <- render`, at `0x44def8`), then
calls `IDirectDrawSurface::GetClipper` (`0x44df71`) and treats exactly
`DDERR_NOCLIPPERATTACHED` (0x88760238) as "no clipper". Any other failure
stores the HRESULT and returns **without drawing the cursor**. Our
`GetClipper` (and `SetClipper(NULL)` with no clipper) answered 0x887600FF,
which is DDERR_NOTFOUND (255), so the pointer never reached the render
surface. Only the WM_MOUSEMOVE path's direct `BltFast` onto the primary
showed it, and the next present erased that. The fix is the constant;
`test/test-directdraw-surface-clipper.js` now pins 0x88760238.

How it was found: `--trace-dx` over a gameplay window shows the per-frame
`save -> present -> restore` with nothing drawn between, and the code after
the save `Blt` names the HRESULT it accepts. `--dx-slot=4 --png=` captures the
primary; the default `--png` of this app is not the surface the cursor lands
on.

## LAN multiplayer over the virtual LAN (works 2026-10-06)

`test/test-aoe1-vlan-gameplay.js` (heavy, run on a boat): seat 10.0.0.1 creates
a TCP/IP game, seat 10.0.0.2 shows games, joins, and both Multiplayer Game
lobbies list Host and Guest. Evidence `scratch/runs/20261006T1525Z-aoe1-w4-vlan`.

- **Route.** Escape skips each intro video; title buttons are Single Player
  (320,198) and Multiplayer (320,248). Multiplayer Connection: name field
  (320,108), the provider list's first row "Internet TCP/IP Connection For
  DirectPlay" (320,199), OK (190,455). Multiplayer Games: Show Games (320,384),
  first game row (320,120, reads "Game (Host) (1/8)"), Join (110,455), Create
  (320,455) → Create Game dialog, Game Name (320,244), OK (240,304).
- **Hover, not position.** AoE acts on its own hover state: a click with no
  `mousemove` onto the button first lands on whatever button was last
  highlighted. A queued click that arrives during the intro is replayed on the
  title as "Single Player" — which is why the old menu scripts open the Single
  Player menu whatever coordinate they click.
- **DirectPlay surface.** `DirectPlayCreate` + QI to IDirectPlay3A (no lobby
  launch): `Open(CREATE|JOIN)`, `CreatePlayer`, `GetPlayerCaps`, `GetCaps`
  (two calls), `GetSessionDesc` (size probe then fill), `GetPlayerName`,
  `EnumSessions` (synchronous, timed), `Send`/`Receive` (12-byte lobby
  messages) and `SetPlayerData(DPSET_GUARANTEED)` of a 0x2e4-byte lobby record
  on every lobby change. **That record is the lobby**: until the provider
  carried it (dpl/1 `PLAYER_DATA`, 2026-10-06) the guest joined at the
  DirectPlay level, exchanged three messages and gave up with "Unable to join
  game."
- **Headless clock.** Both seats need `--real-ticks` (the join waits in guest
  time), and on the wall clock the intro videos run their real length — so the
  test waits for each screen in a capture rather than a batch count.

## Fast gameplay route, control response, frame counter (2026-10-10)

At `--batch-size=200000 --tick-ms-per-batch=50` the single-player campaign
reaches gameplay by batch 1520. That is 25x fewer batches than
`test-aoe-menu.js`'s 10000-block / 2000 ms route.

```
600:click:320:200   Single Player      700:click:320:190   Campaign
800:  type AOE (keydown/keypress/keyup per letter), 820: Enter
920:click:190:455   Campaign OK (Armies at War / Bronze Age Art of War)
1120:click:560:465  briefing OK        -> gameplay by 1520
1520:click:293:160  select the priest  1540:rclick:460:260  move it
```

Clicking the priest selects it (white diamond, health bar, command panel:
Egyptian Priest 25/25). A right-click on open ground walks it there. Two
`--input` runs are byte-identical. An interactive `--control --frozen` session
along the same route lands a few pixels differently, because control-mode
input is a different execution, as usual.

**Frame counter.** One rendered frame is one `IDirectDrawSurface_Blt` onto
surface `0x08011020`, returning to `0x0043bccc`. The cursor's save / present /
restore Blts (`0x44defb`, `0x44e05a`, `0x44e159`) come once per frame too. Over
batches 1540-2140 (29.85 guest-s) there are 84 of each. `--present-distinct`
says 235, because each of the 149 `IDirectDrawPalette_SetEntries` palette-cycle
updates also presents. Only 78 presents change the picture, all within the 84
frames: a palette present leaves the 8bpp bytes alone. **For AoE, do not quote
present counts as frames.**

**The headless frame rate is not the game's.** AoE busy-polls between frames:
over the run it makes 3.3M `timeGetTime`, 1.9M `GetForegroundWindow`, 1.3M
`GetCursorPos` and 1.3M `GetAsyncKeyState` calls, and 91% of batches spend
their whole budget. Raising the budget per 50 ms batch gives *fewer* frames:
84 at 200k blocks, 76 at 400k, 52 at 800k. So the 2.8 frames per guest-second
here is a property of these settings, unlike Diablo's fixed 20 Hz. A real FPS
needs a real-clock (browser) count of the `0x43bccc` Blt.
Evidence: `scratch/runs/20261010T0430Z-aoe1-control-frames`.

## Saved games and the player file (2026-11-15)

Measured with `--trace-fs` on the control route above
(`scratch/runs/20261115-aoe-saves`). The working directory is `C:\` (the exe
dir); every path below is relative to it.

- **Save** (F10 -> Save, type a name, OK): `CreateFile("savegame\NAME.gam",
  GENERIC_WRITE, CREATE_ALWAYS)` then three `WriteFile`s. An early Homelands
  save is 139,057 bytes. The Save dialog first probes `FindFirstFile
  ("savegame\*.gam")`. Nothing else is written: no registry value, no INI.
- **Load** (F10 -> Load, or Single Player -> Saved Game): the same
  `FindFirstFile("savegame\*.gam")` lists names, then the chosen `.gam` is
  read back. Loading in the same session, and in a second run started with
  `--import-saves`, both restore the saved frame byte-identically.
- **Player list / campaign progress**: `game%d.nfo` (`game0.nfo`). Read at
  startup (`FindFirstFile` + `CreateFile`), **written only on Exit** from the
  main menu (`CREATE_ALWAYS`, 12 bytes with no players), along with a rewrite of
  the shipped `scenario\scenario.inf`. A player typed into Select Player lives
  in memory until then.
- Also written, all scratch: `c:\aoedoppl.txt` and `c:\aoewvlog.txt` (debug
  logs), `C:\WINDOWS\TEMP\temp*.tmp` / `temp_airules0.tmp` /
  `temp_buildlist0.tmp` (AI scratch). `Aoe.ply` at the root is a shipped AI
  play file, not a player profile. The only registry key is
  `HKCU\Software\Microsoft\Games\AOE Trial\1.00` (`Rollover Text`).

`lib/apps.js` therefore persists `c:\savegame\*.gam` and `c:\game*.nfo`
through IndexedDB; `test/test-aoe1-save-persistence.js` pins it.

**Crash on the way back to the menu (fixed 2026-11-16).** Campaign game ->
F10 -> Quit Game -> Yes -> Close (Achievements) -> Cancel (Campaign) ->
Cancel (Select Player) trapped with opcode `0x6c` at `0x083f1140`:
`0x004571f6 call [eax+0x24]` dispatched through `[edi+0x40]`, an object whose
vtable word is a heap address. The trigger is the New Name dialog closed with
Enter earlier in the session (every reported route typed a name that way).

- The panel system is the object at `0x5f5110`; `0x4079d0` returns its
  current panel `[0x5f511c]`, and WM_PAINT (`0x41b4f5`) draws it through
  vtable `+0x54` = `0x457180`, which calls `[this+0x40]->vfunc+0x24` (the
  parent) when `parent+0x7c` is set.
- With no player on file, Campaign pops the **New Name Dialog** (ctor
  `0x48cb50`, vtable `0x53c298`, 500x230 at 150,185, parent = the Single
  Player Menu panel). Its EDIT is a native control the game subclasses; the
  subclass handles Enter itself: it reads the name, builds Select Player, and
  fades the palette (`IDirectDrawPalette_SetEntries` + `timeGetTime` loop at
  `0x41d551..0x41d6e3`), then deletes the dialog.
- The renderer sent that WM_KEYDOWN straight into the subclass with
  `send_message`, a bounded nested run; the fade outlived its 64 rounds
  (`[sync] ABANDONED wndproc hwnd=0x10003 msg=0x100 wParam=0xd at
  0x0041d551`), so the dialog was never deleted. Starting the game freed the
  Single Player Menu (`0x00519417` writes the free-list link into its
  vtable word), and Cancel on Select Player made the orphaned dialog current
  again; its first paint called through the freed parent.
- Fix: `lib/renderer-input.js` queues keys for an EDIT whose wndproc slot
  holds an x86 subclass, so the game dispatches Enter from its own
  GetMessage loop as on Windows (Threads mode already did).
  `test/test-edit-subclass-key-queue.js`; route and captures in
  `scratch/runs/20261116-aoe-fixes`.

## Soundtrack stopped after one track: MM_MCINOTIFY (fixed 2026-11-18)

- Music is MCI `sequencer` playing `C:\sound\open.mid` (menu), then
  `music1.mid`, `music2.mid`, ... in game; every `MCI_PLAY` carries
  `MCI_NOTIFY` with dwCallback `0x10001` (main window).
- The game counts outstanding notifies in `[obj+0x24c]`: `+1` after each
  successful notify play (`0x45410e`, `0x4541c1`, `0x4543be`). Its
  `MM_MCINOTIFY` case (`cmp eax,0x3b9` at `0x454704` → `0x454739`)
  decrements on **any** status and calls the next-track function `0x454790`
  only when the count reaches 0 (`0x454762`).
- Starting a scenario `MCI_STOP`s `open.mid` mid-play. We dropped that
  notify and only cdaudio ever posted any, so the count stuck at 1 and
  music1's end did nothing. Windows posts ABORTED on stop/close and
  SUPERSEDED on a replacing notify play; `lib/host-audio.js` does too now,
  plus SUCCESSFUL at end of play (c43232518,
  `test/test-mci-sequencer-notify.js`, run `20261118-aoe-mci-notify`).
- At 16 ms ticks music1 lasts ~11k steps; `ctl cmd tick-ms:50` after the
  scenario starts reaches music2 in ~3.5k.

## Ruled out

- **VFS / `MapViewOfFile`.** Every `.drs` opens (`CreateFileA` → `h:0x700000xx`)
  and both mapping calls succeed. Any note saying "AoE VFS-blocked" or "stuck in
  MapViewOfFile" is stale (retired 2026-09-16).
- **A failing DirectDraw handler.** `CreateSurface`, `GetSurfaceDesc`, `Blt`,
  `SetClipper`, `GetCaps` and the palette calls all return success.
- **A guest acceptability check on a value we return.** The 2026-09-20 session
  looked for one on the theory that the abort was still live; it is not. The
  guest never reaches the bail on the current build.

## Related

- `docs/re-notes/aoe2-trial.md` — the sequel's trial, a separate binary.
- `test/test-aoe-menu.js`, `test/test-aoe2-span-prefix.js`,
  `test/test-virtual-free-mapped-view.js`.

## Benchmark gameplay route (branch clock, 2026-11-30)

Route `aoe1` in `scratch/runs/20261130-bench-more-apps/routes/rtb.json` (all inputs are there). Args: `--app=aoe1 --batch-size=200000 --tick-ms-per-batch=50` plus `--branch-clock --quiet-api --stuck-after=0 --no-close --max-batches=2000`, window 1400:2000.
Inputs: menu clicks at 600/700, type "AOE" + Enter at 800-822, campaign OK 920 (190,455), briefing OK 1120 (560,465), drag-select 90,110 to 270,300 at 1300-1315, right-click moves at 1340 (560,200), 1600 (150,250), 1800 (450,150).
Frames: 1405 selected Egyptian cavalry/infantry moving right on grass; 1700 marching left; 1940/end moving up-right; HUD visible throughout.
Box CPU (i9-13900): window 32.2 s user, run ~49 s. Exact D vs D2 (2026110 API calls). **Not exact** under `--uop-opt=0xffdb7` or `0x6ffdb7 --no-fpu-direct`: they diverge during the campaign load/briefing between batches 1000 and 1050 (different within-batch stop point, different `timeGetTime` values). Avoid long keyboard scrolls into fog (168 s for 3000 batches).

Follow-up (2026-11-30 sweep): the route is **not deterministic even at the defaults**.
Over 4 rounds on the box, plain D ended with 1179415 API calls three times and
2026110 once, and `--no-fpu-direct` once gave 8216990. Under `--branch-clock`,
`--no-uop` and mask 0 already stop batch 1 at different instructions
(0x0041d551 vs 0x0043c124), and single `--uop-opt` bits 0x2, 0x20, 0x800,
0x8000, 0x20000 and 0x40000 each move a batch stop by batch 1100 (0x2 first, at
batch 476 vs 482: the GetMessage loop at 0x418727/0x418732). The API trace
through batch 490 is identical; only the stop point moves. So on AoE the branch
clock is not tier-exact, and this route is unusable for A/B timing. Logs:
box `~/wa-bench/more/aoe1div/`.

Root cause of the batch-1 split (fixed 2026-11-30, branch fix/merge-aoe1): the
span-builder prologue at exe+0x49dd20 (called once per span row via
0x43d0ac) is matched by H438 `$th_aoe_span_prefix`, which executes the whole
0x6b-byte clip prefix -- seven interior Jccs plus the final `jnz` -- and used to
charge the branch clock for none of the interior ones. The uop tier compiles
the same entry from x86 and charges every Jcc, so the guest clock depended on
which tier owned the head. Pinned at `--batch-size=1`: before the fix
`--no-uop` ran 0x49dd20 -> 0x49dd8b in one batch (handler hist: one H438),
mask 0 stopped at 0x49dd33, 0x49dd3c, 0x49dd56, 0x49dd61, 0x49dd6c, 0x49dd74,
0x49dd7e, 0x49dd8b; `--no-aoe-span` reproduces mask 0. Now `$aoe_span_bc_jcc`
charges each interior Jcc under `--branch-clock` and stops at its successor
with that point's x86 state (pre-swap x0/x1, CMP flags) when the budget is
gone; `test/test-aoe2-span-prefix.js` checks folded == ordinary for every
budget 1..8 on AoE I and II. After it, `--no-uop` and mask 0 agree for 60000
batches at `--batch-size=1` and for the route's first 481 batches.
Evidence: `scratch/runs/20261130-merge-stack/aoe1/`.

Still open: the route's next split is batch 482 (485 with the pinned file
times below), mask 0 stopping at 0x418732
(the `call [GetMessageA]` after four pushes, not a branch) where `--no-uop`
does not -- a uop program exit at a non-branch point, the same place the 0x2
bit moved before.

Run-to-run nondeterminism (plain runs 1179415 vs 2026110 API calls; at
`--uop-opt=0x6ffdb7` about one run in three stopping batch 11 at 0x0049a55b or
0x0051b351 instead of 0x0049a4ff) was a host wall-clock leak through **file
times**. `lib/filesystem.js` stamped every VFS entry that had no times with
`Date.now()` when it was mounted, first enumerated or written. AoE's startup
FindFirstFile/FindNextFile walk reaches `arial.ttf` in batch 1, and the
WIN32_FIND_DATA written for it carried a FILETIME of whenever that run got
there (two runs: 0x01dd80ff7de68ca0 vs 0x01dd80ff89bdb530, 19.9 s apart).
`--trace-host` and `--crossing-census` could not see it: the import's
arguments and return value (1) are identical, only the bytes it writes differ.
Found with `tools/wasm-replay.js` recordings: the SNAP at batch 1 is
byte-identical between a normal and a deviant run, a replay of the deviant log
reproduces the deviant registers every time (4/4), and the first differing
event between a normal and a deviant log is that `fs_find_next_file` MEM write
(`scratch/runs/20261130-merge-stack/aoe1/scripts/warp-diff.js`, `snap-diff.js`).
Fix: the VFS stamps from `vfs.fileClock`, which `createFilesystemImports`
binds to the process's guest calendar (`ctx.calendarClock`: pinned origin plus
guest time in the CLI, `Date.now()` plus any SetSystemTime offset in the
browser); `test/test-vfs-file-clock.js`. The engine was never nondeterministic.
The earlier note here (deviants with identical host returns, internal counters
moving at batch 6) was this same leak. After the fix, 2000-batch route runs on
the laptop: defaults 4/4 identical (1158163 API calls, eip-hash b8f59d460506),
`--uop-opt=0x6ffdb7` 4/4 identical (1327267, 2cd1c58128ee); before it the
0x6ffdb7 arm gave two eip-hashes in four runs and 2 of 6 short runs deviated.

### Branch-clock exactness closed (2026-12-01, branch fix/branch-clock-exact)

The route is now tier-exact under `--branch-clock`. On the laptop, the full
2000-batch route gives identical results for `--no-uop`, `--uop-opt=0` and the
default mask: 1921699 API calls, API histogram sha 21293a7f9b6a, end PNG
7253057be332, and every per-batch EIP line the same. `--no-aoe-fill` with uop
on and with `--no-uop` gives the same numbers. Evidence is in
`scratch/runs/20261201-branch-clock-exact/` (`i1/route2000-fix.txt`,
`i2/route2000-nofill.txt`).

Two splits were fixed:

- **Batch 482/485, mask 0 at 0x418732.** GetMessageA parked (yield 7) with EIP
  untouched. That EIP is the first instruction of whichever block made the call:
  the `call [GetMessageA]` itself after a uop program's ICHK exit, the loop head
  0x418727 in threaded code. `$win32_dispatch` now parks a newly started message
  wait on its thunk, as the other parked handlers do. Test:
  `test/test-getmessage-park-eip.js`.
- **Batch 820 (mask 0) and 931 (default): the CRT small-block-heap scan at
  0x51e48b.** `mov eax,[edi] / cmp eax,ebx / jl / cmp [edi+4],ebx / jbe ... /
  add edi,8 / add esi,0x1000 / cmp edi,ebp / jb`. `$run` recognises it
  (`$sbh_eip_a/b`), and `$fast_msvc_sbh_scan` walks every descriptor natively.
  The scan billed no blocks at all, so `--no-uop` ran a whole walk on one unit,
  while the uop program (which owns the head once it is hot) charged every
  branch.
  - Found with per-unit stop points from the batch-984 state (`kstep.js`; note
    that `B:set-batch-size:k` applies to batch B itself). At k=36, `--no-uop`
    stopped at 0x51e496 (allocate) and mask 0 at 0x51e491. The x86 truth is
    0x51e491: the jl at 0x51e48f is the 36th branch.
  - The scan now bills each block entry after the first and stops at A/B/C
    entries (+0/+0x06/+0x21) in the threaded state: EAX holds the last
    descriptor and the flags are the last CMP. It also writes EAX on the
    loop-done exit, where it used to leave it stale.
  - Test: `test/test-sbh-scan-branch-clock.js` (native vs a 39 D8 spelling the
    matcher rejects, plus a JS unit model, both clocks).

`--no-aoe-fill` had no effect on AoE I. Its split was AoE II's H437 fold, which
had been dead since cb04ff94f because the decoder emits H467 for `mov
edi,[esi+0x408]` and the matcher accepted only H345. The matcher now accepts
both. Two things were checked with this live again:
`test/test-aoe-grid-fill-branch-clock.js` compares folded and ordinary for
every budget, and `test/test-aoe-grid-fill-run.js` was fixed to read the
sparse-window row through `guest_read8`.

### Branch-clock-exact perf (2026-12-01, box fast-near-3tb-1)

Measured base 5f3979a32 against dd81647df. Setup: fixed batches, user CPU of
the gameplay `--cpu-window`, n=6, interleaved and rotated, one run per pinned
CPU. B2 (base again) is the null arm. Evidence is in
`scratch/runs/20261201-branch-clock-exact/perf/box-out/`: `sweep*-paired.json`
plus the results.jsonl in each sweep directory.

| route | `--branch-clock` Δ (null) | block clock Δ (null) |
|---|---|---|
| StarCraft (merge-stack) | +0.19% (±0.51), exact | -0.29% (±1.89), exact |
| AoE II (H437 fold fires) | +0.04% (±0.38), exact | +1.20% (±0.45), different work |
| AoE I (merge-stack) | +30.5% (±0.29), different work | +318% (±2.07), different work |

On "different work": the guest does different work in the head arm, so these
rows are not timings of the same work.

- **AoE I's increase is not slower code. It is the corrected scan clock.**
  - Variants isolate it to the SBH billing: base plus only that hunk reproduces
    head. Base plus head's EAX/flags exit stores, without the billing,
    reproduces base exactly.
  - With the native scan disabled (BX/HX: ordinary x86 for the loop), base and
    head both produce head's output: branch-clock png 7253057b, block-clock API
    count 7971750. So head is what x86 does, and base's free scan was the
    deviation.
  - At equal work, HX is +4.7% slower than head, so the native scan still pays.
  - Fixed-work SBH microbench, x64: 1.99 ns/descriptor (base) vs 1.86 (head).
  - What changes is the phase the window measures.
    - On the block clock, head calls `timeSetEvent(50,10,0x43edf0)`, the start
      of the game timer, inside the 2000-batch route. Base gets there only at
      API #1723292, which is past its route total of 1399995.
    - So head's window is in-game polling and frames: about 6x timeGetTime,
      PeekMessage and GetAsyncKeyState, 514.7M blocks against 233.6M.
  - The merge-stack aoe1 numbers before this branch were measured on the free
    scan. Re-baseline aoe1 at this head.
- **AoE II block clock +1.2%** has the same cause class. API calls are +1.07%
  (745871 vs 737990) and the end frame is the same.
  - `--no-aoe-fill` puts it back to base exactly: +0.04%.
  - With `--no-uop`, base, head and head without the fold are identical
    (777445 API). So the fold matches threaded x86. The difference is that the
    uop program, which owns the loop when the fold is dead, spends the block
    clock differently.
  - A scratch probe of `test/test-aoe-grid-fill-branch-clock.js` at
    branch_clock 0 (33 budgets, end up to 400) also found folded == ordinary.
  - The block clock is not tier-exact by design; the branch clock is.
- Native code, from `tools/wasm-native.js`, V8 16.0.140 / SM 162 on x64 and
  V8 15.4.49 / SM 155 on arm64, captures in
  `scratch/runs/20261201-branch-clock-exact/native/`.
  - `$win32_dispatch` adds the park check: one branch and about 16-20
    instructions, a cmp/ccmp chain on V8 and setcc+and on SM, with no new
    spills. SM grows +119 B (x64) / +132 B (arm64). V8 grows ~700 B with 11
    more calls in the function; that was not traced to a source line.
  - `$fast_msvc_sbh_scan` grows +64-94 B (SM) and ~+512-576 B (V8) for the
    per-entry budget check. The microbench above shows no slowdown from it.

2026-12-04: [Homelands completed Granary and perf capture limits](aoe1-granary-completion-20261204.md): ordinary exact-module restore, selected Granary 350/350 HP at 2386 and 2451, playable snapshot 2452; runtime and perf limits are recorded in the dated note.
2026-12-04: [Completed Granary food-delivery continuation and resource/perf boundary](aoe1-granary-food-delivery-20261204.md): exact playable2452 restore admitted; disk guards closed villager selection and distinct source-seed calibration, food delivery and strict10s remain unverified.

2026-12-05: [Food-action checkpoint recovery and exclusive-budget timeout](aoe1-food-action-20261205T001430.md): retained2452 container/module/all129media pass offline; final500s budget-lock wait expired before guest admission, so no new gathering, delivery, stock increase or save. Preparation only; prior WARP scopes remain closed.

2026-12-05: [Ordinary food delivery and new S3685 normal restore](aoe1-food-delivery-20261205T003731.md): Hunter carries1 then5; Granary order retains5, Town Center order deposits food300to305. New S3685 normal19part/twoinstance restore+1 retains food305/Granary350of350; Granary delivery remains unverified.

2026-12-05: [Completed Storage Pit, authentic save reload and S4475 normal restore](aoe1-progress-20261205T0123.md): one original Build action spends wood130to10 and completes StoragePit350/350, food305 retained. Native AOE0123.gam save/UIreload passes; new S4475 normal19part/twoinstance restore+5 retains the completed Pit and stocks.

2026-12-05: [One new villager, authentic save reload and S5084 normal restore](aoe1-progress-20261205T0150.md): original Town Center Create Villager spends food305to255 and completes selected Hatti Villager25/25, wood10 retained. Authentic AOE0123AOE0150.gam ordinary Save/Load passes; new S5084 normal19part/twoinstance restore+5to5089 visually retains the unit and stocks. Initial short-restore admission expired preguest; no failed restore was retried.

2026-12-05: [Corrected DirectInput complete WARP and exact normal restore](aoe-corrected-input-gameplay-recording-20261205.md): two complete 8.00/8.05 guest-second logs pass strict FULL V8/SM, all512MiB/allglobals/twoinstances/bothends; S6402 normal restore PNG/memory/globals exact. Hunter selection/movement reviewed but food255/carry1 unchanged, so useful outcome unproved and canonical useful-gameplay acceptance excluded; CPU_NULL.

2026-12-05: [Hunter panel correction and useful ordinary wood gathering](aoe-hunter-food-delivery-cause-20261205.md): prior Hunter1 is the weapon statistic, not carried food; confirmed same-player Town Center and Tree Forest, selected Hunter becomes Woodcutter carrying9 then10, quiet S6988 saved. Food255to256 is not attributed to that worker. One normal original quit0/bothEOF/native0; no proved emulator defect or new WARP (disk headroom), old strict technical captures unchanged and excluded from representative useful-action acceptance.

2026-12-05: [Selected Woodcutter delivery from normal S6988 restore](aoe-woodcutter-delivery-gameplay-20261205.md): same selected worker carries10 beside confirmed Hatti Town Center at7018, carried row disappears and wood41to51 at7023. One original normal restore/quit0/native0/bothEOF, no fix or new WARP; prior captures/checkpoints preserved.

2026-12-05: [Villager training inspection interrupted](aoe-villager-training-progression-20261205.md): one exact normal S6988 restore confirms Hatti TownCenter600/600 and CreateVillagerFood50 tooltip; incoming supervisor SIGTERM after92s, senderUNKNOWN, closes scope before training order. No new unit/population/capacity outcome or emulator defect; native0/bothEOF, no stale contact/retry, all owned PIDs absent.

## Fresh ordinary Homelands first movement (2026-12-11)

Evidence: `scratch/runs/aoe1-current-first-unit-runtime-fix-20261211T3600/`.
All 129 registered files matched bytes streamed from the retained original
`MSAoE.exe`; installer/executable SHA-1 pins above also match. Nothing was
downloaded or reinstalled. Historical notes supplied route text only.

The old registered 5,000 blocks/s CPU leaves the original 50ms USER timer
continually due. In `diagnostic2`, batches 9402–10002 retire exactly 600,000
blocks, charging 120,000ms with zero idle charges. All 2,076 GetMessageA
returns in that window dispatch timer 1 to HWND 0x10001, thread 1. The exact
ordinary DOWN/UP remain queued; native hover remains pending and unpolled.
`aoe1` now registers 5,000,000 blocks/s. Every block stays charged; USER timer
periods, deadlines, callbacks, input FIFO and native hover completion remain
unchanged. Authored interpreted x86/public USER timer tests fail at the old
registered default and pass after the change, including unchanged due-time
and cancellation controls. Existing service-clock and protected deferred
consumer/hover controls pass. Node 24.18.1 locked full build and LoadPE caller
gate pass.

Fresh `original` uses the registered app/default service clock, cooperative
software rendering/audio, default 1,000-block slices and no clock overrides.
Ordinary Escape skips the logos; Single Player → Campaign → new name AOE →
Reign of the Hittites → explicitly Homelands → briefing OK reaches the world.
At 117003, `original/selected-before.png` shows Hatti Villager 25/25 at about
(340,220). One ordinary right-click at (420,260), batch 118003, moves that
selected villager to about (408,232) and reveals shore in
`original/selected-after.png`, batch 119003. Stop at this first response:
no construction, production, combat, settlement continuation or perf capture.

Tested base is `832a1da3aeb0229dc493d20b2d23794dba580055`, canonical module
SHA-256 `27d502876d7cad5e0b6e20cd559df4e534a7f9f515fffe430b42f8e51bc5bbab`,
plus retained launch diff (own AoE1 and peer AoE2 registry capacity hunks).
The peer's subsequent CLI wait changes are separate work. Two earlier
observer errors (BigInt serialization and a missing diagnostic property)
closed their scopes as failed; neither endpoint was reused. The clean
diagnostic and final original both have normal quit ACK, runtime/controller/
native/outer exit 0, both EOFs, gzip finish/fsync and no leaks. All 129 media
pins still match afterwards. No guest patch, imported save, historical module,
Wine, worker, benchmark box or deployment was used; all box fields are null.

## Default-browser Homelands first selection and short order (2026-12-12)

Evidence: `scratch/runs/aoe1-default-browser-first-unit-runtime-fix-20261212T4260/`.
One registered `aoe1` default-browser original reaches explicit Homelands and
verifies the first unit response. The 3600 CLI timer repair is unchanged;
`cliCpuBlocksPerSecond` is CLI-only and was not copied into the browser.
No runtime blocker was reproduced, so this is notes-only, **no core fix and
no new BUILD**.

All 129 registered original files and the retained `MSAoE.exe` match 3600.
No download, installation, substitute DLL, new terms or physical configuration
write was needed. Guest-generated state stayed in the private run VFS/registry.
The ordinary route was observed-logo Escape, Single Player, Campaign, new name
AOE, Reign of the Hittites, explicitly Homelands, then briefing OK. Named captures
retain the chosen scenario and actual briefing, not a default campaign assumption.

`13-world-stationary-a` and `14-world-stationary-b` establish the stationary
world. Hover at page (244,443), then one balanced 60ms LEFT click there,
selects the southwest visible villager: `16-villager-selected-display.png`
shows the **Hatti Villager 25/25** panel and selection marking; hover alone
had no unit panel. The actual renderer pointer is guest (313,271). One balanced
RIGHT click at page (284,474), guest (366,310), targets nearby open ground.
`17-first-displacement-display.png` and `18-released-persistence-display.png`
show the same selected unit moving from roughly display (234,251) through
(245,250) to (260,250), with buttons released and its panel retained. The final
unit remains short of the target. Stop was issued at 16:44:22.359 UTC, about
1.03 seconds after the right-button release, immediately after those response
captures. No arrival, gathering, construction, production, combat or further
scenario objective was attempted.

Viewport remains 937x773 with `defaultViewport:null`; attach preflight preserves
its geometry and the harness never resizes it. Ordinary page layout changes the
visible canvas from (10,194), 597x541 to (10,198), 597x537 before the order.
Current bounds and `order-before.json` retain that change. The 800x600 guest
image keeps scale 597/800, with its centered letterbox moving by -2 display
pixels. After that measured offset, four independent tree, terrain and Town
Center architecture RGB patches are byte-identical across stationary, selected
and both response captures. The camera did not move. Coordinates came from
current browser images and renderer mapping, not historical CLI positions.
Queue-empty, elapsed time, MOVE and callback return were not used to complete
native hover; no readiness override or private game-state access was used.

Actual backend is guest main Worker plus a subsequently created secondary
Worker, default deadline clock and threads, running default AudioContext, and
2D DirectDraw CPU-produced 800x600 OffscreenCanvas presentation. GPU-stream
counters stay zero; the UI's default WebGL dropdown is not a GPU execution
claim. Skip intro, renderer, audio, CPU and scheduler defaults stayed unchanged.
External page requests were blocked, ICE servers empty, timezone Etc/UTC.
No performance, audio-quality or Windows-parity claim is made.

Tested launch HEAD is `15473480891b4ac3b81adb649242ad86e93f345b`, module SHA-256
`228edde244173e4d958bcc481cb4b7956cddbcc7097aa12530f86354f5f8544a`.
All 158 actual compiler inputs match that published commit; compiler identity
and concurrent foreign JS WIP are retained separately in build provenance and
`source.patch`. All 711 served paths match the preflight pins; shared support
aliases and HTTP 206 range preflight pass. Capture helper controls include
plain backing objects, HTML/OffscreenCanvas, optional failure, replaced canvas,
retired lease refusal and unchanged attach geometry. Structured pageerror,
CDP stack/source, asynchronous rejection and Worker-error positive controls
pass, including String-only RED. No protected suite was changed or rerun,
and no CI qualification is claimed.

One preparatory browser scope refused a changed peer `lib/it-voice-state.js`
pin before any guest initialization. It closed native 1/leaked false, browser
0/both EOF, server/profile removed; its endpoints were never reused. The later
sole admitted original has no runtime restart or candidate. One name-entry
scalar diagnostic (`reply-5.json`) is literal `undefined`, so its local reader
reported a JSON parse error. The A key was not retried; the subsequent AOE-name
capture verifies input, and later route/selection/order replies are complete.
This missing scalar is retained rather than treated as runtime failure proof.

The original has normal stop, memory released, browser/native/outer exit 0,
both browser EOFs, server/profile removed and leaked false. Both Workers have
termination/destruction records. No separate Worker retirement ACK envelope
was retained; `whenStopped` completed and memory release is observed. Collector
flush completed before browser close, with zero collected page/Worker/async/CDP
exceptions; a later Worker-destroyed notification is also retained. No unknown
SIGTERM occurred. Run receipts and final PID checks cover owned processes only.
No snapshot, exact capture, WARP, benchmark box or deployment was used; all
box ID/state/expiry/create/delete/stop-receipt fields are null.
