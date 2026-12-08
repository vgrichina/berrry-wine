# Heroes III native-engine CPU and DirectDraw integration, 2008

The missing maintained path is implemented and component-tested. An authentic
Heroes III perf-suite measurement has **not yet been produced**. The latest
original full-state capture stopped at its bound, so it has no complete-window,
replay, CPU or frame-rate credit. No benchmark box has been created. This note
records implementation and recovery state; it is not a measurement recipe.

This is Windows 98 emulator compatibility and performance engineering. Existing
Heroes III adventure-map activity supplies fixed representative work; guest
input and tracing do not target the real user's input or any external system.
No extra day, battle or checkpoint was pursued for its own sake.

## Native process accounting

The segmented-gzip Node transport now starts a separate wait4 counter whose
immediate child is the actual native ELF engine. The counter covers every engine
thread through startup, JavaScript/Wasm compilation, restore, tier-up, complete
replay verification and exit. Node's decompression, transport and CPU are outside
that measured child. Both raw USER and SYS microseconds are retained, and the
selected benchmark metric is explicitly user+system.

The executable is resolved and hashed before launch; shell wrappers are refused.
An independent /proc task-children observer checks the counter/engine PID,
start token, executable identity and observed descendants. Identity drift,
observed descendants, failed termination, remaining process groups, missing
observations, protocol failures and undrained stdout/stderr reject the sample.
This custody is a sampled observer, not a claim of kernel-complete descendant
tracing. The fixed generated replay program does not launch child processes.
The old transport-host-and-native-shell counters cannot be relabeled or admitted
as engine-process counters.

## Full-state and display qualification

Original, recording and every measured repetition retain full 512 MB endpoint
hashes, every mutable global of every actual instance (including retired and
reused cooperative-thread identities), all 19 host serializer JSON values and
every blob, exact input coverage, ordered crossings and the complete window.
Input arguments are coerced before the coverage scan. Normal completion also
requires balanced input and either actual guest ExitProcess or an authenticated
scheduled CLI stop after the window; signal/max-bound closure is refused.

An explicit new crossing encoding reduces serialization cost without accepting
sampled memory. Every 64 KB bank is compared in full at every crossing; its full
SHA-256 is cached only while all bytes remain equal. The root hashes the ordered
bank hashes and geometry. Original input coverage consumes the same immutable
bank scan, with a checked synchronous lease. Endpoints still have the ordinary
flat full-memory hash. The all-global vector has ordered typed descriptors and
instance ordinals. A generated Wasm reader freshly reads every integer global
into private memory; floating-point globals retain the established raw-word
codec. No helper writes guest memory or guest globals. Older crossing grammars
remain separate and are not historically recertified.

Heroes uses an authenticated DirectDraw adapter: actual canonical renderer
participation, fresh DirectDraw pixels/fallback copy and a completed compositor
publication are required. MARKs, input counts, restored canvases, GDI-only work
and snapshots cannot mint a DirectDraw presentation. Output dimensions and
pixel hashes remain bound to the publication chain. Logical-game and physical
frame counts are not inferred. Frozen GDI-audit and LF2 recorder/blit files were
not edited.

Per coordinator directive, the generic observer/consumer also selects the
independently committed D3DIM adapter 61a73df0e. Its protocol, live capability and
completed-publication denominator remain distinct from DirectDraw. An actual
acceptance-to-publication integration fixture passes; this does not promote the
other worker's historical or short Diablo diagnostic to full qualification.

## Source and artifacts

The published base is e8b3ba212c003c4113d999b53966e339eb7d2494. Its compiler-only
module is 2,706,932 bytes, SHA-256
fa36c99757de8a3e6033d1a9cce697d3e595d56f02a320d6336483568513a96c.
A fresh compatible Day-1 map seed was earned ordinarily at batch 4700:
current-e8-seed.wasnap, SHA-256
7b6f4bd7a98de029278edbcdcae872f32453debef9baa647db735ab299a291bf.
No incompatible 1992/1815 save or cc97 recipe was restored, rewritten or treated
as equivalent.

Sources were served from exact Git blobs by the existing immutable loader;
foreign worktree changes were excluded. The next tested inventory pins own
committed instrumentation through de77dcf3c2dd4822fb3b264d1654cae1960338c2,
independent adapter 61a73df0e, and test/run.js blob
37653e118d13261185e3bc60c3e7e16c181fe47d containing exactly two owned CLI hooks
against published e8. Those two caller insertions remain uncommitted in the
shared file; its foreign bytes were not adopted. source-inventory-next.json and
next-runtime.json describe that candidate, not an actual new capture.

The latest actual failed capture remains pinned separately to instrumentation
7bde72081. It attempted ordinary batches 4700..4800 at 100 ms virtual steps,
reached only batch 4709 before its 115-second bound, and refused complete-window
qualification. Its scope was joined. Earlier rejected/failed captures and the
one-batch clock-jump diagnostic remain literal, with no performance credit;
workload-selection.json belongs to that historical diagnostic, not this window.

Evidence is scratch/runs/heroes3-native-engine-cpu-and-directdraw-perf-integration-20261208T2008/.
Exact duplicate owned module files are symlink references listed in
module-references.json. Four selected PNGs and unique retained snapshot inputs
remain; unneeded owned image temporaries were removed with hashes/reasons.
No source-tree copies, foreign evidence removal or /dev/shm scratch were used.

## Validation and unfinished gates

Focused tests passed: native accounting positive/negative ELF/custody/counter
cases; actual DirectDraw and fallback publication plus GDI/snapshot/forgery
negatives; 107 original-observer checks; 64 full-state bank/global checks,
including the complete serialized segmented-gzip replay program against an
independent eager oracle; 74 endpoint-consumer checks; 31 suite checks; benchmark
metric/lifecycle/cleanup cases; seven actual CLI Quit cases; 43 independent
D3DIM adapter checks and six generic D3DIM integration checks. The native-shell
program fixture runs for correctness in Node 24, not as d8/SpiderMonkey game
performance. Locked full tools/build.sh passed before every code commit, most
recently d3dim-integration-build.log.

Own implementation commits are 2d2781de0, efd9c1819, 4293d0cd5, 451dd77d2,
b9629de8f, ab268829d, d1c7bb576, 0cd0d4bf2, d7b8d69d9, 8bc8e8dc2,
7bde72081, 4b1d80f4f and de77dcf3c. Every immediate strict-SSH pull refused
unrelated WIP in lib/gpu-stream-webgl.js, lib/host-audio.js,
lib/host-imports.js and tools/snapshot-coverage.json. Push was not attempted;
there was no stash, reset, bypass or foreign conflict resolution. These commits
are local, not published-current-main performance evidence.

The coordinator's 03:48 UTC directive prohibits another full original/recording
capture on the ops box. The owner's benchmark-box policy permits only replay
module/snapshot/WARP/tools and forbids repo/game-media transfer. A real original
capture needs pinned runtime source and registered Heroes media. A narrow
capture-only temporary-box exception was therefore requested explicitly and is
still pending. No elapsed time or coordinator message was treated as approval,
and no prohibited transfer or box allocation occurred.

After an authorized qualified capture, the prepared benchmark manifest batches
five repetitions of each actual d8/SpiderMonkey engine with user+system CPU.
Every repetition must pass full-state replay and process custody. Results must
report CPU per authentic DirectDraw presentation and guest second, guest-time
presentation rate and explicitly CPU-derived throughput; physical FPS remains
unknown unless measured. Only after retrieving and verifying unique small
results may the owned box be stopped/archived by its finite cleanup watchdog.
At this revision all CPU/rate fields, box ID/state/expiry and stop receipt are
null. The requested real suite entry and quiet medians remain unfinished.
