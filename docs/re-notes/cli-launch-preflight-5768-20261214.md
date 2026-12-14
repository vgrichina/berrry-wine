# CLI output preflight, 5768 (2026-12-14)

`tools/native-owned-command.cjs` exports `runOwnedCommand(config, testIO)` for
future CLI controllers. This is a reusable launch boundary; no existing game
controller or historical route is changed. The 5764 Outwars first-shot route
remains UNKNOWN. No original game, browser, emulator, PE fixture or remote box
was launched for this change.

The maintained gzip logger was inspected first: `createLogs` opens each named
gzip output on its first append/attach. Its gzip-member/hash behavior remains
unchanged. `native-supervise` already exclusively claims its process scope and
publishes a no-clobber process-tree receipt. `route-scope` already persists that
receipt, including native failures. Neither provided admission of every caller
output before child creation.

Usage (literal argument vector; no shell interpretation):

```js
const {runOwnedCommand} = require('./tools/native-owned-command.cjs');
const receipt = await runOwnedCommand({
  directory: absoluteExistingCanonicalDirectory,
  command: [process.execPath, controllerPath, '--ordinary-option'],
  outputs: {
    stdout: 'controller.stdout.log', stderr: 'controller.stderr.log',
    receipt: 'controller-terminal.json', sourcePins: 'controller-sources.json',
  },
  sources: [controllerPath],
  options: {deadline: primaryEpochSeconds, cleanup_deadline: cleanupEpochSeconds},
  signal: abortController.signal,
});
```

Every output role must use a distinct direct basename in that directory. The
directory must equal its realpath; symlink ancestors, relative/normalized role
spellings and duplicate roles are conservatively refused. All existing output
entries, including dangling symlinks and hardlinks, fail exclusive open without
target probing. `native` and `.native-owned-command.claim` are reserved internal
names. The internal `claim` role is forbidden. Extra caller roles may be
reserved, but the launcher writes only stdout, stderr, sourcePins and receipt.
Directory mutation by a different owner during a launch is outside this API's
contract; callers must retain exclusive ownership of their fresh directory.

The launcher creates a persistent exclusive claim, synchronously opens **all**
caller roles with `wx`, creates a fresh `native` subdirectory, and writes/fsyncs
source pins before calling the supervisor. Pins include the supplied source
files and the consumed launcher/supervisor. Native process claims and receipts
belong only to that subdirectory. Caller output logs, final output receipt and
source pins have distinct paths; outer wrappers must also use distinct names.

An unsuccessful reservation closes every opened descriptor but retains all
partial files and the claim. A missing executable, synchronous spawn argument
failure, completed command or abandoned owner also spends the directory. There
is no stale-claim recovery, automatic retry, collision deletion or truncation.
After duplicate/path validation fails before the claim, no admission occurred;
existing entries still remain untouched. Fix configuration in a fresh scope.

The only supervisor extension is an optional synchronous `onChild(child,
stopOwned)` attachment hook. It executes after the existing ownership,
deadline and incoming-signal handlers are installed and before child events
can be delivered. A throwing observer triggers the existing termination path
and is surfaced after native cleanup. `stopOwned` uses that same termination
path and pinned process identities; no separate process killer, deadline
extension, signal-owner selection or reservation rewrite was introduced.

The launcher joins actual child `exit` and `close`, keeps draining stdout and
stderr after a write failure, and fsyncs all reserved outputs before writing its
separate terminal receipt. A write/read failure preserves the first error and
initiates owned-tree termination through `stopOwned`. Cancellation uses the
same path; the existing primary and cleanup epochs remain in force. The
cleanup epoch also bounds pipe joining: forced stream destruction records
UNKNOWN EOF and failure, never successful EOF. The separate native receipt is
the supervisor's process-tree result, not a claim that caller logs were durable.
The final launcher receipt uses bounded scalar process/join metadata, not raw
IPC or a process graph. Errors after native admission carry that receipt when
it can be constructed; preflight failures return the original admission error.
Nonzero command exits remain real exits in a returned receipt and are not
converted into zero; callers must evaluate `native.exit`, `native.signal`,
`native.terminated`, `native.leaked`, `failure` and EOF/durability fields.

`test/test-native-owned-command-5768.cjs` authors its own finite Node child.
It checks each existing output role, partial closed reservations, unchanged
collision bytes/inodes, duplicate/symlink/native-directory refusals, a real
exit 7 with distinct streams, missing binary, invalid synchronous spawn args,
late write failure, primary deadline and cancellation. The late-write seam
replaces only the output write syscall; process creation, termination,
identity, waits and both EOFs are real. An unrelated finite sibling must finish
naturally with exit 19. Linux `/proc/self/fd` checks confirm owned descriptors
are closed, and joined fixture PIDs must actually be absent.

Evidence is `scratch/runs/cli-launch-preflight-20261214T5768/`. Initial RED uses
the inspected lazy logger after an actual spawn and observes the fixture's
spawned sentinel. Exact ordering reversion moves the launcher's own reservation
call after supervision while keeping the same authored child/test; the same
absent-sentinel assertion goes RED. The source is restored and SHA checked in
`finally`. Focused checks additionally cover gzip member/integrity behavior,
native reservation, base supervision, custody, lifetime, sender audit, disk,
route propagation, native process-tree isolation and checked loadPE callers.
This establishes launch-boundary behavior with finite Node processes only;
it makes no Windows parity, gameplay, CI, performance or historical-route
qualification claim.
