# Dungeon Keeper rim designation attempt, 2026-12-06

Run: `scratch/runs/dungeon-keeper-grounded-rim-dig-20261206T020745/`.
Windows98 emulator compatibility engineering; guest inspection only explains
emulator behavior. No game restore or guest inspection occurred in this run.

The harmless fixture failed qualification before the authorized S1135 original
could start. The task driver requested `snapshot-save` at frozen batch35,
received `queued:true` / `next quiet loop top`, and immediately requested quit.
It supplied no further batch credit for the queued save. Quit ACKed, but
`lib/snapshot/session.js` finish reported `FAILED: no save at control:...`
and the native process exited3 with both output streams at EOF. The driver's
exit0 assertion failed and marked completion UNKNOWN. This is a task fixture
sequencing error, not evidence of an emulator compatibility defect. The
fixture scope closed; there was no retry, resend, stale endpoint contact or
second fixture. No original was launched.

Absolute Node24.18.1 executable SHA
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`
and zstd round trip passed. Module SHA
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`,
matching build facts, all153 compiler inputs,170 input pins and230 runtime
pins were checked before fixture transport, including MIDI dependencies.
The loader covered its actual loads. The fixture getter audit verified
512MiB and4411 globals on its single instance; this does not establish a
three-instance S1135 restore. Numeric37/38/39, balanced mouse buttons,
relative movement, PNG, eval and read-only action:snapshot were exercised;
save/ordinary-exit qualification as a whole failed. All requests were atomic,
with at most5 TOTAL advance credits each.

The previous rim50,60 cursor coordinates remain historical only. This task
adds no live target confirmation, designation, queue insertion, visible tag,
imp approach/work, floor transition, excavation or normal checkpoint.
The earlier incoming-signal sender remains UNKNOWN. No signal was suppressed.
No code fix, WARP, benchmarks, full dumps, module/media copies, workers or boxes
were used. Box ID/state/expiry/stop receipt are null. Native supervision used
two weighted emulator slots and a finite deadline/disk guard; all owned
processes exited and locks released. Evidence includes exact source identity,
relevant dirty/new-file patches, fixture logs/receipt, verification and cleanup.
