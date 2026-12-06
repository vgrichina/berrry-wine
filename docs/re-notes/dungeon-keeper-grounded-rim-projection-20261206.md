# Dungeon Keeper grounded eastern rim, 2026-12-06

Run: `scratch/runs/dungeon-keeper-grounded-rim-projection-20261206T014952/`.
Original guest picking inspection and ordinary input are Windows98 emulator
compatibility engineering. No guest code, memory or task queue was patched.

The rim is now numerically grounded. In the panned camera, cursor304,333 at
batch1237 and cursor301,332 at1269 both select slab50,60 through the guest's
actual current pick-buffer branch. The current record is type5, owner0; all
nine subtiles150..152,180..182 are revealed to player0 with flags0x30. At1269
the live highlight0x6f97d8 and eligibility0x6f97d9 are both1, hand mode1,
selection state1, player0, drag0 and queue count0. This is target/eligibility
evidence, not a designation or proof of imp access.

## Code-derived projection and calibration

The producer at0x4b4034 reads the real guest cursor, applies the viewport
offset and screen-mode y correction, then writes0x6ebac8/0x6ebac4. These
are screen-coordinate inputs. The ordinary pick buffers0x6f979c/0x6f97a0
and fractions0x6f97f0/0x6f97f4 are outputs of the subsequent height loop;
0x46fdd0 consumes them rather than deriving a projection from its cursor
arguments for camera kind2. Its tool-dependent alternate buffers are
0x6eab70/0x6eab6c and0x6eab74/0x6eab78.

The original producer0x4b40c3..0x4b434f tests eight layers. Its coefficients
come from0x6ebaf0,0x6ebaf4,0x6fac18,0x6fac1c,0x6eb604,0x6eb60c and
0x6f97c8. With S1135 coefficients8025,1199,1645,-5846,-6504,-5611,2161,
an integer transcription reproduces both predecessor tuples exactly:
cursor557,325 gives121,195/fractions64,192 at layer1; cursor523,292 gives
119,195/fractions192,0 at layer4. Thus fitting a flat plane through those
two picks would be wrong. The producer's terrain-column tests choose the
retained layer; the eight candidate formulas alone do not predict that choice.

The sole live restore reproduced both tuples with the same full sampled
24 camera bytes and exact coefficients. A balanced right click preceded them;
its tool bytes remained1,0, so no change of those bytes is claimed as proof
of cancellation. The later eligible designation state is1,1. Small pointer
changes changed the live fractions, separating fresh picks from unchanged
cursor caches.

Inverting the candidate family places the initial rim center around x299,
y-408 through-562, outside the view. A one-held-batch Up38 probe, followed
by release and settling, changed the projection origin2161→2182. Both room
slabs39,65 and40,65 were recalibrated with their fresh tuples and coefficients.
One further measured Up pan held25 batches, in max5-credit requests, then
released and settled; origin reached2989 and x origin-6501. Five-batch
sampling overshot the stop threshold2805, so this is a bounded measured pan,
not a claim of the mathematical minimum number of held batches.

After that pan, distinct actual picks50,63/type2/owner5 and50,59/type8/owner0
match selectively extracted saved records and the fresh layer formulas.
The former is unrevealed terrain, not a visually identified room landmark.
The actual rim picks then independently identify50,60/type5/owner0. Mode1's
extra byte became1, selecting the alternate source; both buffers happen to
agree at these three panned samples. Eight retained live samples match the
code-derived integer candidate family. No full affine or perspective model
was inferred from two screen points, and no earlier401,260 tag was relocated.

## Interruption and exact remaining work

At2026-12-06T01:56:43.685Z the task controller journal records its own outgoing
SIGTERM to its supervisor. The supervisor records an incoming SIGTERM and
forwards it to the emulator. The controller's external triggering sender
is UNKNOWN; outgoing intent does not identify that sender. Neither the770s
controller timer nor the600s supervisor deadline had elapsed, and the disk
guard did not trigger (sampled minimum4204863488 bytes).

The scope ended at1269 before a left designation. A later attempted
pre-designation read was refused locally by the closed-scope guard before
request publication or transport. No designation-intent file, left press,
left release, task insertion, visible designation tag, imp approach/work,
floor transition or excavation was observed. No stale endpoint contact,
resend, second original or second restore followed. Native0/bothEOF after
the signal is not ordinary original quit. The missing work is exactly one
ordinary balanced designation and separate observations of its consequences.

## Admission, verification and evidence

Absolute Node24.18.1 executable SHA
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
and native zstd preflight passed. The harmless fixture consumed and dispatched
numeric37/38/39 and balanced left/right buttons, qualified relative motion,
PNG, eval, read-only action:snapshot, max5TOTALsteps and ordinary quit.
Its getter check preserved512MiB and4411 globals in its one instance; it
was not a three-instance fixture restore.

ONE S1135 restore used the exact checkpoint-resume-args.json and module
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`
by reference. Full512MiB/all4411 globals across all three instances match at
wasm and host boundaries, wrapper depth0; the normal session checks all19
host-part digests. All153 compiler inputs,170 input pins and230 frozen runtime
identities include MIDI and matching facts;137 fixture and139 original
actual source loads are covered. All500 original wire requests ACKed;
134 total batches advanced, zero post-designation settle batches.

Both weighted slots per scope were released and all six owned runtime PIDs
are absent. No emulator fix, full dumps, WARP, new snapshot, module/media
copies, workers or boxes were used. Box ID/state/expiry/stop receipt are null.
Documentation is the only maintained change; no code build was needed.

Selected evidence: projection-validation.json, live-validation-rim-reconfirmed.json,
selected-fields.json, pick-producer.txt, ordinary/rim-reconfirmed.json,
ordinary/eligibility.json, ordinary/strict-restore.json, both runtime/native
receipts, own-signal-intent.jsonl, commands.jsonl, fixture/proof.json,
source/compiler/input pins, source diffs, cleanup.json and result.json.
