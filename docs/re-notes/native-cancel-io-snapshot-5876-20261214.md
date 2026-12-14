# Native CancelIo snapshot continuation — 2026-12-14

The existing cancellation and snapshot implementations pass this bounded
Windows 98 emulator regression. No production change or production reversion
was needed. The authored PE and runner are
`test/helpers/native-cancel-io-snapshot-5876.cjs` and
`test/test-native-cancel-io-snapshot-5876.cjs`.

This implements game async I/O and resumable emulator state. The private PE
creates its own VFS file through CreateFileA/WriteFile. Main public TID1 issues
read A; actual native public TID2 issues B on the same retained overlapped file
handle. TID2 publicly proves both pending, calls CancelIo, proves B canceled
(FALSE/995, STATUS_CANCELLED, count zero, signaled event), and proves A still
pending (FALSE/996, STATUS_PENDING, unsignaled event). It signals done and
parks on a finite ordinary finish-event wait. Internal scheduler tid 1, public
TID2, numeric Worker identity and physical endpoint identity are kept distinct.

Main rechecks both outcomes, sets its checkpoint flag and sleeps for eight
ordinary one-tick calls. The observer requests one exact snapshot at the first
loop top with that verified state and the actual native actor parked on finish,
without an in-flight slice. It never writes scheduler, OVL or event state to
place actors. The save has no refusal slide or batch search. Both native modes
capture at batch 3 in the retained run. Internal pending I/O adds no refusal.

The original saves and continues; a separate fresh process loads the same
snapshot with the same executable, execution flags and physical module. All
original Workers actually exit and their terminate Promises join before any
fresh observer starts. Each continuation publicly rechecks canceled B and
pending A, obtains A's ordinary successful GetOverlappedResult, releases and
joins TID2, verifies its exit code, and checks both full payloads and end guards.
Repeated results preserve B's canceled status and A's exact successful count.
A valid no-outstanding CancelIo and typed file handle query succeed. Ten typed
handles close and two private buffers free. Every public call has a stdcall
sentinel. Guest once counters and passive authoritative completion-event counts
agree: original B cancellation once and A completion once; restored B zero
publications and A completion once.

Payloads follow the existing model: ReadFile may copy bytes at issue. The test
checks rotating offset-specific data, including B's canceled buffer; it makes
no Windows byte-preservation assumption. ReadFileEx/APCs and multiple waits
are outside this task.

The runner independently decodes serialized memory, threads, sync handles,
OVL entries and the private VFS file/retained file reference. Exactly one live
OVL entry belongs to A/public issuer 1; B has no live entry. It checks event
state, parked native continuation, buffer hashes and guards. Fresh adoption
matches all logical thread state and all main/Worker globals and Worker JS.
The public suffix and final DWORD dump match exactly. Raw adoption and final
memory comparisons retain every difference, without masks: slot 1's RPC MAIL
word at offset 44 differs by two, from the observed readExports probes for
snapshotAdopt registration and the restored Worker SNAP. Exact offsets and
values, both physical registrations and each probe increment are retained.
No cross-process endpoint identity is forced.

Five checksummed, valid-container semantic counterfactuals restore a stale
uncanceled B entry, cancel the wrong issuer's A, lose pending A, pre-complete
A's once counter, or corrupt A's payload. They fail at the expected first
public assertion and complete normal guest cleanup. These are guest failures,
not invalid-snapshot validation refusals or independent Windows oracles.

Run with Node 24 and a built module:

```sh
CANCEL5876_EVIDENCE=/absolute/evidence node test/test-native-cancel-io-snapshot-5876.cjs
```

Resource admission requires the disk/RAM floors and any free pair of native
slots, acquired nonblocking all-or-none. WAIT/75 means no runtime admitted.
Native-supervise uses fixed primary/cleanup deadlines; the runner checks actual
exit/wait, both EOFs, PID/start retirement, no sampled leaks, and all observed
Worker exits and terminate joins. Sampled process discovery is not an exhaustive
fork census; process exit ends memory lifetime, without a browser memory-release
claim.

Evidence is `scratch/runs/native-cancel-io-snapshot-20261214T5876/`. The first
fixture revision shifted completion events to odd handles and failed public
assertion 13 (wait ea); that finite scope closed normally with all Workers
retired, but did not finish guest cleanup. The corrected ordering and early
failure release/join are retained with the first failure. Admission WAITs are
separate. One offline evidence read used Node 20 against zstd and refused;
Node 24 decoded it correctly. Neither is represented as a production defect.

Validation includes both native continuation modes and semantic controls,
current CancelIo5860 serial/parallel, pending/synchronous overlapped reads,
snapshot I/O fill, format/codec/refusal tests, checked independent PE load and
public ID range 1..16, checked-load caller scan, and the locked Node24 full
build. The five retained Win98 oracle fixture families are unchanged. The
module is a physical shared-checkout artifact, not clean-build provenance.
No CI, performance, Windows, original game or browser parity is claimed.
No remote box was created; box ID/state/expiry/stop receipt are null.
