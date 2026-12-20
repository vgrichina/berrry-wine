# Heroes III demo: fresh battle, cadence, audio and normal Quit

Edric reaches and wins an actual battle through ordinary adventure-map play.
Manual Griffin movement and Defend work, auto-combat produces attacks and
casualties, battle audio is nonzero, and normal Quit exits with guest code 0.
Evidence: `scratch/runs/P1-heroes3-battle-20261220/`. Guest input and read-only
inspection serve Windows 98 emulator compatibility engineering.

## Published source and fresh scope

The initial strict pull selects published main
`3c946cac157e7ab703c12f8504e55d7ac8088ec5`. The maintained
`tools/h3-scoped-git-source.cjs` reads compiler and host sources from Git,
excluding all 14 preserved foreign P0 WIP files, with no source overlay.
The fresh 2,938,135-byte module is SHA-256
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`;
the actual page compile records the same bytes. All 24 original media pins
and the maintained source-reader controls pass. Before execution, all 7,691
pinned source entries also match published `cdbab8b7c`; the intervening
documentation commits do not change the tested code.

Two 600-second lock waits expire **unstarted**: no admission, browser,
guest or endpoint exists. Their observed PID absence and missing admission
are retained; their flock exit statuses were not directly collected.
A fresh wait acquires all three emulator locks at **15:53:53 UTC**.
The admitted native scope finishes at **16:02:37**, within the 35-minute bound.
The existing Caesar, Diablo and Elasto queues are preserved. No failed or old
runtime endpoint is contacted.

Chrome uses the ordinary default guest Worker backend, 100000 blocks/slice,
no presentation cap override, and `?candidates&perf&rpc-census` on the local
test server. This is headless Chrome on the shared ops host, not a public-site
deployment or a quiet hardware benchmark. Startup remains **15000 ms**;
only `DBUS_SESSION_BUS_ADDRESS` is omitted from Chrome's child environment.

## Earned route and battle

Coordinates below are guest coordinates; commands and replies retain exact
inputs. Screenshots are selected named milestones rather than a frame series.

1. Inspect startup, click through the title, select New Game at (650,80),
   and dismiss the objective at (400,414). This seed gives **Edric**, 20
   Pikemen, 2 Griffins and 20,500 gold on Day 1.
2. Plan and execute the chest at (368,312); choose 1,500 gold and accept.
   Gold becomes **22,000**. Plan (175,312), then ordinary **M** reaches the
   Fountain of Youth. Acknowledge its morale/movement dialog with Enter.
3. Plan (175,312) again in the recentered map and press M to walk west.
   An early horse-shaped cursor was mistakenly described as a creature;
   it was only the adventure cursor, and that walk earns no combat credit.
   The newly revealed actual group near the sawmill is identified by the
   game's hover text at (240,216): **“Lots of Gremlins.”** Click there and
   press M. The normal approach enters battle, without a new day, teleport,
   save injection, guest edit or forced call.
4. The battlefield contains 20 Pikemen/2 Griffins against three Gremlin
   stacks and one Master Gremlin stack. Click (330,350) to fly the selected
   Griffins to a new hex. The visible high-morale effect grants another
   action. **D** registers Defend: the log reports +2 defense, then a
   Master Gremlin attack does 10 damage. A second scheduled D during the
   intervening action does not establish a second successful defend.
5. Click ordinary Auto Combat at (178,580). Both sides move, and the melee
   image records **57 damage / 9 Gremlins perish** and **7 damage** from
   Master Gremlins. The actual victory dialog awards **156 experience**,
   with attacker losses **3 Pikemen and 2 Griffins**, and defender losses
   **29 Gremlins and 10 Master Gremlins**. Accepting returns to the map
   with **17 Pikemen**. No sawmill capture or additional object reward is claimed.

## In-battle presentation and original pacing

Fresh read-only disassembly of original `h3demo.exe` (SHA-256
`fd9e66162d6632abdcfa686188bde15a1fd2a0fba8324da92a25be6cbaf754e3`)
identifies the deadline wait at **0x4d2290**. It compares timeGetTime with
the supplied deadline while processing messages and the idle hook. Creature
animation at **0x443f00**, with further delay arithmetic at **0x49bac3**, uses
the original speed index at
**0x5fbbcc** and factors **[1, 0.63, 0.4]** at **0x5b6274**. Depending on
the animation, its delay is 100 ms times that factor or the creature's
animation duration divided by its frame count and then scaled. The loops
wait on **0x5fbcc8**, then advance by `max(delay, lateness)` before presenting.
The observed battle speed index is **0**, unchanged throughout every sample.
This establishes state-specific pacing, not a universal 30-fps combat cap or
an independent real-Windows reference.

All measured windows are on the battlefield. The main busy windows contain
ongoing auto-combat movement or melee, and end before the victory dialog.
No adventure-map idle, panning, black margin or promotional screen enters
these denominators.

| Battlefield window | Presentations / wall interval | Presentations/s | Median present interval |
| --- | --- | --- | --- |
| Manual Griffin flight and morale effect | 34 / 3.015715 s | 11.2743 | 99.695 ms |
| Auto-combat movement | 129 / 8.007755 s | 16.1094 | 62.815 ms |
| Auto-combat melee | 98 / 8.007760 s | 12.2381 | 96.695 ms |

The existing WinePerf timestamp ring covers each complete window and exactly
matches its counter delta. Equal timestamps remain separate presentations;
multiple presents and short bursts are not multiple logical animation steps.
The page's approximately 60-Hz refresh is not the game cadence.

Read-only sampling of the actual guest deadline, nominally every 20 ms
(median about 22.5 ms), provides a separate update-pacing check:

- Flight: eight consecutive **125-ms** deadline increments span 987.635
  observed wall ms: **8.100 observed updates/s**, versus the 8/s deadline target.
- Auto movement: thirty **95-ms** increments span 2844.600 ms:
  **10.5463/s**, versus **10.5263/s**. Three **62-ms** segments have
  32/16/18 increments over 2033.150/1032.460/1146.440 ms:
  **15.7391/15.4970/15.7008/s**, versus **16.1290/s**.
- Melee: thirty **95-ms** increments span 2857.525 ms:
  **10.4986/s**. Fifty **100-ms** increments span 4992.020 ms:
  **10.0160/s**, versus the 10/s deadline target.

These are observed deadline advances, subject to polling endpoint uncertainty,
missed changes and shared-host scheduling. The click/key holds also create
longer polling gaps; their merged increments are not counted as single native
updates. The complete segment list and all raw rows remain in `analysis.json`
and the four `*-sample.json` files. The separate eight-second Defend/shot
sample includes waiting for the next player action; its whole-window average
is **not** presented as sustained busy combat. No profiler, CPU median,
fixed-work replay, current perf-suite entry or hardware release qualification
is inferred from these measurements. The earlier 5.55-Hz map idle result
supplies no combat credit here.

## Audio, Quit and closure

The existing post-gain master analyser is nonzero while the battle is active:
peak **0.3880615**, RMS **0.1490155**, AudioContext running at 22050 Hz,
with advancing worklet consumption. Its context time advances from 303.926
to 422.824 seconds between the battle and victory observations. The latter
sample is zero at the victory dialog; continuous sound, physical speakers,
sample-perfect continuity, tempo and AV synchronization are not established.

System Options → Quit to Desktop → Yes → Space on the promotional page
produces guest/process **exit 0**, `running=false`, `stopped=true`, no guest
Worker and released guest memory. Browser cleanup observes natural retirement
without requesting Stop or forcing retirement. Native supervisor and launcher
exit **0**, with no tracked leaks. All **41** recorded tracked/launcher PIDs
are absent, the local server closes, the owned profile is deleted and all
three locks are released. Minimum supervised free disk is **12,324,237,312
bytes**, above the 8-GiB guard. The optional absent `build-info.js` response
is retained separately from the successful guest exit.

Only this note changes; no demonstrated emulator defect requires a repair,
so no code build is claimed. The final audit against published `c74d991a4`
checks all 7,691 pinned entries, 178 actual source-read rows, 119 served
entries, 163 compiler inputs, 24 media pins and the unchanged foreign WIP diff.
Git source identities, excluded binary diff,
owned note patch, media pins, reconstruction instructions, command journals,
14 reviewed images and native receipts are retained in the run directory.
No workers, optimization, recorder/qualification/transport tooling, deployment
or remote box are created. Box ID/state/expiry/stop receipt are all **null**.
