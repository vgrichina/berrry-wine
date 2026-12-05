# BG2 canonical ordinary gameplay window (2026-12-05)

T-797f7d86 run `scratch/runs/bg2-canonical-gameplay-window-20261205T184230/`
adds a new, separate canonical recipe at
`scratch/perf-suite/bg2-canonical-20261205/baldurs_gate2_demo/recipe.json`.
The maintained `loadRecipe` and `projectCapture` both pass. This is Windows 98
emulator compatibility/performance work; all ordinary input operates only
on the guest game. Original S75301, 665 source/input pins, six mounts and
four original recipes remain unchanged. Historical1322 stays UNKNOWN;
rejectedBG0416 and every part of its rejected scope remain untouched.

## Restore and fixed work

The prior S77202 `recovery.wasnap` was restored in one fresh native cooperative
session using the same authenticated historical sources, published recorder,
module and saved configuration as the prior [short replay](bg2-gameplay-perf-replay-20261205.md).
All six instances and 19 host parts restored, including every host-part digest.
The initial PNG is byte-identical to the prior end image. A separate static
crosscheck compares the checkpoint's full 512 MiB sparse memory and every
one of 4411 mutable globals on six instances with the new WARP's SNAP:
all 47906 nonzero pages and all globals match, including all implicit zero
pages. No refusal, reduced-state restore or diagnostic setting override.

The supported recorder captured **77202..78002**, **9820 actual guest
milliseconds**, **296 presentation events**, **5631 guest run calls**.
The original boundary clock moves from 941685 to 951505 ms. Intermediate
read-only clock observations at batches 77442 and 77742 show 944628 and
948338 ms, respectively; the duration comes from the actual original
loop-top SNAP/END counters, not batch count or rounded nominal tick cadence.
The earlier 3766ms replay remains supplemental and is not promoted.

Personally inspected images are `before.png`, `movement.png`, `progress.png`,
`window-end.png` and `settled.png`. During the WARP, a party member already
moving on the upper floor advances from near (520,65) to (517,95), with the
ring settling near (517,111). Ordinary group selection and floor commands
are retained, but a newly requested destination arrival inside the WARP is
not established. After END, direct selection near (698,175) followed by the
floor command (440,90) visibly moves Minsc 63/69 near (440,60). That useful
settled consequence at batch 78322 is **outside** the timed WARP and is not
counted as its work. No combat, quest advance, area transition, audio,
logical-game-frame or physical-FPS claim.

## Exact replay and recipe recovery

V8 and SpiderMonkey independently pass strict FULL replay with 329462 export
and 113300 import crossings, all six instances and all 4411 mutable globals
at both endpoints. Full memory hashes are `[3901778723,3743613334]` at SNAP
and `[1705643599,424752694]` at END. All 131072 final 4 KiB pages also pass
independent reconstruction against the original final-memory artifact.
The maintained static WARP grammar walker confirms final END/EOF, all 801
contiguous marks, a balanced empty crossing stack and the same counts/hash.
No loose mismatch, flush, setting override or reduced-memory comparison.

Recovery uses the run's `prepare.cjs`, `entry.cjs`, `launch.cjs`,
`exact-args.json` and sequential `commands.ndjson`; choose a fresh evidence
directory for another authorized session. `runtime-source.diff.gz` describes
every loaded source difference against commit
`8aff1f1989565463523338519e5c84c39e7676e8`; the loader reconstructs those sources
from Git and retained patches, authenticating every record before loading.
The unchanged game module is `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`;
its replay twin is `bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
Recipe artifacts are contained hardlinks to unique retained evidence, not
new game media or source-tree copies. Four original recipes are preserved.

The launcher uses two weighted global slots, a 180s admission bound, one
600s supervised game, a 780s overall guard and a 1560000000-byte free-disk
floor. The guest quit normally; the source constructor's eight checks and
four startup tests pass. No maintained code changed and no locked build was
required. An initial offline preflight used the box's default Node20 and
refused the exact Node24 environment before any game; the correct pinned
Node24 host was then used. The scratch static-audit harness initially lacked
one parameter, failed before recipe creation, and was corrected; neither
failure altered guest state or weakened validation.

## Quiet CPU

Quiet-box results, machine/engine identities, SHA-verified retrieval and stop
receipt are retained under the run's `quiet/` directory. CPU describes the
whole native engine's user+system time, including compilation, restore,
tiering and verification, not isolated gameplay CPU or an optimization A/B.
No CPU measurement is taken from the shared ops box.

All 30 trials pass (three games, five repetitions on each engine). On the
four-core AMD EPYC box, BG2 median receipts are **15062.355ms V8 16.1.72**
and **19852.065ms SpiderMonkey JavaScript-C162.0**. Each is the actual middle
combined-CPU sample of five, with separate user/system counters retained.
All 121 remote evidence files were retrieved and SHA-256 verified before stop.
Box `bx_s4mvtswz`, created 2026-12-05T18:52:27.322Z, was verified **archived**
at 2026-12-05T18:57:10.653Z; stop receipt
`stop_d114a98cad990a35`, expiry 2026-12-05T21:42:27.322Z.
The independent finite watchdog closed. No other boxes were modified.

The offline patch recovery checker also verifies all 151 source records by
SHA-256 after adapting unified diff separators to its Git-oriented parser
and preserving its byte encoding; the retained source patch is unchanged.
