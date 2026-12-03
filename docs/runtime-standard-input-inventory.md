# Standard CLI runtime data inventory

`tools/runtime-standard-input-inventory.cjs` enumerates and hashes a bounded
set of standard guest data mounted by `test/run.js`. Future guarded routes can
merge its exact paths into their existing inventory. It neither launches nor
modifies a runner. No current route automatically adopts it.

The supported set comes from maintained declarations:

- Every `SYSTEM_DATA_FILES[].url` exported by `lib/process-boot.js`, including
  `localOnly` entries such as `test/binaries/tlbs/stdole2.tlb`.
- Every `BUNDLED_BITMAP_FONTS` entry exported by `lib/font-substitutions.js`,
  under `fonts/`, including `fonts/System.fon`.
- `fonts/substitutions.json`, and the host files produced by the maintained
  `fontMounts(manifest, { subset: true })` function, matching CLI startup.
- The selected code-page fonts from `optionalFontMounts`, using the caller's
  effective numeric ANSI code page. The default is `0`, matching the CLI's
  default. Pass the value after resolving app defaults and CLI overrides.

This deliberately excludes application media/manifests, EXEs, static and dynamic
DLL dependencies, archives, external mounts, imported registry/saves, snapshots,
modules/build facts, generated API/signature/ordinal tables, JS imports, native
packages and diagnostic source reads. Those belong in the caller's existing
source/build/media inventories and actual-read audit. This is a standard
**mounted data** inventory, not the complete closure of CLI startup reads.
It does not recursively allow any directory or discover arbitrary dependencies.

## Use in future preparation

```js
const {
  enumerateStandardInputs, hashStandardInputs, verifyStandardInputs,
} = require('./tools/runtime-standard-input-inventory.cjs');

// Requires a valid fonts/substitutions.json, but lists required data even if
// absent. Enumeration is not admission. paths are sorted relative host paths.
const declared = enumerateStandardInputs({ root: repo, codePage: effectiveCodePage });

// Fails if ANY listed input is absent, unreadable, not a regular file, escapes
// the root, or changes during its read. Retain the returned JSON before launch.
const before = hashStandardInputs({ root: repo, codePage: effectiveCodePage });
const exactStandardPaths = before.paths.map(name => require('node:path').join(before.root, name));
// Merge exactStandardPaths with the caller's separately qualified dependencies.
// Keep its strict read guards and record its actual reads independently.
// ... separately authorized route, complete descendant/pipe closure ...
const after = verifyStandardInputs(before); // throws on changed selection/identity/bytes
```

`root` defaults to this helper's checkout, not the process working directory.
The declarations are always imported from this helper's checkout; supplying a
different root changes only the data location (useful for synthetic fixtures).
Pin the helper and its source dependency closure separately, including
`lib/process-boot.js`, `lib/dll-registry.js` and `lib/font-substitutions.js`.
Node's cached exports are not a fresh source audit on verification.

## Missing files, paths and identity

Hashing requires all declared system data, even `localOnly` files. CLI startup
currently skips absent `localOnly` files, but this helper intentionally refuses
to admit an incomplete standard installation. It never silently drops them.
Missing bundled or subset fonts also fail. There is no missing-file override.

Optional fonts follow the CLI's first-existing-candidate rule for the supplied
code page. `optionalProbes` reports each tested candidate and its presence,
including explicit absence; it stops after the first present candidate, just as
the loader does. Other filesystem errors are fatal. An absent optional group is
not a missing required file. Adding a preferred candidate, removing a selected
one or changing selection makes verification fail. No `fetched.json` is loaded:
the CLI uses candidate presence directly. A present non-file candidate fails
hashing. Availability observations are not proof that any runtime opened a file.

Paths normalize `.` and internal `..`, reject absolute/drive/backslash/NUL paths
and escapes, and deduplicate only equal normalized host paths. Case stays
significant. Guest mount aliases that use the same host file need one host entry;
distinct host names remain distinct even if hard-linked or symlinked together.
File symlinks must resolve within the real root and retain link text, resolved
path and both link/target identities. Directory symlinks are refused.

Each hashed record includes SHA-256, byte count, device/inode, mode and nanosecond
mtime/ctime, with identity checked around the actual read. Replacement with
identical bytes still changes identity. JSON serialization preserves these
identities as strings. Verification recomputes the inventory and compares the
whole receipt; it is deliberately stricter than byte equivalence.

## Limits and coordination

A declaration is not proof of actual complete runtime reads or a source lease.
Keep the existing exact-file read guard, actual-read recording, before/after
hashes, build provenance and failure handling. The helper does not install or
relax any guard. It cannot catch an edit/read/revert between observations.
Follow `docs/route-build-pin.md` for explicit read ownership; if that agreement
cannot cover the loaded closure, retain the full build lock through route,
children, postflight and watcher join. Do not treat successful inventory hashing
as permission to run a route or retry a failed scope.

The original BG2 opening-dialogue checkpoint failed before first ping ACK when
its task inventory omitted `stdole2.tlb`; the Dungeon Keeper post-callback
capture failed before first eval ACK when its inventory omitted `System.fon`.
Those failures remain unchanged. This helper was validated without either
original runtime, an emulator, browser, replay, benchmark, download or box.
Heroes III remains the next eligible gameplay priority; adoption requires that
worker's own reviewed inventory, guards and source coordination.

## Focused controls

```sh
node --test test/test-runtime-standard-input-inventory.cjs
```

Tests use tiny disposable files and the real canonical exports, plus a read of
the canonical font manifest. They reproduce both omitted-file guard failures,
assert the new set permits those exact fixture reads, and cover required
absence, subsets/dedup/case, optional selection, path containment, links,
identity/byte drift and mutation during reads. They do not read retained runs
or demonstrate complete runtime coverage or game progress.
