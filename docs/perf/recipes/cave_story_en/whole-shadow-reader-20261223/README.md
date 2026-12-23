# Cave Story whole-shadow reader recovery

Implementation: `66ebe5b14`. Findings:
[whole-shadow reader](../../../../re-notes/cave-whole-shadow-reader-20261223.md).
Evidence: `scratch/runs/P2-cave-whole-shadow-reader-20261223/`.
This recipe is not a perf-suite entry or full-release claim.

Select `"originalReaderBackend":"node-whole-shadow"` explicitly in the
maintained production configuration. The default remains `auto`. The private
memory-bound binding authenticates exactly one actual reader. JSON cannot
supply live authority. `reader-selection.json`, `reader-authority.json`,
`input.json` and `source-state.json` carry the actual immutable mode, memory
size/sharedness, additional shadow bytes and implementation SHA-256.

The complete shadow is private mutable comparison storage, separate from
immutable public coverage banks. Whole Buffer equality can bypass bank work
only after comparing every byte equal. On mismatch, every bank takes the
existing exact compare/copy/hash path; changed shadow spans are refreshed
from the same immutable bytes just hashed. Zeros, unknown aliases, final
bytes and all banks remain covered. No dirty hints, masks or hash weakening.
Native replay source and canonical guest-module identity remain unchanged.

Authenticate `recipe.json`, the preceding valid180/exact-bank recipes and
`static-authentication.json` before any future authorized run. Source archive
is Git plus the owned patches and foreign binary diffs. The shared physical
WASM includes held WIP and is not the authenticated canonical game module.
`source-config.json`/`preload.cjs` recover published source reading;
`actual-restoring-runtime-manifest.json` records actual launch options.
Historical saving provenance and current restoring provenance remain separate.
Never rewrite the genuine S7272 snapshot or its META.

`production-input.txt` retains every normal180 edge and final7453:stop.
The window is7272..7452, batch100000/tick20/clock=batch/entropy42,
800x600, normal renderer/audio/quality and API0 in both instances.
`verification/{full,prefix}` retains fresh maintained A/C/R; `preflight`
retains the actual110-publication ledger and PRE_STEP. Preflight is not
ORIGINAL authority. `ready-state-audit.json` checks all25 chunks, complete
512MiB including zeros, both5175-global banks, all21HOST, raw META runtime,
future queues and actual START/prefixEND/fullEND equivalence for root and
flat modes against real SIMD/node-bank and an independent byte oracle.

`full512-resource-proof.json` writes every guest byte nonzero and actually
backs the extra512MiB shadow and immutable bank copies. Its contemporary
self RSS/RAM observations supplement the independent finite watcher and
native disk guard; sampled extrema are not continuous resource bounds.
`build-final-proof.json` records the exact normal physical locked FULL with
NODE_OPTIONS unset. Three new tests are discovered in the unit tier; focused
published validation and both skipped-bank/suffix negative controls are retained.
The early fixture-summary collision and preflight directory collision remain
failures in their original scopes; no closed endpoint is reused.

The sole `cost` scope is normal7272..7282 with full512 memory, explicit
whole-shadow mode, native600/driver595 seconds and unchanged active100.
Its complete census, actual backend/source authority, endpoint/fullstate audit
and physical closure must all pass before any admission projection is used.
`cost/cost-analysis.json` records the final decision. Incomplete cost cannot
support admission or be retried. ORIGINAL2400, RECORD2400 and outer5000,
normal180 controls and all quality settings remain fixed.

No final shared-host CPU, speedup or controlled backend A/B follows from
capture-cost timing. No benchmark box is created by this Node-only task.
The ROOT guardian is left running; owned native scopes, TMP and leases are
closed before the final result is written. Box fields are null.
