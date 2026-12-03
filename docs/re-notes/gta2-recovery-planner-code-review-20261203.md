# GTA2 recovery planner code review — 2026-12-03

Reviewed `7db879e288547c7a0d1375442cd3774bb46d034e` for Dashboard Tier B
`T-a3c04bfb-1130-4eb2-af77-c97038116705`. This is Windows 98 emulator
fixture-recovery engineering. No installer, game, browser, WARP, transport,
download or original-media mutation was used.

## Reproduced defect and fix

The GTA2 registration guard compared companion objects with `JSON.stringify`.
Rebuilding an identical mapping as `{ vfsPath, url, size }` instead of
`{ url, vfsPath, size }` changed the result from a valid manual recovery plan
to `missing-provenance`. Object property insertion order has no meaning in
the registry's URL/VFS mapping contract (`lib/app-files.js`). The reproduced
failure used an empty synthetic root and unchanged mapping values.

`tools/fetch-fixture.js` now compares the URL and VFS path values directly,
checks the exact companion count/order, and rejects fields other than URL,
VFS path and optional generated size. Size checks remain in the local-file
inspection. An added maintained regression requires identical results for
reordered keys in default and inspection modes; an extra VFS alias still
fails closed. No acquisition or publication behavior changed.

## Other reviewed contracts

- The manifest's original package URL/SHA-1 and destination, source notes,
  installed anchors, exact EXE/DLL mappings, required files, local manifest
  absence and startup registry absence remain guarded. The surviving
  `.candidate-source.json` is a generated acquisition receipt, not a complete
  installed-payload inventory; its historical `into: "."` is not a new recipe.
- GTA2 returns from manual dispatch before the generic fetch path. Default
  and inspection requests remain read-only. CLI `--plan` and `--status` both
  select that same inspection option. Conflicting synthetic installer, EXE,
  DLL, companion and source-record bytes retain inode, size, mtime and hash.
- Unsafe relative paths and symlinked required paths/ancestors reject.
  Unregistered extras are not traversed or counted. These are static-tree
  checks, not a claim of protection against concurrent malicious link swaps.
- Registered closure and authentic completeness remain separate. The planner
  does not promote 71 mapped inputs, two extra logs, fresh hashes or two
  matching anchors into complete 73-payload provenance, installer acceptance
  or gameplay readiness. Missing historical provenance is an explicit unknown,
  not a review defect.

## Validation and limits

`node test/test-gta2-fixture-recovery.cjs` passes eight groups, including twelve
drift cases, exact missing/invalid paths, companion sizes, preservation and
symlink rejection. An additional retained authored JS check passes seven
registry drift cases, five unsafe paths, three symlink ancestors, generated
size/key reordering, default/inspection equivalence and conflicting-file
preservation. All use temporary synthetic trees; transport calls are zero.

`flock /tmp/wine-build.lock bash tools/build.sh` passes. Its shared-box wall
budget warning is nonfatal. The broader 52-case fetch suite was not rerun:
it includes HTTP and synthetic transport/extraction cases outside this task.
No new actual-original verification, installer acceptance, positive authentic
closure test, gameplay or performance claim is made. The supplied 71-file
availability and original/two-anchor verification remain prior evidence;
complete 73-payload authenticity remains UNKNOWN.

Evidence: `scratch/runs/20261203-gta2-recovery-planner-code-review/`, with the
pre-fix reproduction, authored checks, focused/build logs and exact own-file
patches. No Boat box was created; box ID/state/expiry/create/delete/stop receipt
are null. Owned workspace stayed below 20 MB and observed free disk above 6 GB.
