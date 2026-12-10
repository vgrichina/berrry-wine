# MDK2 default startup contract preparation, 2026-12-10 (2684)

**Current blocker: `MDK2-DEFAULT-SERVICE-FRAME-GUARD-2684`.** Fresh ordinary
startup reaches the original fatal video-card modal over the Interplay logo.
No causally supported Win98/OpenGL/QPC defect or production fix was found.
The earlier 476–478 ms guard remains a default service-clock limitation;
this task's ordinary final stored duration is **480 guest ms**, mode 3,
failure count 11, against the unchanged 300 ms threshold. Menu and gameplay
remain unqualified. CPU time and FPS are **null**; these guest-clock values
are API observations, not performance measurements.

Evidence: `scratch/runs/mdk2-startup-contract-20261210T2684/`.
Source at preparation was published main
`9dca6598fe9dbfb8d9b28b0740bb9b7c83d2cfa9`; Node 24.22.1 locked full build
passed, with its wall-budget warning only. Both diagnostic boots actually
compiled `ba27df4c6310d8bab61fce8bf660c3396fb442584f24a4fe64140611f8901410`.
The subsequent ordinary boot actually compiled the shared build after the
laptop's raster update on main `716832148`:
`c470fbc6ded08149477f7d692a65bfcde33cfbbc492c18971862408fdfa0dae8`.
The run retains both modules compressed, source hashes, published runtime
progression and relevant before/after diffs. A second Node 24 locked build
also passes for the ordinary module. Root's snapshot VFS work was not exercised.
Initial documentation incorrectly assigned the first module to every boot;
the actual-compile audit caught this and the correction preserves each scope.

## Fresh ordinary consequence

Three sequential bounded original boots used the maintained `mdk2_demo`
manifest, existing launcher-derived config, default 1,000-block slice budget,
default service 5,000 blocks/s, cooperative scheduling and native software
GPU-stream consumer. No clock/rate, renderer, guest threshold or game-state
override was supplied. `--live-present` supplies presentation observation;
stdin frozen control only steps ordinary execution and requests a PNG/quit.
Compatibility patches were disabled. No game input or historical checkpoint
was used. Guest inspection solely identifies emulator compatibility behavior.

The first 400-batch scope stopped before a window: it is an insufficient
startup bound, not a startup failure. A separate fresh read-only diagnostic
ran 40,000 batches and reached the guard. Its probes disable main uop execution,
so its exact duration must not be substituted for an ordinary-route value.
A third fresh route removed guest probes and API tracing, leaving the ordinary
compiler/uop path active (8,813,634 reported main uop charged blocks). It stopped
at batch 7,600 immediately after 11 observed presentations and the actual
`MessageBox` log. Its reviewed PNG shows the fatal modal over the logo;
final memory independently records 480 ms, mode 3, count 11, cached QPF
1,000,000 Hz and zero idle charge. No modal dismissal/menu/deeper play followed.
All three scopes acknowledged ordinary quit, exited 0, joined both gzip EOFs
and fsyncs, and closed native supervision with no leaks.

## Clock, wait and presentation accounting

The detailed diagnostic reconciles all **87** sampled boundaries: shared
ledger equals the sum of both monotonically increasing native block counters,
with idle milliseconds zero. All **33** QPC outputs equal
`floor((ledgerBlocks - 1) * 1000 / 5000) * 1000`; the probe is one retired
return block after each counter read. All eleven frame differences equal the
original stored durations and exceed 300 ms. The final diagnostic frame is
478 ms: 477 before SwapBuffers plus 1 across SwapBuffers, charging 2,378 main
and 12 sibling blocks (2,390 total). Even its main work alone costs 475.6 ms
under the documented abstract CPU policy. There is no necessary sibling,
idle, vblank or frame-wait explanation for crossing 300 ms.

Eleven native software consumer completions and owned 640×480 presenter
layers occur before the respective ending QPC reads (PRESENT sequences
10,33,40,47,54,61,68,75,82,89,96). GPS reports zero declines/readbacks.
`glPopMatrix`, not `glFinish`, is the pre-swap thunk identified by the original
loader. The QPF cache and public handler are both 1 MHz. The original loop
measures update/resource/Lua work plus presentation; it is not an isolated
GPU benchmark. This evidence supports no new lifecycle or QPC-units repair.

The copied diagnostic observer has an unused, misleading field named
`frequency`: it samples the reused QPC scratch at `0x4b7df0`. That field is
explicitly **invalid as frequency** and excluded from accounting. The actual
frequency observation is the original cached double at `0x4b8818` in the
ordinary run. Raw observer CPU counters are not used as benchmark results.

## Media, verification and limits

All 29 current EXE/config/manifest/payload files were hashed before execution
and remained identical afterwards; every manifest companion size matches.
The original main EXE matches documented SHA-256
`b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1`;
the existing 88-byte config matches
`87261f003683d21f366e28e3c37c89d85804e69daaa2348b17da15bfe8e902ba`.
The authenticated installer and prior complete extraction comparison are absent
locally, so this task does not claim a fresh full installed-payload comparison
against source media. It records current complete registration hashes and the
known original anchors, preserving all media. A setup preflight initially
omitted the separately registered EXE from the companion list; it failed before
launch and was corrected without media writes.

Focused existing regressions pass: `test-performance-counter.js`,
`test-service-clock-wat-ticks.js`, `test-service-clock.js` (including nested
and idle controls), and `test-qpc-spin-park.js` (19 checks). The run-local
accounting/closure/media checks pass. No runtime source was changed, so no
new regression pretending to establish a fix was added. Default startup
remains blocked by the abstract CPU policy; calibration belongs to its owner.

No capture chain, checkpoint, perf run, seal, box, worker or deployment was
created. Box ID/state/expiry/create/stop receipt are all null. All execution
used weighted emulator locks; focused tests reserved two slots. Free disk
remained above 16 GB. Publication and public CI observation are recorded in
the run; queued CI is not a green result.
