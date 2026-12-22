# Cave Story completed queue history — 2026-12-22, WIP

This task edits the emulator's guest input controller, not real-user input
capture. The requested P2 saving targets the ext4 allocation of thousands of
small completed command/reply files on Cave Story English routes. No game,
game binary, recorder, guest input API or cryptography implementation changed.

**Stopped at the first resource blocker; not published.** The 6,000-exchange
authored fixture was interrupted by the unchanged native 8,000,000,000-byte
disk guard at 12:46:16.482 UTC, observing 7,992,340,480 bytes free. The native
receipt reports SIGTERM, `terminationCause.source: disk-guard`, and no leaks.
No full build, original topology/cancellation regression rerun, commit or push
followed. The implementation and this note remain uncommitted WIP. No failed
receipt was edited and no historical run file was removed. The full owner
release goal remains active.

The opt-in `completedExchangeArchive: true` implementation is in
`tools/bounded-control-queue.cjs`. Default publication is unchanged. The helper
creates and syncs a fresh history before readiness; a permanent exclusive client
claim prevents a replacement client reusing retired IDs. The client records
complete original request/response JSON bytes in ordered JSONL records, fsyncs
the history and its directory, then retires only that completed exchange's two
IPC names. Write/fsync/validation failures fail the client permanently and
cancel the scope. Finish and incomplete/failed commands remain as individual
files. Recovery and the distinction between a present archive line and a
successful exchange are documented in `docs/lifecycle.md`.

Evidence is `scratch/runs/P2-cave-story-queue-history-20261222/`:

- `light-2.log`: 512 actual serialized pairs, 4,198,400 allocated bytes with
  default retention versus 159,744 with archival (96.2% lower). Allocation is
  `stat.blocks * 512`, not apparent JSON size. Every request/reply byte and ID
  reconstructed exactly, in order. Short successful writes, durable-before-
  unlink ordering, write/nonprogress/fsync/directory-fsync/partial-line/deadline
  failures, original retention and permanent post-failure refusal passed.
- `native-fixtures-2.log` and `native-fixtures-2/*/native/receipt.json`: six
  authored native queue cases passed: success, cancellation during a command,
  late zero after cancellation, archive write failure, archive fsync failure,
  and client SIGKILL after a partial archive write. Successful normal Quit is
  separate from failed/UNKNOWN completion. All joined pipes had EOF, gzip
  finish and fsync; native owners reported no leaks, all tracked processes
  disappeared and fixture locks were released. Failed originals remain in
  these retained fixtures. No endpoint was contacted after failure except
  local client calls proving refusal before request publication.
- The first `native-fixtures.log` failed because the authored guest answered
  Quit with `{pong:true}` instead of `{quitting:true}`. That failed receipt and
  its fixtures remain intact. The corrected guest ran in fresh directories.
- `allocation-owner/receipt.json`: the 6,000-pair attempt stopped after 5,033
  complete default pairs (10,067 files including readiness, 916,640 apparent
  bytes, 41,234,432 allocated bytes). It never reached archival, so this is
  **not** a 6,000-pair before/after result. `interrupted-allocation-fixture.json`
  and `owned-fixture-cleanup.log` record the authored temporary outputs and
  their normal terminal cleanup after verifying the native scope was gone.
  This removed only `/tmp/bounded-history-dvg3OG`, not historical run files.

Heavy work began only after P1 Claw thread
`01a29dc2-d180-7af2-a3f5-54e8140506f6` explicitly released at 12:42:46 UTC.
All four runtime locks and the build lock were independently free. Observed
capacity was 8,108,937,216 bytes with 4,965,304 kB MemAvailable before native
testing; the allocation fixture independently required the 8 GB floor plus
6,000 pairs at 8,192 bytes/pair and 4 MiB margin. Disk guard failure nevertheless
closed the later scope. The unrelated disk consumption source is UNKNOWN.
There was no retry, reserve reduction, deadline extension or manual disk work.

Recovery of source WIP: start at Git
`b2785722f045d9b2de80a0ee772c2c74867d6512`, then apply `owned-tracked.patch`,
`owned-test.patch`, and `owned-note.patch` from the evidence directory. Git is
the source archive; no source tree or module was copied. The tested native
revision differs from final helper WIP only by the subsequently added
`syncDirectory(path.dirname(path.resolve(queueDirectory)))` immediately after
initial history directory fsync. That parent-directory durability addition
still needs native verification. The final regression's native write/fsync
fault cases were present for the passing native run. The `.js` test is
discovered in the unit tier; native process cases require `--native`.

Remaining work before publication: verify the final parent-directory sync,
complete the larger measurement under genuinely available capacity, run the
unchanged `test/test-bounded-control-topology.js`, the atomic channel/control
channel/driver focused regressions, and the normal full locked build without
source-view preloads or skipped gates. Only then commit explicit owned paths
and immediately strict pull/push. No final-helper build or publication claim
is made here. The 512-fixture savings imply neither game acceptance nor CPU
speed. No Boat box was created: box ID, state, expiry and stop receipt are null.

## Follow-up, 13:17 UTC

The separate [finish task](cave-story-queue-finish-20261222.md) verified the
final parent-directory fsync natively, including an injected initial parent
fsync failure that prevents readiness. Its 512-pair final-source faults and
seven native cases passed. Its new full 6,000-pair scope then hit the live
8 GB disk guard at 13:16:27.895 UTC, with 7,974,363,136 bytes free after
3,731 complete default pairs. It never reached archival. That failed scope
was joined without leaks and was not retried. Original regressions, normal
full build, feature commit and publication remain undone. This original
worker's failed receipts and historical note above remain preserved.

At 13:19–13:20 UTC the same finisher additionally passed all four original
atomic/control channel, driver and topology regressions in distinct scopes.
The exact normal locked full build was then interrupted by a separate
8 GB disk-guard failure at 7,979,966,464 bytes. Neither failed scope was
retried or relabelled; the complete 6,000-pair and full-build gates remain
unmet, so the feature is still uncommitted WIP.

## Landing follow-up, 13:41 UTC

The separate [landing task](cave-story-queue-land-20261222.md) verified all
five released source hashes and 8,898 retained evidence hashes, preserving
every earlier failed scope. After actual automatic watchdog capacity recovery,
fresh complete 6,000 default/archive checks and the exact normal locked full
build both passed. The final helper/test were unchanged; 512, seven native
cases and four original regressions were carried only after source, dependency
and receipt matching. The landing task publishes the completed feature and
these notes together; its final evidence records the strict pull/push receipt.
No original game or performance acceptance is claimed.
