# Authored native scope fixture admission and completion (5756)

This change completes the exclusive native-supervise scope feature as its new
author. These are finite authored Node process fixtures for emulator lifecycle
engineering. No emulator, game, PE, Wine, browser, Workers or remote box ran.

## Resource correction

The original leader-exit fixture unconditionally required 6,000,000,000 free
bytes. A retained actual `/home` statfs sample rejected before any fixture
child or file write; the same sample passes the bounded decision. This is
preflight RED, not runtime RED. A new pure resource-decision test also failed
at the valid boundary before the fix. Its injected numbers exercise only the
decision helper; the real fixture always uses actual statfs.

The whole route creates at most 20 Node processes: parent, three cleanup
controls, unrelated sibling, three groups of supervisor/watchdog/leader/
descendant, and ordinary supervisor/watchdog/command. Per process the fixture
enforces 256 KiB cumulative filesystem write input, 64 creation/publication
operations, and 64 KiB on each output stream. Conservatively counting each
creation as 4 KiB plus both streams gives 12.5 MiB. A 16 MiB reserve includes
additional directory/rounding allowance. These bounds describe this particular
finite fixture and its fixed readiness messages and small receipt schema.

Every admission requires at least 1,500,000,000 + 16,777,216 free bytes. The full
remaining output reserve is checked each time, without credit for deletions.
The fixture samples both `/home` and the real temporary filesystem before
directory/file creation, publication, write, stream output and child creation,
and while polling the actual routes. Only this fixture installs the inherited
preload bounds on its supervisor/watchdog. No production supervisor disk policy
changes. Temporary paths remain disk backed; both actual filesystems and raw
block/free samples are retained. The final parent recorded 642 sampling calls.
Owned file sizes were recorded before deleting only its fresh temporary roots.

The unit controls reject below the owner floor, at the bare owner floor, and
one byte below floor plus headroom, before a creation callback can execute.
Exactly floor plus headroom admits the tiny fixture decision. Invalid numbers
also refuse. No fake statfs or runtime resource injection is used.

The first own implementation had a preload cache error: requiring the fixture
entry itself through NODE_OPTIONS cached it before Node could run the child
mode. A cleanup control exited before handshake, with all created direct
children closed and the scope closed. Its logs, receipt, actual outer wait,
both EOFs and intermediate patch remain retained. The narrow authored fix
removes that preload only when spawning this same entry file; that child
installs its bounds at entry. The subsequent fresh full route passed. No
failed scope or endpoint was reused and no deadline was extended.

## Exclusive scope feature and validation

The released 5748 supervisor and test were adopted after ownership and exact
SHA verification. Supervisor SHA remains
`ab931a5215c28125b373bf33edd7aeb72caa2c6033d200e4623dc8996d9fa4c7`;
reservation test SHA remains
`7c9ff81e16f399d9fed9cf6912669b790057abb08511402a0169f1cb34de887d`.
No additional production adjustment or reversion was needed. The persistent
exclusive wx claim precedes command spawn; pending receipt publication is
fsynced and uses atomic link without replacement. Existing terminal, pending
or abandoned claims remain spent. Nothing automatically removes or reuses them.

The fresh whole leader-exit test passed deadline, cancel-file and cancel-signal:
the actual leader was reaped while its TERM-resistant descendant still held
the pipes; owned escalation terminated it; native/watchdog waits and both pipe
EOFs completed; the unrelated sibling survived each mode. Ordinary nonzero
native exit 7 and its actual-native-wait watchdog reason remained unchanged.
Identity reuse/publication/corrupt-receipt cleanup controls also passed with
their existing custody, first-failure and sibling assertions intact.

Fresh reservation eight groups, native-supervise base/custody/lifetime/sender
audit/disk, route scope, process tree and loadPE caller checks all passed.
`PATH=/opt/actions-runner/externals/node24/bin:$PATH flock /tmp/wine-build.lock
bash tools/build.sh` passed. Each outer check has a fresh native scope with a
finite primary/cleanup deadline, actual exit/close/both EOF and pinned identity
absence or reuse. Generic focused tests retain their own internal observation
limits; sampled process discovery is not a complete fork census. The build is
the shared checkout, not a clean-module or CI claim. The 23 retained Win98
oracle file hashes are unchanged. Historical overwritten 5744 caller logs
remain unqualified.

Evidence: `scratch/runs/native-scope-fixture-20261214T5756/` contains the retained
old refusal, resource unit RED, same-sample decisions, initial preload failure,
fresh GREEN, raw disk observations, measured file bounds, focused/build joins,
exact source patches and hashes, manifest and final result. Original concurrent
RED and exact own-patch reversion remain in the hash-verified 5748 evidence.
Publication is recorded in the final result and board after the explicit
own-path commit and one ordinary strict-SSH pull/push attempt. No remote box was
created: box id/state/expiry/stop receipt/watchdog are all null.
