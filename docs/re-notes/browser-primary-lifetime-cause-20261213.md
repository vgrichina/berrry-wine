# Browser primary lifetime boundary, 2026-12-13

Investigation: `scratch/runs/browser-primary-lifetime-cause-20261213T4600/`.
Scope: local Win98 emulator compatibility test infrastructure. No original
game was launched, resumed or contacted. No production change is justified:
the premature primary SIGTERM sender and cause remain **UNKNOWN**.

The immutable original receipts and worker rollouts were inspected for
Disciples 4588, StarCraft 4584 and Jardinains 4568. Run-only drivers,
controllers and native-wrapper commands were read, along with the relevant
`tools/native-supervise.cjs`, `scratch/usage-watch/start-worker.cjs` and
`ops/work-watchdog.js` lifetime code. Selected commands, timestamps, receiver
identities and source hashes are retained in the new run's `*-boundary.json`
and `source-identity.json`; historical artifacts were not edited.

For Disciples, actual tool session **57185** launched native receiver
**2552145/start94593307**, child root **2552155/start94593314**, under worker
**2543740**, at **2026-12-12T23:58:13.996Z**. The receiver identity timestamp
inside the incoming SIGTERM record is **00:00:39.785Z** (145.789 s elapsed);
the enclosing event timestamp is 00:00:39.789Z. There was no prior termination
reason. Its 620 s deadline still had 474.198 s remaining, and the disk monitor
had no trigger or error (minimum 11,350,323,200 bytes free). The supervisor
then propagated cancellation normally; its outgoing audit cannot identify
who sent the incoming signal.

The last Disciples sample, approximately 102 ms before that receiver timestamp,
had a running guest, ready launch, unchanged endpoint 1, no trap, no pressed
input and an empty input queue. No new controller stage transition preceded
the signal. The previous tool call was a read-only source inspection ending
at **00:00:29.540Z**. The next command at **00:00:43.499Z** was refused by the
closed-scope guard before writing a command. No tool call was active at the
signal instant in the recorded worker rollout. This excludes neither an
asynchronous tool-manager close nor another unrecorded sender.

StarCraft session **92339** and Jardinains session **84539** likewise had live,
ready last samples, unexpired native deadlines and no disk trigger. Their
receipts distinguish receiver-observation, enclosing event and propagation
timestamps by milliseconds; the exact values are retained rather than treated
as interchangeable. Their roughly 141 s and 179 s lifetimes do not prove a
common timer. They also span cooperative and Worker execution modes.

The inspected run-only guards throw locally on cancellation, deadline, disk
pressure or lost primary identity. They do not send SIGTERM to their native
supervisor. The native supervisor records incoming cancellation separately
from its own deadline/disk/sweep paths. Its configured parent-death mechanism
uses KILL, not TERM. The worker launcher forwards actual cancellation or
stream failures to its direct Codex child; the original workers continued
working and closed normally after these game scopes ended. The inspected ops
watchdog queues work and bounds its own subprocesses; no inspected path
explains a timed TERM of these healthy primary receivers. These are source
boundaries, not proof that an external manager was responsible.

One authored browser control used the production dev server, normal
`WineAssembly.init/loadExe/run`, a real owning guest Worker, checked PE loading
through `ProcessBoot.stageAndLoadPeOwned`, the unchanged 4588 readiness/event
collector and capture helper, a command-file polling driver, weighted emulator
lock, native supervisor, disk guard and an ordinary yielded tool session.
Its authored PE increments its own counter and calls imported Sleep(20).
Controller captures and read-only live samples exercise the browser lifetime;
this is not a CPU-equivalence or performance experiment. The script has a
180 s body, a separate native deadline and bounded closure. No additional
control or original rerun is authorized by this negative result.

That single control completed exactly **180,000 ms**, from
**00:10:13.219Z to 00:13:13.219Z**, with 356 running samples and four successful
captures. Tool session **97487** ended normally, native exit 0 with
`leaked:false`, no incoming signal, and no deadline/disk termination.
Normal Stop reported `stopped:true`, `running:false`, `memoryReleased:true`;
Chrome exited 0 with both actual pipe EOFs, and the server and owned temporary
profile closed. Render/audio-specific ACKs were not observed and remain null.
This negative control establishes no original-game CPU or rendering equivalence.
The on-disk module after boot was `b4a2429114f123fc514fa67951141ce4138487ebacff009dbe4d070604fd24c4`
amid concurrent ProfileString WIP; no served-byte module digest was collected,
so this is not an exact-module original-route reproduction.

Node 24 focused tests passed: `test-browser-startup-lifecycle.js`,
`test-host-stop-terminal.js`, `test-native-supervise-lifetime.cjs`, plus
`tools/check-load-pe-callers.js`. No production code was changed, so no new
full-build or code-fix validation is claimed. Only this dated note is tracked.

Ordinary local log availability was checked without credentials or stronger
tracing. The local Codex log database has zero rows for the Disciples worker
and zero rows in 00:00:30–00:00:45Z. The exposed exec/write tools provide no
historical session-close-reason interface. Existing daemon stderr files
predate this incident. CLI help exposes no historical execution-manager log
query. The missing record is the manager-side mapping and lifecycle of session
57185 (and contrast sessions 92339/84539): create/yield/read/close times,
close reason, cancellation/budget/parent/eviction decision, initiating caller,
and targeted PID/start token/process group. Owner requests **4635/4656/4678**
are already pending; no duplicate Telegram request was sent.

Without that record or a local reproducer there is no baseline RED, minimal
fix, GREEN or exact-reversion claim. Proper SIGTERM, deadline, disk pressure,
process-group, parent-death, stale-endpoint and memory-release semantics remain
in place. This investigation places no restriction on ordinary new API or
game work.
