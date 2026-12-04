# INI path isolation: bounded host contract check (2026-12-04)

No concrete path-isolation defect demonstrated. This checks guest Windows
settings APIs for original game compatibility, not real-user data collection.
Production source and maintained tests were read only. Evidence and three
small Node controls: `scratch/runs/20261204-ini-path-isolation-contract/`.

## Production caller contract

`lib/host-imports.js` assigns `createStorageImports(ctx)` into the actual host
table. Included `src/09a-handlers1-user.wat` converts string pointers with
`g2w`, preserves NULL key/value pointers for deletion, and consumes
`ini_write_string` as BOOL; `ini_write_section` returns a Win32 error that
the handler converts to BOOL/LastError. Reads go through `ini_read_result`,
which combines readiness and consumption before publishing the result cell.
The controls call these production imports with an ArrayBuffer guest-memory
fixture and an actual VirtualFS; WAT execution was excluded.

`_vfsReadText` resolves an explicit path through `VirtualFS._resolvePath` and
never substitutes another directory's basename for a missing explicit file.
A bare filename first selects `C:\Windows\<name>`. If absent, reads search
the VFS map for a matching basename. Writes always select the explicit path
or Windows-directory path, check its parent/read-only state, and persist
both VFS bytes and an `ini:c:/full/path` parsed record. `_iniResolve` prefers
that full-path record, then a basename record, then VFS text. It does not
cache ordinary VFS reads into the backing store. Persisted records are thus
authoritative for subsequent profile reads, rather than a promise to detect
every external VFS edit.

`setIniValue` deliberately uses basename records. Browser `startupIni` and
CLI `APP_ENTRY.startupIni` call it before launch for installed-state defaults.
These records can override multiple explicit files of the same basename;
this is distinct from full-path persistence produced by guest writes. The
lookup selects a stored profile as a whole, not a per-key merge with disk.
An empty stored sections object permits a VFS read. No migration or policy
change to these semantics was attempted.

## Coverage and bounded controls

Existing `test/test-storage-registry.js:466` onward already covers section
replacement, a subsequent single-key write, section deletion, empty section,
missing parent, bare-name creation in Windows, read-only rejection, and
same-basename Unicode section-write isolation. The Unicode control is prior
coverage, not a new finding. `test/test-ini-async-vfs.js` already covers async
A/W source reads, unchanged source/store bytes, actual atomic read-result
imports, intentional basename overrides, and basename fallback when the
Windows file is absent. Its compiled WAT scenarios were inspected, not run.

New run-local controls use literal expected settings and independent raw VFS
byte assertions, without duplicating an INI parser:

1. Two explicit `settings.ini` paths read distinct settings. An absent third
   explicit path returns the default. Key write/delete and section write/delete
   read back through `ini_read_result`; the other file remains byte-identical
   until intentionally written. JSON store export/import plus a fresh import
   table preserves the isolated results and two full-path store keys.
2. With a CWD decoy inserted first, bare `display.ini` reads/writes/deletes
   the existing Windows file. Explicit decoy reads and its bytes remain intact.
   Deleting the only section yields an empty Windows file and default reads,
   including after export/import.
3. A `setIniValue` basename override intentionally supplies both explicit
   `seeded.ini` reads without changing either VFS file. A subsequent guest
   key write creates only the first full-path override, leaves the second
   file's bytes unchanged, and survives export/import independently of the
   basename default.

All three controls PASS. `node test/test-storage-registry.js` and
`node test/test-ini-async-vfs.js --unit-only` PASS. Initial control authoring
incorrectly expected a trailing CRLF after replacing a final section; the
writer serializes that section without one. The corrected literal bytes and
original assertion log are retained. This was not a settings/path failure
or evidence about native Windows text formatting.

## Limits and recovery

No Windows reference was run. Native Windows 98 behavior for the emulator's
absent-Windows-file basename fallback and manifest-default precedence is
unknown; no speculative case/duplicate-key claim or fix is made. No original
game, WASM, emulator, browser, download, disassembly, benchmark, Boat box or
worker ran. No gameplay, reload-from-browser-storage, Win32 ABI execution,
or performance conclusion follows from these Node controls. Full build was
not needed for this note-only change; production code/tests were untouched.

`baseline.json` records exact Git HEAD, Node version and reviewed file hashes.
`relevant-before.patch` and `relevant-after.patch` retain relevant foreign WIP;
`preservation.json` checks their bytes and file pins. Recover reviewed source
from the baseline commit plus the before patch, without modifying this shared
checkout. `own-note.patch` recovers this note. `publication.json` records the
note commit and immediate strict-SSH pull/push. Logs, controls and their JSON
results remain in the run directory; `result.json` is written last. There are
no temporary disk fixtures, test timers or boxes to retain or retire. All box
ID/state/expiry/create/stop-receipt fields are null.
