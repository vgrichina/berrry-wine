# Restored shortcut launch transport, 2026-12-04

Evidence: `scratch/runs/20261204-shortcut-launch-commandline-contract/`.
This is emulated Windows process-launch compatibility for original games.

The completed browser reload fixture proves restoration of the spaced target,
distinct spaced working directory and quoted arguments, but never executes its
synthetic executable. This task checks the next production transport boundary.

## Production caller chain

`lib/media-import-ui.js:registerInstalled` registers
`InstalledShortcuts.entryFor(row, shortcut, keptMount(row))`. That function
copies `target` to `exe`, `cwd` to `workingDirectory`, and `args` to `args`,
and materializes the target through the mounted VFS. In
`lib/browser-shell.js:launchAppInner`, ordinary catalog launches choose
`app.args` (single-app and explicit URL argument overrides are intentional
alternatives). Mounted entries call `vfs.setCurrentDirectory(app.workingDirectory)`
before `wine.loadExe(app.exe, { args: launchArgs, bytes: dynamicExeBytes, ... })`.

`host.js:loadExe` recognizes the absolute guest path, removes only its drive
prefix for `processName`, and sends the drive, complete remaining path and
unchanged argument string through `ProcessBoot.setExeDrive`, `setExeName` and
`setExtraCmdline` before `stageAndLoadPe`. The Worker branch forwards the same
metadata to `GuestThreadHost.loadPe`, which uses `configureExeOwned` before
`stageAndLoadPeOwned`. The new control executes only the local branch.

## Existing executable assertions and the uncovered combination

- `test/test-installed-shortcuts.js:94-104` asserts the restored entry's exact
  executable, CWD, args, mounts and materialized path, using an unspaced NFS
  target and `-x`. It does not call the production loader.
- `test/test-shell-execute-launch.js:334-339` asserts source patterns for
  forwarding `app.args` and applying `app.workingDirectory`. These are source
  checks, not execution of those statements.
- `test/test-process-environment-launch.js:23-69` executes environment override
  staging and lazy environment queries, including local/Worker ownership. Its
  executable assertions concern environment variables, not path/CWD/args.
- `test/test-command-line-a-stability.js:58-104,108-119` stages name and args,
  calls the actual WAT GetCommandLineA and CRT handlers, and asserts stable
  pointers, exact raw strings and argv. The quoted argument case uses
  `C:\app.exe one "two words" three`; the spaced executable case uses
  `"C:\Black and White Setup.exe" -deleter`. Neither enters the browser/host
  launch chain or supplies a distinct CWD. This task read, but did not run,
  that WASM test.

The combined transport was therefore a meaningful coverage gap, not an observed
production defect. Added one self-contained maintained Node regression,
`test/test-installed-shortcut-launch-contract.js`. It calls real
`restorable`/`entryFor`, real `createBrowserShell().launchApp`, real VirtualFS,
the actual `host.js` class method evaluated from the entire source, and real
process-boot staging helpers. It contains no command-line builder and no
browser persistence/reload test or scratch dependency.

Its literal assertions require `c:\program files\example game\game run.exe`
as loader input, drive 67, `program files\example game\game run.exe` as the
staged drive-relative name, exactly `-profile "Player One" -level "First Room"`
as staged args, and `c:\program files\example game\game data\` as internal
CWD at the `load_pe` boundary. `getCurrentDirectory()` deliberately omits the
non-root trailing separator; the test asserts that separate API representation
as `c:\program files\example game\game data`.

## Limits, validation and preservation

The DOM, initialization and guest exports are explicit stand-ins. An inert
image token is materialized and staged; `load_pe` returns zero intentionally,
so the shell releases its boot ticket without executing a guest. The fixture
does not claim the expected assembled raw command line was observed. Source
`src/10-helpers.wat:$store_fake_cmdline` separately shows quoting a spaced
executable path and appending the raw args, and the maintained WASM assertions
above separately exercise that handler. Original Windows parsing, original
game startup, guest GetCurrentDirectory, and guest GetCommandLine for this
specific installed entry remain unexecuted.

The first development invocation stopped before loading because the fixture
omitted required overlay modules; `control.log` retains that failure. After
adding the real overlay modules, the same single control passed
(`control-corrected.log`, exit 0). This is one scenario, with two development
invocations, not two compatibility controls. Node has no Web Locks/OPFS in
this fixture: the production overlay falls back to its empty session store.
That fallback is explicit and is not durable restoration proof. No endpoints
or child processes were created. Overlay timers, handles and global stand-ins
are cleaned up. The full required locked build passed (`build.log`).

All production sources and pre-existing tests were read only. Baseline hashes,
the relevant foreign binary diff, owned file patches and exact Git identity
are retained; publication/preservation receipts record final checks. Foreign
WIP was neither adopted nor committed. No game, browser, disassembly, media,
download, benchmark, additional worker or Boat box was used. Box ID/state,
expiry and stop receipt are null; disk remained above 6 GB. `result.json` is
written after evidence, publication and ownership release.
