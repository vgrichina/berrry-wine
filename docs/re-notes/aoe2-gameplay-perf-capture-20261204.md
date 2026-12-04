# AoE II ordinary villager production: representative WARP capture

Task: **T-797f7d86**. Evidence:
`scratch/runs/20261204-aoe2-gameplay-perf-capture/`.

This is Windows 98 emulator compatibility and performance engineering on
the original AoE II Trial. Ordinary guest H/C input selects the Town Center
and trains a villager. The starting Coastal snapshot and exact
modules come from [completed villager production](aoe2-villager-completion-20261204.md),
published as `3287263c32e92a5ec2440e7b0ec20db0244b2632`.

## Capture and recovery

The representative window is **2001–2101**, starting while the original HUD
shows approximately 70% villager training and ending after completion:
food 150, population **4/5 → 5/5**, an empty queue and an additional villager.
`training-window-start.png`, `production.png` and `bounded.png` are named
original frames. The first proposed window started after training had already
completed; it remains a diagnostic and is not the representative entry.

The retained base module SHA-256 is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Its actual run-depth/global-export snapshot twin SHA-256 is
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
These are historical shared-dirty-source modules, not a clean-HEAD or
current-module performance result. The predecessor retains their source
base commit, source patches, compile log, media manifest and recovery recipe.
Normal module, configuration, layout and host-part admission checks remained enabled.

The new run retains `host-base-commit.txt`, `host-manifest.json`,
`host-recovery.patch`, the before/after relevant patches, exact command
vectors and native-supervisor receipts. Recover the host from its recorded
commit plus its patch, and use the predecessor's separate module recovery
metadata. Do not treat those two source identities as a single clean build.
All 96 registered media paths are referenced in place; no game-media copy
is part of the capture.

From the repository root, `node <evidence>/run.cjs production` restores
Coastal1800, schedules H down/up at 1801/1803 and C at 1822/1824, and saves
`production.wasnap` at 2001. `run.cjs bounded` restores that save and records
the window with the same app, module, 50000-block batch, 100ms batch clock,
repaint-every 10, entropy 42 and calendar 946684800000. Each emulator scope
uses one weighted global slot, a finite native supervisor and a 6 GB disk guard.
Existing output paths belong to closed scopes; these commands describe
recovery recipes, not permission to overwrite the retained evidence.

## MIDI scan policy and diagnostic closure

The first long recording used full-memory scans for every MIDI service call.
Its flushed prefix reached only batch 2008 during a several-minute diagnostic.
The author stopped it with TERM and then KILL; its native receipt records
SIGKILL and `leaked:false`. That partial WARP is excluded. No stale process
endpoint was contacted and no partial-window performance claim is made.

The maintained CLI already supports per-writer import scan ranges. The fresh
capture uses `--replay-sync=heavy --replay-scan-writers=midi_stream_service
--replay-scan-ranges=0-0`, an empty chunk set for **that import alone**.
This is justified by the original 2001 and 2101 audio snapshots: MIDI device,
header and pending maps are all empty. Source `_midiService` iterates only
that device map, so this state cannot write guest memory or invoke a MIDI
callback. The complete capture must additionally contain no MIDI creation
or stream-control imports. `midi-range-contract.json` records that audit.
All other writer imports and pure-import probes retain full-memory scans;
file reads retain the recorder's unconditional full scan.

This changes capture synchronization cost, not emulator behavior. Existing
recorder wiring sufficed; no production implementation, controller or
assertion was edited. FULL replay and all-global checks remain mandatory.

## Checks and boundaries of the result

The one-batch 2101–2102 `sync=all` calibration passed strict FULL replay and
exact comparison of all 4411 mutable globals at both loop tops. Its timing
function is disabled, and no CPU counters were sampled.

The representative capture's final checks, work denominator and suite
identity are retained in `recipe-validation.json`, `window-audit.json`,
`production-window-proof.json` and `continuation-comparison.json`. The suite
entry lives at `scratch/perf-suite/aoe2/recipe.json`; retained large inputs
are hard links to the unique evidence rather than byte copies.

The final retained window has **100 replay calls, 10000 virtual guest
milliseconds and 45 presentation events**. These are presentation events,
not inferred logical game frames or physical FPS. Strict FULL end memory is
`[1531467757, 3767492856]`; all 4411 mutable globals match at both boundaries,
including a negative control that rejects one changed global word. Both
the maintained `loadRecipe` and strong `projectCapture` pass. The recipe
SHA-256 is `2564ecdf625c8ba668780addc4917b1166032295edbb4923b11e78b04c0cadb1`.
The WARP SHA-256 is
`86701c9924e840f339a345e4b0bd0ba15c280e7dfa6fd2f212a2f7a39a24c83a`;
the 2001 snapshot SHA-256 is
`7306efbc250027ad87c5ad6b3905373c8bd5e413376c9b27748eff078b8d10e8`.
The capture host recovery anchor is
`974d1273a6b8f29b5e11ed3366db8fed5f1b3e22`, accompanied by its retained dirty
patch; the module's separate compilation anchor remains in the predecessor.
The complete window contains only `midi_stream_service` among MIDI imports,
corroborating the empty-device scan contract. The original CLI log combines
stdout/stderr; the suite uses its legacy window-producer schema and does not
invent a separate empty stderr receipt.

Continuation is compared against original uninterrupted gameplay at both
window endpoints, including full linear memory and every original mutable
global. The later 2102 compare checks full memory, all 19 host-part digests
and identical native-size PNGs. The 2001 save/load roundtrip compares all 22
non-META chunks. Import-crossing digests are **not** compared: the original
run starts at 1800 and the continuation at 2001, so their digests cover
different intervals. This is not a full `tools/snapshot-verify.js` verdict.

The initial roundtrip omitted the original `--input` string. Its sole differing
non-META chunk was `HOST/run-loop`, specifically `inputArg`; all other data
matched. The separate identical-input roundtrip retains that original string.
The calibration's native scope completed normally, but its enclosing launcher
later returned 143 with unknown sender; both observations are retained. The
first two offline packaging validations stopped before suite edits on missing
launcher metadata and the input-string mismatch respectively.

Mouse selection, gathering, building and combat remain unqualified. The
previous hover-pump starvation blocker remains open; this keyboard route
does not repair it. The capture is for a matched corpus-worker batch on a
quiet host. No local final perf numbers, native V8/SpiderMonkey disassembly,
optimization comparison, benchmark box or public deployment are claimed.
Box ID/state/expiry/stop receipt are all null.
