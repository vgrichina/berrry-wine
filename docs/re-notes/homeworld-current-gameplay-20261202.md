# Homeworld demo: current gameplay and replay, 2026-12-02

Assignment T-5289186c / 3D bucket and T-797f7d86; the Dashboard's actual
3D-cluster ID is T-3446ed2f. Evidence belongs to
`scratch/runs/20261202-homeworld-current-gameplay/`.

This is Windows 98 emulator compatibility and gameplay work. Homeworld's
licence forbids guest disassembly and reverse engineering, so this task uses
ordinary finite gameplay input, screenshots, API delivery traces and the
emulator's supported whole-state snapshot/replay verification. It uses no
guest disassembly, game-state memory probes, guest/configuration patches,
installer replay, download or reference Wine run. The demo remains nonpublic.

## Original registered media

The current `lib/apps.js` registry resolves `homeworld_demo` to
`test/binaries/candidates/homeworld-demo/installed/homeworld.exe`, with the
installed `.wine-assembly-browser.json`. The older
`test/binaries/local-demo-installers/` path is absent. All 15 manifest entries
are present and match their declared sizes. `media-before.json` pins 19 files,
including the executable, manifest, original installer and source receipt.
The executable matches the earlier SHA-256
`84b4f03bdb06a6639f26ae527084754b1aec2aa0b6d93b283863d87c6bb55796`;
the existing installer matches recorded SHA-1
`27fd4faf192b06c8520e8b25284711f6a5824e87`. Installed media were reused.

The tree is mounted at the guest root, with explicit `--cwd=C:\` and
`--exe-guest-path=C:\homeworld.exe`. Original renderer/settings are retained:
software `rglsw`, 640×480. No missing-CD workaround or media patch is applied.

## Build and recovery

The full `flock /tmp/wine-build.lock bash tools/build.sh` passes. Focused
source-only CLI input tracing and snapshot refusal-allowlist checks pass.
The retained base module SHA-256 is
`7c221afebdf8052d85667f61c2d2fa849b1350db56ada351abd61e6c09c26679`.
`build-input-check.json` matches all 152 compiler inputs and proves the
retained module equals the locked build output. Source baseline is Git
`91ee0b17ce220bae51f943d0ed26c2b75234d117`, plus the retained binary
`source.patch` and `runtime-new-files.patch`; `source-before.json` pins the
inspected source files. Exact retained modules are authoritative when other
agents subsequently rebuild the shared checkout. No emulator code is owned
or changed by this task.

## Current route

The run explicitly uses `--clock=batch --tick-ms-per-batch=200`,
`--batch-size=100000`, cooperative threads and the original media. The
current menu, default Kushan fleet picker, training alert and shipyard intro
have been personally inspected at batches 1399, 1509, 1619 and 4629.
`route-command.json` retains the complete ordinary input sequence.

| Action | Down / up batches | Screen position |
| --- | --- | --- |
| Single Player | 1400 / 1410 | 320,221 |
| Default Kushan START | 1510 / 1520 | 554,448 |
| Training START | 1620 / 1630 | 322,267 |
| Intro Escape | 4630 / 4640 | keyboard |
| Select Scouts | 5640 / 5650 | 260,207 |
| Move command (M) | 5680 / 5690 | keyboard |
| Destination | 5720 / 5730 | 450,350 |

I personally inspected the named full-canvas screenshots. At 5680,
`scouts-selected.png` shows **7 x SCOUT** and seven health bars. The M
command opens the movement disk. Comparing `order-before.png` (5720),
`order-after-20.png` (5750) and `order-after-120.png` (5850), the ships
turn, leave trails and move right/down relative to Kharak and the surrounding
formation. One upper health bar moves from approximately x253–273/y195–196
to x331–355/y218–219. Selection persists; no camera controls were sent.
Ambient ships also animate, so the background is not claimed pixel-identical.
`gameplay-review.json` records the visual review. Input delivery traces are
supporting evidence, not the basis for the movement claim. This establishes
selection and movement in original gameplay, not mission completion.

## Exact snapshot and replay qualification

`acr/verdict.json` passes A/C/R: S at batch 5850, continuation to 5900,
19 report parts and full canvas equal. A/C full memory hash is
`abb721a4:d30eb551`, with 18,241,389 guest crossings and crossing digest
`f1461cd6:f112b487`. All 22 non-META snapshot chunks match on roundtrip.
S SHA-256 is
`d094a6b2d854144c1ab3d66555b4b917a86f5d1a65dad500695d381751196e59`.
The duplicate roundtrip snapshot was removed after proving byte-exact
recovery from S plus retained `S2.meta`; run
`node scratch/runs/20261202-homeworld-current-gameplay/roundtrip-recovery.cjs --recover`.
`roundtrip-recovery.json` pins both original and recovered bytes.

The representative WARP spans 5850–5900: three segments, 633,676,148 bytes,
1,000 run calls, 23,262 export calls, 18,241,397 import calls, 139 MEM records
and 78,585 MEM bytes across three instances. `representative-strict.json`
and `representative-grammar.json` pass complete END at exact EOF, balanced
call/return grammar, exact counts and strict full-memory hash
`2880905636:3540956497`. No loose mismatch settings or promoted pure
writers were used. A one-batch calibration also passes strict replay.
Replay timing was disabled; these are correctness results.

`boundaries.json` uses the actual original all-instance counters at the
same SNAP/END boundaries: guest milliseconds 1,169,800→1,179,800, exactly
10,000 guest ms. Presentation events are main 2068→2085 (17), T1 0→0,
T2 0→0: **17 total**, with the same three instances throughout. These are
presentation events, not logical game frames or browser FPS. The end PNG
at 5901 is one batch after WARP END; the exact 5900 canvas is in A/C.

## Immutable capsule and recovery

`scratch/perf-suite/homeworld_demo/recipe.json` is validated by the
maintained recipe loader and producer projection. Its SHA-256 is
`de46a5c5c7d76c7c99f17bda3212e01840607b08a258573dfbbf60cbed312bff`;
`capture.json` SHA-256 is
`eb8d14dc303c2a58082ad116d99ffcc4dd4c85ffa8f812a5b529e9dcda103200`.
Read-only inputs hardlink the retained snapshot, exact snapshot module,
three WARP segments and source patch, avoiding duplicate bulk files.
`suite-validation.json` retains loader/projection results. This qualified
capsule is queued for a future quiet timing batch. No CPU performance
numbers, benchmark box or public deployment were produced here.

Recording-phase source Git is
`325d9e8c124d9c0ffebaef1b4751a150b6e5eff0`, plus
`representative-source.patch`, `runtime-new-files.patch` and the
supplemental `runtime-recovery.patch`. `evidence-check.json` verifies
19 unchanged original media/provenance pins, all 152 compiler inputs and
308 actual compiled host-JavaScript records. `loaded-source-*.jsonl`
records the actual text passed to Node compilation. The only phase drift
was an append-only foreign `_ismbcspace` API metadata addition; existing
entries are unchanged, as proved in `api-metadata-drift.json`.
`dependency-recovery.json` pins Node/package-lock/pngjs recovery for
loaded dependency modules. Retained exact modules remain authoritative;
recovery must verify these hashes rather than adopt a later shared build.

## Scope and closure

All emulator runs used one weighted flock slot and independent finite native
supervision. Admission exit 75 attempts launched no emulator. One initial
strict-verifier scope exited 1 because its task-local checker required an
explicit null error field where a successful recorder omitted the field;
that scope was closed, then a fresh corrected verifier passed. Two initial
source-provenance checks had inventory scoping errors (a clean helper and
pngjs dependencies); corrected checks pass against actual compiled bytes.
These are retained task-harness failures, not emulator repairs. No stale
endpoint was contacted. Native receipts and closure records retain each
scope, including failed attempts. No emulator compatibility fix was needed.

The result does not establish audio correctness, browser/touch controls,
mission completion or CPU speed. No guest/INI/registry/memory patch,
disassembly, Wine reference run, worker or external box was used. Box ID,
state, expiry, creation/deletion times and stop receipt are all null.

