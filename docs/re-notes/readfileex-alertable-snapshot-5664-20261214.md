# Resident ReadFileEx alertable snapshot coverage (5664)

This bounded investigation found no resident ReadFileEx completion snapshot
defect. Production code is unchanged. The new authored PE regression covers a
previously missing public guest path: snapshot a queued completion before an
alertable wait, and snapshot again while its real x86 callback is sleeping.
Fresh CLI processes resume both checkpoints and reach guest ExitProcess(37).

This is Windows 98 emulator guest file I/O and APC callback execution only.
There are no OS/game executable inputs, Wine/Windows oracle runs, browser runs,
remote boxes, agents or Codex workers.

## Existing coverage and the missing corner

`test/test-read-file-ex.js` already checks positional bytes, deferred callbacks,
two queued completions, EOF/partial EOF, callback arguments, CALL-reg dispatch,
stdcall cleanup, and SleepEx/WaitForSingleObjectEx/WaitForMultipleObjectsEx.
It invokes handler wrappers and does not save/restore a snapshot.
`test-readfile-overlapped-sync.js`, `test-readfile-overlapped-lazy-park.js` and
`test-readfile-native-retry.js` cover the maintained ordinary ReadFile paths,
including lazy park/retry frames; they do not prove this queued APC checkpoint.

The resident ReadFileEx handler in `src/09a7d-handlers-shell-file.wat` copies
bytes at submission and puts a primitive six-word node in the issuing
instance's queue. `$io_apc_head`, `$io_apc_tail`, `$io_apc_thunk` and the
alertable-wait continuation globals are mutable WASM globals. Snapshot
`wasm-state.js` carries them with every instance's globals, while guest memory
carries nodes, stacks and OVERLAPPED. ThreadManager's thread state and VFS's
written-file/handle state use their existing registry parts. No extra Promise,
closure, callback reissue, file cursor advancement, refusal or codec is needed
for the tested resident path.

## Authored public behavior

`test/helpers/readfileex-alertable-snapshot-5664.cjs` uses MiniPe to generate
an independent PE32. The normal CLI checks its actual PE load. Guest imports
create/write a resident private file containing bytes 10 through 17, set its
sequential cursor to 6, and issue ReadFileEx for three bytes at OVERLAPPED
offset 1. No host directly invokes the completion or constructs a fake guest
completion. Nonalertable sleeps leave the completion undelivered.

The actual callback checks error 0, byte count 3, its OVERLAPPED pointer,
GetCurrentThreadId and GetModuleHandleA(NULL). It records its real entry ESP
and return address, sleeps through twelve public Sleep calls, checks its
unchanged ESP/data/OVERLAPPED, and returns with `ret 12` and an arbitrary EAX.
The alertable caller must receive WAIT_IO_COMPLETION, then observe no second
delivery. An ordinary ReadFile still reads bytes 16,17 from cursor 6. Guest
prefix/callback/callback-return/suffix counts and the final PASS/37 make
skipping, replay or duplication visible in the final public result.

The integration test compares the exact public debug suffix, destination,
OVERLAPPED, private state, **all** final memory and main/Worker globals, and
fresh fingerprints. A passive test-only observer forwards the existing host
log import and records its bytes, because Worker API tracing omits string
arguments. It never calls guest code or changes API results or guest time.
Checkpoints are fixed, without sliding, at batches 5,20,40 (pending, sleeping
callback, final); the cooperative reuse case uses 18,33,53. All saves were
accepted directly. No quiescence/refusal/fingerprint/mirror check is weakened.

## Results

Evidence: `scratch/runs/readfileex-alertable-snapshot-20261214T5664/`.

| Authored case | Original and both fresh continuations |
| --- | --- |
| Main guest TID 1, each of the three alertable wait APIs | PASS/37; exact public suffix, final memory and globals |
| Actual serial guest Workers, issuing/callback guest TIDs 2 through 16 | PASS/37 for each; exact final memory and every main/Worker global |
| Actual parallel guest Worker, guest TID 2 | PASS/37; exact final memory and every main/Worker global |
| Cooperative guest TID 2 reused after a thread exits with an undelivered ReadFileEx | PASS/37; the retired completion targets FAIL if erroneously delivered; exact fresh continuations |

Lower TIDs in the range sweep are occupied by authored suspended guest threads;
the issuer's public TID is checked, never assigned by the host. Worker labels
distinguish real guest Workers from desktop/named-event infrastructure Workers.
The cooperative reuse case is not claimed as a real Worker reuse proof.

Nine checksummed negative fixtures remove queue globals (the precise omission
control), duplicate the queued node, corrupt issuing TID/error/count/OVERLAPPED,
replay the prefix, corrupt destination bytes, or seed a stale callback-return
count. Every final public guest result is FAIL/254. No production source
reversion is claimed because no production fix was made. An early wrong-data
control exposed an insufficient authored check; guest post-restore checks were
added and all nine controls subsequently failed through the public result.

## Diagnostic limitation retained

Earlier serial and parallel runs with `--trace-api=OutputDebugStringA` reached
37 with exact public suffix, buffers and all WASM globals, but failed the strict
raw-memory comparison at exactly one DWORD: slot 1's THREAD_RPC MAIL counter,
original 1 versus fresh 2. Link `_seq` likewise differed 42 versus 43.
The CLI reapplies `set_api_log` to live Workers after restore, and that
non-slice `callExport` increments MAIL. These failures and their raw comparisons
are retained under `worker-serial-final` and `worker-parallel-final`.

The normal quiet API mode avoids that additional diagnostic command and passes
the unchanged exact comparison. Nothing masks or resets MAIL, edits runtime
code, or relabels the traced runs as exact. Restored diagnostic transport
exactness remains outside this completion-only task.

The first serial attempt's string assertion failed because Worker API traces
omit arguments; its guest runtime exited 37 normally. One read-only inspection
used Node 20 and rejected Node 24 zstd input; subsequent inspections use Node
24. These are retained harness/inspection failures, not completion failures.

## Validation and limits

Focused ReadFileEx, overlapped-sync, lazy-park, native-retry, snapshot codec,
snapshot refusal allowlist, snapshot session preflight, checked-load callers,
and the CLI Stop authority/Worker retirement case pass. The legacy ReadFileEx
test's calc carrier read is substituted with the independently authored 5620
carrier; no OS executable is opened. Actual native exits, both pipe EOFs,
PID/start identities and labeled Worker exit/terminate joins are retained.
The final Node 24 PATH-locked `flock /tmp/wine-build.lock bash tools/build.sh`
passes; its compiled module is byte-identical to the retained consumed module.
Commit/publication receipts and final closure counts are recorded in result.json.

Scope is resident private VFS data. This does not qualify lazy host promises,
external peers/network waits, arbitrary snapshot import atomicity, cancellation,
new error precedence, Windows parity, CI, performance, native Worker TID reuse,
or a clean shared module. Nonhermetic refusals remain unchanged; the maintained
allowlist test passes. No remote box was created (box ID/state/expiry/stop
receipt are all null).

Run the bounded default regression with Node 24 and the matching build facts:

```sh
node test/test-readfileex-alertable-snapshot-5664.cjs
```

`APC5664_EVIDENCE` retains artifacts at a caller-selected directory;
`APC5664_WASM` selects an exact built module. The tracked test never consumes
retained scratch evidence. Run-specific matrix/diagnostic helpers and the exact
consumed module are retained in the evidence directory with recovery hashes.
