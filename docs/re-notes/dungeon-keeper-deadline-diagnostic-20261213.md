# Dungeon Keeper: actual nested deadline diagnostic (4716)

Run: `scratch/runs/dungeon-keeper-deadline-diagnostic-20261213T4716/`.
Guest input and read-only memory observations serve Windows 98 emulator
compatibility, with no host input capture or external targets.

**The actual nested-wait deadline observation gap is closed in authored public
GUI controls. The original semaphore-unavailability cause remains UNKNOWN.**
The single original launch closed during pending DLL startup because the
inherited controller required `running=true` prematurely. That controller
failure is not an emulator RED. There was no retry, move, LEFT, menu sample,
original semaphore history, kernel repair or post-fix original.

## Bounded diagnostic

`lib/guest-rpc.js:waitSharedSyncObjects` accepts an optional fifth argument,
also forwarded by `createWorkerImports` through `opts.sharedWaitDiagnostic`:
`{ maxRecords, observe(record) }`. The integer lifetime cap must be 1..256.
Reusing the observer cannot replenish its private WeakMap budget. The one
required snapshot-coverage entry classifies this host diagnostic state as
transient; guest snapshot and callback-ownership policies are unchanged.

Records expose the actual assigned `Date.now()+timeout` deadline, its assignment
sample, consumption outcomes and expiry samples/return decisions. Successful
consumption is sampled immediately afterward; that sample is not an atomic
cross-Worker timestamp. A zero-time expiry has no existing expiry clock sample,
so its `now` is null. An infinite deadline has a null assignment sample.
Handle arrays and records are frozen copies. Observer returns are ignored and
exceptions are swallowed. Exhausted budgets provide incomplete evidence, never
an inferred final result. No guest memory or synchronization state is written
by the diagnostic. With no observer, payloads and extra clock samples are not
evaluated, and consumption still precedes expiry.

The run-only observer binds each record to the actual instance TID, RPC slot,
endpoint, PC/depth and generation identified by the retained creation ledger.
The kernel semaphore row supplies neither a generation nor an OS owner field.

## Actual public-path qualification

Byte-pinned 4704 fixture, cursor/menu observers and compact early ledger were
reused. No old 84-preflight sequence was repeated. Actual public synchronous
`SendMessageA` controls executed on real TIDs 1..16, observing eighteen nested
paths, two guest RET16 frames and display RET20. The semaphore remains initial
1 / maximum 1. The compact ledger retained 337 wait returns, 320 successful
acquisitions, 320 releases and final accounted count 1. With diagnostic and
release-boundary records, the current control used 147 of 256 records.

On source `6cb53e7c2b05c94188bb7c56255608e5f5d2c12f`, module SHA-256
`fdd3addf6f20769a8be91f753d26ab935c2113dd3ca99e9311e5edf2cd17a49b`,
the actual TID 1 race deadline was `1797135846532`: the TID 2 release returned
at `1797135846528`, and consumption succeeded with that same sampled time.
After role reversal, TID 2's deadline and timeout decision were
`1797135846536`; TID 1 entered release at `1797135846551`. These labels use
actual assignment/decision and release-call bounds, not requested Sleep,
import-entry+5 or logical ticks. The retained 4704 module also passed.

Observer-off scopes used byte-identical PEs and produced identical public guest
result buffers. Frozen banks, late callbacks, record/numeric overflow and five
false-proof mutations passed. Original caps remain total 256, pending 8,
API/trace 20,000, host 2,048, audit 512, sixteen TIDs and closing reserve 32.
The new focused unit test separately checks default clock-call counts,
consume-before-expiry, immutable payloads, ignored exceptions/returns, lifetime
caps, wait-all and production import forwarding. Its controlled clock samples
are supporting unit coverage; actual browser controls establish eligibility.
Exact published-source reversion fails the diagnostic contract only; no
semaphore semantic defect is claimed.

## Original limit and validation

The early creation/association/first-acquire observer was installed in Worker
initialization before the single registered default launch. At the controller
failure, startup was still calling SMACKW32 DllMain. No fatal PE/Worker/page
error was observed; benign missing-resource messages are not evidence of a
failure. The erroneous post-launch lease check closed the scope before the
target creation was recorded. No actual primary SIGTERM occurred. Actual
dynamic handle, holder candidate/history, nested callback eligibility and the
earlier original Wait5 rejection therefore remain UNKNOWN. No second original
was used to compensate for the controller mistake.

The full PATH-locked Node 24.18.1 build, checked-load-PE gate and five focused
suites passed. All 160 compiler-input pins matched published source; the owned
JS diagnostic has a separate retained hash/patch. The first build correctly
failed its missing transient-state classification and passed after that entry
was added. One exploratory observer-off scope retained release-wrapper records
because its adapter loaded before the disable fix; a fresh corrected scope
passed. Neither failure is counted as a kernel RED.

Original Stop memory ACK and server closure were durable before controller
native terminal receipt and both EOFs, followed by Chrome exit 0/both EOFs.
Controller and outer native exit 1 accurately retain the failed investigation.
Individual render/audio ACKs remain null. Predecessor seals, 168 original media
pins, default settings and frozen ProcAddress4696 work remain unchanged.
No WARP, performance run, capture bundle, deployment or Boat box was created;
Boat ID/state/expiry/create/delete/stop receipt are all null.
