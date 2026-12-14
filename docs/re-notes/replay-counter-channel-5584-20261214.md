# Private replay CPU counter channel (5584)

This bounded task measures authored guest-emulator replay protocol work only.
It does not qualify game performance, Windows parity, optimization, native
profiles, CI or a clean physical emulator module. The earlier 5552 custody
and 5556 stderr/cause remain UNKNOWN. The 5572 rejection and archived box
closure are unchanged; none of those units or boxes is retried.

GNU time now writes to a randomly named, exclusively created mode-0600 file
inside the unit's mode-0700 directory. Only the time invocation receives the
path; the engine's ordinary stdout and stderr cannot contribute timer bytes.
After actual launcher exit 0, both pipe EOFs, PID/start-token absence and PID
namespace teardown, all expected full-state fixed-work rows must validate.
Only then may the file supply exactly one bounded canonical successful CPU
counter. The read checks file identity, regular-file type, link count and a
128-byte limit. Missing, replaced, oversized, duplicate, malformed and nonzero
records reject. This separates protocol channels; it does not claim isolation
against arbitrary same-user filesystem access by a hostile engine.

Engine stdout and stderr remain separate in both receipts and rejection
observations. Raw base64 preserves bytes alongside text. Each stream records
received and retained byte counts and an explicit truncation flag. The original
64 KiB combined acceptance limit is unchanged; rejection retains complete
crossing chunks up to a separate 256 KiB per-stream retention cap. Bytes beyond
that cap are counted and flagged. The 5572 nonzero-exit, row-error and exact
received-overflow diagnostic assertions remain. GNU time's own nonzero-exit
diagnostic now belongs to its private channel and is retained there.

Configuration and engine-row schemas stay at version 1. Receipts and aggregate
output are explicitly version 2, adding observations plus the raw CPU record
and channel identity. Aggregation rejects version-1 receipts; there is no
conversion of historical observations into accepted measurements. The CLI's
small acknowledgement remains version 1 and identifies the receipt path.

The first actual authored subprocess test was RED with a legitimate engine
warning and valid GNU time counter. With the new channel it passes, retaining
the warning exactly. Loading the exact pre-channel helper in fresh subprocesses
restores that RED. Tests cover engine stdout/stderr spoofing, missing/replaced/
duplicate/malformed/oversized timer files, canonical grammar (including extra
trailing newline), nonzero engine exit, fixed state/work/schema/version guards,
short rows, cancellation, deadline, parent SIGKILL and descendant teardown while
an unrelated sibling survives. Tests use authored scripts and compiled WASM,
never retained runs or game/OS program fixtures.

Evidence: `scratch/runs/replay-counter-channel-20261214T5584/`. Local and remote
outcomes, publication and final box lifecycle will be appended before sealing
`result.json` last.

Final Node 24 PATH locked full build passed, including callback census;
LoadPE caller checking, five strict replay tests, twelve settings checks and
the final actual-subprocess suite passed. Earlier nonblocking slot misses
started no test scope. The first fixed suite found GNU time's nonzero message
had moved to its own file; the assertion was updated to check that channel,
without dropping the diagnostic. A parser-only exact reversion also fails with
a valid independent timer file and retained engine warning.

Exactly two newly queued units ran once on `bx_7rbnzbmn`,
`wine-bench-counterchannel-202612140343`: V8 16.1.152 and
SpiderMonkey JavaScript-C163.0. Both actual ELF/hash/version-pinned engines
produced accepted version-2 receipts: one warmup and one measured row each,
full 64 KiB state hash [1326554669,1000], one run call and the exact fixed work.
Each private counter was `REPLAY-CPU 0.01 0.00 0` (10 ms resolution).
This is whole-engine CPU including startup and verification, not isolated
measured-work CPU or evidence of any speed improvement.

V8's complete 206-byte unsupported-configuration warning is present unchanged
in its execution stderr; SpiderMonkey execution stderr is empty. All diagnostic
bytes are retained, with no overflow or truncation. Per-unit launcher exit 0,
both EOFs, launcher PID/start-token absence and kernel namespace teardown
preceded acceptance. The independent final engine/guard scan found no survivor.
The tiny authored module/WARP/WASNAP and replay tools were the only upload;
CPU model/core count, engine ELF SHA/version, exact argv, module and corpus
SHA-256s are in the queue, metadata and receipts. No old endpoint was contacted.

Box create requested 2026-12-14T03:43:56.284Z, created
03:43:56.926Z, expiry 04:13:56.451Z. The downloaded proof archive SHA-256
4dfdfd8c532fdc80988dbce8aec50d90f2b927e78e9e1d394ccb96d72ebf8ebc
was verified at 03:44:21.706Z before stop. Stop receipt
`stop_b68f736bec99b1a6` completed, forced=false; archived state was
verified at 03:44:30.264Z. The independent finite watchdog observed archived
state and actually closed 0 with both EOFs at 03:44:31.576Z.
Delete attempt is null: this is archival, not deletion.

The exact three owned paths are the helper, its test and this note, including
the released 5572 helper/test diagnostics. Publication outcome and own-path
patches are retained in the final evidence; foreign host/review-chain work
and all frozen ownership remain untouched.
