# Homeworld: ordinary Scout movement, 2026-12-02

T-3446ed2f / T-797f7d86. Evidence:
`scratch/runs/20261202-homeworld-ordinary-gameplay/`.

The fresh original demo establishes ordinary **7 × SCOUT** selection and
movement beyond menus. This is Windows 98 emulator compatibility work on the
nonpublic demo. Its EULA forbids reverse engineering/disassembly; this task
uses ordinary controls, screenshots, input-delivery traces and supported
whole-state snapshots/replay only. No guest disassembly, memory probes,
patches, cheats, asset edits, Wine, installer replay or public deployment.

All 15 original manifest entries match their sizes, and all 19 media/provenance
hashes match the retained original receipts. The executable is 4,076,544 bytes,
SHA-256 `84b4f03bdb06a6639f26ae527084754b1aec2aa0b6d93b283863d87c6bb55796`.
The retained installer matches SHA-1
`27fd4faf192b06c8520e8b25284711f6a5824e87`. Nothing was fetched or installed.
Guest cwd is `C:\`, executable `C:\homeworld.exe`, software rendering at 640×480.

## Fresh source and actual module

The named build passed under `/tmp/wine-build.lock`. All 152 compiler inputs
match before/actual-read/after hashes; 7,486 actual source/compiler reads were
checked. Source baseline is `6c5019d61e8ceb054720d81364093fca64fa1968`, with
retained binary diffs, new-source patches and runtime read pins.
The named module is
`74e78fc66fa099c6f75fb4d4fe70ee597d5dbd17accd7b4f6353aa82adab7da8`;
its snapshot twin, observed at actual `WebAssembly.compile`, is
`5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d`.
These are newly compiled outputs, despite matching another current build's
deterministic bytes. No historical module, snapshot or WARP was executed.
The clean DirectX source digest is
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`;
the retired GetCaps patch remains excluded.

The first successful full build was not admitted because this worker's
inventory omitted compiler `PROVENANCE.md`; its files remain under
`preflight1/`, unexecuted. A separate fresh build included all compiler files.
One startup scope then refused an unpinned bundled `stdole2.tlb` before WASM
loading. Its driver initially failed to propagate child exit 1; both the
child failure and corrected harness behavior are retained.

## Personally inspected ordinary route

`investigation3/commands.jsonl`, replies and `ordinary.log` retain the adaptive
controller. Each screen was inspected before the next game interaction.
The controller uses 100,000 blocks/batch, 200 virtual milliseconds/batch,
cooperative threads, entropy seed 5289186 and a 1,200-second game limit.
Inputs implement original game controls inside the emulator, not real-user capture.

| Batch | Observed action/screen |
| --- | --- |
| 1400 / 1410 | Inspected menu; Single Player down/up at (320,221) |
| 1510 / 1520 | Inspected Kushan fleet picker; START at (554,448) |
| 1620 / 1630 | Inspected training alert; START at (322,267) |
| 2630 / 4630 | Loading, then personally inspected rendered shipyard intro |
| 4630 / 4640 | Escape down/up; delivery trace records dispatch at 4634/4655 |
| 5540 / 5640 | Mission and neutral comparison: fleet beside Kharak |
| 5640 / 5650 | Scout click at (260,207) |
| 5680 | **7 × SCOUT**, seven health bars; M down, up at 5690 |
| 5710 / 5720 | Movement disk, then pointer at (450,350), inspected before order |
| 5720 / 5730 | Destination click down/up at (450,350) |
| 5750 / 5850 | Turning/trails, then sustained group displacement relative to Kharak |

The upper selected health bar moves from approximately x253–273/y196 to
x332–354/y219. The formation moves down/right around the planet, and the
selection label persists. No camera controls were sent. Ambient animation
exists; background pixels are not claimed identical. `gameplay-review.json`
names the reviewed screenshots. This proves selection and movement, not
mission completion, audio, browser controls or speed.

## Interruption and closure

The earlier scope in this task reached loading, then its supervisor received
SIGTERM at 15:57:08.916 UTC, before its deadline. The signal sender is unknown.
The independent disk guard had not fired (2.93 GB free). Native supervision
closed with exit 143/no leaks; tracked and helper PIDs were independently
absent. No stale endpoint was contacted. This does not establish a guest fault.

The separately named `investigation3` used a detached, finite supervisor and
independent 1.7 GB disk guard. It reached the movement proof and closed normally,
exit 0/no leaks. Its actual compilation/135 host compilation records/180 file
reads have no pin violations. A requested save at parked batch 5850 actually
completed at **5851**, as the control status and snapshot metadata record.
That fresh seed is used only within this task's continuation proof.

## Snapshot correctness and recording

Corrected fresh S/A/C/R spans 5851–5901. A saves S and continues from the task's
own fresh movement seed; C and R each explicitly load S with exactly one load
argument. `investigation3/sacr-explicit/verdict.json` binds those commands and
the actual audited loads. The initial verifier's duplicate base load argument
made C and R load the seed instead. Those original receipts remain unchanged
and **excluded**, despite their verifier reporting PASS. A's save and continuation
remain valid and are compared against the corrected C.

All 512 MB match (`f3861f0d:bf4d0628`), with 18,349,713 guest import crossings
and identical crossing digest, all 19 host parts, end pixels and 22 non-META
chunks. All 4,322 base mutable globals plus the twin's run-depth global match
for all three actual instances at both endpoints. Raw endpoint values and
comparison receipts are retained. The closed seed and roundtrip duplicate
were gzip-compressed only after decode-SHA verification, reclaiming exactly
73,747,176 bytes. The corrected roundtrip snapshot reclaimed another 36,873,589
bytes after verified compression; canonical S remains raw. Recovery manifests
retain both original and gzip hashes. These are this task's fresh snapshots.

The maintained producer's tiny calibration at 5851–5852 completed with actual
END/EOF, 200 actual guest milliseconds and **one** presentation-counter increment
(main 2068→2069; both cooperative instances 0→0). Two MARKs are boundaries,
not two frames. Strict FULL replay matches all 512 MB and every mutable global
of all three instances at both endpoints. There are 511 export calls, 318,051
import calls and 20 `run` calls. No settings, loose comparison, flush or promoted
writer was used. A changed global word is rejected. Original stdout, stderr,
recorder receipt and raw endpoint globals remain immutable. The closed
59,579,928-byte calibration WARP was losslessly compressed to 14,916,519 bytes
after strict replay and decode-SHA verification.

## New blocker: full recording capacity

Gameplay is proven; the representative perf entry is **not complete**. The
full 5851–5901 recording was refused before launch because `/home` had
2,013,671,424 bytes free at admission. Extrapolating the tiny recording's initial
SNAP and one batch gives approximately 558,963,428 bytes for 50 batches; this
is an estimate, not a guaranteed bound. Admission reserves 600 MB for output
plus 128 MB above the independent 1.7 GB guard, requiring 2,428,000,000 bytes
free. Starting that capture under the observed capacity risks an interrupted,
large incomplete recording. No full recording was started and no guest fault
is inferred. No other worker was cancelled or displaced.

`capacity-check.json`, `representative-job.json` and `representative-config.json`
retain the finite reproducer: current fresh named module, explicit canonical S,
heavy synchronization, facts file, 5851:5901 window, stop at 5901 and a 1,200-second
guest limit. The enclosing supervisor has a finite deadline, native cleanup,
one weighted slot and the independent disk guard. This reproducer is unexecuted.
After capacity is available it still requires fresh source pins and provenance
review, complete END, strict FULL replay and current loader admission; a tiny
calibration cannot qualify the full window.

The new suite directory
`scratch/perf-suite/homeworld_demo/ordinary-20261202/homeworld_demo/` contains
only a preparation. The current loader accepts it only with `allowPreparations`
and refuses the default measurement load; `loader-preparation-exclusion.json`
pins the exact loader and recipe. No qualified recording was queued. The older
canonical preparation and notes remain unchanged. `RECOVERY.md` in the run
documents immutable inputs and lossless recovery. No emulator repair, CPU
measurement or external box was made (box ID/state/expiry/stop receipt: null).
