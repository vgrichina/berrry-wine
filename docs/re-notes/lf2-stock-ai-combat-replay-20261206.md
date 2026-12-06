# Complete stock-AI LF2 combat recording

Evidence and exact recovery recipe:
`scratch/runs/lf2-stock-ai-combat-replay-20261206T021019/`.
This is emulator gameplay/input compatibility and functional recording work;
guest inspection explains emulator behavior. No emulator fix was required.

One normal strict S4755 restore runs stock P3 Rudolf versus Computer Deep
on Difficult. Ten balanced control choices use numeric arrows, Enter13,
Shift16 and Ctrl17. Every one of the38 key edges is consumed and dispatched;
13 immutable atomic jobs each advance at most5 TOTAL batches. All173 wire
requests have matching atomic ACKs. No UNKNOWN, retry, stale endpoint contact
or second original occurs. Selected personally inspected frames show ordinary
movement, jumping, attacks, CPU counters and knockdown/recovery. No Summary
appears and no new isolated player damage or numeric HP is claimed.

The complete two-segment `combat.warp` records4756:4806. Actual recorder
SNAP/END clock observations are951000 and961000 guest milliseconds:
**10,000 ms and178 presentation frame-end events**. Logical game frames are
UNKNOWN. These are gameplay denominators, not CPU/FPS measurements.
END, closed writer and no remaining recorder FD are verified before ordinary
Quit at4807; native exit0 and both EOFs. The extra neutral batch closes the
loop-top END and is outside the recorded window.

Strict V8 15.7.57 and SpiderMonkey C158.0 replay passes3919 export and74912
import crossings. Each engine checks the full536870912-byte memory and all
4412 actual-instance private mutable globals at BOTH endpoints, including
wrapper-depth0, exact instance/schema cardinality and every consecutive batch
mark. Timing is disabled. Neither replay uses loose crossing checks.
The snapshot twin is reconstructed and byte-checked in memory without a
module copy; `replay-check.cjs` and `recovery.json` retain the command.

Artifact SHA-256:

|Artifact|SHA-256|
|---|---|
|Referenced base module|`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`|
|Referenced S4755|`f88e9233518a7d51dde83391f75df59589cdf4699162723ac49d891cdd073f06`|
|Derived snapshot twin|`aeb03b5df80acbab0260348b407a91ee3abb157fe1d3d07067bf3cbce6466dfb`|
|combat.warp (268753280 bytes)|`c25ddf04b3ec596a68c50464e695ae12eca4e41e692fcbfae5dcd370c94dfc1b`|
|combat.warp.s1 (3996 bytes)|`1641fac96c52adb52d0e422f2a5b2e48d374e474427c5856e0678940b85df737`|

Absolute Node24.18.1 executable SHA/zstd preflight precedes transport.
The SAME final395-source runtime pins cover fixture and original, actual MIDI
helpers, matching facts and153 compiler inputs. Postflight has zero drift;
all149 actually loaded unique JS/JSON files are covered. Harmless fixture
qualifies every planned command shape, all seven numeric keys, balanced mouse,
snapshot reads/save/strict restore and ordinary Quit. Its WARP strictly
replays full512MiB/all4412 globals on both engines. Changed saved-global,
wrapper-depth and extra-global restore negatives fail; atomic regression
passes1600 scans and duplicate/UNKNOWN guards. Production S4755 restore checks
full512MiB,4411 saved globals, one instance and19 host parts before input.

The recorder's optional `--replay-page-hashes` flag also automatically emitted
sparse `.final` diagnostic memory sidecars. Their identities are recorded and
these task-owned sidecars were removed after successful replay; they are not
needed for recovery. No explicit memory dump was requested. Five selected named
screenshots remain, with discarded capture hashes retained.

The older two-human9.6-second WARP and canonical0ed recording are unchanged;
this distinct stock-AI WARP does not replace either or publish a perf entry.
Weighted admission, finite supervision, recording-size and disk guards are
retained. Sampled home space stays above1.5GB. All own runtime processes and
watcher exit, with locks released. No workers, remote boxes, module/media copies,
CPU numbers or deployment. Box ID/state/expiry/stop receipt are null.
