# Dungeon Keeper: pending startup controller (4724)

Run: `scratch/runs/dungeon-keeper-pending-startup-consumer-20261213T4724/`.
This is Windows 98 emulator compatibility work. Guest input and read-only
observations concern the emulated game only; no host input capture or external
target is involved.

**The run-only controller's premature `running=true` lease was corrected and
its pending-to-ready behavior was exercised. The original menu mouse/semaphore
cause remains UNKNOWN. Zero original launches were made.** Runtime work was
parked after an authored controller received an actual native-deadline SIGTERM.
No semaphore defect, production repair, menu response or gameplay is claimed.

## Controller correction and controls

4716's immutable `original-browser.cjs` required `h.running` after one second,
while the registered launch still awaited SMACKW32 DllMain. The owned copy now
observes actual `init`, `loadExe`, `loadDlls` and `run` calls. Entering `run`
establishes readiness; `running=true` from `loadDlls` alone does not. Before
that transition, an unresolved known launch can remain pending for at most
120 seconds within the unchanged 720-second original controller deadline.
A missing host is allowed only in the initial requested phase and remains
subject to that finite startup deadline. Memory loss/replacement, endpoint
loss/replacement/retirement, fatal PE/Worker/runtime errors, page errors and
cancellation stay terminal. Primary PID/start-token, browser, signal, command,
callback and disk supervision checks remain authoritative.

Actual Chromium/guest-Worker controls used an independently authored EXE and
DLL. DllMain called public LoadLibraryA, with its nested DLL resolver held for
1.8 seconds. The production loader was genuinely pending with 512 MiB memory,
a live Worker endpoint and `running=false`, then entered `run` and became ready.
Exact replacement of the new lease by 4716's old lease failed on that same
pending DLL path. It retained the pending state in its terminal snapshot.
No original binary was used by these controls.

The initial eight-case sequence passed slow pending/ready, invalid PE, actual
Worker error, actual page error, host retirement, closed endpoint, a finite
five-second pending deadline and a finite missing-host deadline. After improving
retirement classification and recording pre-stop state, six corresponding fresh
cases passed again. Twenty-two offline assertions include actual terminal
snapshots and distinguish retired hosts and closed endpoints from fatal startup.
The command file was consumed once while unchanged; normal closures execute
once. An earlier authored resolver mistake is retained as a failed harness
scope, not an emulator RED.

## Stop boundary and remaining uncertainty

The later `startup-expiry-v2` harness normalized the version suffix for its
fixture but failed to normalize it when choosing the short test deadline. It
therefore used the ordinary finite 120-second startup bound, completed its
10-second held lookup, and reached readiness. The test driver expected expiry
and failed its finite wait. At 04:39:54 UTC the unchanged 45-second native smoke
supervisor sent the authored controller SIGTERM (`terminated=deadline`, cause
`runtime-deadline`; OS sender audit is null). Runtime work was then parked.
The selector was corrected offline; that last test-only correction has syntax
coverage but no fresh runtime qualification. Explicit-file cancellation and the
remaining final-suite cases were not reached. No original launch or retry
followed the signal.

Thus original creation/association/first-acquire history, dynamic handle and
generation, current unmatched holder candidate, callback/display nesting,
Wait5 deadline eligibility, guest RET/reference/hand response and menu click
acceptance remain UNKNOWN. No new diagnostic hook, forced permit, timing/input
heuristic, guest patch, or original asset/configuration change was made.

The published 7253a60 diagnostic and immutable helpers were reused, with
compiler source 6cb53e7c2, module SHA-256
`fdd3addf6f20769a8be91f753d26ab935c2113dd3ca99e9311e5edf2cd17a49b`
and production JS 7253a60d0. All 160 compiler-input pins and 168 media pins
match. All 280 predecessor 4716 and 395 predecessor 4704 sealed artifacts remain
unchanged. LogicalDriveStrings4720/FIFA ownership and frozen4696 were untouched.
There was no production code change or repeated full diagnostic qualification.
Node 24 syntax and checked-load-PE gate pass; the authored EXE uses checked
`load_pe`. Earlier sixteen-TID diagnostic qualification is reused, not relabeled
as this startup fixture's coverage.

All 36 native receipts are terminal with `leaked=false`; all 396 recorded PIDs
are absent. Seventeen scopes retain memory-release ACK, native controller
terminal/both EOFs before Chrome exit 0/both EOFs. The deadline-terminated scope
has no memory ACK or durable Chrome exit/EOF receipt; those remain UNKNOWN,
although its PIDs are absent and temporary profile removal is recorded.
Individual renderer/audio ACKs remain null. No Boat box was created; its
ID/state/expiry/create/delete/stop receipt are all null.
