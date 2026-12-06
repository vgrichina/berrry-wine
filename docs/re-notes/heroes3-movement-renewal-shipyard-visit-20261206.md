# Heroes III: S5082 inspection and opponent combat blocker

Evidence: `scratch/runs/heroes3-movement-renewal-shipyard-visit-20261206T025921/`.
This was emulator compatibility/input engineering: ordinary input only inside
the emulated Windows game, with no guest-state patching or workers.

ONE original restored the prior exact `checkpoint-resume-recipe.json` without
argument changes, using the historical module SHA-256
`a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`
and matched historical facts. The complete installed boot/VFS namespace was
preserved. Strict live restore equality passed at S5082 for the entire 512 MiB,
22 instances × all 4,410 saved globals, and 19 host parts. The separate current
source/compiler identities, binary diff and untracked source patch are retained;
they are not claimed as the historical module's source identity. The same 387
pins covered all actual runtime/MIDI dependencies in fixture and original; all
153 compiler inputs are recorded separately against historical facts. Explicit
Node 24.18.1 executable SHA and zstd checks passed in both game children.

Before the original, the harmless fixture qualified exact numeric keys
27/69/13, balanced left/right mouse, the syntax-checked read expression,
read snapshot, ordinary normal save/DONE and ordinary quit. Every immutable
request used a nonce, sequence, digest and matching reply, with at most five
TOTAL advances. An initial 45-second admission-only timeout started no original
process and sent no original commands; admission subsequently succeeded. There
was exactly one original process and no UNKNOWN, resend, stale endpoint or
second original.

At Day 7, gold 24,500, Orrin remained southwest of the Shipyard with three brown
route markers. Ordinary hero UI inspection opened Orrin's Level 1 Knight screen
and showed spell points 10/10 but no numeric movement value. The movement bar
beside his portrait appeared empty; right inspection there added no numeric
explanation. The previous run's failure to move and the brown route are
consistent with exhausted movement, but numerical exhaustion remains UNKNOWN.
There were no route clicks, hut interactions, chest or Obelisk revisits.

The ONE authorized ordinary end turn (numeric E) triggered autosaving, then
observable blue and green opponent phases. During the green phase an opponent
approached Orrin, and the game entered a combat screen before the player's new
day returned. The right defending side retains Orrin's 12 pikemen and 6 archers;
the left opposing side displays stacks of 14, 20 and 7 plus war machines.
This opponent-initiated combat is the precise observed blocker to continuing
the Shipyard visit in this run. No combat choice was made. The known
capture-town warning was not displayed before combat; no warning was dismissed.
A new day and renewed movement were not observed. Shipyard arrival, dialog,
ownership, available purchase/boarding action, and initial numerical movement
remain UNKNOWN. No further day cycle was attempted.

A useful normal checkpoint was queued at S6025 and reported DONE at S6026 before
ordinary quit: `game/renewed-shipyard-progress.wasnap`, 23,585,655 bytes,
SHA-256 `c896ab837b23ebd8ebf3ec3aebf8db0fc84f1522a30de01d2a8bd333c6b2d0d7`.
Despite the inherited filename, it is an opponent-combat checkpoint, not proof
of renewed movement. All 23 chunks/trailer verified offline: full 512 MiB,
23 instances × 4,410 globals, 19 host parts. Exact recovery arguments are in
`checkpoint-resume-recipe.json`; there was no second live restore.

Six ordinary input choices and 944 original advances stayed within the
12-choice/1,800-advance/15-minute bounds. All 508 raw sends had ACKs and all 220
immutable requests had matching replies. The inherited trace window ends at
3100, so no new original input dispatch trace is claimed. Both fixture and
original quit ordinarily with exit zero and both output EOFs. All six owned
runtime/controller/receiver PIDs were absent and the two weighted slots
released. Minimum sampled free home space was 3,224,858,624 bytes. No maintained
code fix, build, workers, WARP, benchmarks, boxes, full dumps, source snapshots,
or module/media copies were used. Box ID/state/expiry/stop receipt are null.
