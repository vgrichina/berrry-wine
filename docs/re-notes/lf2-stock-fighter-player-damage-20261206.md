# Stock Rudolf damages a CPU opponent with ordinary Attack

Run: `scratch/runs/lf2-stock-fighter-player-damage-20261206T005420/`.
One fresh normal original selects P3 **Rudolf** and exactly one **Computer
Deep**, both Independent. The first balanced Enter attack produces a ninja
star at Deep's head, a red hit effect and visible recoil. Personally reviewed
`checkpoint.png` at4755 has a full CPU bright-red bar:124 pixels, x80..203
at row64. `attack-1.png` at4760 has118 pixels, x80..197. No player attack
preceded this bracket, and CPU health is unchanged between4754 and4755.
This establishes player-inflicted damage against the stock CPU. These are
rendered bar pixels, not guest HP units. No Summary, victory or kill is claimed.

This is rendering/input compatibility engineering for original Windows98 LF2
inside the emulator. No roster, payload or guest-state patch, invented key,
Wine reference or real-user input capture is used. The existing authentic
stock index is mounted in the isolated VFS; the prepared reduced index stays
unchanged.

## Grounded route and bounded combat

The authentic installed `data/control.txt` third row is
`0 38 40 37 39 13 16 17 0 1 2`. The prior aligned original-PE input-consumer
analysis grounds Enter13 as Attack; arrows move P3. The installed readme
documents Rudolf and defines Attack/Defend/Jump. The route was prepared
offline from the prior ordinary stock-menu route, with visible fighter-label
checks before confirmation and a stop on an unexpected choice.

Title hover/click, VS Enter and join Enter lead to Random. Two balanced
Right pulses visibly reach Deep; three more visibly reach Rudolf. Enter
confirms fighter, Enter Independent, then the visible default one-CPU dialog
is accepted with Enter. Enter accepts the random CPU fighter and Enter its
Independent team. The settings capture identifies Computer Deep and default
Difficult. Up, Up, Enter chooses Fight. Exactly16 setup decisions include the
title click and five fighter-navigation pulses. Difficulty stays Difficult
because another supported setup route would exceed that budget. No P2 joins.

After95 settle batches the arena is visible at4754. The next operation saves
the normal quiet checkpoint at4755, before combat review. Deep is airborne
with his sword, while Rudolf stands apart facing him. P3 has already lost
some health to autonomous CPU action; this is separate from the later CPU
damage. One balanced combat action holds Enter3 batches and releases it for2,
ending4760. The CPU approaches from the right and is struck at range by the
star. The health loss and visible contact support causation, rather than
movement or attack animation alone. P3's bright-red span100→101 is not claimed
as damage or healing in guest HP units.

## Checkpoint and recovery

`player-match.wasnap` is the sole new save, actual batch4755, no refusal.
`new-resume-exact.json` records absolute Node24 argv, environment, authentic
stock mount, retained module and snapshot hashes. Offline production-format
decoding checks all chunk/trailer digests and reconstructs the full512MiB
memory, matching the parked live SHA-256. All4411 saved mutable globals match;
the sole additional live wrapper global `__wrg6202` is zero. Saved-value,
nonzero-depth and extra-entry negative controls fail as expected. No restore
or second boot was performed. An initial offline verifier invocation used
system Node20 and refused zstd; verification then passed on required Node24.

The module is referenced at its retained path, SHA-256
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
The pretransport closure refresh pins388 sources and522 inputs, including
MIDI helpers, matching dynamic facts,153 compiler inputs and compiler stages.
Actual required JS/JSON paths are checked before loading; postflight143 unique
paths match and there are no source or input drifts. Git binary diffs,
new-file patches and owned-script patches provide recovery without source,
module or media copies.

## Scratch-controller blocker after the proved strike

A subsequent neutral3-batch capture job was written directly to its final
inbox filename by the inherited scratch helper. The waiting driver observed
the file before its JSON write finished and raised `Unexpected end of JSON
input`. The job was never sent to the emulator; the last ACK remains4760.
No opponent-response capture or further settle is claimed. This is a scratch
job-publication race, not a demonstrated emulator defect. No helper retry,
resend, stale endpoint contact or second original occurred.

Driver cleanup sent SIGTERM to its guest, which exits0 with both EOFs. The
native/controller scope exits1 with no leak; **ordinary original Quit was not
performed**. The prerequisite fixture did complete ordinary Quit/native0 and
bothEOF, with consumed/dispatched numeric39 and balanced mouse, immutable
nonce,29 matching atomic ACKs and rejection of6 total steps before transport.
The original's2020 requests have matching atomic ACKs and each advance is at
most5 total batches. No transport UNKNOWN occurred.

All six recorded runtime/supervisor PIDs are absent and the owned global slot
is released. Native bounds are600s runtime/180s admission; the minimum sampled
home free space is1,545,007,104 bytes, above1.5GB. No maintained code changed,
so there is no emulator fix or build claim. The complete prior9.6s combat WARP,
canonical0ed643c1e and prior rejected deletion/whole combined action are
untouched. No new WARP, CPU measurement, workers, boxes, network except Git
publication or deployment. Box ID/state/expiry/create/delete/stop receipt are
null. `final.txt` precedes `result.json`, written last; one task then stop.
