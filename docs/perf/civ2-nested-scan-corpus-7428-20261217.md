# Civ2 MGE nested publisher/getter proof — 7428

**Causal recorder cost reproduced; safe scan reduction and fresh active corpus
remain blocked.** COORD-PERF-SUITE-TIER-A-20261214 stays OPEN. No runtime repair,
gameplay snapshot, branch-clock capture, perf-suite measurement or partial
promotion is claimed. The 6276/6296 failed scopes and endpoints remain retired;
this does not establish their original stall cause.

Evidence: `scratch/runs/civ2-nested-scan-corpus-20261217T7428/`.

## Production reproducer

The initial normal pull succeeded without changing peer WIP. Immutable Git
`3d73d4ec73ec425cbf01d9c45ab420755f3b6848` supplies the canonical compiler and
WAT closure. A named, all-global-exported test module adds only three explicit
fixture entries: invoke `host.check_input`, load a fixture word, and store then
trap. It retains production USER/getter implementations. Its SHA-256 is
`141b4da2990204bd8aabe4f3bb7a5d1a7b46af9ba826b684b9834981c959b0d7`
(3,479,192 bytes); this is a fixture module, not a game/snapshot twin.
Node is the retained `/opt/actions-runner/externals/node24/bin/node`, v24.22.1.

The fixture creates one USER row through existing module exports and uses real
`ProcessDesktop` authority/client Workers plus a second real client. Actual
`attach()` -> `check_input` -> `poll()` -> `publish()` -> `rows()` performs the
nested enumeration under the maintained lockstep publication mode. No `rows`,
transport, window getter or authority response is mocked. The extra entry
triggers publication without booting a game. It reproduces this particular
publisher/getter path; it does not reproduce the original guest's entire
`input_pump_idle` route or prove which caller dominated 6296.

One bounded call performs 257 `wnd_lookup_slot` calls, seven `class_long_get`
calls, and the other production row getters: **294 export calls and five
import calls, with 299 pre-diffs plus 299 absorbs over all 512 MiB**. Four
imports are actual nested `get_window_rect` callbacks. The outer pure-import
probe keeps nested exports fully synchronized, including names normally
matching the light expression. This establishes concrete synchronization work
at the nested production path without a local timing/FPS inference.

The ordinary heavy-policy and complete-effects crossing-policy arms have
byte-identical compressed WARP and global ledgers, identical counts, full
memory END hashes and native endpoint words for all 5,150 mutable globals.
Both pass the unchanged strict FULL replay. Complete-effects selects zero
proved bounded exports and saves zero scans here.

## Causal controls and effect boundary

Six separate capture processes and six separate replay processes close with
exit 0. An authored retained-alias write inside the import, before publication,
is consumed by a nested fixture load before the import returns. Disabling
synchronization with existing diagnostic options yields the expected RED:
strict replay returns zero where `corpus_read` recorded 73. Restoring complete
full synchronization gives GREEN. Complete mode also passes host-throw and
reentrant guest-store-then-trap arms, preserving the nested consumers and END
hashes. These are fixture controls, not a proposed production policy.

The maintained memory-readonly analyzer first refuses an atomic operation in
`wnd_table_find`. Named binary witnesses and source identify it as an **atomic
load**, not a clock store: that routine also writes the per-instance
`wnd_find_hint0/1` globals. Its opcode refusal alone is not proof of a memory
write. The complete-effects analyzer's closed grammar independently refuses
this dynamic load/control-flow closure.

A run-local, non-adopted extension accepts only the seven validated atomic
load opcodes. Fifteen engine-validated grammar controls accept those loads
and continue to reject stores, RMW, cmpxchg, wait, notify, fence, store-then-trap
and imported callbacks. Applied to the exact fixture binary, it proves 18 of
the 25 observed export names memory-read-only, retaining global-write sets
(hint globals 5582/5583 in this exact module). The remaining seven are:

- `wnd_lookup_class` and `wnd_lookup_title`: `g2w` -> `g2w_slow` -> imported
  `host.shared_heap` is an unproved callback boundary.
- Four screen geometry exports: imported `host.get_window_rect`, observed
  during the actual publication, is an unproved callback boundary.
- The fixture's outer poll entry: imported `host.check_input`.

This is a write-effect proof for accepted closures, **not a complete bounded
read footprint**. The production publisher additionally reads strings through
JavaScript `DataView`, calls `ctx.getMemory`, and reads live renderer properties.
Those effects do not belong to a Wasm export's binary closure. Other potential
writers and retained aliases of the shared backing are not covered by this
proof. No getter name, successful zero-write sample, or read-only body supplies
that missing producer authority.

Therefore this task cannot safely remove pre-diffs, post-absorbs, nested-import
synchronization or full-state crossing coverage using these proofs alone.
The demonstrated negative rules out simply dropping nested synchronization;
it does not reject every possible future algorithm. The next prerequisite is
complete runtime producer/alias coverage across this actual publisher path,
including its callbacks and direct JS reads, with the original whole-work
checks retained. Spelunky7416's native observer/`record.js` work was coordinated
through the board and left untouched. No maintained analyzer or recorder
change is adopted from this task.

## Closure, recovery and limits

The ALL3 proof admits at 14:34:03.787Z and closes at 14:35:14.121Z under a
finite 600-second native supervisor. Both EOFs arrive, exit is 0, and the
supervisor reports `leaked:false`. All 24 production scanner exits are joined
with code 0; all 18 desktop/client Worker exits and termination joins are
observed (code 1 for explicit termination). All six capture return statuses are retained; all six replay return statuses
were checked as zero before the proof verdict. A separate finite static-analysis supervisor exits
0 with `leaked:false`. The proof's sampled minimum available RAM is
4,139.90234375 MiB and sampled minimum disk is 2,115,227,648 bytes. Floors were
not triggered; these are sampled observations, not continuous-floor proofs.

The initial preparer hit Git listing `ENOBUFS` before any runtime or endpoint
existed; restricting the listing to needed source directories corrected that
preparation failure. Its record is retained. The successful production proof
has no failed guest endpoint to reuse.

`compiler-source.json`, `compiler-reads.jsonl`, `entry.json`, `module.json`,
per-arm actual `source-reads.jsonl`, and the retained small fixture scripts
provide source/adapter recovery from the named Git commit. Runtime JS bytes
compiled by the fixture are checked against that exact commit. No source tree,
media copy or peer WIP module is substituted. `binary-effects.json`,
`atomic-load-extension.json`, `atomic-load-analysis.json`, and
`cross-arm-verification.json` retain the proof boundaries and comparisons.

Strict FULL fixture replay and endpoint/global-word comparisons do not supply
the missing original-game native HOST/API/GPS/PNG/full-memory/raw-global/FP
qualification. No original-game run was started after the proof failed to
establish a safe improvement. Fresh branch-clock gameplay, snapshot-verify,
ordinary active panning with actual presentation counts/fixed work and all
original correctness/lifecycle gates remain unearned. Old batch-clock
preparation remains guidance only. Existing media/source identities and failed
6276/6296 traces are preserved. CPU/FPS are null. No benchmark box was created;
box ID/state/expiry/create/delete/stop receipt are all null. No new tracked code
or tests changed, so no locked-build pass is claimed. No agents or Codex workers were spawned. No Wine reference, peer interruption
or deployment was used.
