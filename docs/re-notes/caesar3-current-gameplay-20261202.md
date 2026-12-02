# Caesar III: current-source gameplay, 2026-12-02

Evidence: `scratch/runs/20261202-caesar3-exec/`. This investigation executes
the original demo to verify Windows 98 emulator compatibility and guest input.
It uses the maintained `caesar3_demo` route and authentic local installed media;
all 114 registered media paths were hashed, without downloading or changing them.
The existing registry and `caesar3-demo.md` preparation changes belong to other
work and were preserved.

The maintained title → Start new game → governor name → Continue → Assignment 1
→ To the city route passed on a fresh current-source module. Reviewed captures
show the accepted name **Codex**, an 800×600 city in February 500 BC, and the
native **Game Paused (Spacebar Continues)** banner appearing and disappearing
after separate Space inputs. This demonstrates responding guest keyboard input.
No emulator execution blocker or speculative repair was found.

A second fresh bounded run used the same route, paused the city, selected the
housing tool, and made four individual placement clicks alongside the existing
road. `construction/housing-placed.png` shows new plots and treasury **1980**
(initially 2000). After unpausing and 2500 further execution batches,
`construction/city-later.png` shows occupied tents and **population 10, April
500 BC**. This is actual construction and immigration, not an assignment
completion or a performance measurement. `construction/inputs.json` and the
guest input log retain commands, replies and actual batch boundaries. Both
runtime supervisors report exit 0, no signal and no leaked processes; each
run held `/tmp/wine-goal12-emulator.lock` and had an independent finite watchdog.

The tested module is
`c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`.
The first full build failed at the callback ownership census before compilation;
the initial investigation therefore used an isolated canonical compiler output.
After the coordinator repaired the census, perf-live's normal locked full build
passed. Its canonical module was independently compared byte-for-byte with the
tested module and matched. Both the initial failure and later passing build log
are retained. The source commit, binary working diff, untracked source patches,
host-source observations, media hashes, module, commands and runtime logs are
retained in the evidence directory.

## Task C3-CAPTURE-20261202: restore maintained capture and measure the city

The remaining measurement blocker is precisely reproduced: searching current
`test/run.js` for `snapshot-save|snapshot-load|replay-record` returns no matches.
These flags have no implementation in this runner. A restored standalone WARP
replay helper cannot create the missing game capture. No ignored flags were
passed as a purported snapshot, and no fabricated replay or CPU numbers were
recorded. Coordinate with perf-live on the host/runner integration rather than
restoring upstream files over shared work.

Done means a bounded B+N representative city `.wasnap` that restores exactly,
an authentic approximately ten guest-second WARP window, exact module/input/log
hashes and observed presented-frame work, and fixed-work replay process
user+system CPU per guest second and presented frame under d8 and SpiderMonkey.
Installed shell wrappers exist at `~/.jsvu/bin/v8` and `~/.jsvu/bin/sm`; absence
from PATH is not absence of the engines. Actual bounded version probes, also
under the fleet lock, exited 0: **V8 15.7.57** and **JavaScript-C158.0**.
Neither engine has a Caesar III replay CPU measurement. `followup-task.txt`,
`snapshot-flags-search.json`, and `tooling-blocker.json` preserve the task and
reproducer.

The perf-suite recipe remains explicitly `game-preparation`, never a measured
entry. No readiness promotion, audio/touch/browser qualification, assignment
completion or public deployment is claimed. Historical missing run folders are
lost evidence, not new regressions. No remote box was created; box ID, state,
expiry and stop receipt are null.

## Snapshot/WARP capture resolved, 2026-12-02

Follow-up evidence: `scratch/runs/20261202-caesar3-record-quietqueue/`, with
the accepted capture under `batch-clock-pinned/`. The historical runner-wiring
blocker above is resolved: the current runner implements snapshot save/load,
verification and WARP recording. No emulator implementation change was needed.

The retained construction input route again reached the original demo's live
city. Personally inspected fresh captures show occupied tents along the road,
population **10**, treasury **1980**, and **April 500 BC**. The snapshot saved
at actual batch **7400**, requested as `7400+20`, without a refusal or slide.
`tools/snapshot-verify.js` proved continuation through 7450: identical memory,
**1,156** guest-caused import crossings and digest, all **19** host parts,
byte-identical end PNGs, and an exact non-META snapshot round trip.

The accepted WARP records 7400..7450 with explicit `--clock=batch
--tick-ms-per-batch=200`. Its original boundary observations are **1,479,800**
and **1,489,800** guest milliseconds: **10,000 ms**, with **41** presentation
events and **242** `run` calls. These are capture observations, not a duration
inferred from batch count or a headless FPS measurement. Node replay used a
disabled clock (`now: () => 0`) and matched the full memory hash
**3188948670:3601648261**. Exact metadata checks passed for 5,337 export calls,
1,093 import calls, two instances, 344,064 patched bytes, call-count sums,
window endpoints, and total log bytes. There is one complete WARP file and
no continuation segments. The recorder exit PNG is at 7451; the verified
continuation PNG is at 7450.

The first recording was rejected because the current default retired-block
service clock reported **2,002,551 guest ms** for the same batch range. Its
snapshot verification passed, but that recording is excluded and was never
replayed or promoted. The next fresh batch-clock attempt stopped before guest
execution when a shared checkout sync changed the JS region mirror. A fresh
scope used the documented `WINE_REGION_MAP` pairing: Git `6ab6a34d` supplies
the exact mirror whose SHA-256 matches the first verified capture's source
inventory. No layout or snapshot validation was bypassed; no failed endpoint
was reused. Both failed scopes closed without leaked processes.

The accepted base module remains the previously full-build-matched
`c343bec435d201d9c9864b593bfa3aba1a316bf5ccddc3b8080f96efdae68644`.
Its source commit and binary WIP patches are inherited explicitly; accepted
runtime host commit `d37a802b408ded99811ad58337397909734f9f38`, working patches,
source hashes, mirror recovery and module identities are retained separately.
Runtime source hashes were unchanged across the accepted capture. All 114
original media hashes matched again; no media was copied.

The validated canonical capsule is `scratch/perf-suite/caesar3_demo/recipe.json`:

- recipe SHA-256: `0908c18b955383b3b43ad26a5162170982511fd0c43cf36db3d7663bbd4bca19`;
- snapshot: `064fd00493c62cdd963c5c698036a7ea95e829e52ef9919dc002f0d04a62ff09`;
- snapshot twin: `08c54b7678067b060f07db85992516226b0d1a16b17dc7d049a6267de1210cb8`;
- WARP: `3efda180a64036e35a257321252e11b6da27d2130f7c091d7c973be9a3bf4184`.

The original preparation recipe is preserved byte for byte as
`preparation-recipe-20261202.json`. The completed capsule was queued on the
board for the sole quiet benchmark worker. That worker created its first box
while Caesar III waited for admission, so Caesar III was not in that batch.
V8/SpiderMonkey CPU measurements remain pending; no local CPU/performance rate,
readiness promotion, assignment completion or public deployment is claimed.
The successful capture supervisor closed with exit 0 and no leaked processes.
This worker created no box: ID, state, expiry and stop receipt are null.
