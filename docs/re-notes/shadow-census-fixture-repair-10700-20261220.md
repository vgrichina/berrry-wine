# Shadow census fixture repair, 2026-12-20

This repairs emulator source-inventory test correctness only. Callback ownership
remains **pending**, runtime **UNQUALIFIED**, and the return-word writer
**UNPROVEN**. No game, runtime, performance, or ownership qualification is claimed.

Base HEAD: `aec78a900e4a098c8d1aff74d17742e124d7c2e9`, branch `main`, shared
worktree. Only `tools/shadow-man-callback-census.test.js` and this note are owned.
Production WAT, scanner, inventory, revisions, feature reviews, generator/gate
policies, concurrent MULDIV10692 source WIP and apps53 are read-only and unadopted.

## Actual failure and diagnosis

Before editing, direct execution with
`/home/user/.nvm/versions/node/v24.18.1/bin/node tools/shadow-man-callback-census.test.js`
exited 1 at its original line 32. The assertion expected an empty error list but
received exactly:

```text
changed producer src/05-alu.wat:$th_ret (sha256); review its lifetime
```

The immutable inventory pins `$th_ret` to
`ddc41ad9ebca138159c3e29a9c0394e1f9ebc740495e1b1805bc5e82600e4907`.
The current AST identity is
`67368fd2e927dbae6d72bcd5c7ecb0f6f1f24c2cee60a75285af229d608e62df`.
The existing production `loadReviews()` / `chainReviews()` path connects those
identities through the browser-dispatch (20261127), committed-return (20261204),
micro-regress-ret-gates (20261210), terminal scalar provenance (4080), and
UserSelect5508 reviews. The latter ends at exactly the current AST hash.
These are existing review records; this task authors or modifies none.

The same production path accepts all eight selected producers with no shape
errors. Six have reviewed body identity changes: `$th_ret`, `$th_ret_imm`,
`$th_pop_run_ret`, `$win32_dispatch`, `$win32_dispatch_inner`, and `$run`.
`$null_transfer_record` and `$null_transfer_check` still match their original
inventory hashes. The actual full current census also passes: **497 source
boundaries**, nonlocal APIs disabled, ownership pending.

The demonstrated mismatch is stale fixture setup: the legacy test calls
`check(original, baseline)` without the feature reviews used by production.
No missing producer review or source-contract shape change was demonstrated.
Workflow and mechanism references: `CLAUDE.md`, `docs/agent-workflow.md`,
`docs/build.md` (Callback reviews), `docs/re-notes/callback-ownership-census.md`,
`docs/re-notes/shadow-man-callback-census-correction-20261028.md`, and the actual
scanner, chain implementation and existing chain/refusal tests.

## Repair and controls

The live-source positive check now uses the immutable entry plus that producer's
existing revisions from production `loadReviews()`. Loading still validates the
complete ordered review chain. The test does not derive a production approval
hash from the source it scans.

Scanner mutation controls have a separate, explicit eight-entry constant map of
AST hashes, asserted against the source before mutation. These are independently
pinned test expectations, never production inventory or review updates. They
retain the immutable inventory's producer shape and pending disposition. A
future reviewed body change requires inspecting and explicitly updating the
affected fixture expectation; it cannot silently bless itself from live output.

All original **58** negative controls remain: unknown producer; undefined,
`covered` and `proven` ownership assertions; changed body identity; target drift
despite a refreshed fixture hash; boundary-call drift; and omitted guards.
Counts remain **8 producers / 6 target controls / 10 guard controls**.

New production-path negatives require the precise SHA diagnostic for an added
`nop` in every real producer despite its existing reviews (**8 controls**).
For each of the six changed producers, omitting its review, using a stale reviewed
output equal to the baseline, and breaking its baseline anchor must fail
(**18 controls**). Broken anchors must emit both the invalid anchored review
and changed-body diagnostics. Thus the fixed fixture pins cannot substitute
for a missing review or make the production mutation path green.

## Executed validation and limits

All following executions used Node **v24.18.1**, completed with exit 0, and made
no changes to the existing focused tests:

- `tools/shadow-man-callback-census.test.js`: actual corrected direct execution;
  `PASS_SOURCE_INVENTORY_ONLY`, 8 producers, 58 original negatives, 6 targets,
  10 guards, 18 review controls, 8 production mutation controls.
- `tools/callback-ownership-census.js`: current 497-boundary census passes.
- `test/test-callback-ownership-census.js`: existing scanner, lifetime, startup
  and host review mutation suite passes.
- `test/test-callback-ownership-review-chain.js`: anchored chain and refusals pass.
- `test/test-callback-review-revisions.cjs`: 14 anchored revision controls pass.
- `tools/callback-census-reconcile.test.js`: 2 real producers, 14 rejection controls.
- Syntax check of the owned test, `tools/check-no-python.js`,
  `tools/check-test-scratch-deps.js`, and owned-path `git diff --check` pass.

This modifies an existing directly invoked tools test, adding no standalone test
or tier-policy change. It does not claim normal unit-tier discovery for that path.

The box was already below the owner's 1.5 GB free-disk floor. Only RAM checks and
tiny text edits were authorized. No capacity poll, run directory, `result.json`,
source view, persistent module, full build, runtime/game, cleanup, worker, box,
or deployment was created or performed. Existing originals, holds, donors,
recovery maps, UT proofs and foreign WIP remain untouched. Box ID/state/expiry/
stop receipt: **null**. No automatic review rejection occurred.

Required Node24 `WINE_SKIP_COMBINED_WAT=1` locked `tools/build.sh` is **UNRUN**;
commit and pull/push publication are **UNRUN**. The two owned changes remain
uncommitted WIP. Evidence is the actual command output in this session and the
owned text changes; no run receipt is fabricated. A complete owned patch and
hashes are retained in the session output for recovery against the stated HEAD.
