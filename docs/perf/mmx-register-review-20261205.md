# Self-MOVQ commit elision: rejected on register semantics

T-d77a4343 / T-797f7d86, 2026-12-05. This is Windows 98 emulator
compatibility/performance engineering on guest register state.

One hypothesis was evaluated: in `th_mmx_rr`'s MOVQ arm, when source and
destination identify the same physical MMX register, retain `mmx_get` and
`mmx_complete` but omit `mmx_commit`. No production implementation was made.
The hypothesis fails even when the 64-bit result equals the original value.

`MOVQ mm3, mm3` (`0f 6f db`) after loading physical x87 register 3 with mantissa
`8123456789abcdef`, SE `4000`, must preserve that mantissa and write SE `ffff`.
The actual guest instruction does so. Calling the existing read and completion
helpers without the commit preserves SE `4000`. Both paths set TOP=0 and all
tags valid; those entry effects do not repair the missing destination write.
FNSAVE observes the difference through the guest instruction stream. Elision
also fails for a lazy x87 value produced by FLD1/FADD: both paths preserve
mantissa `8000000000000000`, but only the actual MOVQ changes SE to `ffff`.

The fixture checks physical registers 0, 3 and 7, ready and lazy images, and
verified cold/cached dispatch: 12 counterexamples. Other physical registers,
TOP, saved tags and image guards agree. Two direct helper cases additionally
check that commit and entry preserve state while a redirect is pending; these
are explicitly synthetic guard checks. The maintained real-memory-fault
fixture independently passes all 26 cases, including abandonment of the next
register instruction, fresh handler entry and successful split m64 access.
The maintained x87 alias fixture passes 52 cases on the retained control.

The exclusive census supports inspecting these functions, not a self-MOVQ
frequency or internal-branch CPU attribution. Current x86-64 native inspection
preceded selection: V8 15.7.57 TurboFan inlines the writer into `mmx_commit`,
including `ffff`, a decode call, FP-shadow store, raw-tag update and publish
call (offsets 0x4d–0x9a). SpiderMonkey C158.0 Ion retains the redirect check and
a call to `mmx_set`; that helper masks the physical index, supplies `ffff`, and
calls the physical writer. This identifies work the hypothesis would remove;
it does not establish its CPU cost or authorize removing its effects.

The locked full build passed. Captures of `th_mmx_rr`, `mmx_commit`, `mmx_get`,
`mmx_set` and `mmx_binop` on both engines identify the same control module,
SHA-256 `15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`.
Native metadata retains exact indices, ranges, commands, engine versions and
binary hashes. The control includes existing foreign WIP, preserved exactly;
it is not relabeled as an original corpus module or a new candidate.

Stop this candidate at the semantic counterexample. No variant, strict FULL
corpus replay, mutable-global endpoint comparison, quiet-box CPU A/B or speedup
claim exists. All six original recipe hashes match the aggregate index and
remain unchanged; `suite-links.json` adds only supplemental linkage. No box was
created: ID, state, expiry and stop receipt are null. The excluded PSHUFW,
saved-target and withdrawn phys80-tail scopes were not changed or exercised as
candidates.

Evidence: `scratch/runs/mmx-register-shared-perf-20261205T183704/` contains the
control module, compiler facts, source commit/diff, native extracts, semantic
fixture/results, focused logs, integrity checks and final `result.json`.
An initial semantic receipt lacked dispatch-counter proof. A subsequent
assertion exposed page sharing in that fixture's cold-case layout; its failure
is retained separately. The final fresh fixture uses distinct pages and checks
actual compile/miss/hit counters. All scopes exited; no failed scope or stale
endpoint was contacted. Evidence fixtures are not tracked tests and do not
introduce a dependency from Git tests to scratch.
