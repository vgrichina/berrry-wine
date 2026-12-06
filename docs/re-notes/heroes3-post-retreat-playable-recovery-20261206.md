# Heroes III: ordinary menu recovery after retreat elimination

Evidence: `scratch/runs/heroes3-post-retreat-playable-recovery-20261206T041929/`.
Original Windows-game compatibility, rendering and input engineering inside the
Wine Assembly emulator; all controls addressed the guest. No workers, guest
patches, WARP, dumps, media/module copies or boxes.

ONE original restored the predecessor's S6002 with its exact
`checkpoint-resume-recipe.json` arguments, historical module SHA
`a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`
and matching facts SHA
`2d65854fc4879daf46993c4522859099fa3e0b78da7718dbe6703c94dd2665b6`.
Snapshot SHA was
`d056566245e0268f83ed0b7a9f7b8806c0f06170c9e6f2f111eb94535389fd27`.
Immediate strict restore equality passed for full 512 MiB, 32 actual instances
with 4,410 saved globals each, and 19 host parts. No second restore occurred.

Before transport, 396 pins covered the runtime/input/MIDI/compiler closure,
153 source inputs, watx-facts.js, build-compile-wat.js and all seven selected
build artifacts. Actual runtime loads were covered and all pins stayed equal.
Current source identity/diffs are separate from historical compiled provenance;
the historical late-pin qualification gap remains explicitly unresolved.
Every Node child used absolute Node24 v24.18.1 with executable SHA/native-zstd
guards. The awaited fixture gate concretely evaluated the exact read expression,
verified numeric 27/68/13/32 held/released after consumption and balanced mouse
forms, read-only action:snapshot, two normal saves selected by exact path from
multiple statuses, DONE and ordinary Quit. Two weighted slots/readiness preceded
the first request; admission was separate from the unchanged 55-second reply timer.

Observed ordinary route:

- S6122, after 120 advances: "You have been eliminated from the game."
  Acknowledged once at (399,351), then waited through the black transition.
- S6335: normal main menu. New Game at (645,76) directly started loading;
  this demo offered no intervening scenario picker on this route.
- S6788: demo welcome objective, defeat enemies in four weeks; Caitlin and
  town portrait visible, Month 1 / Week 1 / Day 1, gold 20,000. Acknowledged
  welcome at (398,415). This is a fresh built-in demo start, not restored Day 7.
- S6846: live hover at (367,310) identified Treasure Chest. First ordinary
  click plotted the path; second moved Caitlin and opened the Chest reward
  dialog at S7002. Selected 2,000 gold at (336,380), confirmed at (399,478).
- S7043–7044: ordinary adventure map returned with Caitlin visibly displaced,
  gold **22,000**, Day 1 and town portrait still present. The chest sprite
  remained visible in the selected capture; no disappearance claim is made.
  This establishes usable ordinary movement and a completed reward interaction.

Normal checkpoint **DONE S7044 before ordinary Quit**:
`game/playable-recovery.wasnap`, 28,674,858 bytes, SHA
`0391042bef3f6fd06e57958aa54a94374daed42cb1dff15347c3a29570c9cc1c`.
All 23 container chunks, full 512 MiB, 41 instances with 4,410 globals each,
19 parts and exact fingerprint verified offline; no live second restore.
Exact recovery is `checkpoint-resume-recipe.json`. It preserves the fresh Day 1
map after the earned gold reward, not the eliminated original adventure.

1,042 original advances and eight UI choices including the hover (ten including
save and Quit) stayed within 1,800 advances, 16 choices, 15 minutes and five
TOTAL advances per request. Fixture 46 requests/102 raw sends and original
245 requests/552 raw sends all matched replies; no UNKNOWN or resend/stale
contact. Both runtimes Quit with exit zero and both EOFs. All six runtime,
controller and launcher PIDs were absent, slots released; minimum sampled
/home free 2,043,293,696 bytes. Box ID/state/expiry/stop receipt are null.
No maintained emulator defect was established and no code change/build was needed.
