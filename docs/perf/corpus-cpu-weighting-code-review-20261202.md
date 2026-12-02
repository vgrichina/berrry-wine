# Corpus CPU weighting code review — 2026-12-02

One P2 contract mismatch: the generator's shared ranking does not implement the summed whole-game CPU denominator requested by [the current census](corpus-hotpaths.md). No additional defect found in the bounded UNKNOWN, missing-coverage, duplicate or persistence checks below. This is emulator performance engineering; all inputs here are authored synthetic data, not game measurements.

## P2 — equal-game averaging can reverse the requested CPU-weighted ranking

At `tools/corpus-hotpaths.cjs:151`, `rankShared` averages per-game shares, giving a short CPU window the same influence as a long one. Line 152 sorts that mean. In contrast, `docs/perf/corpus-hotpaths.md:30` requests summing leaf periods over the six non-TR2 whole denominators. These are different estimands. The equal-game arithmetic is internally correct and explicitly described at generator line 432; it cannot supply the currently requested pooled-period score without a change.

Tiny reproduction: two mapped V8 games, five identical synthetic captures each. Each capture has exactly one sample for each named leaf and one UNKNOWN sample:

| Game | `$f` period | `$g` period | UNKNOWN period | Whole period |
|---|---|---|---|---|
| short | 8 | 1 | 1 | 10 |
| long | 10 | 70 | 20 | 100 |

Both leaves are observed in 5/5 captures in both games. Current output puts `$f` first: `(80% + 10%)/2 = 45%`, ahead of `$g`: `(10% + 70%)/2 = 40%`. Summed whole denominators instead give `$f = 18/110 = 16.36%` and `$g = 71/110 = 64.55%`, reversing the priority. Five repeats multiply both numerators and denominators by five. UNKNOWN remains `21/110`; it is never removed. Equal sample counts deliberately rule out sample frequency as an explanation.

The scratch reproduction passes sealed synthetic inputs through the actual `load` and `render`, not only `rankShared`. Its schema-required `synthetic:false` fields exist solely to exercise the loader; every input is authored and carries no measurement authority. This finding applies to future use for the requested whole-denominator census. It does **not** reinstate a withdrawn ranking: the current partial census wrapper explicitly discards candidates, and the published census says shared candidates are unavailable. Suggested correction: use summed leaf periods divided by summed eligible whole periods for that census score, with the denominator population and unsupported attribution explicitly stated. Keep any equal-game score separately labeled if desired; do not fill unknown attribution.

## Bounded checks without additional findings

- **Periods and UNKNOWN:** normalization at lines 81–99 uses periods, checks exact sample/period totals and rejects UNKNOWN omission. Loader aggregation at lines 335–346 sums complete capture periods before normalizing. Synthetic short/long V8 UNKNOWN shares remain 10%/20%; both unsupported SM reports retain 100% UNKNOWN. Visit/count inputs do not enter `rankShared`; the maintained count-input test confirms unchanged candidates after adding frequency evidence. No internal-uop CPU share is inferred.
- **Missing coverage:** two unprofiled suite entries remain visible as missing/preparation metadata: 2 profiled games of 4 entries, with only 4 actual engine reports. Missing planned engine/capture cases reject. Unprofiled games receive no invented report or observation. Lines 143 and 347–349 deliberately exclude reports with no named Wasm leaf from the conditional mapped-V8 score, while retaining their whole UNKNOWN denominators in the per-game table. That score is not a whole-suite CPU estimate; a future pooled score must not silently claim coverage of unsupported reports.
- **Duplicates:** authored mutations reject duplicate planned game (302), game/engine (312), capture label (316), and the same PID/begin/end observation under a different label (322–323). Maintained tests also cover duplicate inventory, frequency input and CPU leaf. This checks exact identity collisions only, not arbitrary independently resealed fabrications or cross-host PID/clock namespaces; the manifest is byte identity, not authenticity.
- **Persistence:** line 150 requires `ceil(0.8 * planned repetitions)` in at least two mapped V8 games. Authored 3/5 fails; 4/5 and 5/5 pass. A configured 1/1 collection also passes the generic rule, as explicitly printed by the renderer; it does not meet the census document's five-capture requirement. Missing repetitions reject before ranking. No one-repetition candidate is promoted by this review.

## Validation and evidence

Reviewed source baseline: `099f471d77d61f09c82029176f54fff32495e604`. Relevant generator/test/census working-tree diff was empty. Ran `node --test test/test-corpus-hotpaths.cjs`: **46/46 pass**. Ran the owned `synthetic.cjs`: **13 cases pass**, preserving exact input files, rendered output, assertions and JSON observations.

Evidence: `scratch/runs/20261202-corpus-cpu-weighting-code-review/`. Reproduce the tiny inputs with `node scratch/runs/20261202-corpus-cpu-weighting-code-review/synthetic.cjs`; this performs no engine execution. `synthetic-results.json`, `maintained-tests.tap`, source hashes, relevant diff and this document's new-file patch are retained there; `result.json` is written last after publication.

No shared generator, tests, census or TODOS changed. No build, game, browser, replay, download, profile, benchmark box or worker was run. No fresh CPU observations or speedup claims. T-296bd790 remains incomplete; the already-fixed array-arm parser issue was outside this review. Box ID/state/expiry/create/delete/stop receipt: all null.
