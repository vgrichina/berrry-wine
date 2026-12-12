# Pharaoh demo

2026-12-12: [Current browser: Nubt reached; first road response produced no debit or construction](pharaoh-browser-first-road-placement-20261212.md).

Impressions' 1999 city builder, built on the Caesar III engine family
([caesar3-demo.md](caesar3-demo.md)). Registered as `pharaoh_demo`.

## Payload

`test/candidate-corpus/manifest.json`, id `pharaoh-demo`:

```text
archive.org PharaohDemo/PharaohDemo.zip (SHA-1 e09b5f04...)
  -> InstallShield 5 media (data1.cab, built 1999-08-10)
  -> tools/is5-extract.js (fetcher step is5Extract) -> installed/
     PharaohDemo.exe + SMACKW32.DLL + mss32.dll + binkw32.dll + data (305 files, ~121 MB)
```

The cab's common header carries version 0x01000004, the early IS5 layout
`tools/is5-extract.js` was written for (Heretic II). It yields the same 305
files and 121 MB as `unshield -g Executable`, needs no host unshield (the ops box has none),
and checks every file against its recorded expanded size. The fetched candidate
is about 207 MB on disk (86 MB of installer media plus `installed/`); the zip
itself only lives in the fetcher's temp directory.

Licence: the Sierra demo EULA shipped in the package (EULADEMO.txt) grants a
single-user licence and forbids copying or reproduction, so the candidate is
`localOnly`.

`SMACKW32.DLL` and `mss32.dll` are listed as app DLLs; `binkw32.dll` is
loaded from the install directory by the normal import path.

## Speed

At the CLI's default block budget the title takes thousands of batches and
looks frozen (uniform frames, a few hundred API calls). Pass
`--batch-size=100000`: the title screen appears at about batch 2000.

## Route to a growing village (batch numbers at --batch-size=100000)

Each click is a mousemove, a mousedown, and a mouseup about 25 batches later.

| Batches | Action |
|---|---|
| 2050-2075 | (320,300) title "Click to Start" |
| 2450-2475 | (320,138) Play Demo |
| 2850-2875 | (320,138) Predynastic Period |
| 3500/3510 | keydown/keyup 13: accept the default name |
| 3900-3925 | (484,398) briefing "Nubt: A Village is Born", To the city |
| 4400-4440 | (499,283) Build Roads |
| 4520-4650 | drag (100,300) to (420,300): a road |
| 4800-4840 | (499,243) Build Housing |
| 4860-4960 | drag (160,318) to (340,340): housing plots beside the road |

Result: immigrants walk in along the road, and the population grows from 0 to
39 (April) and then 60 (June 3500 BC) with the huts occupied by about batch 9000.

Housing plots with no road access disappear, so build the road first.

## Sidebar buttons (640x480, construction panel)

Hover over a button and its tooltip names it:

| y \ x | 499 | 529 | 561 | 593 |
|---|---|---|---|---|
| 243 | Housing | Farming and Food | Entertainment | Health and Sanitation |
| 283 | Roads | Industrial | Religious | Municipal |
| 322 | Clear Land | Storage and Distribution | Education | Military |
| 363 | Undo | View Messages | Cycle trouble spots | (fourth button) |

Evidence: `scratch/runs/20261011T0730Z-pharaoh-w6/`.

## Browser route (800x600) and drag-to-build (claude:w4, 2026-10-11)

The browser runs the demo at **800x600**, while the CLI defaults to 640x480
(`--screen=800x600` matches the browser). At 800x600 the menu art is 640x480
centred at (80,60), and the city sidebar is in its 800x600 layout. The 640x480
table above does not apply there. Guest coordinates at 800x600:

| Action | Point |
|---|---|
| title "Click to Start" | (400,360) |
| Play Demo, then Predynastic Period | (400,172) |
| name | Enter |
| briefing "To the city" arrow | (606,497) |
| Build Housing / Build Roads (sidebar column 1, rows 1/2) | (625,305) / (625,350) |

Drag-to-build works in the browser in both cooperative and Threads mode: the
road preview shows its cost while the button is held, a road and a housing
block get built, and huts fill (Pop 50 after 60 s). The earlier report that it
built nothing came from a probe pressing (659,283), which is not the Roads
button at 800x600. With that point neither the CLI nor the browser shows a
preview. Evidence: `scratch/runs/20261011T1225Z-pharaoh-drag-800-w4`.

## Nubt: ordinary Well enables housing development (2026-12-01)

One fresh **Play Demo → Predynastic Period → default name → Nubt** original,
800×600 guest coordinates. Full captures personally reviewed in
`scratch/runs/20261201-pharaoh-water-service/`; selected captures and exact
inputs, receipts, hashes and recovery instructions are retained there. No save
was loaded, and no guest/resource/time/population writes or cheats were used.

The actual available control was **Health and Sanitation Structures** at
**(741,305)**, confirmed by hover (`17`, recorded in capture review). Its menu
offered **Well — 5 Db** (`18`, `35`). A separate Water Supply building was not
offered in that menu at this mission checkpoint. The findings below establish
primitive Well access, not clean-water delivery by a Water Supply worker.

| Checkpoint / retained full capture | Actual UI observation |
|---|---|
| `10-fresh-nubt.png` | January 3500 BC, population 0, treasury 13,500. |
| `11-roads-tooltip.png`, `13-housing-tooltip.png` | Roads (625,350) and Housing (625,305), confirmed by hover. Roads were built before the original housing block. |
| `20-occupied-house-baseline.png` | February: original dry-area house at (208,293), **Small hut, 5 occupants**. It cannot evolve because it lacks access to even the most primitive water source. Displayed goods are all 0. |
| `23-well-placement-response.png` | Attempt at dry (239,280) rejected: **“Wells and Water Supplies require a nearby fresh water supply”** (banner clips the final edge). Treasury remains 13,328. A red preview was not counted as construction. |
| `26-well-fertile-preview.png` | Greenery at (239,135) produces a valid Well preview. This alone did not establish construction or service. |
| `29-north-road-released.png`, `31-northern-road-access.png` | Northern road access was added before the successful occupation baseline. Two earlier exploratory drags made no debit; the subsequent road placement and extensions did debit funds and persist. |
| `34-northern-occupied-before-water.png` | March: northern house at **(208,165)**, **Small hut, 5 occupants**, same explicit missing-primitive-water requirement, goods all 0; treasury **13,256**, city population 53. |
| `35-actual-well-menu.png`, `36-well-valid-site.png`, `37-well-built-released.png` | Select Well, place at **(239,135)**, await independent physical UP, cancel construction with right-click and withdraw pointer. Actual Well persists; exact treasury **13,256 → 13,251**, a **5-deben debit**. |
| `38-well-inspection.png` | Right-click the constructed Well. Its panel says citizens without clean-water deliveries can draw water from wells, and well-water neighborhoods are less desirable places to live. No employment or material-stock fields are displayed; no water carrier is claimed. |
| `39-after-well-progress.png`, `40-house-after-water.png` | After closing the Well panel and **512 further batches**, query the **same (208,165) house**: **Large hut, 5 occupants, extra room for 2**. Its next requirement is now **food from a local bazaar**. Goods remain 0. City population is still **53**: evolution was observed directly, not inferred from population growth. |
| `41-later-water-world.png`, `42-later-same-house.png` | After another **2,048 batches** of ordinary progress, **April 3500 BC**: Well persists, treasury **13,251**, city population 60. Same house remains **Large hut, 5 occupants, extra room for 2**, still requiring bazaar food. |

The Well and the changed same-house query establish useful primitive water
access and one housing evolution. Food delivery, shanty development, mission
completion, clean-water workers and the Well's exact range were not established.
Only this one Well was successfully placed. There was no second original.

### Runtime, closure and recovery

Used only accepted `scratch/runs/20261130-directdraw-caps-output/baseline.wasm`,
2,603,515 bytes, SHA-256
`855f046c7a81f7a59fcb2db9a0742c3fda5366f712c0f7db2362512e4ac714f5`,
published provenance `6a22dc4d449`. **Current source diverges from this module**;
the frozen rejected GetCaps WIP was not fixed, built, tested, executed or committed.
No tracked code was edited or compiled for this investigation.

Preparation, production parser/evaluator/schema checks, fixtures and the
original all used absolute Node
`/home/user/.nvm/versions/node/v24.18.1/bin/node`, **v24.18.1**, SHA-256
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`.
The mismatched `/usr/bin/node` was refused before spawn. Atomic request claims,
duplicate rejection, independent finite physical UP under a stalled parent,
absolute entrypoint identities, harmless exit 0, fault after first spawn and
supervisor cleanup fixtures passed, with actual waits, EOF and PID absence.
Known setup envelopes were checked before the original against the production
parser/evaluator, including `renderer.canvas`, and every later request was
checked before publication.

The one native-supervise scope had an immutable 20-minute limit including
closure; actual lifetime **812.439 seconds**. Batch size was 100,000, each step
request ≤32, fixed memory **536,870,912 bytes**, batch clock 5 ms, repaint every
batch, cooperative threads. A measured 32-batch interval advanced guest tick
**76,569 → 76,729 ms** and frame-end counter **9,418 → 9,421**; full captures
`31`/`32` visibly differ. This is measured clock/render activity, not certified
displayed or logical gameplay FPS.

**Closure limitation:** after the final April house capture, the driver hit
its **110-second next-request deadline at 01:41:57.361 UTC**. This harness
failure ended the scope; it is not an emulator-fault claim. Runtime exit **0**,
both stdout/stderr EOF, release helper exit **0**, driver **1**, actual supervisor
wait **1**, actual outer tool wait **1**, watcher **0**, `leaked:false`.
All six original PIDs and all 56 recorded fixture/request/original PIDs were
absent, and owned disk TMP was removed. A later attempted final request was
refused by the terminal guard **before publication or endpoint contact**.
Planned captures 43–45 do not exist. Last gesture 50 has an independent physical
UP/step acknowledgement before capture 42; the planned final direct mask/key
sample was not obtained. There was no restart, adoption or post-terminal contact.

Recover tested source from Git **73c20402018239dd13484d08ecca8c025dac3629**
plus `relevant-before.patch`; retain `relevant-after.patch` to disclose later
source divergence. `owned-new-files.patch` recovers the exact run helpers,
and `pins-before.json` pins 6,122 inputs and 306 media entries at their original
paths; all matched postflight, including 110 observed CommonJS loads. It does
not attest unobserved/native dependencies. Retain the accepted module at its
recorded path; do not rebuild it from current source. Existing local EXE:
`test/binaries/candidates/pharaoh-demo/installed/PharaohDemo.exe`, 1,589,248
bytes, SHA-256
`4159e2e8b7aee3e682b01d8f9cc27a75d8b752305b298887e96e48337427e5ee`.
Media manifest SHA-256:
`8cad6bf68a5e01e47c6eb1d20718d1c852ad94bcc87a5392072e4f4a68e35382`.
No downloads, media copies/archives, Wine, Python, SHM, workers, boxes or public
deployment. Box ID/expiry/stop receipt: **null**; state **NOT_CREATED**.

2026-12-04: [Food progression and current restore compatibility](pharaoh-food-evolution-20261204.md).
The retained watered-housing capsule survives, but its module layout/VFS schema
are incompatible with the current host. One authorized ordinary opening was
externally terminated before the city; food delivery remains unobserved. The
frozen strict 10-second capsule is intact and a separate current preparation
records the blocker and recovery pins.

2026-12-05: [Food-supply admission outcome](pharaoh-food-supply-20261205T0027.md).
The sole native-supervised budget wait expired before guest admission; no new
food, housing, save or restore evidence was produced. Historical recovery is unchanged.

2026-12-05: [Current normal city checkpoint and house evolution](pharaoh-current-checkpoint-20261205T0047.md).
One current normal Nubt opening produced a Small hut → Large hut evolution
after one Well placement. New VFSv2 S15241 normally restored and continued to
S15273 with byte-identical full PNG. The demo disables guest Save game; the
unchanged Citizen.sav is not claimed as new city progress.

## Fresh main: first road only (2026-12-11, worker 3660)

Evidence: `scratch/runs/pharaoh-current-first-placement-runtime-fix-20261211T3660/`.
Fresh build of main `0add742a9bf07f65d2d205f6bda4d85e0806fd9d` reached
the original default menus, Play Demo → Predynastic Period → default name →
Nubt. No old saves, snapshots, modules or private city state were reused.
All 157 compiler inputs matched that commit. The successful scope loaded
that commit's renderer through an in-memory Git-source hook, preserving
ShowWindow3656's concurrent renderer WIP; the actual compiled CommonJS inputs
are recorded and checked separately. This was the newly built module, not a
historical module. The renderer hook changes source selection only.

The registered app's default service clock (5,000 blocks/s), audio,
cooperative threads, software renderer and settings were retained. Only the
documented 100,000-block batch budget and frozen ordinary input control were
selected. The default CLI canvas is 640×480, presenting the 800×600 guest.
The title's actual Click to Start was at (320,420); Play Demo and Predynastic
were at (320,138). Enter accepted the name. An early (484,398) press occurred
during the transition background and did not enter the city; the visible Nubt
briefing at batch 3524 accepted (486,400). The city was observed at 3872:
January 3500 BC, population 0, treasury 13,500.

Select Roads at (499,283). A short 24-batch-per-edge drag from (100,300) to
(180,300) produced only a green preview, with no debit; it is not counted as
construction. An inline `rclick` did not cancel that polling-driven preview.
After hovering (100,300) for 100 batches, one ordinary left press held for
100 batches and released for 100 batches built the first short road:
treasury **13,500 → 13,496**. After withdrawing to the sidebar at (530,440)
and 100 further settling batches, the road remained, treasury stayed 13,496,
and the final native input snapshot reported `physicalUp:true` at batch 4724.
Captures `10-actual-map-before.png`, `14-slow-road-release.png` and
`15-first-road-persistent.png` record that response. The run quit immediately.
January and population 0 remained displayed. No housing, food, population,
calendar advancement or objective progression was pursued. There was no
actual generic emulator blocker, production change or invented regression fix.

The fetch-fixture plan was local-complete, explicitly presence/size-only.
Before launch the original EXE SHA-256 `4159e2e8b7aee3e682b01d8f9cc27a75d8b752305b298887e96e48337427e5ee`
and manifest SHA-256 `8cad6bf68a5e01e47c6eb1d20718d1c852ad94bcc87a5392072e4f4a68e35382`
matched their recorded anchors; all 304 manifest members passed size checks.
The 637 local game/setup files were hashed before and checked unchanged after.
These observations preserve the recorded IS5 recovery, not native installer
acceptance or an independent complete original-payload provenance proof.
Nothing was downloaded, extracted or copied from the original media here.

Three finite native scopes are distinct. First: a 1500-batch step exceeded
the 55-second ACK limit after the last acknowledged batch 500; completion
UNKNOWN, game exit 0 with both EOFs, controller/native/outer exit 1,
`leaked:false`. No stale endpoint was contacted. Second: reached the menu at
2348 and closed normally, all exits 0/both EOFs/`leaked:false`; its loaded
renderer included concurrent WIP, so it is not main qualification. Third:
the successful main-pinned route above, normal quit ACK, game/controller/
native/outer exits 0, both EOFs and `leaked:false`. Node v24.18.1 locked full
build and focused clock/input/lifetime controls passed. No RED/GREEN repair
is claimed. No remote box was created; box ID/state/expiry/stop receipt are null.

## 2026-12-12: original road consumer located; browser cause remains unproven

Follow-up 4532: [owning-Worker ordered authored prerequisite passed; the single original was interrupted before city/road observation](pharaoh-browser-road-ordered-consumer-20261212.md).

Run `scratch/runs/pharaoh-browser-road-consumer-cause-fix-20261212T4436/`
examined retained browser 4420 and CLI 3660 without launching another original.
Disassembly was solely to understand the Win98 API/x86 input implementation
needed by this original demo, with no host input capture or security target.
No production input, renderer, scheduler, game data or settings were changed.

The original remains `PharaohDemo.exe`, 1,589,248 bytes, SHA-256
`4159e2e8b7aee3e682b01d8f9cc27a75d8b752305b298887e96e48337427e5ee`.
Both retained routes use the 304-member browser manifest SHA-256
`8cad6bf68a5e01e47c6eb1d20718d1c852ad94bcc87a5392072e4f4a68e35382`;
4420 retained all 637 local game/setup pins unchanged. Neither route loaded
an old save or snapshot. Both reached Nubt, population 0 and treasury 13500.
This establishes shared original payload and visible city, not identical
runtime, input schedule, tile or private construction state. Browser 4420
served module `4304c4c1064d35eadd3518dd3c4de5f733d1059c51c375a5eb7b9c7e1ecb3495`
from published `3f3c1a2a2ed8b0ac01a1f1a6adf72c70892e8e36`; CLI 3660 used
its separately pinned `0add742a9bf07f65d2d205f6bda4d85e0806fd9d` source.
Do not treat 4420's earlier preparation pin as its final served build.

The original's direct mouse path is message state followed by a frame sample:

- Main loop `0x40ec03` tests `PeekMessageA`; pending work goes through
  `GetMessageA`, `TranslateMessage`, and `DispatchMessageA`. An empty queue
  permits `0x40eca0` and its frame call `0x4ae1e0`.
- The window procedure's `WM_LBUTTONDOWN` branch at `0x410808` sets bit 0
  of byte `0xc63b4e`, copies the message coordinates to `0xc63b4a/c`, and
  sets a separate down latch `0xc63b55`. UP at `0x41083e` clears that bit.
- Frame `0x4ae1e0` calls `0x4a9120` at `0x4ae2d1`. That function calls
  `GetCursorPos` at `0x4a912a` (IAT `0x5251b0`), saves the prior left
  sample at `0x4a91f4`, and samples the message-maintained button byte.
  The comparison at `0x4a92cc` derives press `0xc63ff0` and release
  `0xc6193c`; current held state is `0xc61930`.
- The frame subsequently calls the consumer `0x4af6d0`, then clears the
  separate down latch through `0x4a9100`. Generic UI code `0x417fa0`
  also reads that latch. A responding Roads button alone therefore does
  not prove construction received a frame-derived press.
- One construction-dispatch path first checks `0x901c8c` at `0x4afca6`.
  Press at `0x4afcb9`, after three additional guards, calls `0x4039f0`;
  held at `0x4afcf6` calls `0x403b60`; release at `0x4afd0c` calls
  `0x403c60`. The press routine has further `0x901cc8`/`0xc61978`
  guards, records start/end tiles and arms `0x5802b4`. Release requires
  that arm at `0x403cb4`, clears it, and can call `0x45cc10` at
  `0x403d24`. These are static control/data-flow observations, not proof
  that 4420 entered this path or selected the road subtype there.

All addresses above are original guest VAs, not emulator memory region bases.
The identified direct `GetAsyncKeyState` callsite at `0x4ba46e` uses keys
F2/F5/F6, so the existing physical mouse Async controls do not establish this
construction path. They must not be used to justify faking key state or
extending held state after physical release.

A concrete hypothesis is that both message edges were dispatched before a
construction frame sampled the held bit: that can leave current and previous
samples at zero, even though DOWN/UP completion and the UI latch were seen.
Retained evidence does not establish that ordering. Invalid construction
state, a failed guard, or different ground coordinates remain alternatives.
Neither the hypothesis nor a longer hold is a demonstrated emulator fix.

The routes also did not prove the same tile. CLI 3660 recorded a 640x480
canvas with an 800x600 source, transform destination `(0,0,640,480)` and no
viewport. Its ground point `(100,300)` maps to guest `(125,375)`. Its full
queue includes an earlier short drag before the successful stationary
100-batch DOWN plus 100-batch release, with treasury 13500 -> 13496 and a
persistent road. Browser 4420 used page `(220,469)` for its single 506 ms
press, then released and moved away. Its presentation was CSS 597x537 at
`(10,198)` around an 800x600 surface, with visible letterboxing. The retained
JSON lacks the live exclusive viewport/transform and guest message lParams.
Applying a plain 800/597 scale to that bounding box would be unjustified.
The retained green diamond over open desert is visible preview evidence,
not accepted-order or exact-tile evidence.

Both public routes ultimately call renderer `handleMouseDown/Up`; CLI's
button 1 and DOM's button 0 both normalize to left. That static commonality
does not prove equal scheduling or default browser receipt behavior. A
scratch authored PE attempted the same PeekMessage/DispatchMessage ->
GetCursorPos -> frame-edge pattern in a real Worker. Early fixture attempts
lacked normal run-loop queue publication; after adding publication, DOWN
reached the real WndProc and one held frame was observed, but release remained
queued in the manual harness. These are failed/incomplete harness controls,
not production baseline RED or CLI/DOM equivalence. Their logs and finite
native receipts are retained; no regression test or causal fix was invented.

The exact missing observation is an ordered, owning-Worker record across the
original ground DOWN/UP: dispatched coordinates and frame sample/derived
edges, active construction path and its guards, armed start/end tile state,
then release/commit entry or the first rejected guard. It must correlate the
live CSS/letterbox transform and guest draw, and preserve the original's
normal input and scheduling. Existing ordered ValueProbe support documents
synchronous main-instance observations; no equivalent original Worker
observer was proven here. Consequently the prerequisite for the one allowed
new original diagnostic was not met. No new original, postfix original,
extra road, held-time increase, private game write, or speculative core edit
was made. Focused input/DI/clock checks are recorded in the run; they cannot
supply the missing original observation. The old 4420 outer exit 143 and its
nested ACK/collector unknowns remain separate, unchanged historical facts.
