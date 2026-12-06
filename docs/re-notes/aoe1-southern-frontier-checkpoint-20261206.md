# AoE1 southern frontier and retained checkpoint

Fresh S6572 exploration revealed southern grass and sand, with a useful normal
save at **S6787**. No actual food resource, villager gathering order or delivery
was established. Input controlled only the original guest Windows game for
emulator compatibility engineering. No guest memory edits or Wine reference run.

Evidence: `scratch/runs/aoe1-southern-food-frontier-and-checkpoint-20261206T074424/`.
The original used the retained exact D9 module and b992 facts, source snapshot
SHA256 `46ae0d439c31f74233975ea03d912650d679c6f17964488791efd03ef0b7469d`,
and the predecessor's exact arguments. It did not continue either unsaved S6772
route. Both fixture/original fingerprints and concrete input, observation,
save/status and Quit shapes passed offline validation before transport.

One harmless fixture exercised balanced left/right clicks, movement, numeric
keys, read-only input observation, captures, normal save and normal Quit.
Exactly one original restore then matched all 512 MiB, both instances' 4411
globals and 19 host parts. All actually loaded runtime sources matched the
405 source pins; 189 input pins also remained unchanged. The fixture establishes
the observation/input forms, not a game-specific resource label.

Live minimap focus (499,422) showed the southern edge. Ground order (402,103)
revealed new terrain; captures at S6653 and S6688 are identical, establishing
stationarity after displacement. Exact arrival at the clicked pixel remains
unverified. Ground order (382,157) revealed more southern grass and sand by
S6786. HP remained 40/40, global food 200 and wood 91. A normal save completed
at the next quiet batch S6787 while disk headroom permitted it:

`game/southern-progress.wasnap`, 18,434,030 bytes, SHA256
`4cb40fec6ee5ee4f5ee817f87e8f8d51d0e5ab6b3cfa41dd62f33a9c18d058e7`.

`checkpoint-resume-recipe.json` records the exact Node24 command, retained module
and matching facts, fingerprint and input/runtime pins. Offline save validation
passed chunk digests, full 512 MiB decoding, 2x4411 globals and 19 host parts.
The new save was not restored live; no second original was permitted.

Later unsaved activity selected the small visible object at (357,129), without
producing a resource label; the Clubman panel remained. This neither identifies
food nor proves food absent elsewhere. Reselecting the Clubman and ordering
(414,229) started a further southern walk. No final capture completed.

At 07:52:00.609 UTC the supervisor received SIGTERM, sender **UNKNOWN**. Its disk
guard did not trigger: sampled runtime minimum was 1,502,679,040 bytes. The last
acknowledged batch is S6856, with a pending five-step request of UNKNOWN
completion. There were 284 acknowledged advances, 289 requested, six choices,
102 sends and 101 replies. The queued capture client refused locally after
closure without sending anything. No resend, Quit attempt, endpoint reuse,
second original or sender investigation followed. This is failure closure,
not normal Quit: guest exit0/both EOFs, controller/native exit1, no leaks,
all five owned launcher/controller/runtime PIDs absent, inherited slot1 released.
Shared disk also dipped below the floor while waiting for admission, before
this task launched any emulator; admission waited for recovery.

S6787 remains durable; later activity is unsaved and final arrival unknown.
No maintained code changed. No WARP or qualified replay exists, so performance
is excluded and CPU is null. No workers or remote boxes were created; box ID,
state, expiry and stop receipt are null.
