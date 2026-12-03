# Generated six-arm settings/replay contract review, 2026-12-03

**No new transport defect demonstrated.** The generated source in published
`54c2f953c48c8fdeaecc4acf33e3486d024ca016`, with the published
`b8f623ad81126fc55aaedaec8adde6044fc3b384` follow-up as baseline, agrees with
the maintained `tools/wasm-replay/replay-core.js` API in the reviewed paths.
No production code changed; this note-only review needs no build.

This is performance-tool compatibility engineering for Wine Assembly, the
Windows 98 WebAssembly emulator. The fixed cross-arm native CPU receipt
association, statistics and stop/capacity were excluded from this review.

## Concrete trace and authored controls

`transportSource` passes exactly `set_uop_opt(0)` then `set_uop_opt(mask)`,
`hash:'guest'` and `loose:[]`. It supplies no `crossBuild` or `logWasm` override.
In replay-core, `T_SNAP` calls `snap()` before `applySettings()`: memory pages
and named globals are restored before the ordered setter loop on each extant
instance. Nonempty settings imply `flushAll`; each instance then calls the
available `test_arena_flush` followed by `uop_flush`. The duplicate setter
name also intentionally leaves the final mask in `setBy`, so later recorded
setter XCALLs use that mask rather than repeating the initial zero.

The retained `control.cjs` executes the actual generated `transportCommand`
assembly with filesystem substitutes. It captures the assembled script and
stops before invoking `nativeReplay`. It then evaluates that script, including
the actual three maintained replay libraries, with bounded fake
`WebAssembly.Memory`, `Module` and `Instance` objects. Real `WasmSigs` parses
authored signature-only bytes; these bytes are not an executable guest module.
No native engine or guest executes.

All six arms on both reader branches pass, **12 groups**. The two-instance
control checks restored globals and zeroed memory inside the actual setter
callbacks, exact zero/mask/arena-flush/uop-flush order, and later recorded
setter calls receiving the final mask. A SNAP crosses into `.s1` before its
empty PAGES terminator; another continuation loads `.s2`. Paths come from
actual `WarpLog.segmentPath`, with valid numbered/fingerprinted headers.
The V8 substitute returns the reader's ArrayBuffer shape. The SpiderMonkey
substitute returns a Uint8Array with a nonzero aligned byte offset and dirty
prefix/suffix; the generated word reader preserves that view's bounds.
This checks the adapter shapes, not installed engine implementations.

The actual replay-core return passes `validateGuestReplay` against authored
GHASH scope/digest, counts, marks, endpoints and run-call expectations.
**528 negative mutations reject**, covering missing or changed settings,
order, mask, extra settings fields, hash mode, flush boolean, loose mismatches,
hash values/scope/getters, crossing/instance counts and endpoints. Changed
diagnostic timing fields remain irrelevant to this validator. This exercises
the production validator directly; native receipt intake is outside scope.

The first control stopped at an overly broad harness assertion that searched
for any `module.exports` text, including a library comment. The corrected
assertion checks executable CommonJS footer lines; the original failure log
is retained. No production correction was needed.

## Limits and recovery

These are authored JavaScript transport/API controls, not original-capsule or
full-state qualification. Settings echo is requested metadata. `flushed:true`
records the requested flush mode; the flush exports are conditional. Initial
SNAP instance application and later XCALL override do not establish all future
instance behavior. Actual clock endpoints, original ordered frames/API work,
complete memories/globals/private state and END-at-EOF remain unqualified;
the existing END branch's absent EOF check is not a new finding.

Runtime admission remains **UNSUPPORTED**, and the admission gate stays closed.
The missing exact `648a6b87c` inputs remain the documented unsupported inputs;
none were sought. There was no emulator/game/browser/native benchmark,
original replay, box, credential access, download or worker launch.

Evidence is in
`scratch/runs/20261203-uop-generated-settings-replay-contract-review/`:
authored control and logs, source SHA/Git identities and relevant binary diff,
owned note patch, publication receipt and final artifact manifest in
`result.json` (written last). Recover source from the recorded Git revision;
the relevant source diff is empty. Other owners' WIP was preserved. Box ID,
state, expiry, creation/deletion times and stop receipt are all null.
