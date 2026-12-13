# SimGolf corrected startup terminal investigation — 2026-12-13 (4844)

**The startup terminal did not reproduce. The course remained black; no tee or
production fix is claimed.** One newly authorized original ran after selection
checks, then stopped normally. Evidence is in ignored run
`scratch/runs/simgolf-corrected-startup-terminal-20261213T4844/`.

This is Windows98 emulator compatibility work under the
[EA/local-only restrictions](simgolf-demo.md). It follows
[4832's selector correction and authored controls](simgolf-startup-terminal-provenance-20261213.md).
No original disassembly, private RAM/stack/opcode reads, asset decoding,
patching, guest writes, save/import, installation, external game network or
settings substitution occurred. Other owners and frozen actions were preserved.

## Selection before execution

The new run-only helper exports an explicit five-entry registry:
`control-return`, `control-child`, `control-exit`, `control-off`, and `original`.
Unknown, malformed and stale `shaped` selectors throw; none falls back to the
original. The same resolved record controls fixture construction, server media
admission and browser app selection. Before `launchApp`, the page asserts the
actual selected app, executable, files and `localFileManifest` against that
record. The original resolves to `simgolf_demo` and the existing installed
`golf.exe` plus original browser manifest; authored modes resolve to the
single generated `authored4764` PE without a manifest.

Tests exercise the actual exported selector for all five modes and fourteen
malformed values, reject sixteen authored requests for SimGolf media/manifest
paths, and compare the original record with the actual app registry. The
run-only server rejects SimGolf paths in authored scopes. One compact actual
Worker control verifies selected `authored4764`, zero served original media or
manifest, ordinary RET computing target zero, PID1000/TID1/endpoint1/slot0,
and normal terminal cleanup. No cooperative fallback occurred.

The `terminal-observer.js` and Worker binding are byte-identical to 4832.
Its actual authored return, secondary ExitThread(37) while main remains live,
explicit main ExitProcess(23), and default-off controls are reused, excluding
the mistaken original and cooperative fallback. A compact binding test again
passes identity, receiver/argument/result forwarding, cap and terminal reserve.
No broad qualification suite or new production diagnostic was added.

## One current published original

The original used published `1ce12b2970e7e9c4fa08624cc4bdc22f0d29f08f`,
canonically compiled under Node24.18.1 from all 160 pinned inputs. The retained
2,808,875-byte module is SHA-256
`4d4741d7441ebf0e319ebcee79125e03350ee5b811cd25ac8e0c2b00120987b6`.
The preceding compact control used published `bbcbff4fd` and module
`9b483278…`; publication of the unrelated placement change preceded the
original's repin. No source was changed or restored for either build. Served
Git, observed Worker and module hashes, all 1,763 original media files and the
manifest pass final checks. This is a canonical compiler-only build, not a
fresh locked full-build claim; the absent optional region-layout warning is
retained.

Ordinary Worker, `defaultViewport:null`, 512 MiB memory, running AudioContext,
deadline clock, default renderer/mapping and fresh private profile/run VFS were
preserved. The WebGL request followed its ordinary software fallback. Runtime
readiness was polled; no blind 45-second wait or authored-return assertion was
applied to the original. The bounded computed terminal observer was installed
before startup. Public failures and optional missing-file requests are retained
in `scalar-analysis.json`; no replacement files were supplied.

The original advanced from loading to **Ravenwood Farms MC, March 2001** with
120,000 cash. Full-page `original/after-2.png` and `original/after-4.png` show
the black course area, including its whole visible extent, with updating UI.
The later capture shows the Build Course palette and tutorial without any
controller guest input; their cause is not established. Trusted input records
are empty; controller actions are four scalar/capture samples only. There was
no welcome key, Build Course click, Tees click or placement. The black-course
branch therefore closes with zero placement clicks.

No public ProgramExited/fatal terminal was observed before the requested normal
Stop. Pre-Stop host state retains one live root host, PID1000/endpoint1, and all
three live Workers are retained with actual real TIDs1/2/3, endpoints1/2/3 and
slots0/1/2. Endpoint1 is process-main; endpoints2/3 are secondary threads in the
same PID. Host scheduler slot identifiers are not substituted for real TIDs.
The terminal/closing observer and raw final state were saved before Stop;
there was no contact after closure.

This does not identify 4820's historical computed transfer, source, PID/TID,
endpoint role or an ExitProcess receipt. Its EAX260 remains a register value,
not an exit code or intent. Main-return versus secondary-return behavior on
real Win98 remains outside this evidence; reference4614 is still pending and
was neither guessed nor requested again. No global RET, exit or cancellation
semantics were changed.

## Bounded late rendering observation and limits

After the whole course appeared black, an attached finite scalar observer used
only existing `render_observe_configure`, whole-image ROI, computed field and
GL metric exports. Three samples per live endpoint, 250 ms apart, plus one
closing sample per endpoint were retained. No guest buffer or stack reads,
public API replay, new course, reroll or second original occurred.

One late main sample records a full 800×600 GDI conversion: 480,000 stores,
38,016 nonblack, source surface4259847 to published window surface6356993,
with the public presentation identifying that window's 32-bit backing surface.
The remaining UI can account for nonblack conversion output; this is not proof
of nonblack terrain. Later computed stores also reach GL bitmap4259848 during
palette/UI updates. Lifetime GL metrics show 5,187 submitted triangles, 880
clipped and 61 culled. The late arm observes no new triangle raster stores in
its short window; it missed initial terrain generation and cannot establish
what the initial terrain/cache contained or why the course is black.

The unchanged terminal observer retains at most 64 rows per endpoint plus a
reserved terminal report. Endpoint2 had 784,507 suppressed records by closing;
endpoints1/3 retained six each with no suppression at that sample. Saturation
cannot prove absence of ExitProcess/Thread, GetExitCode or wait events. Its
eight-entry source-cursor map can evict exact sources; missing computed sources
remain UNKNOWN. No historical source was reconstructed from a preceding block.
Different courses and source revisions are not a matched A/B. No emulator
cause was reproduced sufficiently to justify a production fix or postfix run.

## Closure and checks

Selector, compact actual Worker, unchanged observer binding, LoadPE entry and
`check-load-pe-callers` checks pass. No tracked code changed; no new regression,
reversion, full-build or performance claim is made. Two browser scopes and two
finite attached-observer native scopes exit0 with no recorded signal/leak.
Both browsers acknowledge Stop memory release, Chrome exit0/both EOFs,
controller inherited both EOFs, closed server and removed profile. All 66
recorded runtime PIDs are absent. Separate native-descriptor EOF and individual
render/audio ACKs remain null. The finite board watcher is separately closed.
No Boat box was created: ID/state/expiry/create/delete/stop receipt are null.
Evidence is sealed and `result.json` written last; CI remains unverified.

Auxiliary limit: the watcher wrapper reported 143 without a child terminal
receipt; both watcher PIDs are verified absent. The stopfile was requested,
but signal sender and orderly watcher termination are unknown. This is separate
from the original's clean exit0/Stop ACK, not primary cancellation. The initial
final-audit missing-receipt failure is retained, and no clean receipt was invented.
