# Cave Story English current-release check — 2026-12-20

English `cave_story_en` freshly reaches Start Point and First Cave on published
main, accepts ordinary movement/jump/door input, produces nonzero browser audio,
and exits through the game's normal Escape → Escape Quit route. **Not release
ready:** a representative busy scene and an English perf-suite entry remain
unproved. No promotion, deployment, registry change, emulator fix, or Japanese
metric relabeling accompanies this note. Closed CopyRecord remains closed.

Evidence: `scratch/runs/P1-cave-story-release-20261220/`. Input and original-game
inspection here test the emulated Windows 98 compatibility implementation; they
do not capture real users' input or perform security work.

## Exact source and media

Initial strict pull selected published main
`0d779b720aa05d3188cd8d45e7ca3af6e36cd2ad`. The existing maintained Git source
reader supplied published runtime source, excluding the 14 foreign tracked WIP
paths. No source-tree copy was made. The reused canonical module is 2,938,135
bytes, SHA-256
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`;
all 163 compiler WAT inputs match that Git pin. `source-config.json`, the read
and browser-served audits, and `module.json` retain the actual identities.

The maintained pinned fetch restored the **English** fixture on December 20.
All 436 manifest entries have their declared sizes; 439 local files were hashed.
English `CaveStory/Doukutsu.exe` is 1,478,656 bytes, SHA-256
`fa18379fe942ecb5fd69360ede81675ad6bb8b743bef2120305c4b439c732218`.
The manifest's pinned archive SHA-1 is
`aa9aca14e95914acc9799b651b5f5bd21847edb1`; Config.dat specifies Courier New.
`media-check.json` identifies the fetch receipt and media checks. The Japanese
`cave_story` application, executable, routes and historical numbers are distinct.

## Fresh ordinary browser gameplay and lifecycle

The headful Chrome launch used the ordinary shell `launchApp('cave_story_en')`
route, its default Worker backend, original assets and a fresh profile. Only
`DBUS_SESSION_BUS_ADDRESS` was omitted from the Chrome child environment; the
15,000 ms startup timeout was unchanged. All three emulator locks were acquired
in order before this supervised browser scope; admission was 16:02:37 UTC.
No guest state, clock, coordinates or executable were patched.

Ordinary Z advanced the English opening conversation to Start Point (stage 13,
health 3). A mistaken early jump dropped the player into water; inspection delay
led to ordinary drowning. Those water/death intervals are excluded from cadence
and cost conclusions. Normal **Yes** on the game's retry prompt restarted Start
Point. Left movement and a jump reached the left slope, a right jump reached the
upper ledge, right movement aligned the door at x159.924/y48, and Down entered
**First Cave** (stage 12, x592/y176). Left movement reached x524.125/y208;
left+jump crossed the first spike and settled at x461.785/y237.107, still health 3.
Selected named screenshots and command/state JSON preserve the visible route.

First Cave's actual master audio analyser returned 256 samples, peak
**0.222450**, RMS **0.067626**, AudioContext running. Advancing context time alone
was not counted as sound proof.

Escape displayed **ESC:Quit / F1:Resume / F2:Reset**. A second ordinary Escape
produced guest exit **1**, stopped=true, Worker=false, memory=null, no windows
and no audio context. This is the original game's normal return value: its
Escape handler at 0x40dd70 returns 0 for Quit; the gameplay loop propagates that
at 0x410501; the outer loop performs cleanup and returns 1 at 0x40f718, and
WinMain returns 1 at 0x412b7e. The original disassembly is retained.

The run-local harness incorrectly required guest exit 0. Its subsequent 10 s
wait timed out and therefore the **harness/native receipt is exit 1**, not a
passing exit-0 receipt. This does not erase the observed normal guest Quit.
The scope was then closed, Chrome/profile removed, and native supervision
reported no leaks. No stale endpoint was contacted and no Quit retry was run.
A generated optional `build-info.js` absent from Git also returned a recorded
server error; it did not prevent launch, gameplay, audio or guest Quit.

## Native cadence and diagnostic cost

These are **shared ops-host diagnostics**, not quiet-box CPU benchmarks.
Read-only original memory observation uses the game's completed-step DWORD
0x49e1ec: the gameplay loop increments it once after the pacer returns, at
0x410890..0x410899. Pacer 0x40b340 advances its deadline by **20 ms** (50 Hz),
waiting with GetTickCount/Sleep(1); after >=100 ms lateness it resets the deadline.
Counters were monotone, stage and health stayed stable within each window,
and deadline-minus-20×counter stayed within a single 20 ms boundary. Resets
across New/retry and non-gameplay intervals were not mixed into rates.

| Healthy window | Completed steps / elapsed ms | Steps/s | Canonical presents | Present p95 / p99 ms | Worker elapsed ms/step |
| --- | ---: | ---: | ---: | ---: | ---: |
| Start Point, 10 s | 502 / 10004.155 | 50.179 | 501 | 28.585 / 39.585 | 5.098 |
| First Cave entry, 10 s | 500 / 10011.180 | 49.944 | 500 | 22.165 / 30.175 | 3.612 |
| First Cave after first jump, profiled 10 s | 501 / 10004.760 | 50.076 | 501 | 24.925 / 31.630 | 4.456 |

The emulator presentation cap was **0** (disabled), so the observed ~50 Hz is
consistent with the game's own 20 ms pacing. A 616 ms first-spike movement/jump
window had 30 completed steps, full health and changed coordinates; it is input
proof, not a representative throughput window. Callback `directdraw:null` and
numeric slot 1 describe the same publications; only numeric slot 1 is counted.

The 10.386 s primary guest Worker profile sampled 74.54% idle,
`IDirectDrawSurface_Blt` 9.69% (1006.199 ms sampled residency), `uop_fast` 3.37%
and `dx_clipper_contains` 1.80%. Main-page putImageData sampled 3.78%. The second
Worker was 96.96% idle. These identify opening-scene rendering costs; sampling,
control, screenshots and shared scheduling affect them. Worker elapsed time is
not CPU time and no quiet fixed-work median, hardware-browser pass or dense
combat/busy-scene result follows.

## Tests, retained gaps and scope errors

Published maintained `test/test-cave-story-controller.cjs` passes grouped-request
rejection, nonce, input balance, ACK serialization and permanent closure checks.
`test/test-h3-scoped-git-source.cjs` passes source-reader inheritance and refusal
coverage; the logical-frame observer focused test passes. No tracked code was
changed, so no full build or new emulator regression test is claimed.

An early invocation of the candidate-corpus test was mistakenly treated as
inventory-only. It actually compiled and spawned its bounded CLI smoke without
the required all-three-lock/native wrapper. Its READY output is **excluded from
all runtime and release proof**; `excluded-smoke.json` and the original log retain
the error. This was disclosed on the board during the task. The supervised,
locked ordinary browser described above supplies the gameplay evidence.

`docs/perf/recipes/cave_story_en` and `scratch/perf-suite/cave_story_en` were
absent. Japanese `earned-start-7344` directories were empty locally; absent
historic saves are not regressions. Historical Japanese metrics are not current
English evidence. The known full-512-observer capture timeout was not repeated,
no replacement recorder/framework was added, and no perf entry was invented.
No quiet benchmark box was created (box ID/state/expiry/stop receipt: null).

No continuation snapshot was earned. A separate supervised CLI preparation
first failed before execution because its launcher named a nonexistent Node
path. The corrected launcher waited behind other owners for all three locks;
it was cancelled before admission at task closeout, with no CLI endpoint or
game process created. Browser reached-screen evidence remains the named PNGs
and original-state observations. No missing historical save is treated as a
regression.

Final source/media publication checks are recorded in the run's final result. The full release standard remains current gameplay,
sound, input, normal Quit, busy-scene/native-cap performance and a perf-suite
entry. This task advances the first four and measures opening-scene native
cadence; the remaining busy-scene/perf-entry gaps stay explicit.
