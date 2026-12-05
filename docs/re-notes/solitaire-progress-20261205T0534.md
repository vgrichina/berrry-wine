# Solitaire: restored S1090, move not dispatched

Run `scratch/runs/solitaire-progress-20261205T0534/` restored the qualified
[0508 checkpoint](solitaire-progress-20261205T0508.md), S1090, score85,
SHA-256 `a4917cb2a192c0f0d7493107b76869ed717940d15e555a88c7a6040c852adfb4`.
Its new initial PNG is byte-identical to the qualified checkpoint PNG.
I personally viewed both: exposed 2♠ in column four can legally move onto
the foundation A♠. The planned ordinary `dblclick:315:320` never reached
the guest. Only the initial PNG appears in the command journal. No new move,
checkpoint or short restore was achieved. The inherited S1095 continuation,
A♦ foundation move and earlier Q♠ move are not recounted. NoSaveMenu remains
inherited. Guest input/read-only inspection serves Windows98 emulator
compatibility testing.

The first native scope launched no guest: the command tool closed stdin.
I terminated that scope; native exit143, no tracked leaks. A corrected PTY
scope acquired weighted slot1 and launched the sole guest using exact argv0
`/usr/bin/node`, v20.20.2, original game arguments and retained module
SHA-256 `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The normal snapshot load succeeded at S1090. Before the planned gesture,
the driver's disk-journal append threw `DISK_FLOOR_BEFORE_WRITE`; the tool
returned terminal exit1. No input, retry, replacement guest or stale endpoint
contact followed. Closed0518 was untouched. Guest exit and pipe EOF receipts
are unknown because its driver exited first.

The final native receipt records exit1, no tracked leaks and a post-exit
cleanup sweep. All nine recorded driver, watcher, guest and supervisor PIDs
are absent; weighted locks and watchers are released. Both scopes had finite
900-second deadlines and920-second cleanup deadlines, finite180-second
headroom admission and at most900-second lock waits using the three global
weighted locks. Solitaire takes one slot. Native disk samples reached
6005051392 bytes, but the separate before-write guard refused a later write;
its exact numeric free-space reading is unavailable. Continuous6GB floor
compliance cannot be claimed. Space subsequently recovered above6GB.

Before supervision and again before guest launch, all280 pins and242
guest-host/native-helper recovery entries verified against Git commit
`b486e350ffd253a4da44e0142d22881f85e7683f` plus tracked diffs and untracked
patches. This includes all current lib files, host.js, test/run.js and the
native-supervise.cjs/native-proc.cjs/cli-child-observation.js closure.
Finalization mistakenly invoked verify.cjs in generation mode, overwriting
the original preflight manifest with a later-HEAD manifest. This is disclosed
in finalization-manifest-limitation.json. The preserved verification journal
records the pre-guest checks. All shared pins still match retained0518, and
none of the tracked recovery sources changed between the two commits. The
regenerated recovery independently verifies; original manifest bytes are
not claimed retained. Physical hashing cannot freeze shared sources until
Node reads them. No module derivation claim is made.

The authorized0534 whole remaining reservation is90538502 bytes; cap5000000
includes500000 final reserve, with4500000 before-write guard and a passing
oversized-write negative test. Reservation bytes remain unchanged. Qualified
and open evidence and rejected cleanup are untouched. No archival, source
fix, build, WARP/CPU capture, cheat, patch to guest memory, forced call,
large staging, media/module copy, worker, box or deployment. Box ID/state/
expiry/stop receipt are null. Documentation-only publication requires no
build. Evidence result.json is written last after publication and release.
Overall harness-error; keep qualified0508.
