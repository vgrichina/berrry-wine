# Cave Story atomic caller publication and ordinary Polar Star save route

Run: `scratch/runs/P1-cave-atomic-polarstar-save-20270102T1210/`.

The predecessor `P1-cave-persistent-polarstar-save-20270102T1135` failed at
11:54:49.941Z: `JSON.parse` at `owner.cjs:19` read a request after its final
filename existed but before `writeFileSync` had finished its bytes. Requests
used direct final-path writes with `wx`; responses also wrote final paths
directly. All retained final packets are valid, which does not establish what
bytes the reader saw at that instant. Exact interrupted packet completion is
UNKNOWN. Its native scope failed at 11:54:50; the later 11:56:10 model stop for
actual low RAM is a separate event. No old endpoint was contacted or retried.
The first-life second-spike death and misleading historical
`12-second-spike-cleared.png` remain failures, with no new disk save or normal
Quit inferred.

`tools/atomic-json-packet.cjs` reuses maintained
`atomic-json-channel.cjs` publication: it writes and fsyncs a private same-directory file,
then atomically links the completed inode to the final name. Exclusive link
publication refuses an existing packet ID rather than replacing it. The private
name is removed and the directory fsynced. Readers parse a final packet once;
a malformed committed packet or repeated consumed ID permanently closes that
reader. There is no parse retry or increased timeout.

The fresh private caller uses that helper for both request and response
publication and for final packet reads. Request IDs remain monotone and
exclusive; an uncompleted previous request refuses another command. The owner
retains its AbortController failure handling: `createQueueClient` has no
`cancel` method. Observation timeouts do not own the persistent process's
lifetime. Native supervision, resource guards and finite deadlines own it.

`test/test-atomic-json-packet.js` forces the actual writer to stop after three
bytes and reads during that interval. Both request and response baseline final
writes expose invalid JSON; atomic publication exposes no final name until all
bytes are complete. Complete reads, duplicate publication and duplicate
consumption refusal, committed malformed refusal and staging cleanup pass.
The test is discovered in the unit tier and uses no retained run inputs.
The actual fresh observer also passed an isolated host-only round trip and
committed malformed-response refusal. The inherited 11 AbortController and
seven operator controls pass. Pinned Node 24.18.1 normal locked FULL passed on the final adapter/test revision
(`final-full-build.log`); maintained atomic-channel and input-command tests pass.

One fresh persistent detached original ran from 12:24:07 to 12:39:55 UTC under
native supervision, the two-original cap, a 45-minute deadline and 6 GB disk /
2.5 GB available-RAM floors. Launch HEAD was `59664bd27`, with the separately
pinned uncommitted caller adapter/test. All 168 compiler inputs, maintained
callers and 437 game-media files matched the retained source binding. The
actual P0 normal FULL proof is `P0-ci-perf-followup-20270102T1135/result.json`,
on tested source `89bd818ea`; subsequent launch-source changes were docs only.
Production module `472a52633ee24583676bb2dbb5be0b1dbd1d31b48e9f247a12ab31e671a588bf`
remained exact (compat `aa89f56e`, facts `f24b21b3`). No emulator/runtime code
changed, and no new gameplay result is claimed on the compatibility module.

The genuine 1540-byte Profile `9e1cfbb2cb24736fb00acd1e593b7ca93002dd03a13750aee4866ea05d0ec94c`
was authenticated against the ordinary-save receipt fragment, confirmation
image, metadata and byte-identical recovery chain. Its original complete
receipt had been pruned; that inherited provenance limitation remains explicit.
Ordinary Load reached Start Point. Gunsmith awarded Polar Star at batch4498
(weapon2/level1, HP2). Ordinary X shots reduced the critter HP2→1 at7249 and
produced its death actor/drop at7259; both captures were personally viewed.
The ordinary Life Capsule raised current HP to5.

The return cleared the second spike alive at9595, x520.898/y208, HP5. From
x465.244/y235.379, immediate Right+Z for25 batches, Z release with Right for20,
then Left braking for10 and release/settle8 crossed it. The predecessor's
12-batch vertical delay was omitted. Down at x595.734/y176 caused the actual
First Cave→Start Point transition at9810, verifying the plain-map door candidate.
The disk shelf was reached through the central platform by ordinary movement.

Supported snapshot-control saved the earned quiet return checkpoint at **9532**
(the filename `earned-return-hazard-9531.wasnap` names the request point).
It reported done/no refusal, with HP5/weapon2 and all keys released. Its26 chunks
and trailer verify; 2,197,612 bytes, SHA-256
`f9d154f3e536e1deba535cf61ab820bcf18ecddd23a03bdc96fd45e572381f75`.
Runtime restoration of this new checkpoint is UNVERIFIED. It did not replace
the ordinary disk save or Reset/Load, and no additional original/verifier ran.

At x239.633/y112, Down and ordinary Yes/Z produced the personally viewed
**“Game saved.”** at10420. The exported 1540-byte Profile changed to
`ced1e104fc128753c0b0d418b9e284dcddfcfa61dbf5b9b7f713f936f70a8254`.
The initial `23-game-saved.png` name was premature: it actually shows Yes/No,
and the initial `earned-polar-star-profile.dat` export is unchanged9e1c.
Both are retained without save credit. The confirmed export is
`confirmed-disk-profile.dat`. F2 Reset, ordinary intro dismissal and displayed
Load selection returned to stage13 at10861, x239.633/y112, HP5, weapon2/level1.
The post-load Profile and final native disk export equal the confirmed new save.
The weapon was visible and an ordinary post-load X shot was issued.

The observation shell ended143 while request62 was in flight (sender UNKNOWN).
The persistent owner stayed healthy and published complete response62; no
request was replayed, and the next IDs63–65 completed normally. This is recorded
separately from the failed predecessor's UNKNOWN completion.

Ordinary Escape/Quit produced guest Exit1 and CLI0. Exactly one maintained
`client.finish()` was awaited. All3262 completed exchanges verify; both pipes
reached EOF/gzip finish/fsync. Native exit0/null, no termination/leak/cancellation,
zero signal-audit records, all three owned PIDs absent and slot1 released.
Observed minima were3,101,978,624 B RAM and6,649,798,656 B disk; the owned temporary
directory was removed. Box ID/state/expiry/stop receipt are all null. No Wine,
encrypted TSC decoding, guest/save/HP patch, extra original or remote box ran.
Ordinary guest input and read-only state/map observations served Windows98
emulator compatibility. Earlier failed scopes remain failed.
