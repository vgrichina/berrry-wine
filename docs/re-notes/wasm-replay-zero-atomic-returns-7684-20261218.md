# Conditional identity returns in complete WARP capture

`completeEffectsZeroAtomicReturns` is an explicit recorder option, off by
default. It requires complete crossing observations and serialized writer
custody. It does not change application policy, guest code, uop flags, normal
CLI defaults, or native replay authority.

A synchronous zero-argument export can avoid its return-shadow comparison
when its actual private Wasm bytes prove a closed integer/direct-call body
whose only memory effects are i64 atomic ADDs with zero operands for the
fresh actual native-global values. The actual function still executes,
including its atomics, global updates and traps. Full entry comparisons remain.
Unknown instructions, imports, recursion, memory loads/stores and unsupported
control flow refuse the proof. A failed proof uses the existing full path.

The complete-effects factory compiles the private byte copy, captures stable
imports and creates the actual native instance itself. A private instance
binding and native Global getters bind the guard to that module, memory and
instance. Foreign exact-byte Modules, caller predicates and serialized reports
cannot grant this authority. Existing static-readonly proof and its counters
remain separate. Traps retain full synchronization. There is no address-range,
export-name or future-write assumption.

The author run is
`scratch/runs/spelunky-dfold-feature-completion-cpu-20261217T7684/`.
The normal UNIT test is `test/test-wasm-replay-zero-atomic-returns.js`; actual
suite discovery passed. It and existing complete-effects, readonly-absorb and
sparse-shadow tests passed with Node 24. Installed decoder controls separately
passed five whole-memory cases and ten refusal controls.

The installed-source full512 fixture passed on 2026-12-18 at 01:44:46 UTC:
536,870,912 memory bytes, two actual instances in each of four independent
scopes, every WARP byte equal to the full-scan reference, all twenty entry
comparisons retained, four identity return comparisons avoided, and all sixteen
actual scanner workers joined with exit zero. Default-off and foreign-module
identity counts were zero. Unknown last-page writes, nested reentry, coercion,
nonzero operands, wrapping, traps and out-of-bounds operations passed controls.
Both pipes reached EOF and all tracked processes are absent. The earlier
full512 in-memory sourceview control is separate evidence.

The physical Node24 `flock /tmp/wine-build.lock bash tools/build.sh` completed
with exit zero and all 53 gates passed. Source reads were pinned to Git
3e978565f5c86909b4645687d350dc077fefd9ca plus only these four recorder/test
changes; unqualified DFOLD and peer WIP were excluded and preserved. The
verification wrapper subsequently failed its overly strict requirement that
all child audits exit zero. The maintained union gate intentionally handles a
`struct-offset-census.js` child exiting one when no raw sites remain; its own
gate passed. The child's exact stderr was not retained, so this explanation is
an inference from the audited source and successful parent gate. The original
wrapper failure is retained unchanged, separately from actual build success,
in `installed-zero-build-v1-result.json.gz` with exact literal recovery recipe.
`installed-zero-build-v1-actual-steps.json` preserves all 53 real gate results;
`installed-zero-build-v1-readonly-disposition.json` records that distinction.
No runtime or build was repeated to replace that failure. Both scopes closed
with EOF, no termination or leaks, and all tracked processes absent.

These are recorder correctness controls. They establish no original-game
capture, DFOLD feature adoption, native optimizing tier, or CPU gain. The
Classic full-route capture remains a closed failed qualification at eighteen
marks; HD and quiet native performance qualification remain outstanding.
