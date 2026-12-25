# Deus Ex main-exit diagnostic preparation, 2026-12-25

Evidence: `scratch/runs/P1-deusex-main-exit-diagnostic-20261225/`.
This is original Windows98 emulator compatibility work. Original-byte
inspection, if required, identifies guest API behavior; it does not inspect
real-user input or target another system. This preparation has not allocated
a runtime, contacted an old endpoint, executed a game, changed guest state or
clock, used Wine, spawned a worker, or created a box.

The retained ordinary Quit failure remains a failure. The correction in
`deusex-threaded-quit-20261225.md` (commit `ce3169c15`) remains controlling:
scheduler secondary tid 1 / Win32 ID 2 exited before Training and Quit. Its
record is not main. Main is the distinct `_mainThreadState`, scheduler tid 0 /
Win32 ID 1. The old reader omitted it. ROOT's original Galaxy PE bounds prove
secondary tid 2 / Win32 ID 3 starts in Galaxy.dll at RVA `0xe340`, using the
retained load base `0x11f2f000`. Secondary tid 3 / Win32 ID 4 remains unknown.
No prior result establishes main's terminal API, return, wait or callback.

## The prepared reader

`reader.cjs` exports one function and its exact serialized browser expression.
Its source and synthetic values are not new observations of Deus Ex. The
offline controls run that expression, including a control using the actual
`lib/thread-send-waits.js` reservation implementation.

- Read main through `wine.guestWorker.readExports`; read live secondaries
  through their actual `record.link.readExports`. Preserve the owning link's
  endpoint identity and slot alongside each record. Never query an already
  exited secondary's retired endpoint.
- Capture owning EIP, ESP, registers and yield using the reservation-admitted
  getters first. Then request Win32 identity, previous EIP, wait parameters,
  critical-section wait address/owner, DLL table metadata, return-sentinel
  flag and the existing pure `test_crt_atexit_count` getter.
- Keep each raw success or error before validation. Error serialization
  retains own properties, including reservation frames and command context
  when supplied by WorkerLink. The controller's `persist.cjs` writes and
  fsyncs the complete unmodified protocol response with exclusive creation,
  verifies readback, and only then permits caller-side interpretation.
- Reject a missing required scalar, wrong Win32 identity, replaced record,
  changed link or invalid bounds. Return immediately after a failure, with
  no later endpoint request or retry. A successful core read survives an
  extended-query rejection; it does not supply an unavailable Win32 getter.
- Capture actual shared DLL rows using the main owning response's table
  address/count/capacity, and the host's `moduleMap`. Join names only by exact
  base and associate addresses only by bounded image containment. Never use
  `describeAddr`'s nearest-base guess as module containment evidence.
- Inspect only observed wait targets: up to 64 multiple-wait handles, known
  synchronization indexes, directly referenced thread records and named
  mutex ownership. For yield 9, read only the identified critical section's
  six words through that owning link. No synchronization-table or full-memory
  scan is performed. Limits are 15 secondaries and 256 DLL rows.

The samples are asynchronous observations, not a simultaneous cut across
Workers. Host `_workerLastSlice`, scheduler cached state and current owning
getter responses have separate provenance. Cached zero EIP/yield cannot
replace a failed owning read. In particular,
`lib/debug-thread-state.js:collectSnapshotAsync` catches owning read failures
and leaves staging main values or constructs secondary fallback rows. Those
display values are unavailable evidence for this investigation.

## Existing tracing and remaining limits

`host.js`'s API-name tracing uses `window.__waTraceApiNames`, captured before
the Worker backend is constructed. `lib/guest-rpc.js` copies ESP, the caller
return word and eight argument words from the actual Worker at log entry.
The page can therefore print real entry arguments and caller return addresses
without reading the idle page CPU. The public text lacks an owning Win32 ID
and immutable entry/return pairing. The page's shared `lastTraceApi` flag is
not sufficient to correlate concurrent Worker returns. Generic `traceHost`
prints after the host function returns and does not await a returned Promise;
its line is not a guest API completion receipt. These existing mechanisms
were inspected before considering any extension. No new trace framework or
production primitive is claimed necessary from the current evidence.

The actual reservation allowlist in `lib/thread-send-waits.js` is narrower
than ordinary read-only exports. Core register/yield reads are admitted;
identity, DLL, wait and CRT getters can be rejected while a callback frame
owns a reservation. The diagnostic preserves that rejection and stops. It
does not extend the allowlist, clear a yield or release a reservation.

There is no current read-only getter for active CRT callback depth/owner.
`test_crt_atexit_count` reports pending entries only. CRT callback launch pops
an exit callback before running it, so zero pending entries do not establish
that cleanup finished. The retained callback partition also contains stale
completed frames; its nonzero bytes alone cannot identify an active cleanup
callback. No active CRT frame is reconstructed from them.

## Retirement evidence and validation

The previous finish path checks the input census before it collects the full
host census; a retained alias assertion can prevent the second census.
`retirement.cjs` instead collects both complete raw results, including errors,
before either assertion. Its two underlying inspectors are byte-for-byte
equal to the qualified helpers from the closed guardian-natural-exit caller.
This changes only run-local diagnostic collection order, not production
retirement rules, expected release fields or the old failed outcome.

The actual serialized reader passes 18 offline controls. The complete census
wrapper passes three controls, including retained aliases, unavailable input
and durable protocol-error preservation/no overwrite. These are JavaScript
controls, not another native fixture campaign or an original-game test.
Preparatory test failures are retained: a cross-context Map fixture error,
an assertion updated for the newly separate raw core response, and an
incorrect relative import path. All were corrected before any runtime.

`source-context.json` records exact Git and SHA256 provenance for fifteen
relevant production files. They equal published source; the eight relevant
files covered by the earlier report also equal its retained source. The
foreign binary patch matches the prior retained patch. No foreign WIP was
adopted. Git remains the source archive; evidence contains hashes, patches,
raw receipts and these small diagnostic helpers, not source-tree snapshots.

## Runtime gate and missing evidence

ROOT's 23:19:57 board direction keeps this task LIGHT pending a distinct
physical-memory and ownership handoff. The prior sole UT load crossed the
unchanged 2.5 GB physical floor; its closed scope cannot be retried or contacted.
Eligible 2D work proceeding does not authorize this 3D investigation.

The unconsumed fresh investigation must use the maintained visible picker,
reach Training, demonstrate movement and advancing original audio, then use
ordinary Quit. Bounded owning observations should first locate main's actual
EIP/yield/wait and DLL containment. Successful termination still requires the
complete retirement census, awaited actual finish and normal whole joins.
Forced Stop, physical absence after cancellation and a vanished window do not
satisfy that condition. A failed or unknown runtime closes that process scope.

No production defect is established, so there is no speculative fix. The
missing evidence remains actual main CPU/wait ownership at ordinary Quit,
caller-correlated terminal API/return or active CRT callback if reached,
secondary tid 3's actual module, and successful normal finish/joins. If that
future evidence exposes disputed Windows98 behavior, request a real Windows
VM reference; Wine and the early secondary exit cannot answer it.

No test box was created: box ID, state, expiry and stop receipt are null.
