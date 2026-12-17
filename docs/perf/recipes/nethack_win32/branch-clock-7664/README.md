# Exact observer scan reduction, 7664

This is an implementation/fixture recipe, not a game perf-suite admission.
See [the note](../../../../re-notes/nethack-observer-scan-reduction-7664-20261217.md).

Evidence root: `scratch/runs/nethack-observer-scan-reduction-20261217T7664/`.
Use `/home/user/.nvm/versions/node/v24.18.1/bin/node`.

- `checks.cjs` runs focused checks, the complete 49-check earned-fullstate
  fixture and the locked build; completion Promises are installed before waits.
- `test/test-perf-observer-scan-reduction.js` is discovered in UNIT. It also
  executes all 108 maintained original-observer fixture checks.
- `operations.cjs baseline|candidate` compares exact public proofs and operation
  counts through the actual adapter. The baseline is the observer recovered
  directly from Git at 8ae1f39d8, not another checkout or copied source tree.
- `author-native-v2/` retains actual V8/SpiderMonkey receipts from the 195-check
  authored fixture; `author-native/` retains the earlier source-census failure.
  Neither is NetHack gameplay or a performance measurement.
- `driver.cjs`/`driver-test.cjs` prove fast-close, timeout, bounded output and
  BOTH EOF/finish/fsync joins. The failed 7656 scope is never contacted.
- Generated authored negative variants were discarded after preserving their
  hashes and the test recipe in `authored-cleanup.json`; unique native receipts,
  inputs, logs and original fixtures are retained.

A future authorized capture must use the exact authenticated compatible S145
from 7632 and original 7524 module, with their existing immutable provenance,
unchanged ordinary inventory inputs, all 512 MiB/all 7003 prepared globals,
complete Host schema, actual instances, every crossing, DIGS and work counts.
Keep the 180-second phase bounds and use a NEW directory plus independent
finite supervision. Do not retry failed endpoints, reboot, create a character,
Save, alter META/fingerprints or weaken coverage.
