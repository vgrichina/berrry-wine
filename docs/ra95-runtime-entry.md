# RA95 authenticated runtime entry

`tools/ra95-runtime-entry.cjs` provides `create(recipe).run(runtime)` for a
bounded serial runtime using authenticated source bytes. This is Windows 98
emulator compatibility work and ordinary emulated input. Historical controllers
are evidence, never runtime entrypoints in this loader.

The recipe pins the Node executable/version, provenance, inputs, patches,
helpers and runtime sources. Each source identifies a Git head (or `null` for
a new file), repository-relative filename, ordered patch paths and SHA-256.
Optional `bytes` also checks length. Helpers accept the same recovery description
or a directly pinned file. Unified patch recovery preserves CRLF, terminal blank
lines and Git's missing-final-newline marker. Every referenced patch must be
explicitly pinned; a patch need not modify every file in the closure.

Preparation authenticates everything before importing native modules. Helpers
stay in memory and receive syntax checks without execution. Runtime sources
stay in a private Map through the production admission loop. The private
CommonJS loader compiles selected imports from those bytes with its own module
cache, without falling back to working-tree relative imports or Node's global
require cache. Compilation strips a BOM/shebang as Node does, without changing
the retained authenticated bytes. Unselected browser ES modules are authenticated
but do not undergo CommonJS compilation.

Admission uses the authenticated runner's `weightFor` and `trySlots`, with finite
queue/runtime limits and cancellation. After waiting, input rechecks and retained
memory checks are read-only: drift refuses the entry; nothing repairs it. A
second admission or run is terminal. Allocation release and memory cleanup occur
on success and failure.

The runtime child receives a JSON bundle of exact source bytes, hashes, entry,
arguments and Node version on fd 3. The transfer is disk-backed, opened exclusively
with mode 0600. It remains visible in the fresh allocation root until cleanup so
the measured-allocation guard counts its blocks, including during supervision.
Positioned writes leave its read offset
at zero. The same loader authenticates and consumes the transferred records in
the child. The parent closes the descriptor and unlinks the transfer in `finally`
after supervision (also on setup failure). Slot descriptors
follow fd 3. Relative/absolute imports absent from the prepared Map refuse.

Callers supply `guard(phase, allocationBytes = 0)`. It must throw on resource
refusal; `before-transfer` supplies the exact encoded bundle length before disk
allocation. In run `ra95-authenticated-loader-20261205T1808`, the adapter calls
`batch-storage-guard-20261205T1520.cjs.forTask('ra95-authenticated-loader')`
with that byte count, consuming measured physical allocations only in the fresh
reserved roots. Its boundary/integration checks preceded runtime. The historical
helper guard retains its original identity and is never executed or substituted;
the adapter is a fresh candidate. Evidence writers check the same guard before
allocating. A real storage refusal ends the affected scope without retry.

Validation is deliberately separated:

- `node tools/ra95-runtime-entry.test.cjs` uses authored fixtures. It covers
  recovery, live/cache isolation, read-only drift refusal, missing pins/imports,
  single use, finite queue timeout, resource refusal, shebang compilation,
  unselected ESM, recovered helpers and running cancellation. Its finite child
  observer registers close/error/EOF handling and a watchdog before fallible
  setup. Setup failure also awaits actual close, both EOF and independent ESRCH.
- The fresh run's `authentic-check.cjs` follows the authenticated RA1258 parser
  and RA1438 recover-actual-v2 recipe, recovering 15 helpers and 236 guest plus
  4 native pins (239 unique sources) into memory. All 31 original inputs are
  authenticated. Its separately authored probe actually calls recovered
  `batch-clock.js`, `guest-clock.js`, `native-supervise.cjs` (`exitStatus`),
  `native-proc.cjs` (`monotonic`) and `emu-slot-runner.cjs` (`weightFor`). It
  verifies transferred authentic record hashes after delayed production
  admission, and exercises source drift, a missing native dependency, a missing
  selected guest import, and cancellation after authentic imports. Every runtime
  child has actual close, both EOF and independent PID absence observations.

The first fresh preparation attempt exposed the blanket CommonJS syntax-check
bug on browser `agent-connect.js`; its error and process closure are retained.
It reached no selected runtime child. Historical RA1438 authored tests and
RA1622/1646/1714 storage refusals do not count as fresh authentic qualification.

Remaining seams: this qualifies selected CommonJS imports, not a game boot or
the full host/browser import graph. The native supervisor and real global slot
acquisition are imported but their process/lock operations use finite injected
test seams here. No emulator slots are taken. ESM execution, nested Worker/fork
and Node launches are not supported by this serial entry; no general subprocess
or trusted-code sandbox guarantee is made. Builtins and external packages keep
ordinary Node behavior and are not authenticated package closures. A future
game route must separately qualify those dependencies and native supervision,
with explicit transfer for any new process boundary. Receipts alone never
authorize execution or establish source identity.

No game progress or performance measurement is claimed. Perf-suite task
`T-797f7d86-2926-4c12-9343-2d1e89762b43` remains unchanged; the fresh run's
candidate recipe records recovery for this loader check. Gameplay would need
its own suite entry and recovery recipe. Final CPU timing remains unavailable
and belongs on quiet benchmark boxes under owner policy.
