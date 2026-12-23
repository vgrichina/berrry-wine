# Classic normal-play route: failed before startup

See [the attempt and closure](../../../../re-notes/spelunky-classic-release-route-20261222.md)
and `scratch/runs/P1-spelunky-classic-release-route-20261222/`.
This is an incomplete caller attempt, not an executed gameplay recipe,
accepted perf entry or release-readiness result.

The single admitted controller failed before Chrome/guest startup because
its chosen `tools/browser-chrome-start.cjs` was untracked and absent from
published main. The source reader refused it. Do not execute this retained
caller again or reuse its closed queue. Existing published startup-lifecycle,
native endpoint and close helpers were not exercised here; this does not
prove that all published browser paths are unavailable. A corrected,
fully preflighted published startup caller and fresh authorized scope are
still needed. Never bypass source authentication with a local helper.

Recovery uses retained `source-config.json`, compiler-equivalence/module
receipts and `media.json`, plus the canonical donor's actual compile
invocation/read ledger and Node identity. The authenticated module is by
reference, SHA-256
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`;
no dirty shared build or copied media/source archive is authoritative.
Reauthenticate actual current published inputs before any future admission.

The original v1.1 README gives ordinary controls: Enter for intros,
Left/Right movement, Up to enter START, Z jump, X whip, Up+X to open a
crate/chest, Down+X to pick up a nearby item, Escape Pause/Menu (Quit Game).
Inspect actual screens and the Quit menu before subsequent input. Preserve
a healthy screenshot/read-only HUD baseline before risky interaction.
Browser snapshot wiring is currently a checkpoint/perf gap; it does not
block ordinary browser play. No host Stop, synthetic Quit, guessed
confirmation, changed timing/settings/media, debug tier or GPU-null
substitute satisfies the requested original route. Guest input/read-only
inspection serves emulator compatibility, never real-user capture.

The retained scope used the maintained bounded input queue, pinned-media
handler, native supervision and published SA_SIGINFO receiver attachment.
All five owned process identities are absent; both pipes reached EOF and
fsync; the profile is removed and four locks are free. Native and queue
client tool statuses are both 1, honestly failed. No native incoming signal
was observed; no cancellation sender is invented. The driver's SIGTERM
cleanup attempt is retained separately from the native incoming audit.
Runtime was positively released to ROOT for fresh Cave at 00:07:14 UTC.

Future admission still requires the actual current owner's entire-scope
release, actual locks, fleet/RAM checks and the exact 6,000,000,000-byte
live floor at 250 ms plus actual output allowances. No stability timer or
historical 8-GB threshold applies. ROOT separately owns the Cave caller/test
handover and its normal FULL requirement. This worker did not edit it.

No speed, full-state/native replay or perf-entry claim is made. Leave
GPU-bound speed work to the laptop, preparation-only perf rows unchanged,
and all full200/active100/full-state/preSTEP/END/exact-engine/projection
gates intact. Both closed COPY attempts remain closed. No benchmark box
exists; all box lifecycle fields are null.
