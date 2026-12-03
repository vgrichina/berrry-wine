# Passive heap classifier review, 2026-12-03

No concrete false `LOCAL_COMPLETE` was found within the documented passive,
same-instance reader contract and caller-established quiescent boundary. This
review covers `tools/heap-arena-ownership.cjs` and
`test/test-heap-arena-ownership.cjs` as published in
`b025d36951679fe1b7aa879421ef476ed5ddd1d9`; both working files matched those Git
blobs. No source or tracked test was changed or executed. This is Windows 98
WebAssembly emulator compatibility diagnostics, with no live memory inspection
or allocator diagnostic calls.

Evidence: `scratch/runs/20261203-heap-passive-classifier-code-review/`.
Run the independently authored controls from the repository root:

```sh
node scratch/runs/20261203-heap-passive-classifier-code-review/review-controls.cjs
```

All 29 small controls passed. `controls-results.json` retains each expected
reason, returned summary, reader counts and before/after hashes of authored
memory, instance state and translation map. The fixture uses two arenas and
separate, non-affine word mappings rather than borrowing the published test's
fixture. The published test was read, not rerun. No build was needed for this
documentation-only review.

The main distinction tested is exact **selected-arena local coverage**, versus
global structural validity or exclusive ownership. In the classifier's lines
142–153, the selected extent yields strictly advancing aligned boundaries;
lines 159–179 validate and deduplicate the chains, require each selected link
to be one of those boundaries, and check bin class and terminating tail;
lines 192–197 require every boundary locally. Together these prevent count-only
coverage and plausible target-interior links from producing success. Authored
negative controls include an interior link after complete coverage, a cycle in
an unrelated arena after complete coverage, and a duplicate across roots.
Bounds and observation controls exercise unmapped next words, linear-memory
end overflow, unsigned guest size overflow, record/header/link limits, and
exhaustion during the final observation pass.

Two limits deserve explicit interpretation:

* At lines 167–168, interior rejection applies only to the selected arena.
  A plausible 16-byte link inside the unrelated arena's actual 64-byte block
  returns `LOCAL_COMPLETE` in the authored control. Putting that same address
  on the large list instead refuses at lines 165–166. The ordinary-chain
  acceptance is consistent with the published note's explicit exclusion of
  unrelated arenas' full boundary proofs; it does not certify every local
  list entry as an actual allocation boundary.
* Lines 184–191 compare observed translations, raw words and copied instance
  tuples; equal observations do not authenticate the boundary assertion.
  A changed unpublished-slot word, live word, translation or final bin tail
  refuses. A missing selected boundary can return `stableObservations: true`
  while coverage remains UNKNOWN. A deliberately hidden peer duplicate and
  a deliberately nonpassive ABA reader both leave observed local coverage
  complete. The latter briefly edits and restores only the authored Buffer
  and violates the reader contract; it demonstrates an observation limit,
  not a valid-call classifier bug or a zero-write claim for that reader.

Every control retains `peerOwnership: 'UNKNOWN'` and `releasePermitted: false`.
No peer absence, process-wide quiescence, safe release, range reuse, live-reader
integration, game behavior or timing is established. Selected-build metadata
and actual four-byte mapping validity remain trusted caller inputs. Only the
header words needed for this local proof are translated; the run does not
qualify payload-page coverage or a production translator.

The review read the current instructions, prior classifier/retention notes,
and relevant allocator declarations/rewind implementation. Eleven input pins
were captured before authored controls, then read back and checked after the
review. Initial instruction/source reading preceded the first hash capture;
the run does not claim hashes were recorded before that initial reading.
Git plus `relevant-working.patch` recovers the reviewed sources, including
foreign WIP in the allocator source. The large pre-existing foreign working
tree remains outside this task: no foreign file was edited, staged or reverted
by this worker; no whole-tree content-stability claim is made during concurrent
work. Before/after Git status is retained.

Only this note is committed. The run retains the note's new-file patch,
publication receipt and artifact size/SHA-256/containment verification;
`result.json` is written last. Evidence is below 10 MB and free disk was checked
above 6 GB. No game, emulator, build, replay, timing, box, network action other
than required Git publication, deployment or worker was started. No action was
rejected. Box ID/state/expiry/create/delete/stop receipt are all null.
