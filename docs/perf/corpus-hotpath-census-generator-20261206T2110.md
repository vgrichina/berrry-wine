# Retained census partial-batch ingestion — T-cdda2617

The existing generator is `tools/corpus-hotpaths.cjs`, with the completed
source-bound corpus loader in `tools/corpus-completed.cjs`. Its actual missing
behavior was ingestion of **partially accepted native batches**: the accepted
LF2/Solitaire V8 profiles could not accompany its older completed corpus, and
the failed SpiderMonkey bindings had no explicit place in that report.

`completed --supplement=DESCRIPTOR` now appends this evidence without changing
the completed corpus scores, repetition threshold, source bindings or engine
population. `completed partial` regenerates the available partial batch alone:

```sh
node tools/corpus-hotpaths.cjs completed partial --inputs=scratch/runs/corpus-hotpath-census-generator-20261206T2110/supplement-inputs.json --out=scratch/runs/corpus-hotpath-census-generator-20261206T2110/partial-report.md --json=scratch/runs/corpus-hotpath-census-generator-20261206T2110/partial-aggregate.json
```

The descriptor pins the existing profile1906 archive, full endpoint proofs,
original modules and separate engine identities. The loader verifies archive
members without extraction, recomputes module maps, checks complete BEGIN/END
memory/global/count observers and strict replay, checks all four engine custody
observations, reconstructs stable optimized native ranges at both endpoints,
and re-decodes raw interior samples. Available selected disassembly must match
the same native range, process, module, executable and retained byte hashes.
Original capsule qualification and proof origin remain inherited evidence;
hashes establish byte identity, not independent authenticity.

| Game | V8 accepted samples / whole period ns | Largest bound native leaf | SM |
|---|---|---|---|
| Little Fighter 2 | 2002 / 2008024018 | function 6592: 678034084 ns, 33.766% | UNKNOWN: missing live BEGIN jitdump |
| Solitaire | 89 / 89267801 | function 14656: 4012036 ns, 4.494% | UNKNOWN: missing live BEGIN jitdump |

These are statistical user-CPU leaf periods. Both games have selected V8
disassembly; SM native disassembly and accepted sample weights are UNKNOWN.
The stripped modules provide no source names. Handler/API/loop CPU weights,
guest-PC and internal-uop attribution, and count profiles remain **UNKNOWN**.
Concrete next scope for these entries is recovering the exact source/body
identity before selecting a handler/API/loop change. Matching function indices
do not establish shared source identity or a shared optimization. Counts never
become CPU share. Native inlining leaves source-exclusive/inclusive CPU UNKNOWN.
Different engine versions/routes remain separate from the older corpus mixture.

## Full-corpus regeneration dependency

The existing full command with `--supplement` was attempted and stopped at
missing `scratch/runs/20261204-corpus-native-2312/endphase/queue.json`, expected
SHA-256 `472afb77b18c999dd6cc12dc45484a956556f0abbd758b864eaf2937b5eaab7d`.
An existence audit found **38 missing references among 97 descriptor references**;
`completed-missing-inputs.json` in this task's run records every path/hash.
They include original endpoint/source-map/provenance metadata and native
archives. Restoring those exact pinned retained inputs is the bounded missing
dependency. No canonical input was rewritten and no recovery/download attempted.

The six-game source-bound rankings and diagnostic TR2 route in
[the existing census](corpus-hotpaths.md) remain historical evidence, not a
freshly regenerated result from this task. Its tables already identify affected
games and concrete source-owner investigation candidates separately by engine.
This task neither reranks that missing population from an unchecked summary nor
promotes LF2/Solitaire's unknown functions into source candidates. Full combined
regeneration remains incomplete on this checkout.

## Verification and limits

Self-contained tiny tracked archives test two games, unequal leaf weights,
separate engines, failed native data exclusion, unknown source names, complete
endpoint rejection, engine/JIT binding rejection, disassembly binding and byte
rejection, protected inputs and deterministic one-command regeneration. They
read no retained runs. Existing completed-corpus fixtures separately test pooled
cross-game weights, native leaf conservation and rejection of incomplete matched
controls. Focused tests and the locked full build passed; logs and the generated
partial report/JSON are in
`scratch/runs/corpus-hotpath-census-generator-20261206T2110/`.

The [profile1906 result](lf2-solitaire-corrected-endpoint-profile-batch-20261206T1906.md)
and [unresolved cumulative cap](native-profile-cumulative-cap-20261206T2100.md)
retain their original statuses. No collector, cap, quota, canonical input,
game/emulator run, new profile, engine download, Boat box, cleanup or protected
rejected action was attempted. CPU/FPS and box ID/state/expiry/stop receipt are
null; no speedup is claimed.
