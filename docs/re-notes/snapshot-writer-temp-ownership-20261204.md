# Snapshot writer staging ownership, 2026-12-04

`lib/snapshot/format.js:writeSnapshot` now creates a unique sibling with
`openSync(..., 'wx')`, writes through its owned descriptor, closes it, and
publishes by rename. Only a successfully opened staging path is eligible for
cleanup. Write, close and rename exceptions attempt descriptor/path cleanup
and rethrow the original error object; a cleanup exception cannot replace it.
An exclusive-open refusal does not trigger deletion or a retry.

This supports saving and resuming original game routes in the Windows 98
emulator. This investigation ran only authored-buffer Node filesystem tests;
it made no game execution or restore-equivalence claim.

## Concrete baseline

Baseline Git commit: `e4f45e27f0b80d15b89ec66f182ee50ea193ba84`.
The writer used `file + '.tmp'`, `writeFileSync`, then `renameSync`, without
cleanup. Production-writer tests in actual temporary directories established:

- Successful publication truncated and consumed an unrelated existing `.tmp`.
  A `.tmp` symlink also caused its unrelated target to be overwritten.
- A finite injected partial write left seven written bytes behind. An injected
  rename failure left the complete staged container behind. With a real
  directory destination, the OS refused rename and `directory.tmp` leaked.
- An independent Node process published to the same destination between the
  first process's write and rename. Both used the same staging path; the peer
  consumed it and the first rename failed with `ENOENT`.
- The previous final file survived the tested write/rename refusals. The
  defect was staging ownership and retirement, not an observed partial final.

The initial nine-case test passed two controls and failed seven cases.
`baseline.log` and `baseline-test.patch` retain the exact initial test and
outcomes; four descriptor/absent-staging controls were subsequently added or
strengthened. The final focused suite passes all 13 cases. These counts are
different suites, not a claimed 13-case baseline comparison.

## Verification

Evidence: `scratch/runs/20261204-snapshot-writer-temp-ownership/` (ignored).

- `node test/test-snapshot-writer-temp-ownership.cjs`: 13/13. Real temporary
  files, regular and symlink foreign staging, exact raw container bytes,
  partial write/rename/open/close failures, exact thrown-object identity,
  cleanup refusal, descriptor closure and independent-process interleaving.
  Filesystem method replacements are finite and restored in `finally`.
  ENOSPC/EIO/close/cleanup faults are injected, not real disk exhaustion or
  device failure. Missing-parent and directory-rename refusals are OS errors;
  collision uses an actual exclusive open of an existing authored file.
- `node test/test-snapshot-format.js`: PASS, including 24 declared-length
  checks, 616 trailer checks, HOST framing and raw/portable compression.
- `node test/test-snapshot-codec.js`: PASS (codec/registry).
- `flock /tmp/wine-build.lock bash tools/build.sh`: PASS. Build wall-time
  warning only; build budget gates passed. No WASM module was executed.
- `byte-controls.json`: baseline writer loaded directly from Git into an
  in-memory Node module, compared with the candidate on identical small
  authored fixtures. Empty container, empty raw chunk, nonempty raw chunk,
  and compressed chunk were byte-identical (44/104/115/161 bytes). Native
  zstd is unavailable on Node v20.20.2; codec 2 was exercised.

The session save caller was inspected read-only. There are no reader,
decompression, framing, format-version, overlay or session changes, and no
changes to earlier rejected WASM-signature or guest-hash-range work. The
source patch and new-file patches in the evidence directory permit recovery
from the recorded Git base without source-tree copies.

## Limits

Publication retains the host filesystem's existing rename semantics. Two
successful independent writers each publish their own complete bytes; the
last successful rename wins. There is no ordering or compare-and-swap promise.
The tests cover a deterministic reachable process interleaving, not every
concurrent schedule or every host filesystem.

Cleanup is best effort. If unlink itself fails, owned staging can remain;
the test explicitly verifies this and preserves the original publication
error. Process crashes, power-loss durability/fsync, hostile replacement of
owned directory entries, and exhausted-device behavior were not tested or
changed. There was no emulator, game, browser, benchmark, download, worker,
or Boat box. Box ID/state/expiry/create/stop receipt fields are all null.
All test directories and the owned board watcher are retired at completion;
free disk remained above 6 GB.
