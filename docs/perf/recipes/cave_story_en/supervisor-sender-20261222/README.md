# Cave Story receiver attribution

Evidence: `scratch/runs/P2-cave-supervisor-sender-20261222/`.
See [the investigation note](../../../../re-notes/cave-story-supervisor-sender-20261222.md).
This is a supervision recipe, not a perf measurement entry. The caller
`receiver.cjs` and `test/test-native-supervise-receiver.js` were completed in the
coordinator's P0 follow-up, `scratch/runs/P0-cave-receiver-land-20261223/`.
The seven receiver cases, twenty established helper controls and exact normal
locked build passed with Node 24 on child PATH. All known test/build processes
were joined without leaks, and the fourteen held files remained unchanged.
The original LIGHT task ran no game and was cancelled during partial closeout
to free the slot for the owner's reordered Classic route. Historical sender
attribution and Cave gameplay remain unproved; this helper does not establish
whole-game acceptance.

`receiver.cjs` attaches the established Linux SA_SIGINFO helper from the
maintained native supervisor's synchronous `onChild` callback, after its
cancellation listeners exist. It observes SIGTERM/SIGINT and preserves the
saved Node dispositions. It neither sends signals nor replaces the supervisor.
SIGHUP, SIGKILL, host loss, kernel-generated signals without meaningful sender
fields, lost records and audit failures must remain explicitly unattributed.
A callback alone, including `process.emit`, supplies no sender evidence.

Use a fresh main-thread Node owner for each lifetime. Explicitly provision the
existing native helper into a fresh owned run directory before launch:

```js
const path = require('node:path');
const {build} = require('./tools/launcher-signal-audit.cjs');
build(path.resolve('scratch/runs/NEW-RUN/receiver-audit.node'));
```

Provisioning compiles only the established host helper. It never writes the
shared default binary and launch never invokes a compiler. Retain the C/wrapper
Git identities, Node path/version/hash, binary hash and source-hash sidecar.
Rebuild explicitly from those identities if the binary is missing. Do not copy
game media or source trees into evidence.

The caller composes with its existing `onChild` hook:

```js
let incoming;
try {
  await supervise(freshScope, originalCommand, {
    ...originalOptions,
    onChild(child, cancel) {
      incoming = observeReceiver({file: incomingLog, binary: provisionedBinary});
      if (incoming.summary.status !== 'READY') throw Error(incoming.summary.reason);
      originalOnChild?.(child, cancel);
    },
  });
} finally {
  incoming?.close();
  // Persist incoming.summary beside the unchanged native receipt.
}
```

`close()` is idempotent, drains and disposes the native observer, restores its
added listeners, closes its timer, and fsyncs the audit log. UNKNOWN status and
the reason survive disposal. Installation failure uses the existing observer
failure cancellation path; later audit failure cannot disable cancellation.
Join every actual child and pipe and verify tracked identities absent. Never
infer normal game Quit from cleanup exit zero.

The portable regression is discovered in the unit tier:

```sh
node test/test-native-supervise-receiver.js
node test/test-launcher-signal-provenance.js --helper-only
```

These are finite host-only fixtures, with explicit temporary helper provisioning
and no game, build module or retained-run dependency. They test real sender
PID/UID, forwarding, deadline cleanup, audit failures, disposal and a senderless
JavaScript callback. Temporary fixture files are removed after the test.

Future Cave game admission additionally requires Classic's bounded route to
complete or report a concrete blocker and positively release runtime. Elasto's
earlier handoff cannot admit a Cave game. Admission still requires current
source/media authentication, actual four-lock custody, explicit positive donor
whole-runtime handoff, minimum
3,221,225,472 bytes available RAM, and 6,167,772,160 bytes free for the ordinary
167,772,160-byte output allowance. The live disk floor is exactly
6,000,000,000 bytes at 250 ms. Ordinary/record bounds stay 2,400,000 ms and
native replay stays 300,000 ms; original game pacing, sound and Quit stay intact.
The earlier unknown-cancelled ordinary scope is permanently closed and is never
a seed or endpoint. Any new legitimate cancellation closes its new scope too.

No perf entry follows from these fixtures. Full200/active100, all512 including
zeros, every actual instance/global/host, restoring preSTEP and independent
original/record END, both exact native engines and maintained projection remain
mandatory for any entry. Final CPU measurements require admitted quiet hosts.
