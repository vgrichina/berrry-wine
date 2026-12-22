# Cave Story completed queue archive finish — 2026-12-22

This finish task concerns the emulator's original guest game-input controller,
not real-user input capture. It adopts the four released WIP files from
worker `01a29dc5` and preserves that worker's failed receipts and
[original recovery note](cave-story-queue-history-20261222.md).

The initial strict pull found main current at
`b2785722f045d9b2de80a0ee772c2c74867d6512`. The helper, lifecycle documentation
and old recovery note still match their recorded closure hashes. The inherited
test hash also matched before this task's additions. The source remains WIP
until this task's own final-source tests and normal full locked build pass.

Static review found no helper correction yet. The regression now observes the
actual native initialization sequence: history fsync, queue-directory fsync,
parent-directory fsync, then readiness publication. An additional injected
initial parent-directory fsync failure must leave no readiness or command,
retain the empty archive and produce a failed joined native scope. Success
must also preserve the permanent client claim and unarchived finish request.
Syntax and normal unit-tier discovery passed; these runtime additions are
not yet verified.

Evidence belongs to
`scratch/runs/P0-P2-cave-story-queue-finish-20261222/`. The single finite
pre-run capacity window is **12:52:08–14:07:08 UTC**, with no extension.
Admission samples every five seconds, retaining only every third sample;
the independent capacity/board observer samples every fifteen seconds.
Each stage requires sixty seconds continuously funded, actual inherited
heavy/three-emulator locks, adequate RAM, the unchanged live 8,000,000,000-byte
disk floor at 250 ms, and its own finite deadline/RSS/output guards.
The lock-holding admission process calls and awaits native supervision
directly. The build command is exactly
`flock /tmp/wine-build.lock bash tools/build.sh`, with normal environment.

`capacity-plan.json` derives each stage separately. The 6,000-pair scope
retains both default and archive phases together: 49,156,096 bytes for
default files including readiness, the exact computed serialized archive
rounded to filesystem blocks, directory-entry/htree allowance, active and
pending pairs, fault fixtures and two bounded outer logs. Its total is
53,923,840 bytes. The full build budgets 43,888,640 bytes from the current
combined source size, both canonical modules, atomic facts publication,
records and outer logs; optional combined output and gates are not skipped.
The seven native cases budget 4,505,600 bytes; original channel, driver and
topology stages have separate source-derived caps recorded in the plan.

The prior Diablo receipt observed 8,134,664,192 → 7,992,233,984 bytes free
with at most 217,939 owned output bytes; Claw observed
8,119,689,216 → 7,986,933,760 with at most 77,587 owned output bytes.
The gross larger drop, 142,430,208 bytes, is retained without subtracting
content bytes from filesystem allocation. This window has already observed
a larger 651,046,912-byte drawdown. Admission retains the largest observed
drawdown or historical drop in addition to the stage's outputs and floor.
The unrelated shared-volume writer and cause remain unknown. No output
coverage, floor or reserve is reduced to fit a transient free-space sample.

No watchdog configuration or historical run is changed, and automatic daily
pruning is not triggered manually. Its scheduled 13:37:37 UTC pass may change
capacity without guaranteeing admission. No original game, performance
acceptance, worker, remote box or deployment is part of this fixture work.
Box ID, state, expiry and stop receipt are all null. The full owner goal
remains active.

The paragraphs above describe the initial pre-run plan. At 13:02:24 UTC the
coordinator explicitly corrected its extra historical-variation reserve:
that reserve was its planning error, not an owner floor. At 13:04:03 it
retired only the waiting helper, after verifying no native target or child
had started. The actual tool joined exit 143; its owner record, source,
original plan and samples remain separately retained. This was pre-run
reconfiguration, not a failed runtime or replacement of a failed receipt.
Admission resumed under the same 14:07:08 endpoint using the 8 GB floor plus
each unchanged actual stage cap, continuously funded for sixty seconds.
The larger measured variations remain recorded risk evidence. No command
count, test coverage, live floor, output cap or runtime guard changed.

Final outcome and publication status will be appended after the bounded
window or the required final-source scopes finish. Pending checks are the
512-pair final-source faults, seven native cases, all 6,000 default/archive
exchanges, original atomic/control channels, driver and topology regressions,
and the full locked build. A LIGHT discovery caller first asserted a basename
against repository-relative tier entries; its error was retained separately
and corrected without launching a test runtime. A second LIGHT status caller
trimmed porcelain leading spaces and failed before writing its inventory;
its retained error was corrected with NUL-delimited status parsing.

## Final outcome: uncommitted WIP, first genuine runtime blocker

The coordinator made a second explicit pre-run correction at 13:15:21 UTC:
the fixed sixty-second stability gate was also its extra requirement, not
an owner floor. It retired only the still-waiting owner, whose actual tool
joined exit 143; its source, owner record and plan are retained separately.
The completed 512-pair pass was preserved without repetition. Admission
continued from the first unrun stage with a fresh locked capacity check and
immediate recheck, the unchanged actual output caps and live guards, and
the unchanged 14:07:08 endpoint. Historical disk variability remained risk
evidence. Neither pre-run retirement was a native test failure or replacement
of a failed receipt.

Final-source results in this task:

- **512 exact-byte/order/durability/fault cases PASS.** Native status 0,
  no leaks, both real EOFs, gzip finish and fsync. Default retention used
  4,198,400 allocated bytes and the archive directory's files 155,648 bytes.
  The original request/reply bytes and ordered IDs reconstructed exactly.
- **Seven native cases PASS.** Success, initial parent-directory fsync
  failure, cancellation during a command, late zero, archive write failure,
  archive fsync failure and SIGKILL during a partial archive write all met
  their expected outcomes. The actual final helper synced history, queue
  and parent before publishing readiness; injected parent fsync failure
  produced no readiness or command. Permanent claims and retained finish
  requests were checked. Every joined guest stream had EOF, gzip finish
  and fsync, and all authored/tracked processes disappeared. These are
  authored controller fixtures, not game or performance acceptance.
- **6,000 default/archive scope FAILED at the disk guard.** Fresh admission
  and immediate recheck saw 8,091,983,872 bytes free, above
  8,053,923,840 (owner floor plus the unchanged 53,923,840-byte stage cap).
  At **13:16:27.895 UTC**, the 250 ms live guard observed
  **7,974,363,136** bytes. Native termination was SIGTERM, status 1,
  `terminationCause.source: disk-guard`, with no leaks. The task tool
  joined exit 2. Both outer streams had actual EOF, gzip finish and fsync.
  Other RSS/RAM/output guards did not trigger.

The failed default phase retains 3,732 command names, 3,731 complete reply
names and one pending publication: 7,465 files, 678,557 apparent bytes,
30,576,640 file-allocated bytes and 266,240 directory-allocated bytes.
The archive phase never started. All of these failed files and native
receipts remain retained; there was no failed-scope retry or smaller count.
The supervisor sampled a maximum 30,797,824 owned output bytes before its
last sample, 145,371,136 bytes RSS, and no non-disk guard trigger. The
unrelated shared-volume allocation source remains UNKNOWN.

All ten native receipts were inspected, all recorded target/owner PIDs were
absent, and heavy, three emulator and build locks were independently free
at the 13:17 UTC heavy release. The capacity/board observer stopped through
its normal owned terminal marker and its actual tool joined exit 0. No
watchdog, configuration, historical run or other owner's source was changed.

**Not run:** original atomic/control channels, driver and topology
regressions, and the normal full locked build. **Not committed or pushed:**
the feature, test and notes remain WIP because the required complete checks
have not passed. The old note and failed receipts remain preserved, with
this distinct finish note and source patches added for recovery. No game,
CPU or full-release claim follows. The full owner goal stays active; no box
was created (ID, state, expiry and stop receipt remain null).

## Independent required checks, 13:19–13:20 UTC

On the coordinator's 13:17:59 continuation request, the same unfinished
assignment ran the four distinct remaining original regression suites and
the normal full build, under new funded native scopes and the original
deadline. Neither failed allocation scope nor `first-blocker.json` was
reopened or replaced; its complete retained files remain intact.

The original atomic channel, control channel, bounded driver and topology
regressions all **PASS**. Their outer native statuses are 0, with no leaks,
and both output streams have EOF, gzip finish and fsync. The topology
fixture's deliberately unsupported caller and inherited-writer negative
receipts keep their expected incomplete-EOF/failure outcomes inside that
passing regression.

The full build command was exactly
`flock /tmp/wine-build.lock bash tools/build.sh`, with normal environment,
no source-view preload, output override or skipped gates. Fresh admission
saw 8,047,460,352 bytes, above its independently declared 8,043,888,640-byte
requirement. Its **new** live disk-guard failure at 13:20:17.838 UTC observed
7,979,966,464 bytes. Native status is 1, signal SIGTERM, no leaks; both outer
streams reached EOF, finished gzip and were fsynced. This is an interrupted
full build, not a passing build or a diagnosed source gate failure. Its
separate receipt is preserved and this build scope is not retried.

The 6,000-pair default/archive gate and complete full build remain unmet.
No feature commit or push is permitted by those results. All code and notes
remain uncommitted WIP, with the original 14:07:08 admission endpoint
unextended. The full owner goal remains active.

## Landing follow-up, 13:41 UTC

This finisher's failures and released WIP remain historically unchanged.
The fresh [landing task](cave-story-queue-land-20261222.md) subsequently
verified all five source hashes and all 8,898 retained artifacts, then waited
for actual automatic watchdog pruning and recovered headroom. New complete
6,000 default/archive and exact normal locked full-build scopes both passed.
The final helper/test remain byte-identical to this task's passing source;
all earlier 512/native/original-regression passes were carried after matching
their source/dependencies and complete receipts. The landing task publishes
all ready feature files and records publication in its final evidence. No
failed scope was reopened, retried in place or relabelled; no game/perf claim
follows. The original 14:07:08 endpoint was not extended.
