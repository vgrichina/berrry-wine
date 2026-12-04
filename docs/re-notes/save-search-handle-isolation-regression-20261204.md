# Save-search handle isolation regression — 2026-12-04

Preserved one maintained Node regression for emulated Windows save-menu
compatibility in original games:
`node test/test-filesystem-search-handle-isolation.js`.

Coverage inspected first: `test/test-vfs.js` covers single-search enumeration;
`test/test-vfs-findfirst-literals.js` closes one search per query;
`test/test-vfs-lazy-entry.js` checks metadata-only enumeration;
`test/test-filesystem-output-boundaries.js` checks actual A/W first-result
serialization and sparse output boundaries; `test/test-file-api-codepage.js`
checks narrow filename encoding. `test/test-find-next-last-error.js` stubs the
host result. None supplies the simultaneous real-host A/W lifecycle below.
See also `save-slot-enumeration-review-20261204.md`; its run-local control was
reference only. The maintained test has no run-artifact dependency.

The test uses the existing direct `createFilesystemImports`/`VirtualFS` Node
harness with a 4096-byte ArrayBuffer. Four lazy files are mounted in deliberately
unsorted order. Actual production host imports open A `*.sav` and W `*.dat`
searches simultaneously. Independent literal, NUL-terminated filename bytes
assert `slot1.sav`, `profile1.dat`, `slot2.sav`, then `profile2.dat`. A exhausts
and closes before W receives its final entry. W exhausts twice, closes, and
leaves zero search handles. Loaders count calls and throw; zero calls are
asserted. A finally block also closes any remaining fixture searches on failure.
There is no copied enumerator or production change.

Validation: the focused regression, maintained unit-tier membership, test-tier
validation, scratch-dependency gate and full
`flock /tmp/wine-build.lock bash tools/build.sh` passed. A preliminary command
used the nonexistent `tools/check-test-tiers.js`; the corrected command is
`node tools/test-tiers.js --check`. The failed attempt is retained honestly.
The global evidence checker reports pre-existing foreign record findings;
its output is retained without editing other owners' evidence.

Scope is Node host-import/VFS behavior and literal filename serialization.
Guest WAT handlers, Windows reference behavior, game save menus, browser behavior,
concurrent directory mutation and invalid-handle error fidelity remain untested.
No guest WASM execution, game, browser, disassembly, media, downloads, Wine,
workers, benchmark or Boat box was used. The required build compiles WASM but
does not execute a guest. Box ID/state/expiry/stop receipt are all null.

Evidence: `scratch/runs/20261204-save-search-handle-isolation-regression/`.
Source pins and relevant foreign binary diff are retained, alongside owned
new-file patches, focused/build/gate logs and publication/preservation receipts.
Git archives the test and note; publication is an immediate strict-SSH
pull/push after the explicit own-path commit. Final cleanup releases ownership,
stops the board watcher and writes `result.json` last.
