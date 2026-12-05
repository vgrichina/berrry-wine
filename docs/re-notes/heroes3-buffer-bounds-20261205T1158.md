# Heroes III control output bounds — 2026-12-05

This work implements guest Windows game input in the WebAssembly emulator. It does not capture real user input. The requested docs/re-notes/heroes3.md does not exist; the game index is heroes3-demo.md.

The shared test/control-session.js previously kept every stdout/stderr byte and an unlimited unfinished stdout line. Existing callers inspect both whole logs and diagnostic suffixes, so the new options are independent and opt-in:

- outputTailBytes retains a UTF8 diagnostic suffix within the configured byte count. Eviction never supplies or changes the protocol parser.
- maxLineBytes limits each stdout line before concatenation, excluding LF and including a preceding CR. An oversized line rejects pending requests with CONTROL_LINE_TOO_LONG and completion UNKNOWN, latches command admission shut, and requests SIGTERM once. A native supervisor still owns finite tree cleanup.

Separate StringDecoder instances preserve UTF8 across stdout/stderr chunks. Omitted bounds retain full output and unrestricted reply sizes. Pipe faults are terminal for opted-in sessions. ACK framing, IDs, total deadlines and durable file-channel replies retain their existing contract.

The existing tracked control-session test now covers thousands of tiny writes, fragmented UTF8 diagnostics and ACKs, reply parsing after tail eviction, exact line byte boundaries, oversized incomplete diagnostic and control lines, EOF/error, one termination and no command after failure, plus unchanged unbounded defaults. Existing input-command and atomic file-channel focused checks also pass. The full flock-locked tools/build.sh passes.

Evidence: scratch/runs/heroes3-buffer-bounds-20261205T1158/. A fresh run-local controller combines the 1142 pre-append disk writer with a 64 KiB memory tail and 1 MiB line maximum. All ten disk-writer mock groups pass; fresh-controller ACK fsync failure and read-only postqueue verification were checked independently. Offline integration authoring initially hit a JS syntax error and then an overly specific assertion pattern; sequential fail-fast preparation stopped each time, both were corrected, and the final checks pass. No guest was launched by these checks.

Recovery uses Git plus exact relevant diffs and owned new-file patches, never source-tree copies. Before supervision, 153 historical module-source files and 266 current host files independently reconstruct, the maintained native closure is covered, owned helper patches reconstruct, and 52 inherited qualified pins match. The original Node v20.20.2, a3fcf80c module, original mounts and authentic 044349 36,620-byte save remain pinned.

Guest admission is separate: free disk must exceed 6,000,000,000 bytes plus the current whole-batch reservation and another 130,000,000 bytes, both before supervision and after queue. The maintained runner is configured for ANY two weighted locks and a finite 900-second queue. The controller rechecks immutable pins read-only after queue before loading the client. Live whole-batch guards latch shut; the evidence cap is 10 MB including 2 MB for closure. A refused admission ends this attempt without a boot or retry. See result.json, written last, for the actual decision and publication receipt; these offline checks do not claim a new adventure order or observed consequence.

The historical global recovery of 129,581,056 bytes remains UNATTRIBUTED. These bounds do not prove that allocation belonged to this controller or that its larger startup blocker was removed. Qualified 0408/044349 inputs, ALL OPEN inputs, SQLite and previously rejected actions are preserved. No workers, boxes or performance measurements are involved.
