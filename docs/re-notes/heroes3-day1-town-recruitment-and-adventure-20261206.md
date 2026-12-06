# Heroes III Day 1 Whistledale recruitment

Evidence: `scratch/runs/heroes3-day1-town-recruitment-and-adventure-20261206T043622/`.
Original Windows-game compatibility, rendering and guest input engineering inside
Wine Assembly. No workers, guest writes/patches, WARP, dumps, media copies or boxes.

ONE original restored the predecessor's S7044 using its unchanged
`checkpoint-resume-recipe.json` args. Snapshot SHA
`0391042bef3f6fd06e57958aa54a94374daed42cb1dff15347c3a29570c9cc1c`,
historical module SHA `a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`
and matching facts SHA `2d65854fc4879daf46993c4522859099fa3e0b78da7718dbe6703c94dd2665b6`
were rehashed. Immediate full 512 MiB, all 41 actual instances with 4,410
saved globals each and 19 host parts passed strict restore equality. Historical
late-pin gap remains unresolved; present source identity is separate.

Pre-transport 396 pins cover runtime/input/MIDI/compiler closure, all seven
build files, watx-facts and build-compile-wat. All actual runtime loads were
covered and pins remained unchanged. Absolute Node24 v24.18.1, executable SHA
and native-zstd guards covered launcher/native supervisor, controller and guest.
A preparation-only inline Node invocation used the absolute Node24 path but
had no independent SHA/zstd guard; this is not promoted into an all-invocations
guard claim. Syntax compilation and the awaited harmless fixture passed exact
query execution, numeric 27/68/13/32 held/released after consumption, balanced
left/right mouse, mousemove, read-only snapshot, two normal saves chosen by
exact path amid multiple statuses through DONE, and ordinary Quit.

The first 180-second two-slot admission timed out without any runtime,
endpoint or control request. Its receipt and pins are retained separately.
One fresh bounded 300-second fixture admission succeeded, followed by fixture
closure before the sole original. Both used two weighted slots and readiness
before transport; admission never consumed the unchanged 55-second reply timer.

Ordinary UI route and personally reviewed evidence:

- S7044: fresh Caitlin, Month 1 / Week 1 / Day 1, gold 22,000. No elimination,
  New Game or predecessor doomed route was repeated.
- S7077–7140: town portrait at (770,225) identifies **Whistledale, Castle**;
  selection exposes empty garrison. Numeric Enter opens town; S7203 is a
  black transition, and S7323 renders the town after 120 bounded advances.
- S7356: click (102,274) opens Hall, then Escape returns. The Hall shows
  available construction choices, but no building was purchased.
- S7412: click (335,143) opens **Recruit Pikemen**: 14 available, 60 gold
  each. Maximum at (310,344) shows **14 / total 840** at S7435.
- S7468: ordinary recruitment at (385,344) succeeds. Gold **22,000 → 21,160**
  and the previously empty town garrison now contains **14 Pikemen**.
  Caitlin is outside town; her field army was not strengthened or transferred.
  The recruited troops are the town's usable defensive army.
- Normal checkpoint **DONE S7469** immediately preserves recruitment inside
  town. Escape returns to adventure S7552, with town garrison14 visible in
  the selected-town panel, Day1 and gold21,160.

At **04:43:54.087Z**, the supervisor received SIGTERM before the planned hero
selection/object hover. Sender is **UNKNOWN**: Node's incoming callback has no
siginfo. Native termination audit identifies its subsequent child signals,
not the external first sender. Both guest and native exited0 with both EOFs.
Two subsequent local drive invocations were rejected by the closed-scope guard
before publishing any request: no stale endpoint contact, resend or second
original occurred. No nearby object was freshly identified or visited, no
adventure reward is claimed, and **ordinary original Quit was not completed**.
This is an external lifecycle interruption, not an established game UI defect;
no speculative emulator/guest fix was made.

Checkpoint: `game/day1-progress.wasnap`, **32,535,627 bytes**, SHA
`2bab5f4a478f2eb322b6bef7d5cd5acee84c6b2ec3c81a70b9485acb61965bec`.
All23chunks, full512MiB, instance/global count, 19 parts and fingerprint verified
offline; no live second restore. Exact recovery: `checkpoint-resume-recipe.json`.
It restores inside Whistledale after recruitment, before returning to adventure.

508 original advances, nine gameplay UI choices plus one checkpoint save,
137 matched requests /320 raw ACKs; fixture47 requests /104 ACKs. Every command
has at most five TOTAL advances; no UNKNOWN. All six admitted runtime/controller/
launcher PIDs are absent and both two-slot holders closed. Minimum sampled /home
free 1,766,854,656 bytes. No boxes: ID/state/expiry/stop receipt are null.
