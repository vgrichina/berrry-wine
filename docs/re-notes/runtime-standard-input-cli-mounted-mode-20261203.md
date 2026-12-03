# Explicit CLI-mounted standard-input inventory, 2026-12-03

`tools/runtime-standard-input-inventory.cjs` now accepts an explicit
`mode: 'cli-mounted'` in `enumerateStandardInputs` and `hashStandardInputs`.
The default remains canonical: every `SYSTEM_DATA_FILES` declaration is required,
including absent `localOnly` declarations. The default v1 inventory shape is
unchanged, and existing JSON inventories still verify. Explicit `mode: 'canonical'`
has the same result; unknown modes refuse.

```js
const { hashStandardInputs, verifyStandardInputs } =
  require('./tools/runtime-standard-input-inventory.cjs');
const before = hashStandardInputs({ root: process.cwd(), codePage: 950,
  mode: 'cli-mounted' });
// After the caller's complete process closure:
verifyStandardInputs(before);
```

CLI-mounted results retain `mode` and `localOnlySelections`, an ordered record for
every local-only declaration with normalized `path`, boolean `present` and boolean
`selected`, including absent declarations. Present entries are selected, included
in `paths` and hashed with the existing exact-path/target identity records. Absent
entries are omitted from `paths` and `files`, while their negative selection remains
in the inventory. Repeat enumeration during hashing and later verification use the
recorded mode and code page. Appearance, disappearance, selection-record edits,
changed identity or changed bytes refuse verification.

This follows the actual `test/run.js` standard system-data mount filter:
`!file.localOnly || fs.existsSync(path.join(ROOT, file.url))`. The maintained test
extracts and evaluates that production mount statement against tiny authored files,
compares its selected paths and bytes with the helper for all-present, partially
absent and all-local-only-absent cases, and never invokes the CLI entry point or
WASM. It reads no retained scratch artifacts. The earlier
[mount coverage review](runtime-standard-input-mount-coverage-review-20261203.md)
describes the other standard mount branches and caller obligations.

Admission stays conservative beyond the CLI's existence filter: only ENOENT from
an absent declaration spelling or parent is optional absence. Existing dangling
links and disappearance after lstat refuse; non-ENOENT errors propagate. Directory
aliases, outside targets and non-files still refuse. Selected in-root file symlinks
retain link and target identity. Required bitmap fonts, scalable subsets and the
font manifest remain required in both modes. The original read-race and repeat
selection checks remain active. Optional code-page font policy is unchanged.

The 26 focused maintained tests cover the original 17 canonical cases plus explicit
CLI absence/presence hashing, JSON verification, availability and selection changes,
actual CLI policy comparison, required fonts, symlink/non-file errors, injected
EACCES/EIO/ENOTDIR/ELOOP and post-lstat ENOENT, appearance during hashing, selected
file mutation during reading, and code-page selection with missing local-only data.
The exact ordinary `flock /tmp/wine-build.lock bash tools/build.sh` passed on
this task's first executed build, after the respective owners repaired unrelated
callback-census and snapshot-coverage gates while this task was queued. The global
evidence checker returned 1 for 103 foreign reference errors (64 missing and 311
invalid records also reported); this is not a global evidence pass.
Evidence is in `scratch/runs/20261203-runtime-standard-input-cli-mounted-mode/`;
Git plus relevant binary diff and the new-note patch preserve the source change.

Mounted standard inputs do **not** prove application dependency closure, actual
runtime reads, or that a game needing a missing TLB can run. Callers must still
inventory app media, EXEs/DLLs, conditional mounts/imports and complete source/build
closure; resolve the CLI's actual code page; pin helper dependencies; and verify
after process closure. This helper supplies no read guard and cannot detect an
edit/read/revert between observations. Browser fetch policy is separate. No
placeholder file, guest patch or strict-mode relaxation was introduced. No game,
browser, replay, recovery/search, box allocation or performance measurement occurred.
Box ID, state, expiry, creation/deletion times and stop receipt are all null.
