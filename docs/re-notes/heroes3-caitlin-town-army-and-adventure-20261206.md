# Heroes III Caitlin / Whistledale approach, interrupted

Evidence: `scratch/runs/heroes3-caitlin-town-army-and-adventure-20261206T045623/`.
Original Windows-game emulator compatibility, rendering and guest input work;
input stays inside emulated Windows. No workers or maintained code changes.

ONE original strictly restored normal S7469, snapshot SHA
`2bab5f4a478f2eb322b6bef7d5cd5acee84c6b2ec3c81a70b9485acb61965bec`,
using the predecessor checkpoint recipe's exact argv and fingerprint. Immediate
full 512 MiB memory, all 44 actual instances with 4,410 saved globals each,
and 19 host parts matched. Historical module SHA
`a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`
and matching facts SHA
`2d65854fc4879daf46993c4522859099fa3e0b78da7718dbe6703c94dd2665b6`
were rehashed. The historical late-pin provenance gap remains unresolved.

Pre-transport 396 pins cover the runtime/input/MIDI/compiler closure, all
seven build files, watx-facts and build-compile-wat. Postflight hashes and actual
runtime load coverage passed. Every task Node invocation uses absolute Node
24.18.1 with its own executable SHA/native-zstd check, including preparation,
controller, launcher/native supervisor and guest. One 300-second bounded
admission acquired two global weighted flock slots before requests; the
55-second reply timer was unchanged. Minimum runtime /home free space was
1,593,548,800 bytes.

The awaited harmless fixture passed exact observation queries, numeric
27/68/13/32 held/released after consumption, balanced left/right mouse,
mousemove, capture, read-only snapshot, two normal saves selected by exact
path through DONE, and ordinary Quit. It closed before the original launched.

Personally reviewed ordinary UI evidence:

- S7469 restores inside Whistledale after the earlier recruitment. No duplicate
  recruitment was attempted.
- Escape plus 83 advances returns to adventure at S7552. Day 1, gold 21,160,
  Whistledale's garrison count 14 and Caitlin outside are visible.
- Selecting Caitlin's portrait at (639,224), then hovering (307,271), reaches
  S7585. UI presentation continues to settle after these short input windows.
- Right-held inspection at (305,248) is captured at S7595; the status identifies
  **Whistledale, Castle** and Caitlin's panel shows troop counts 14 and 5.
  This is identification, not proof she entered the town.
- Clicking (305,248), then 63 total advances, reaches S7661. The town panel
  is selected again, still showing garrison 14; Caitlin remains outside.
  No visiting-hero UI or transferred troop count was established. Do not treat
  selecting the castle artwork as a proven movement order to its entrance.

At 05:00:27 UTC the supervisor received SIGTERM before the next approach
choice. Its forwarding audit is retained; the external sender is UNKNOWN
(Node callbacks provide no siginfo). No deadline or disk-floor trigger is
reported. The following selection attempt was rejected locally with zero
transport. No resend, stale endpoint contact or second original occurred.

The original made 192 advances in 55 matched requests (140 transport sends
and ACKs), with at most five total advances per command. Five UI choices
including the hover/inspection were submitted. No town arrival, army transfer,
nearby object identification/visit, new normal checkpoint or original ordinary
Quit was achieved. No demonstrated emulator defect justified a code change.

Both fixture and original closed with EOF and no leaked processes; all six
recorded PIDs are absent and both slot holders closed. The original's exit 0
is supervised termination, not evidence of ordinary Quit. Watcher cleanup is
recorded separately. No guest writes, dumps, WARP, media/module copies or
boxes were made; box ID/state/expiry/stop receipt are all null.

Recovery: `checkpoint-resume-recipe.json` preserves the predecessor's exact
S7469 path, hash, argv, fingerprint and module/facts references. This task
verified that restore live, but saved no replacement checkpoint. Resume from
S7469 inside town with the same 14 recruited Pikemen, not from S7661. The
predecessor's interruption and historical late-pin gap remain explicit.
