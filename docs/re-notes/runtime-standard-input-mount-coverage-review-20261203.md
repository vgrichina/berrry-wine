# Standard CLI mount coverage review, 2026-12-03

No concrete omission was found in `tools/runtime-standard-input-inventory.cjs`
for the standard host data opened by the reviewed `test/run.js` mount branches.
The helper and its tracked tests remain unchanged. This is a bounded compatibility
review of Windows 98 emulator startup data, with no game execution or gameplay
claim. Evidence: `scratch/runs/20261203-runtime-standard-input-mount-coverage-review/`.

## Source comparison

| Actual branch | Inventory coverage and limits |
| --- | --- |
| `test/run.js:3038` VFS standard setup | Reviewed block creates directories, mounts system data, bitmap fonts, scalable subsets and selected optional fonts. If no VFS exists it opens none of these; the helper still declares the standard installation. |
| `test/run.js:3044` system data | Both hosts share `SYSTEM_DATA_FILES` from `lib/process-boot.js:32`. The helper imports that constant, including both `stdole2.tlb` and `stdole32.tlb`. CLI skips absent `localOnly` entries; helper deliberately requires them even when absent. This documented stricter admission is not a missing path. |
| `test/run.js:3050` bitmap fonts | Every `BUNDLED_BITMAP_FONTS` entry from `lib/font-substitutions.js:18` is required under `fonts/`, including `System.fon`. Generated-font metadata in the substitutions manifest does not add another CLI read loop. |
| `test/run.js:3062` substitutions | Reads `fonts/substitutions.json`, then calls shared `fontMounts(..., { subset: true })`. Helper uses the same call. Faces lacking `win98Files` and styles lacking a substitute are skipped by the shared projection. |
| Full versus subset fonts | `fontMounts(manifest)` can return original full font paths, but this CLI always passes `subset: true`; there is no CLI full-font mode in this branch. Those full fonts are not extra CLI mount dependencies. Current canonical manifest produces 28 guest scalable mounts from 20 unique subset host files. |
| `test/run.js:3076` optional fonts | Shared `optionalFontMounts` selects only matching numeric ANSI pages and the first existing candidate. Helper records the same ordered availability probes and selected path, including absence. Code page 0 does not probe candidates. No CLI read of `fonts/fetched/fetched.json` occurs. |
| Registry defaults | `lib/storage.js:14` uses an in-memory Map in Node; `_initDefaultRegistry` at line 358 seeds source-defined values, including the two distinct TLB registrations. It opens no separate standard registry seed file. Imported registry, saves, child payloads and local app manifests are conditional caller inputs, outside this helper. |
| Code-page conversion | `test/run.js:1233` resolves CLI override, app default, then 0; optional font selection consumes that value before the WAT setter at line 5624. `src/10-helpers.wat` implements supported pages/conversion and `src/main.watx:32` includes compiled Big5 tables. These are source/module dependencies, not runtime `.nls` file opens. Pass the CLI-resolved font-selection value, not a later normalized guest getter. |
| Generated system modules | `mountSystemDataFiles` calls shared Win16/DirectX module generators. Their placeholder bytes are constructed from source, with existing guest files preserved where specified; they do not open additional host files. Real app DLL resolution remains separate. |

The browser shares mount projections but has different admission: local-only
files are excluded on deployment, font fetch failures may be tolerated, and
`host.js:4590` consults `FETCHED_MANIFEST` for optional fonts. This helper is a
CLI standard-data inventory; this review does not certify browser fetch closure.

## Checks and identity

`review.cjs` in the run extracts only the actual standard-mount block from the
pinned CLI source and evaluates it against tiny authored files and a plain VFS
Map. It never evaluates the CLI entry point or compiles/executes WASM. The unique
host read paths exactly equal helper paths for five branches: default page,
unmatched page 932, page 950 with no candidate, fallback candidate, and preferred
candidate. A sixth control removes a declared local-only file: the CLI block
skips it while strict helper hashing refuses ENOENT, as documented. A shared
projection check distinguishes full files from subset files and duplicate guest
aliases. The temporary tree was removed.

The existing focused suite passed all 17 tests. Its meaningful controls already
cover equal-path deduplication, case distinctions, distinct hard-link spellings,
in-root file symlinks, link/target identity, replaced identical bytes, changed
bytes, optional selection changes and read-time mutation. No redundant tracked
tests were added. Helper deduplicates normalized host paths, not inodes or guest
aliases; exact path entries remain necessary even when bytes/inodes agree.
Directory aliases, escaping links, non-files and non-absence probe errors fail
strict admission. Presence probes alone do not prove an actual read.

Canonical enumeration currently yields 28 required paths for page 0; page 950
also yields 28 because both canonical optional candidates are absent. Enumeration
is not successful hashing or complete runtime admission. No installed game/media
inventory, runtime read guard or full source inventory was exercised. The prior
BG2 `6913b7fd1` omission of existing `stdole2.tlb` and H3 `bd5439bab` refusal of
missing `stdole32.tlb` remain unchanged; neither game was retried and no fixture
search, recovery request or download was repeated.

## Caller obligations and evidence

Callers must separately pin helper source dependencies (including cached canonical
exports), resolve app defaults/CLI overrides, inventory application media/EXEs/
DLLs/external mounts/imports and complete source/build/module closure, retain
strict exact-file guards and actual-read records, and verify selection/identity/
bytes after complete process closure. This helper neither discovers those inputs
nor prevents edit/read/revert between observations. Synthetic equality does not
prove a future runtime's complete actual reads. A new mount branch requires review.

Initial exploratory source reads preceded pins, as disclosed here. The retained
22-file receipts record stat identity before/read/after and SHA-256 of explicitly
read bytes; they are bounded review inputs, not an instrumented runtime audit.
Git plus relevant binary diff and the owned new-note patch preserve the reviewed
state without source-tree copies. Artifact sizes/hashes/containment are read back
and `result.json` is written last. Only this note is committed. No code change,
build or source lease was needed; foreign owners were preserved. No emulator,
browser, snapshot, replay, timing run, worker or deployment occurred. Box ID,
state, expiry, creation/deletion times and stop receipt are all null.
