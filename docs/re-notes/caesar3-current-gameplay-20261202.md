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
