# 2026-12-17 — Border integer entry guard rejected6992

One run-only candidate was rejected at the strict raw GL outcome gate. No
production code or tracked test changed, no optimization was adopted, and no
second candidate was tried. This was Windows 98 emulator compatibility and
performance work; guest binary, tracing, input and memory observation only
established how to run the original game.

The candidate split the pure-local `tw == 0 || th == 0` guard in
`gl_sw_border_sample` into ordered early returns. The FP/tap suffix remained
byte-identical. Known-range border/address helpers, eager reads, faults,
counters and fallback were retained. Only Wasm function8227 changed, growing
five bytes; declarations and non-code sections matched exactly.

Canonical input was Git `1ef245e65ef2a5797f0546cc2a80e5604140f5bf`, following
strict initial pull. All173 retained6960 compiler inputs matched. At closing
HEAD `a3c1f0502734561988bcc9d52e067bd834729898`, all341 distinct consumed Git
input/hash pairs still matched canonical Git. Foreign WIP was excluded using
an audited Git source view plus the explicit own overlay, and was preserved.

Retained actual Node24 original450 profiling attributed4.702417651% Wasm self
to the border sampler. Its entry guard dominates every call; this established
coverage of the selected integer decision without inventing branch frequency.
Fresh admitted automatic-tier Node24.18.1/V8-13.6.233.17-node.50 disassembly
showed eight control versus four candidate instructions on the nonzero entry
path. TF size grew3712 to3776 bytes; LF grew2304 to2368. Actual V8 shell and
SpiderMonkey native images were also retained. These are local code-generation
observations, not measured aggregate instruction or CPU savings.

The admitted focused matrix passed35,203 cases and three eager faults per
arm in each of LF-only and no-Liftoff modes. It included literal signed zeros,
subnormals, infinities and NaN payloads, dimensions, formats, filters and wrap
fallbacks. Outcomes, full512MiB and all5150 original mutable raw globals
matched. The prospective new regression was executed from run-local templates;
it was never installed as a tracked test and no unit-discovery claim is made.

All30 GL/x87/new-test/original-case commands exited0. The final cross-arm
comparison nevertheless failed: the102,824-case coefficient caller test had
control outcome SHA256
`8ba8a66d9bfd6e8038249a60767dc79b15a46293fe7d148bf0b63074735cc14f`
and candidate
`ac24789a630c6943bc2c540b713cd98da288c1eb73d960338724ae1bbe6e7964`.
Its full memory, all original raw globals, fixed literals and eager-fault count
matched. The other three GL caller states matched completely. The raw outcome
mismatch's cause is unestablished; neither permitted NaN behavior nor a game
regression is inferred. The strict acceptance requirement failed, so there was
no retry, relaxed comparison or continuation to performance measurement.

All400 original x87 cases ran unchanged in both modes. C/V fast-fast and
slow-slow comparisons had zero differences. C/C and V/V retained the identical
existing fast/slow discrepancy at case376/seed1144999785; nothing was omitted.

Current runtime and export-only observation changes disqualified retained6900
snapshot/WARP reuse. A genuinely fresh control boot reached the same Karnak
route at batch19251, saved its own checkpoint and exited0/BOTH_EOF. Both actual
instances exposed all7003 actual global cells at save, with no NaN cells. All
four actual Workers exited and every requested termination joined. The fresh
checkpoint is retained but has **not** passed snapshot-verify or earned WARP
reuse. There was no candidate gameplay run, original450 capture, calibration,
START/MARK/actualEND/FULL/GHASH, FP99/16110 crossing qualification, HOST24,
8908call/84654105block/128present comparison, full build, PMU run or quiet box.
No USER+SYS, browser, ARM or FPS gain is claimed.

The failed regression scope closed with child exit1, no signal, no leak and
BOTH_EOF. Its outer driver returned143; that encoded status is not evidence
of an external SIGTERM sender. Unit Worker retirement was separately audited.
No task subprocess remained at final audit. Heavy phases used ordinary ALL3
admission and continuous RAM/disk floors. Earlier diagnostic captures under
system Node20 and an insufficient handoff were retained as provisional only;
fresh Node24 evidence superseded them. Pre-admission own cancellations and a
syntax error caught before execution are explicitly recorded, not hidden.

## Evidence and recovery

Ignored evidence lives in
`scratch/runs/serious-sam-border-cpu-20261217T6992/`. `final-audit.json` records
the failed gate, all four GL comparisons, original-case checks, Worker proofs
and current-input equivalence. `recovery.json` and `evidence-manifest.json`
identify retained inputs and recipes. Source, raw Wasm and named Wasm binary
patches are retained; Git is the source archive. Do not copy a source tree or
resume the failed regression scope.

For source review, use `git show` at the full canonical input commit and apply
`owned-source.patch` only in a newly owned investigation, respecting the shared
main-tree protocol. The rejected candidate must not be adopted from this note.
The canonical compiler and `dimension-overlay.cjs` reconstruct the pair using
`source-view.cjs`; run scripts, pinned configurations and admission records
retain the exact commands. Old metadata compressed during the run has verified
gzip/raw hashes and recovery instructions in `native-v1-metadata-archive.json`.
The fresh control checkpoint SHA256 is
`4c53310f46a14d3329f47691cc498d3a1797e82d7a121e6ea84443bc37c9b627`;
its runtime module, input events, raw-global save and closure are retained.
Any future use needs fresh lifecycle and compatibility qualification. Prepared
unstarted plans are not earned results and must not contact retired endpoints.

Sam6968 remains externally SIGTERM-canceled with sender UNKNOWN and no claimed
outcome. Its run, WIP, ownership, source and endpoints are untouched. This
separate dated note avoids its ownership of the shared Sam note and recipe.
Historical/frozen scopes and deployment are unchanged. Quiet box ID, state,
expiry and stop receipt are all null; none was created.
