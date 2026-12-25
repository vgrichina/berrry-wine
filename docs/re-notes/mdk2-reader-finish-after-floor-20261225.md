# MDK2 pinned reader: fresh buffers pass through after validation

`tools/browser-pinned-media.cjs` now returns freshly read disk/media and mapped
module buffers directly after the existing length and SHA-256 checks. Cached
Git bytes still return a defensive `Buffer.from`. Every disk request still
reads and validates the file again, so caller mutations cannot change another
request or conceal disk drift. Authorization, canonical paths, root confinement,
HTTP fail-closed behavior, WAB1 framing and the host parser are unchanged.

This is Windows 98 emulator startup transport engineering. The small redundant
copy identified in [the earlier analysis](mdk2-startup-memory-light-20261225.md)
is removed; no fleet-sized memory saving, peak-allocation cause, gameplay,
snapshot, FPS, CPU improvement or P1 release acceptance follows.

The interrupted predecessor never changed the helper. Its released untracked
`test/test-browser-pinned-reader.js` was reviewed and adopted, then extended
to assert exact fresh-buffer identity for media and the separately mapped
module, with distinct reads across requests. Existing checks retain Git cache
isolation, caller mutation isolation, disk/module same-size corruption, length
changes, deletion/recovery, empty files and mixed valid/invalid WAB1 members.
It also runs the existing 17-request authored HTTP suite, including path and
symlink rejection. The new tracked test reads no scratch evidence or game media.

Fresh evidence is in
`scratch/runs/P0-P2-mdk2-reader-finish-after-floor-20261225/`.
The predecessor's `P2-mdk2-pinned-reader-copy-20261225` evidence and old reports
remain read-only. Its earlier checks were baseline semantic PASS only; it had
neither a fixed helper nor a FULL result. Closed Cave, Claw and MDK2 scopes and
their endpoints were not reopened or contacted.

Validation on main `1035be2ee21fda0aab454e83a89dc3630e67fa14` plus these owned
changes passed in one serialized supervised turn:

- The new test is discovered in the normal unit tier; the behavioral test and
  all 17 HTTP requests pass.
- All 25 retained bounded actual-function controls pass, comparing published
  copying behavior with the changed physical helper. These check fresh buffer
  identity, equal bytes, isolation, drift rejection, WAB1 and the actual
  published host parser's shared response views. Maximum authored payload is
  65,536 bytes; no original media is loaded.
- `node tools/test-tiers.js --check` passes.
- Normal `flock /tmp/wine-build.lock bash tools/build.sh` passes. The nested
  build lease was observed on PID 3706224; it was not locked twice. This is the
  shared physical checkout build, including the unchanged held WIP, not a
  qualification of that foreign work.

The absolute Node 24.18.1 binary and PATH were used with `NODE_OPTIONS` unset.
Heavy, native, browser and all three emulator leases were held for this one
turn and closed afterward. All four test/build children have actual close and
both stdout/stderr EOF, exit 0 and supervisor `leaked:false`. The outer leased
child and lock helpers also exit 0. Relevant source pins and all 17 foreign
modified-file hashes match before and after the checks.

Across 239 resource samples the minimum available RAM was 3,746,807,808 bytes,
minimum free disk 10,884,612,096 bytes and maximum task-model count one. These
are bounded observations, not a fleet-capacity estimate. The existing watchdog
was observed; guardian 3648979/start 202187396, SHA and expiry
13:50:34.893Z were checked and left untouched. Heavy work ended at 11:41:07Z,
before the fixed 12:15Z test, 12:20Z cleanup and 12:30Z whole-task bounds.

No game, Chrome, benchmark, external box or public deployment was needed.
External box ID, state, expiry and stop receipt are all null. Evidence retains
exact Git/diffs, new-file patches, logs, receipts and hashes; `result.json` is
written last after publication and owned watcher closure. Ownership is released
on the append-only board and this single-task worker stops.
