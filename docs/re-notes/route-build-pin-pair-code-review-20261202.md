# Retained module/facts pair review — 2026-12-02

No defect found within the bounded coverage below. Reviewed the helper from
`1071392a8` with correction `cfb367077`, the focused test, strict facts reader,
and the maintained module/facts output writers. This is the requested code
review, not route acceptance, a new gate, or evidence of active adoption.

`tools/route-build-pin.cjs:117` verifies the canonical pair under the build
lock, links both regular files at lines 123–124, verifies those retained names
at line 125, and publishes the exclusive manifest last at line 133. The new
destination directory is exclusive at line 95. Verification subsequently
reads the retained names (lines 168–170), independent of canonical aliases.

`tools/build-compile-wat.js:247` skips publication for identical regular module
bytes. Changed bytes go into a fresh sibling directory and are renamed over
the canonical name (lines 252–259); no write or chmod touches the old inode.
`tools/watx-facts.js:106` writes a temporary facts file and renames it over the
canonical name. Unlike the module writer, it replaces even identical facts;
this still preserves the retained facts inode. The documentation's unchanged
publication wording is thus exact for modules, but broader than facts behavior;
this does not break pair retention or consistency.

Publication is atomic per file, not transactional across the pair. A subsequent
build can replace the module and then fail before facts publication
(`tools/build-compile-wat.js:289–301`). The already retained pair survives;
strict provenance rejects the mixed canonical pair. Admission requires a
successful full-build receipt before linking (helper lines 111–117). Failed
linking or final manifest creation can leave diagnostic files/partial links,
as documented; neither permits opening a usable pin in the tested failures.
There is no automatic retry or rollback claim.

Evidence: `scratch/runs/20261202-route-build-pin-pair-code-review/`.
`node --test test/test-route-build-pin.cjs` passed 24/24. The run's authored
`synthetic.cjs` passed 12 additional cases, evaluating only the exact maintained
`publishArtifact` function and using the real facts writer and helper with
injected successful/failed build receipts. `synthetic-observations.json`
retains byte hashes, inode/device identities and failure observations:

- Changed and identical module/facts publication preserved both retained
  identities; the changed canonical pair remained strictly consistent.
- A later partial pair, module temporary-write/rename failures, and facts
  rename failure preserved the retained pair. A mixed canonical pair failed
  strict verification. Module failure removed its temporary workspace; facts
  rename failure left its diagnostic temporary file.
- Existing destination refusal preserved its sentinel and never ran the
  builder. Second-link failure, final manifest-write failure, and failed full
  build left no admitted manifest. Cleanup only unlinked retained names and
  preserved the newer canonical pair.
- Forbidden in-place writes through either canonical name changed the shared
  inode and made subsequent verification refuse. Hard links detect neither
  transient mutation nor protect an already running reader from that mutation.

The explicit coordinated source read-ownership agreement remains mandatory
through all route/child closure. Hashes do not create or enforce a lease, and
this review does not infer actual consent from fixture JSON. Arbitrary
in-place artifact writers remain outside the supported contract. No production
build, compiler, game, browser, engine, replay, download or box was run; no
source/runtime immutability or crash/power-loss durability was tested. The
three separately assigned fixture-completeness defects and the corrected API
manifest path are outside this review. A first synthetic-harness setup error
(assigning Node's getter-only `fs.promises`) was corrected; its log is retained
and is not a product failure. No shared implementation or test changes.
