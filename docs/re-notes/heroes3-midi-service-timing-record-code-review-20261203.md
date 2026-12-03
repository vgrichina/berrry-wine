# Heroes III MIDI service timing record review, 2026-12-03

No concrete incorrect pairing, identity, elapsed interval, overflow/loss or
disabled-path behavior was demonstrated in published
`798fb94245521aafcbc0e04759ac4c9e2bc1f67c`. This is a bounded code review of
emulator game-compatibility diagnostics, not gameplay or performance evidence.
Actual game performance and authenticated Worker wait correlation remain UNKNOWN.
The documented uncorrelated reported wait ID is not a new finding.

Reviewed production `WorkerLink._onMessage` → `serveRpc` → `invoke`, the
recorder's publication/snapshot boundaries, and the
[record contract](heroes3-midi-host-service-timing-markers-20261203.md).
The two production files and maintained timing test matched that commit exactly.
The existing typed-ring implementation/tests were also inspected. The completed
timestamp-cache lifecycle and static game disassembly were outside this review.

Findings from the actual boundaries:

- Admission checks precede invocation. Idle/completed, pending, stopped-link
  and missing-function paths do not manufacture a service pair. Markers bracket
  the resolved synchronous call; response publication and error observation
  follow its terminal marker. A Promise return describes synchronous return,
  as documented, rather than completion of asynchronous work.
- Entry publication returns its local sequence. Terminal records retain that
  invocation's ID, accepted slot, receiving endpoint and reported metadata in
  local variables across nested calls. A failed entry gives its terminal ID
  zero; a later successful record cannot turn it into a complete pair.
- The authored seven-unit synchronous throw measured exactly seven timestamp
  units despite separate scheduler-hook and error-observer clock advances.
  An in-call snapshot exposed entry only. These are deterministic JS controls,
  not elapsed game measurements or CPU-time results.
- A failed terminal leaves entry only with an error count and preserves the
  RPC reply. A failed overwrite invalidates the old record before payload
  writing; snapshot reports it unavailable, and a successful retry recovers.
  Publication uses a final atomic sequence, and snapshot checks that sequence
  before and after copying. Host snapshots run on the owning JS thread;
  Worker-ring snapshots can be partial while its separate writer advances.
- At the last permitted sequence, entry can succeed and terminal can be lost.
  Sequence then stops rather than wrapping/reusing a service ID, and recording
  errors increase. Consumers still require both boundaries in the same ring
  and inspect errors, dropped and unavailable counts. Capacity-one loss,
  nested invocations, failed entry and fully exhausted recording are covered
  by maintained controls.
- The disabled production route passes no timing context to the broker.
  Maintained clock/allocation traps confirm no timing clock reads, timing
  metadata or extra messages during disabled calls. No-context direct broker
  calls retain their prior path.

Evidence: `scratch/runs/20261203-heroes3-midi-service-timing-record-code-review/`.
`controls.cjs` runs six additional authored groups against actual production JS;
all pass. `node test/test-midi-host-service-timing.cjs` passes nine maintained
groups. `node -e "require('./tools/hexen2-typed-timing.test.cjs').ringTests()"`
passes the isolated existing ring controls; its browser entry point was not run.
Source pins, relevant empty binary diff, owned note patch and logs are retained.

No implementation change or full build was needed. No guest, game, browser,
emulator, capsule, replay, benchmark, download, fixture search or box ran.
Box ID/state/expiry/create/delete/stop receipt are all null. Other worker WIP
and gameplay were preserved.
