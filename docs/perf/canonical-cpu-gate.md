# Canonical three-game quiet CPU gate

Run with Node 24 (the retained snapshots require native zstd):

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs plan
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs run scratch/runs/NEW_ID
```

The maintained manifest `tools/canonical-cpu-gate.json` pins the existing RA95,
BG2 and Solitaire recipe/module/WARP/segment/work identities, strict FULL hash
and FULL memory plus all globals of every instance at both endpoints. Planning rehashes original capture evidence,
WASNAPs and modules using `perf-suite.js`; the queue must contain all three
games before allocation. No game admission or source checkout goes to Boat.

One `wine-bench-*` box runs five repetitions per game on each of V8 and
SpiderMonkey, sequentially. `bench-box.js` enforces the global two-box cap,
independent finite watchdog, server TTL below three hours and verified archive.
Only WARP inputs, WASNAPs, modules and standalone replay tools are uploaded.
Every remote result is SHA-256 sealed and its download checked before STOP.
Retained evidence includes CPU model/core count, engine ELF hashes/versions,
module hashes, create/expiry/stop timestamps and stop operation receipt.
No scheduler is installed.

CPU is the median of five integer wait4 USER+SYS receipts for the whole engine
process and all threads. Startup, compilation, restore, tier-up and verification
remain included. USER and SYS shown alongside the median come from the same
middle receipt. Normalization uses original SNAP/END guest-clock and audited
presentation deltas: RA95 10032ms/146 events; BG2 9820ms/296 events; Solitaire
10000ms/two GDI changed-display publications. Solitaire logical game frames
are null. Publication cost is explicitly labelled; it is not logical FPS.

The first invocation establishes a three-game baseline, with no historical
regression or optimization claim. Existing two-game baseline records are not
rewritten. To compare a later invocation against that baseline:

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs run scratch/runs/NEW_ID scratch/runs/PREVIOUS_ID
# Recheck retained results without allocating or executing any engine:
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs compare scratch/runs/NEW_ID scratch/runs/PREVIOUS_ID
```

Comparison re-admits raw process custody, termination, FULL correctness and
both global endpoints, hashed perf-suite records and remote transfer proofs;
it does not trust stored medians. A strictly greater than 3% increase is a
regression (exit 1), with the **tested source** Git commit range in every row.
Candidate rows also retain the exact source patch, build facts, shipped module
and derived snapshot module identities. Invocation commits describe tooling,
never the tested emulator. Exact 3% passes. Changed capture/work/engine ELF/version/flags, CPU host class,
runner, counter or CPU scope is incomparable (exit 2), with no percentage or
improvement claim. Default jsvu releases are recorded and checked against the
manifest's immutable engine identities; an updated release cannot silently
become a comparable result. A new approved cohort requires a deliberate
manifest update and new baseline. A completed first baseline or passing
comparison exits 0. Setup/admission failure exits 1 and never qualifies CPU.

## Explicit candidate builds

Prepare an immutable candidate from the current canonical build, after running
the locked build. Preparation verifies fresh compiler inputs/configuration and
the shipped module against `watx-facts.json`, retains the exact Git HEAD plus
binary source diff, and derives the snapshot twin with the maintained
`prepareModuleBytes`. Untracked compiler inputs refuse preparation. No capture,
WARP, WASNAP or historical recipe is rewritten.

```sh
flock /tmp/wine-build.lock bash tools/build.sh
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs candidate scratch/runs/NEW_ID/candidate
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs plan --candidate=scratch/runs/NEW_ID/candidate
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs preflight scratch/runs/NEW_ID/preflight --candidate=scratch/runs/NEW_ID/candidate
/home/user/.nvm/versions/node/v24.18.1/bin/node tools/canonical-cpu-gate.cjs run scratch/runs/NEW_MEASUREMENT scratch/runs/BASELINE --candidate=scratch/runs/NEW_ID/candidate
```

The candidate module may differ only through the maintained qualifier's
supported code-body edits: all non-code sections, function/local layouts,
indices, tables, region layout, global initializers and declaration identities
stay fixed. General edits require complete function/global names and refuse
unsupported table/passive-segment/memory-growth state. Unnamed modules admit
only the qualifier's provable entry-NOP control. Changed layouts require a
new reviewed capture/cohort; no guessed slot mapping is admitted.

The strict replay path supplies the original module solely to verify the WARP
fingerprint and identical non-code sections. It restores the unchanged embedded
SNAP, makes no flushes/settings/loose exceptions, validates every crossing,
checks the final FULL hash, and checks FULL memory and all mutable globals of
every instance at **both** MARK endpoints. The existing guest-only
`--cross-build` mode is not used. All three local replays must pass under
`native-supervise.cjs` and global emulator flocks before `run` may allocate.
The same checks run inside every timed engine process. Local replay receipts
collect no timings; remote CPU still includes endpoint verification.

Capture identity remains fixed while `testedBuild` binds the module actually
uploaded and the corresponding source. Candidate perf-suite records carry
that explicit identity and require an explicitly admitted candidate when read;
they cannot masquerade as original-module measurements. Comparison first
audits semantics, raw CPU custody and environment/work identities. Rows report
both tested builds, source ranges and whether this is a build change or a
retiming of the same module. Tool invocation commits cannot create a build
change. Replay-tool hashes also form part of comparability.

This stronger endpoint policy changes verification work. Historical baselines
remain untouched and incomparable; establish a new baseline with this version
before comparing a candidate. The earlier table below is historical evidence,
not a baseline for this policy.

## Build-comparison integration check (2026-12-05)

Evidence: `scratch/runs/canonical-gate-build-comparison-fix-20261205T201220/`.
The actual maintained baseline preflight passed RA95, BG2 and Solitaire: all
512 MiB of memory at both endpoints, all 4411 mutable globals of all 2/6/1
instances, strict FULL replay and normal supervised exits. No CPU was measured.

Candidate preparation bound shipped module `15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`
and snapshot twin `2fa03638a32a877666560cfa724ade244d9e9de4fffa9a438c3798d51036d277`.
The maintained candidate preflight and `run` truthfully exited 2 before runtime
or allocation: RA95's function declaration section (3) differs from the
retained module. This candidate cannot restore that historical work under the
strict contract. There is no passing candidate CPU gate, before/after batch,
regression percentage or optimization claim. No box was created (ID, state,
expiry and stop receipt are null).

Authored two-instance tests exercise the supported changed-code path with
unchanged work and both endpoints; a named semantic change and independent
memory/global corruption refuse. Tests also cover changed work, source/module
binding, forbidden guest-hash escapes and a changed-build >3% regression whose
range comes from tested sources rather than invocation commits.

Tests use synthetic data only:

```sh
node --test test/test-canonical-cpu-gate.cjs test/test-bench-box-globals.cjs test/test-strict-build-replay.cjs
node test/test-bench-box.cjs
```

## First complete execution (2026-12-05)

Run `canonical-three-game-quiet-regression-gate-20261205T195040`, command output
`measurement/`, completed once with exit 0 and gate status `baseline`. All 30
strict FULL replays and both all-global endpoints passed. Independent checks
recomputed every median and denominator, verified all 121 required remote
process/environment result hashes before actual STOP, and confirmed 23 original
RA95/BG2 baseline files unchanged. Focused tests (12), bench-box lifecycle
tests and the full locked build passed. No historical percentage or optimization
claim is made from these first three-game numbers.

| Capture | Engine | Median USER+SYS ms | CPU ms / guest second | CPU ms / presentation |
|---|---|---:|---:|---:|
| red_alert_95_demo | v8 | 4934.817 | 491.908 | 33.800 |
| red_alert_95_demo | sm | 5312.936 | 529.599 | 36.390 |
| baldurs_gate2_demo | v8 | 7525.998 | 766.395 | 25.426 |
| baldurs_gate2_demo | sm | 9418.802 | 959.145 | 31.820 |
| sol | v8 | 749.401 | 74.940 | 374.700 |
| sol | sm | 400.592 | 40.059 | 200.296 |

Solitaire presentations in this table are **audited GDI changed-display
publications**; logical game frames remain null. Whole-process overhead remains
included for every capture. The retained snapshot module is
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.

The sole box, `bx_bduy4fxx`, had four AMD EPYC cores, V8 16.1.72 and
SpiderMonkey JavaScript-C162.0 with exact manifest ELF identities. It was created
2026-12-05T19:56:21.425Z, expired no later than 2026-12-05T22:46:21.425Z, and
was verified archived at 2026-12-05T20:01:19.531Z (actual STOP
2026-12-05T20:01:19.445Z, operation `stop_605d4f7c1cb611aa`). The independent
watchdog exited; no owned benchmark process remains. Evidence and recovery
commands are retained in the run directory, with its root result written last.
