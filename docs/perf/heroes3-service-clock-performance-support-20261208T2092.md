# Heroes III service-clock performance admission

This change removes the two maintained tooling refusals found by Heroes2084
on published main `eb3d51490de23363c4c011b5c27cfff52c3d3d96`. It changes no
emulator clock, input, gameplay, renderer adapter or public API provenance.
Evidence is in `scratch/runs/heroes3-service-clock-performance-support-20261208T2092/`.

Production configuration now accepts `clock: {mode: "service", blocksPerSecond:
5000}` alongside the existing capture fields. Declare the actual rate: absent
`--cpu-blocks-per-second`, the maintained default is 5000. The execution may
retain its original default-service arguments; adding `--clock=service` to an
existing seed would change its fingerprint. An explicit matching service flag
is also supported for executions originally earned that way. Legacy batch
configuration still requires `--clock=batch`; its clock reconstruction and
strict tests remain in place. The service-rate flag is admitted separately
from the still-forbidden CPU profiling flags.

The offline clock reader obtains the ledger address, flush counter and rate
slots from the exact module's maintained service functions, including public
export facades. It verifies source signatures and pure block-counter code,
all saved ordinal readers and instance globals, flushed counters, per-instance
rates, inactive startup mapping, zero active-instance count, and the paused
ledger/tick agreement. Module-derived addresses avoid trusting the current
checkout's layout for another module. It computes publication as
`(retiredBlocks * 1000 / blocksPerSecond + pausedMilliseconds) & 0x7fffffff`,
using integer division. Neither batch count nor the last imported tick supplies
the guest-ms denominator. Raw tick/readers and all 24 ledger bytes remain in
the proof and existing full-state memory comparisons. Reader order is META
ordinal order, including retired instances and reused thread IDs.

Earned-open exposes its admitted clock declaration for producer consistency.
The producer checks that declaration again against the actual saved boundary
clock. Malformed readers, sparse reader arrays, unflushed or mismatched rate
state, active/negative/mismatched ledgers, incompatible source functions,
wall time, external execution modes, startup/time scaling and batch-clock
substitution reject. All 512 MiB, including omitted zero pages, all mutable
globals in actual META order, and all 19 complete canonical host encodings and
every blob remain mandatory after every serializer and before STEP.

The immutable Heroes module SHA is
`065bad1a3c00863aa1ee71a61572cab5eeca871f16863343092e2720b5f358f6`;
the unchanged 2084 map1748 snapshot SHA is
`52fb33a092cd0d7af5000773324dd806e834b45c7533e2208574b2b60abcf687`.
The service ledger publishes 73617976 at1748 and 75092518 at1788:
**1474542 guest ms**, not 4000. The original source/module/media and runtime
library identity is retained through Git source pins; the only maintained
runtime overlays are the owned performance tooling. No snapshot fingerprint
or clock state is rewritten. No foreign CLI hunk is adopted.

The focused native fixture exercises real earned-open, session save/restore,
full512 pre-STEP proof, exact +40 continuation, and real producer configure
with an unchanged earned snapshot. It proves integration only. The existing
service-clock test needed two fixture fixes for the already-published CLI
snippet: declare its absent renderer as null and scope snippet lexical
bindings across repeated execution. Its timing/idle assertions are unchanged.
Tests, actual Heroes restore comparison, source audit and scope closures are
recorded separately in the run; failed diagnostic scopes are preserved and
closed without contacting stale endpoints. Publication outcome and literal
foreign conflicts are in `publication.json`.

Full-window/independent-record/crossing/publication/input/normalQuit/correctness
and native engine receipt gates are unchanged. The real suite still accepts
Heroes2084 as preparation and rejects it as a measurement. A representative
ordinary 8–12-second service-clock endpoint has not been earned. The heavy
original/record capture placement exception is still **PENDING**. No box,
repo/media transfer, WARP capture, game CPU, logical-frame FPS, physical FPS or
quiet-engine benchmark is established here. CPU/FPS and all box fields are
null. The much longer neutral +40 window is a restore diagnostic only.
