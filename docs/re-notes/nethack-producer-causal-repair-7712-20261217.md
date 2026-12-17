# NetHack producer causal repair, 7712

This work repairs observation of the Windows 98 emulator's guest API calls. It
makes no game CPU improvement claim. Evidence belongs to
`scratch/runs/nethack-producer-causal-repair-20261217T7712/`.

## Authentication first

The failed 7692 original already declared
`full-memory-sha256-block-crossings-v1`. Its actual compile-time loaded hashes
for the production runner, original observer, block reader and GDI adapter match
published `4419cc047`. The runner passed that declaration into the observer,
which selected block crossings. The failure was not execution of an old flat
policy. `reader-authentication.json` retains the config and loaded identities.
The failed original's endpoints remain closed; recording and native game
qualification did not start. Its separate ordinary full-state check is a
different domain from the 7656 reader counts and grants no capture completion.

## Actual cause and repair

The exact 7524 source module has SHA-256
`3bd2d0ec8e3056ebfcf8a9691b0acfbb20d4b08cba063b5f143ce1ffb894823c`;
its prepared observation twin is
`0545c9ddf748ff1e5e2f54e8d127cc335a5fa9378ba4238eb0431093a02a9bbf`.
The published effect analyzer rejected every `0xfe` instruction, including
atomic loads in `wnd_table_find`. That prevented reuse of a before-call memory
observation at the synchronous return of several real window/control getters.

The analyzer now decodes only the seven atomic load opcodes, including both
memarg immediates, after mandatory engine validation. Atomic stores, RMW,
notify, waits, fences, SIMD, dynamic calls and unknown operations remain
unproved. There is no authority from an export name or wrapper. The existing
live policy still binds the analysis to the exact compiled module. Every call
begins with a fresh full scan; intervening imports, reentry, coercion and traps
retain their existing conservative behavior.

`causal-audit.cjs` reconstructs the baseline analyzer directly from Git and
compares its live reports with the repaired analyzer on the exact prepared
module. `class_long_get`, `wnd_lookup_generation`, `wnd_get_parent`,
`ctrl_get_xy`, `ctrl_get_wh` and `wnd_get_style_export` become memory-readonly.
Their actual cache writes to globals 5582 and 5583 remain in the effect rows
and the observer reads all globals afresh. `wnd_window_screen_x` still reaches
`host.get_window_rect`, is unproved and requires full synchronization. No
metadata operation, genuine guest crossing, input or coverage event is removed.

The whole-module comparison finds 120 newly proved exports, each previously
refused for an atomic opcode, and preserves the exact global-write bounds of
all 1,155 previously proved exports. The prepared module retains every one of
the 7,002 source global descriptors and appends the existing run-depth global:
7,003 total native cells, 5,151 mutable. The diagnostic initially mislabeled
source versus prepared counts; its failed assertion and corrected explicit
module audit are retained. No runtime counter or required global count changes.

## Validation

The discovered UNIT `test/test-perf-atomic-load-observation.js` uses the real
Host `get_window_rect`, original GDI adapter, renderer and canonical registry,
with two actual shared-memory instances. Eager and repaired observations match
complete endpoints, crossing chains and independent recorder input coverage.
Controls retain transient Host writes, nested metadata getters, raw aliases,
coercing arguments, hint globals, a trapping atomic load, real stores and
reentrant callbacks. The metadata case intentionally observes all its getter
calls; its diagnostic counts are not a game cost measurement.

The generated native policy controls exercise all seven atomic loads, with a
multi-byte offset containing an opcode-like byte. V8 and SpiderMonkey each
passed 97 small-memory checks, comparing every crossing/full-memory/all-global
state with the eager reference. The first generated seven-load fixture trapped
on an unaligned i64 address; that closed control and its failure log remain
explicit. The corrected fixture uses address 4 plus offset 252, aligned to 256.
No failed runtime endpoint is reused.

Both native engines also passed 73 full 512 MiB controls each. Reference and
candidate compare every full-memory byte (including the last byte), all 786
fixture globals, all instances and every crossing. Both actual scopes closed
with code 0, both EOFs joined and no leaks. The existing actual-original,
independent-record and BOTH-native adapter fixture passed all 197 checks after
its guest read was changed to an atomic load. All 295 strict grammar checks,
15 actual Host controls, the 11-check scan-fusion route with 110 adapter checks,
and the final Node 24 flock build passed.

The five code/test paths are published in `53cdb75ff`; strict pull/push passed.

## Genuine route: failed, closed

After the actual Spelunky heavy-scope release and Sam's reduced source-only
reservation, one fresh original was admitted at 18:44:23 UTC. The entire task
root had an enforced 40 MiB cap; both weighted emulator slots were held. The
route used authenticated S145, the exact 7524 module, original inventory
inputs, and batches 145..465. Every phase retained its 180-second deadline.
`config-final.json`, `capture-args-final.json`, `launch.json` and the final
runtime/load recipe preserve the exact invocation. Four snapshot source files
were loaded from published Git `9fae34a78`, as in 7692; no shared Spelunky
snapshot file was edited. Host export destinations were redirected into this
run while literal fingerprint arguments and guest inputs stayed unchanged.

`genuine-route-audit.json` authenticates eight actual compile-time loaded
sources against launch commit `dd4499099`, which includes the causal repair.
The executed reader still used the declared block-crossing policy. The
pre-step load proof covers all 512 MiB, 5,150 source mutable globals, the actual
instance and all 21 Host parts. Source and prepared module hashes match above.
This establishes execution of the repaired producer, not corpus equivalence.

The original **failed the 180-second deadline**, last logging the input at
batch 147; no later completed batch is established. The watchdog fired at
18:47:23.547 UTC. The process group closed at 18:47:28.659, wrapper code 137,
both streams joined and fsynced, supervisor `leaked:false`, and every tracked
PID absent on the final check. Minimum sampled disk free was 1,529,602,048
bytes, with no disk guard trigger. Its endpoints are closed permanently.

Record, V8 and SpiderMonkey game replay never started. Same-inventory full-state,
work/coverage qualification and perf-suite remain uncompleted; the prepared
full-state driver refuses a failed capture. No ordinary substitute, endpoint
reuse, retry, timeout extension or counter adjustment followed. The earlier
7692 failure also remains a failure. The validated atomic-load repair alone is
insufficient to repair this capture's remaining cost; the runtime evidence
does not identify the remaining getter/reentrant/unknown-writer contribution.
No CPU gain is claimed from the authored fixtures or this run.

The heavy reservation was released immediately after closure. Only a fixed
finish allowance remained for evidence and notes. No Boat box was created:
box ID, state, expiry and stop receipt are all null.
