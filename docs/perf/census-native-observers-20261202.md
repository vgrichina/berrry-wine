# Native profiling observers and exact symbol decoder — 2026-12-02

T-cdda2617. The maintained collector now observes full linear memory and every
mutable global in every actual replay instance at **both** MARK endpoints.
The decoder reads function names from the exact supplied module and supports
the official SpiderMonkey nightly's optimized native range labels. **Original
SpiderMonkey attribution remains unqualified; the 90-trial cohort was not
launched and there is no shared ranking.** Evidence:
`scratch/runs/20261202-census-native-observers/`.

## Maintained path

`tools/wasm-replay-profile.cjs` creates a lexical WebAssembly facade for its
bundled replay, recording the actual Memory and Instance constructor results.
It neither edits the replay core nor calls guest exports from an observer.
At each endpoint it hashes **every memory word**, checks the actual byte
length, and reads all mutable numeric globals as typed raw words from every
actual instance. The expected arrays must include every instance and every
mutable global in module order, including index and type; omitted, changed
or extra entries fail. Imported globals are explicitly unsupported. Memory
comparison uses WARP's existing two-word full-memory digest, not a bytewise
comparison or a collision-free identity. Immutable declarations do not need
restoration and are not represented as mutable state.

The first observer completes before sampling is enabled. At the final MARK,
the collector disables perf and consumes its ACK **before** allowing the end
observer to scan state. Both actual command/ACK timestamp bounds are retained.
All plain/maps/sampled modes execute the same observers. Whole-process
`wait4` user and system CPU includes compilation, restore, verification and
these observers; it is separate from sampled fixed-window user CPU. The
replay's `now()` returns zero, so its pure/run/import millisecond fields are
explicitly disabled diagnostics, not CPU measurements.

`collect` requires pinned ELF/version/module/log/segment identities, two
endpoint expectations, all crossing counts, run-call count, MARK count and
exact first/last MARKs. It checks final FULL memory verification, a final END
word, no extra segments, no setting/flush/loose replay, and equality of the
END hash and end observer. Original admission continues to use the unchanged
maintained recipe loader's complete grammar/END and producer gates. The final
word check alone is not advertised as a standalone complete grammar audit.
No recorder, run.js, perf-suite, capsule or admission gate was changed.

The maintained Linux x86-64 jitdump v1 decoder validates headers, record
sizes, PID and exact code payload size/hash. A live buffered partial tail is
counted and excluded, never decoded as a complete record. Code moves refuse
rather than silently using stale addresses. SM binding requires the exact
creation site, module SHA, ELF SHA, PID, optimized tier, function index and
executable mapping. Declared function names are checked when present. Only
identical ranges present at both live endpoints are admitted. Trampolines,
other modules and overlapping/ambiguous sample ranges remain residual.
The existing bounded inject/script postprocessor is reused without retries.

`moduleMap` also reads the binary's UTF-8 function-name subsection, rejecting
ambiguous indices and malformed boundaries. It never consults today's source
map for an original capsule. This matters for original internal functions
whose declared name differs from, or has no, export name. Missing names stay
unknown. SM labels without a valid range binding are not converted into Wasm
attribution or heuristically classified as compilation because they contain
`optimized`.

## Tiny and original evidence

The new focused test exercises a two-instance recording with i32, i64 and
negative-zero f64 globals, and writes the last memory word. It verifies both
observers and twelve independent start/end negative cases covering memory,
globals, instances and counts, plus wrong engine, module, range, tier, PID,
creation site, malformed/partial dump and ambiguous-range controls. A private
function-name fixture ensures an internal binary name is decoded. The
post-sudo environment command is checked explicitly. Existing boundary/ACK
and bounded postprocessor tests pass. The final full
`flock /tmp/wine-build.lock bash tools/build.sh` passes. The retained old-source test fails
because the previous collector silently accepts a changed start-memory
expectation.

Both actual native shells passed the generated tiny observer fixture without
CPU measurement on the ops box. An initial metadata-only harness incorrectly
called SM's absent `version()` helper, exited before starting a guest fixture,
and is retained as a closed failure. Offline correction uses `--version`;
a separate fresh scope passed with no leaks. The official SM ELF is
`d76a528c95e06578317209efd0eb41d4ff692d8beb5988c0c2dabb17e0b3c448`,
version `JavaScript-C163.0a1`, Ion. The retained official archive remains
`ce48af3b12cb24f8a7ef1567f2e2b0ee14f5f78c533cd0a7e18af06be2ad1909`.
The maintained decoder also verifies the one primary range in **both actual
live dumps** from the [previous nightly proof](sm-nightly-native-ranges-20261202.md).
That proof is reused; no artificial compilation was added to a measured replay.

The unchanged Pharaoh/Diablo II/MDK2 plan from the
[collector prerequisite](census-profile-completion-20261202.md) passes the
maintained loader. Only Pharaoh was run here, preserving recipe
`61e5971775f7e82e54edc718313597499471ad3df8f15211c67c8db1d05f05e2`,
module `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`
and recording `cb393259a1303c427e6144ead6fcebf631ed681efacb0c80e2ce10fac2ef0fd5`.
Its start-memory expectation is reconstructed offline from the pinned SNAP,
whose next event is the first MARK. Both global expectations come from the
original hash-pinned raw endpoints. The window remains MARKs 8873–8923,
10,000 guest milliseconds, 21 presentation events and four instances.

The first quiet box completed the V8 original with normal termination,
complete FULL replay, all 512 MiB and all 4,323 globals in each of four
instances at both endpoints. Native perf inject/script also succeeded and
retained 478 actual samples. The initial summary assigned no Wasm periods
because the old `moduleMap` omitted embedded internal names. The original
summary and admission stop remain unchanged. After the binary-name decoder
repair, **offline decoding of the same samples** binds 449,348,032 of
479,438,302 leaf periods to Wasm (93.72%). This is one original diagnostic
profile, not five repetitions, a cohort result, a speedup or a shared ranking.
No V8 original was rerun to repair attribution. The quiet V8 ELF is
version 16.1.18 / TurboFan,
`0a349834d177cbda99aa8a0fe740c1ab9383a98532754078536adcd7a23b0930`.

Single-run whole-engine wait4 observations are retained independently:

| Original diagnostic | User µs | System µs | User + system µs |
| --- | ---: | ---: | ---: |
| V8 Pharaoh | 8,175,423 | 783,122 | 8,958,545 |
| SM Pharaoh (symbol qualification refused) | 2,592,353 | 545,717 | 3,138,070 |

These include startup, compilation, restore and both observers/verification;
they are not matched five-repetition controls and do not support an engine
speed comparison. Pure/run/import timing diagnostics were disabled.


The second box ran SpiderMonkey's first original. Both endpoint observers
and FULL replay completed; the native scope exited 0 with null signal and
failure. Admission then refused `missing live start jitdump (buffering is not
absence of support)`. No SM function CPU attribution is claimed. The
collector supplied `IONPERF`/`PERF_SPEW_DIR` to the outer sudo process, but did
not explicitly forward them after sudo's environment boundary. Missing dumps
are consistent with environment sanitization; the actual remote engine
environment was not independently read, so this is not a proven exclusive
cause. The maintained command now places explicit engine environment
assignments **after setpriv**, before the wait4 counter. That repair is
covered offline and still needs a fresh original SM qualification. This
failed scope was not retried, rephrased or contacted through command APIs.

The second result-packaging command failed/UNKNOWN after writing its proof
verdict. The likely packaging issue is the unreadable root-owned perf.data:
admission refused before the collector's normal chmod step. Its failed
command result lacks an exact signal/error receipt, so no definitive command
termination cause is claimed. A separate bounded file-capability retrieval
fetched every known unique output, including raw perf.data, both raw endpoint
observations, maps, stdout/stderr and the partial archive. It proved missing
optional outputs with HTTP 404. No failed command endpoint was polled again.

## Lifecycle and remaining prerequisite

Both boxes had independent finite watchdogs, server TTLs below three hours,
global two-box admission under the shared lock, CPU model/core metadata,
exact engine identities and payload hashes. Only standalone replay helpers,
necessary observer expectations, official engine archive and the original
module/WARP were uploaded. No game media, repository or credentials were
uploaded. No CPU timing was performed on the busy ops box.

| Box | Final state | Expiry UTC | STOP receipt |
| --- | --- | --- | --- |
| `bx_y223b3mc` | archived | 2026-12-02 19:30:50.035 | `stop_3840180b7785a882`, stopped 16:41:47.196 |
| `bx_hx495wbp` | archived | 2026-12-02 19:33:42.238 | `stop_104fd2894c53d46c`, stopped 16:45:02.897 |

All known unique outputs were fetched and hash-verified before STOP; both
archive states were independently verified. DELETE was not required or
attempted. Duplicate local archive parts and extracted native files were
removed only after exact retained-archive recovery checks. Their receipts
preserve paths, sizes, SHA-256 and recovery offsets/members. Disk remained
above the 1.5-GB floor. Git plus the relevant binary diff and owned-file
patches archive the source; evidence stays ignored and `result.json` is last.

The concrete next step is a **fresh** official-nightly original qualification
using the repaired post-sudo environment and both endpoint observers, then
actual native sample attribution on that engine. Only after that succeeds
should the unchanged three-game, two-engine, three-mode, five-repetition
cohort run on a quiet box. This task does not admit that cohort, alter old
UNKNOWN shares, or supply a shared CPU-weighted ranking. No worker, public
deployment, Wine reference run or automatic-review rejection occurred.
