# Cave Story English: fresh browser combat, sound and Quit

Fresh ordinary browser play on published main reached the Life Capsule,
Gunsmith and Polar Star, then three continuous First Cave combat/retreat
segments at approximately the original 50 game steps/s cap. Sound, guest
input and natural Escape / Escape Quit passed. This is scoped browser QA on
this host; the perf-suite entry and full P1 release remain **open**.

Evidence: `scratch/runs/P1-cave-busy-browser-20261223/`.
[Recovery recipe](../perf/recipes/cave_story_en/busy-browser-20261223/README.md).
Ordinary guest input and read-only original game-state observation serve
Windows 98 emulator compatibility. No guest, health, save, weapon, enemy or
media bytes were injected.

## Identity and admission

Pulled main first. The predecessor's positive whole-scope cleanup, terminal
result and actual absence of model3972420/launcher3972410 were checked before
any browser/game work. Its failed 40-minute ORIGINAL capture remains closed:
this run supplies neither its missing END nor RECORD.

Runtime source was published `f37a97fb7a009acb03af4de1de4892783fd882d3`,
with 7,762 source-reader entries. All 188 actual canonical compiler reads,
176 distinct inputs and 165 compiler facts match the reused module by
reference: `P1-diablo-published-queue-gameplay-20261222/current.wasm`,
2,950,067 bytes, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`.
All 439 original English media files plus three dependencies were rehashed
before and after. English EXE SHA-256 remains
`fa18379fe942ecb5fd69360ede81675ad6bb8b743bef2120305c4b439c732218`.
The established published runtime reader and pinned HTTP exclude held14 and
the shared dirty module. Final audit verifies unchanged held bytes/binary
diff, 424 served responses, nine bundles and 169 exact completed exchanges.

This was the sole worker model and exclusive holder of all four runtime
leases. Admission had 4,457,824,256 B available RAM and 7,865,880,576 B free
disk. Headful Chrome151.0.7922.108 ran on this four-core AMD EPYC Linux box,
X11 `:0`, viewport1280x900, Node24.18.1. Normal guest Workers, default clock,
slice100000, presentCap0, rendering, audio and assets were preserved. No
`--count`, perf-verify, CPU profile, quiet benchmark box or laptop was used.
The CLI earned state has no supported maintained browser restore path;
this run used New and the ordinary capsule/Gunsmith route, without a new
browser snapshot framework.

## Complete rate windows

The existing legal120-step submission helper and independent browser bounds
remain in force: at most120 steps per request,60 per segment,six segments.
Each window comprises three legal requests, without an intervening pause.
The complete denominator starts at the first initial observation before
Resume and ends at the final observation after Escape. It includes control
transitions, queue gaps and the selected midpoint screenshot; nothing is
cut out of the window.

| Segment | Original game counter | Seconds | Game steps/s | Explicit presents | Presents/s | PageFPS, rolling HUD range |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Combat1 | 8218→8538 | 6.468 | 49.474 | 323 | 49.938 | 59.890–60.011 |
| Combat2 | 8538→8797 | 5.236 | 49.463 | 262 | 50.036 | 59.956–59.997 |
| Retreat3 | 8797→9136 | 6.843 | 49.537 | 342 | 49.976 | 59.947–60.003 |

Game speed is the actual original DWORD at0x49e1ec, incremented after the
original 20ms pacer, divided by browser `performance.now()` elapsed seconds.
Its provenance is recorded in the
[original counter/cap investigation](cave-story-english-busy-cadence-20261220.md).
It is a passive memory read, not a counted instruction or an injected
counter. Explicit presents use maintained `WinePerf.presentsTotal` deltas.
PageFPS is the separate rolling rAF readout, **not game speed**. For example,
247.700 retained seconds tagged PAUSE contain zero game-counter steps while
presents continue around50/s and pageFPS around60.

All 1,025 passive observations and 512 consecutive maintained HUD stream
packets survive, including loading, title, dialogue, transitions, controls,
pauses and retirement. `all-sample-intervals.jsonl` retains every adjacent
pair, including boundary/reset/no-guest rows. `rates.json` records every
phase aggregate and any slow active interval. The 34 wholly within-phase
busy pairs span46.153–51.951 steps/s at roughly500ms sampling; none is below30.
Their quantization and boundary-inclusive whole-window denominators are
explicit. Boundary pairs are retained, not relabeled or used to select a
faster subset. The HUD's own phase timings remain in the raw stream.

Full-session host load1 ranged1.48–5.46. During the three windows it ranged
4.98–5.06,4.41–4.86 and4.95–5.43 respectively. These are observed browser QA
rates under that load/configuration, not generalized quiet CPU or A/B results.

## Gameplay and consequences

The original capsule raised health/max3→6. The original chest awarded weapon2,
level1; the personally reviewed `18-polar-star-full-message.png` shows the
English award. The original transmission completed, and ordinary movement
returned to First Cave's lower pool.

Selected `25-busy-1-mid.png`, `26-busy-2-mid.png` and `27-busy-3-mid.png`
show the actual critter/bats, movement, damage and subsequent retreat.
Commands and dense read-only movement traces retain firing, jumping and
positions. During Combat2, slot185/type64 loses HP2→1 at counter8587;
slot198/type65 changes to type3 death smoke at8642, then disappears at8743.
These are same-stage observations during ordinary shots, not an asserted
immutable NPC lifetime across map transitions. All misses remain recorded.

Health follows6→5→4 on the route,4→3→2 in Combat1, and2→1 in Combat2.
Retreat3 remains at1. There was no gameplay death, Retry or Reset. The whole
third window includes its quieter tail as the player leaves the critter
behind. Midpoint images establish visible enemies at those moments; no
per-frame camera census or uniformly crowded scene is claimed. This is a
representative lower-First-Cave encounter, not proof for every denser scene.

Active master audio observations163/165 have running22050Hz WebAudio,
256 samples, time443.930703→445.498050, peak0.367239→0.256193 and
RMS0.134643→0.093219. Original counters9142→9221 advance between them.
These are actual nonzero mixed master samples, not paused voice flags or
replacement audio. Physical speaker output was not measured.

## Quit and closure

The personally reviewed `28-normal-escape-pause.png` shows the original
Escape pause menu. Second Escape naturally exits with code1. Observations
168/169 prove exited/stopped, memory released, runtime retired, no main
Worker, no threads/shell entry, all physical keys released, no pinned memory
and no forced retirement. `guest-quit.json` was saved **before** the separate
client.finish request.

Actual tool88211/native/client/Chrome all join0. Controller and Chrome
retain both actual pipe EOFs; controller gzip finish/fsync passes. The outer
PTY has no independent stdout/stderr pipe objects, so none is invented.
The receiver was disposed/fsynced, the resource sampler stopped after native
and client joins before workspace removal, all34 tracked PIDs are absent,
all4 actual leases are free, and both temporary roots were removed. The scope
is permanently closed. Resource extrema: maximum tree RSS2,755,964,928 B,
minimum available RAM3,276,681,216 B, minimum free disk7,560,507,392 B,
maximum combined allocated output53,575,680 B. No guard triggered.

Only documentation is published; no runtime source changed and no new FULL
build or regression-suite result is claimed. Host-only caller/runtime
preflights are separate from normal build/test evidence. Final run-dependent
analysis, source/media audit and whole-scope closure pass. No deployment,
worker, benchmark box, CPU7992, Braid or manual recovery was performed.
Box ID/state/expiry/stop receipt are all null. Perf entry/full release remain
unproven; this result does not repair or reopen the failed predecessor.
