# Pharaoh demo: current Nubt gameplay, 2026-12-02

Task T-5289186c; nonpublic, localOnly original demo. Run evidence:
`scratch/runs/20261202-pharaoh-current-gameplay/`.

This task concerns compatibility and performance of the Windows 98 emulator.
Only ordinary supported `test/run.js` and `tools/ctl.js` controls were used.
There were no guest, memory or resource patches, cheats, Wine references,
workers, benchmark boxes or public deployment. No compatibility fix was made.
The previously rejected GetCaps action was not retried, repaired or rerouted.

## Media and tested build

All 304 manifest-listed files were present with their recorded sizes:
124,565,369 bytes. The browser manifest SHA-256 remains
`8cad6bf68a5e01e47c6eb1d20718d1c852ad94bcc87a5392072e4f4a68e35382`;
the 1,589,248-byte executable remains
`4159e2e8b7aee3e682b01d8f9cc27a75d8b752305b298887e96e48337427e5ee`.
The prior water-service evidence and frozen baseline are LOST locally, not
regressions and not evidence for this new run.

The full `flock /tmp/wine-build.lock bash tools/build.sh` passed. The retained
current shared-main build is 2,623,038 bytes, SHA-256
`c7d901a17a2c9f4ab013cce07ea00e6e36ee6aab7f5cced0df803414a40eee95`.
Its recorded Git head is `390ca2e876d7bf44ff27dcf64c1414a9fd79ed85`;
foreign working changes were preserved. All 152 compile-input hashes matched
at the subsequent check. Source hashes, exact modules, ordinary input log,
Git identities and relevant patches are retained. The source patch deliberately
excludes `src/09a8*` to avoid reconstructing the rejected action; use the retained
module bytes, not a claimed complete clean-source rebuild of that excluded path.

## Personally inspected gameplay

Fresh route: Play Demo → Predynastic Period → default name → Nubt. No old save
was imported. Execution used 800×600, 100,000 blocks per batch, cooperative
threads, repaint every batch and entropy seed 5,289,186. The default 512 MiB
guest required one common weighted emulator slot.

| Capture | Observed state |
|---|---|
| `04-menu.png`, `05-period.png`, `06-name.png`, `08-nubt-briefing.png` | Actual route screens; the Nubt briefing requests houses. |
| `09-nubt-city.png` | January 3500 BC, population 0, treasury 13,500. |
| `10-road-preview.png`, `11-road-built.png` | Roads selected at (625,350); drag (100,300) → (420,300). Road persists after release; treasury 13,500 → 13,448. |
| `12-housing-built.png` | Housing selected at (625,305); drag (160,318) → (340,340). Plots persist and treasury becomes 13,328. The game warns some plots are too far from a road; inaccessible plots subsequently disappear. |
| `15-immigration.png` | February 3500 BC, population 11; occupied huts and arriving people, treasury 13,328. This occurs before changing clock cadence. |
| `16-occupied-village.png` | Population 14, occupied huts and changed people/animal positions. |
| `A2.png` | Later restored village: population 19, occupied huts, treasury still 13,328. Exact C2 PNG equality is checked. |

The first title capture still showed animation. Escape opened the normal quit
dialog; No continued that original scope. The eventual Click to Start prompt
was at (400,525), lower than the historical table. Later clicks followed the
inspected screens. Construction used separate supported DOWN, step and UP
commands; final physical-up state was observed.

Startup and construction used 5 ms per batch. At batch 8,697, ordinary supported
control action `tick` changed cadence to the documented 200 ms default without
changing the current guest time (43,485 ms). The saved clock carries that state.
The representative village snapshot was saved at batch 8,798 without refusal.
This establishes road/housing response and ordinary occupation/world progress;
no Well, water-service evolution or mission completion is claimed for this run.

## Restore and failed scopes

Aligned A2/C2 compare batches 8,798 → 8,848: memory hash
`816e95d7:f07df57a`, 4,384 identical guest crossings and digest
`00fe0033:e00ddbf0`, all 19 host parts and PNG equal. R3 round trip matches
all 23 chunks apart from META. Source pins match across A2, C2, R3,
calibration and recording starts. During recording another owner changed
`tools/region-layout.js` on disk. Its pre-run hash recovers exactly from the
recorded Git object; runtime host pins were unchanged. The retained module
was not replaced. This drift is explicitly recorded in the capsule.

Preserved limitations and excluded attempts:

- The first A/C attempt compared the same endpoint but armed crossing origins
  at 8,798 and 8,799. Memory/parts/PNG matched; crossing comparison correctly
  failed. A fresh aligned comparison supersedes it.
- A comparison command ran before R had finished slot admission and found no
  Q2 snapshot. This is a retained harness error, not an emulator failure.
- R2 exhausted finite 120-second slot admission, exit 200, before guest spawn.
  R3 is a distinct fresh scope; it completed normally.
- The original ordinary quit was acknowledged and its supervisor reports exit
  0, `leaked:false`, with every tracked PID absent. Its outer tool session
  returned 143; that discrepancy is retained. The endpoint was closed and never
  contacted again. Later verification uses separate finite native scopes.

## Qualified replay capsule

The immutable `scratch/perf-suite/pharaoh_demo/recipe.json` is a validated
`game-measurement` entry, SHA-256
`e38e2e5691538b951bf1847fd0e1b8208116077ec8999c3b9ad5340e8d8fab21`.
Its representative `Q.wasnap` SHA-256 is
`2c81691babffe29e437c35e33ff9bc9793bc4cf441b4d5aecc0319dada0d126a`.
The exact snapshot module SHA-256 is
`57a92e5e160ad3d1e86254390cec717f17c123f3206531d57a4601b306816bdd`.
Input, source/module hashes, recovery recipes, A/C/R checks, selected inspected
captures and native-scope receipts accompany it. The prior preparation recipe
is retained byte-for-byte as `recipe.preparation-20261202.json`.

The complete 48,766,660-byte WARP has SHA-256
`b3886bab1a808d24e5304a731ff69adecef7f7e29449d18936dfb643b311daa5`.
Strict full-memory replay and an independent grammar audit passed its sole
segment, including END, call stacks and absence of trailing data. Recorded
and replayed hashes are `[2171508183,4034786682]`, matching A/C/R. The window
contains 350 run calls, 51 marks, 21,957 exports, 4,264 imports and four
instances. Heavy synchronization used the supported default policy; no custom
read/pure narrowing was applied.

Actual boundary observations, rather than inferred duration or frames:

| Counter | Batch 8,798 | Batch 8,848 | Delta |
|---|---:|---:|---:|
| Guest clock, ms | 63,485 | 73,485 | 10,000 |
| Main presentation events | 6,138 | 6,187 | 49 |
| T1/T2/T3 presentation events | 0/0/0 | 0/0/0 | 0/0/0 |

Thus the all-instance denominator is 49 presentation events over 10 observed
guest seconds. Logical game frames are unknown. CPU time and FPS were not
measured on this ops box; correctness replay used a zero clock. The capsule
is queued for V8 and SpiderMonkey on a quiet runner, with no speed claim.

All owned game/replay processes are closed, supervisor leak checks are false,
and tracked PIDs are absent. No benchmark box was created: box ID, state,
expiry, creation/deletion times and stop receipt are all null. Only this note
is published to Git; the evidence and immutable capsule remain ignored local
artifacts with exact recovery pins.
