# LF2 task-local atomic controller publication

Run: `scratch/runs/lf2-atomic-controller-onward-combat-20261206T010716/`.
This is rendering/input compatibility engineering for the emulated Windows98
guest. No host input capture or guest/roster patch is involved.

The preceding Rudolf-versus-CPU run demonstrated ordinary Enter star damage:
CPU Deep's bright-red bar shortened124→118 pixels with contact and recoil.
Its subsequent neutral job failed JSON parsing before transport because the
writer exposed the final filename before finishing its write. That closed
scope remains untouched; no old controller or endpoint was contacted.

The new task-local `controller.cjs` serializes and validates a complete job,
reserves its nonce/sequence identity exclusively, writes a unique adjacent
temporary file, marks it read-only, fsyncs and closes it, then atomically
renames it to the committed `.job.json` name. Consumers list only committed
names for their immutable scope nonce. Reservations persist so duplicate
publishers cannot overwrite an existing job; consumers reject duplicate jobs
before transport. Jobs are recursively frozen after reading. Step commands
permit at most5 total guest batches and reject multiplier fields. A transport
failure marks UNKNOWN and closes the scope with no retry or further contact.
This is a task-local fix, with no change to maintained emulator code.

`node scratch/runs/lf2-atomic-controller-onward-combat-20261206T010716/regression.cjs`
passed offline with one bounded writer subprocess and a concurrent reader.
Eight writes paused halfway through invalid JSON and again after complete
write/close, before rename. All1600 reader scans ignored these stages; all
eight committed files were complete. Eight duplicate reads and eight duplicate
publications were rejected. Two simultaneous publishers of another ID produced
exactly one winner. The immutable nonce,6-step rejection, multiplier rejection
and no-contact-after-simulated-UNKNOWN checks passed. There were16 simulated
transport calls and **zero actual guest calls**. The writer exited0, and no
staging files remained. `regression-proof.json` records the checks.

Combat was not admitted. At the final offline admission check `/home` had
1,503,453,184 free bytes: only3,453,184 above the owner's1.5GB floor, and
1,546,816 below the preceding LF2 launcher's1,505,000,000-byte guard. It also
could not cover the planned20MiB bounded log/capture/identity envelope.
No fixture, original, restore, guest input, snapshot, memory dump or live
boundary verification was attempted. The retained S4755 snapshot SHA
`f88e9233518a7d51dde83391f75df59589cdf4699162723ac49d891cdd073f06`,
module SHA `d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`
and prior complete9.6s WARP SHA were checked read-only and match. Saved4411
globals versus live4412 with unsaved wrapper depth0 remain historical facts,
not a claim of a live restore here. Runtime MIDI/compiler closure qualification
and full-memory/globals comparisons at both live boundaries remain prerequisites
for any future admitted runtime.

Canonical0ed643c1e, historical evidence and prior rejected actions were left
untouched. No workers, boxes, benchmarks, media/module copies or deployment.
Box ID/state/expiry/create/delete/stop receipt are null. No runtime scope was
opened, so ordinary Quit was inapplicable. Evidence and script recovery patches
are retained in the run; `result.json` is written last.
