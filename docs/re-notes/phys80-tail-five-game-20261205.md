# phys80_write terminal-call evaluation, 2026-12-05

This is Windows 98 WebAssembly emulator performance engineering. The candidate
changes only the final `call $phys80_publish` in `src/06-fpu.wat::phys80_write`
to `return_call`. PSHUFW and the gl32/gl64 fixes are outside this change.

Evidence: `scratch/runs/phys80-tail-optimization-completion-20261205T175023/`.
Original perf-suite linkage: `T-797f7d86-2926-4c12-9343-2d1e89762b43`.
The earlier `shared-next-hotpath-20261205T1600` result remains an incomplete,
unqualified 55/100-trial history; none of its samples contribute to this run.

The fixed-work baseline is the authentic compiler-named snapshot module
`390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`.
Candidate `30b5f656dceb7f55513d558f08671221d9693058c0592e9422d62eef2eb242e7`
changes one opcode in function 1052. All other bodies and non-code sections
are identical. Original recipes, modules, saves, WARP segments, full hashes,
crossing counts, all mutable globals at both endpoints, guest duration and
presentation-event denominators remain intact. This is a task-specific
terminal-call equivalence experiment, not general current-source capsule
qualification or new gameplay evidence.

The current shared source passes the locked full build. The current module
`c5c82e8189bc6169bb86fd620f9118c80611c6fdfd1d9c3c68cb623388eeda99`
and the frozen pair each pass 2,016 real full-module semantic cases and six
store-trap checks. Compiler facts pin all 153 source inputs. A first harness
attempt incorrectly required embedded names on the canonical current module;
its closed failure is retained, and the corrected check uses exact compiler
identities and independently verifies the single changed body and unchanged
non-code sections. No semantic assertion was removed.

Both native captures use the measured x86-64 engines: V8 16.1.72 TurboFan and
SpiderMonkey C162 Ion. Only the target function is retained. The final call
becomes a direct jump, while code grows 180→188 bytes in V8 and 150→185 bytes
in SpiderMonkey. Both keep the 48-byte stack allocation, decode helper call,
FP store, raw-tag update and existing spills. Native structure alone does not
establish a performance benefit. Replay CPU uses default mixed tiering and
includes startup, compilation, restore, tier-up and verification.

## Complete quiet measurement: do not land

All **100/100** fresh trials passed: five repetitions of each side for every
game and engine. Each repetition alternates AB/BA order. Medians select the
actual middle receipt by whole-engine **user+system CPU**, without combining
independent user/system medians. CPU milliseconds below cover each original
fixed-work replay; positive changes mean more CPU. Original guest duration
and presentation denominators, normalized rates, and selected receipt labels
are retained in `measurement.json`.

| Original game | V8 baseline ms | V8 candidate ms | Change | SM baseline ms | SM candidate ms | Change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Caesar III demo | 1347.417 | 1468.049 | +8.95% | 808.282 | 861.741 | +6.61% |
| Cave Story | 2536.462 | 2590.867 | +2.14% | 1716.572 | 1761.631 | +2.62% |
| Elasto Mania | 3132.965 | 3060.208 | −2.32% | 2297.809 | 2296.241 | −0.07% |
| Deus Ex demo | 5690.229 | 5829.673 | +2.45% | 6478.865 | 6418.616 | −0.93% |
| Disciples II demo | 23972.696 | 24468.423 | +2.07% | 20221.416 | 20955.475 | +3.63% |

The candidate fails the optimization requirement that no game be more than
1% slower on either engine. Median per-game CPU change is +2.14% for V8 and
+2.62% for SpiderMonkey. These are measurements of this frozen isolated pair,
not an attribution of every difference to dynamic tail-call execution or a
current-source whole-suite performance qualification. No speedup is claimed.
The implementing worker withdrew the sole phys80_write tail-call WIP; its
original patch remains recoverable in the run. No losing optimization is
committed. PSHUFW and gl32/gl64 fixes remain untouched.
The final locked build passes and is byte-identical to the current-source
call control already exercised by the semantic checks (`withdrawal-check.json`).

The measured quiet box was `bx_e6qb9r6c`,
`wine-bench-phys80-completion-fresh-202612051756`, AMD EPYC with four cores.
Creation/expiry and exact engine ELF identities are in `quiet-fresh/lease.json`
and `quiet-fresh/remote/environment.json`. All **514** planned evidence files
were retrieved and verified against remote SHA-256 values before archival.
The box was archived at **2026-12-05T18:11:29.618Z**, verified at
18:11:30.182Z, operation `stop_da4bb0108789bcfe`. Verified archive is normal
cleanup; deletion was neither needed nor attempted. An independent watchdog
and bounded server lifetime covered both allocation and execution.

An initial setup-only box, `bx_yxw38d28`, was cancelled before native/replay
intent after local preflight caught a supervisor-loader hashbang error. Its
watchdog verified archival at 17:56:17.304Z, operation
`stop_dea30ccb693cecb7`. No sample came from that closed scope; a fresh box
ran the entire queue. Historical rejected scopes, the earlier incomplete
55/100 result, and all qualified/OPEN/UNKNOWN evidence remain unchanged.
No local game, new game recording, Wine reference, source-tree copy, media
copy, worker or public deployment was used.
