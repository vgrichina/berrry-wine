# Caesar III ACTIVE2320: measured full-capture cost (2388)

Run `scratch/runs/caesar3-active-window-full-capture-and-cross-engine-replay-20261208T2388/`
does **not** finish the runnable WARP entry. A real original full-state capture
started from the accepted seed and stopped on its measured-cost guard after
batches **3399..3401**, before loop top 3402. There is no independent recording,
complete WARP, d8 receipt, or SpiderMonkey receipt. No unchanged timeout retry
or readiness promotion followed.

The exact three-batch segment completed **3 authentic DirectDraw publications**,
**120,149 guest ms**, and **3,420 crossing-state events**. Its native prepared
interval consumed **48,181.424 ms USER + 152.042 ms SYS**, with 47.928952 seconds
elapsed. Full-memory scan methods accounted for **45,972.886 ms USER+SYS**, or
**95.1161%** of segment CPU. A linear extrapolation of these three batches is
4,601.179 seconds (76.69 minutes) for the original pass alone, versus this
production path's finite 900-second bound. This is an estimate, not a measured
full-window duration; independent recording and replay would add work. The
diagnostic explicitly exits zero after retaining its partial proof; that is
not a completed original observation or a native guest exit.

The observer visited the full **512 MiB including zeros**, freshly read all
**4,466 mutable globals in each of two actual instances**, and retained all
**19 canonical host-part hashes** at the stopping boundary. Evidence includes
the pre-serialization count/clock/USER rows, ordered partial crossing SHA,
partial input-coverage SHA, full initial restore proof, original start snapshot,
and authentic partial publication ledger. The existing committed full-state,
packed-global, and fused-scan improvements were used unchanged. No dirty
tracker, guest patch, clock substitution, forced redraw, snapshot remap, or
foreign WIP was adopted.

Five fresh ordinary prepared runs also completed exactly the accepted
**3399..3687** twelve-pan input window, with **100 presentations** over
**11,534.664 guest seconds**. Every start/end chunk (23 per endpoint) matches
ACTIVE2320. A separate complete publication capture matches all 100 accepted
events, pixels, terrain measurements, and chains. No deeper city play occurred.

| Prepared-window statistic | Fresh 2388 result |
|---|---:|
| Actual middle USER, repetition 3 | 5,901.574 ms |
| SYS from that same repetition | 63.888 ms |
| USER range | 3,617.593..5,973.354 ms |
| USER ms per presentation | 59.01574 |
| fps = guestFps = 100 / 11534.664 | 0.008669519979082182 |

All five USER/SYS receipts and raw pre-serialization counters are retained.
USER samples are 5,973.354, 3,617.593, 5,901.574, 5,911.903, and 3,915.897 ms.
These are native Node process CPU deltas over the prepared runtime window;
compile, restore, endpoint serialization, and verifier CPU are excluded.
They are not native WARP whole-process measurements. The prior2320 median
5,415.715 ms / 54.15715 ms per presentation remains separately attributed
historical evidence. No speedup is inferred from these cohorts.

Source remains published `2fb6bad8e929b5d0aaeb50d9fe3e2fe6f6829104`, with the
retained compiler provenance `6d5fa61471d9c3bf72916e035709c1a59647fabb`:

- Canonical module: `7c3d1f98135c50a5fdd281a0b35d48eff91c3f90f3df2e8d4fe499c9cb405436`.
- Actual snapshot twin: `26660eeea221585c32079ae63e220beb271fc6fe7ed2a8a46318cddc50a76e7c`.
- Helpers frozen from Git at `cf6404578450ba5653988e4ac049303ac7ce3ea9`;
  individual hashes and recovery blobs are recorded in the run.
- Exact Node 24.22.1 / V8 13.6.233.17-node.58 executable hash matches2320.
  Quiet box hardware was AMD EPYC, four logical CPUs; full lscpu and binary
  hashes are retained. The only CLI integration adds post-window quit callbacks;
  its explicit patch and complete actual source manifest are retained.

The partial original uses the maintained standard DirectDraw ledger. The
accepted2320 and fresh full-window publication capture use the extended terrain
ledger. Their raw chains differ by schema; each chain was independently checked,
and their common publication identity/pixel/copy fields match exactly. A first
validator incorrectly expected those different schemas to have equal raw chains;
its failed log is retained, and the corrected validator passed **74 checks**
both remotely and on the retrieved evidence. Two pre-guest dependency setup
failures and a local Node20 zstd-reader failure are retained separately; Node24
completed the local validation. No failed scope supplied a timing sample.

The ACTIVE100 count gate passes. The legacy 8..12-second gate and the rate
alternative fail and remain caveats. Service-clock 5000 blocks/sec produces
abstract guest seconds, not physical monitor FPS. `fps` is never CPU reciprocal.
The numeric, explicitly non-runnable entry is
`scratch/perf-suite/caesar3_demo/unique2388/performance.json`.

All seven native run scopes closed with exit zero, no signal, no leaks, and
absent native root PIDs. Before archive, **71 files** passed SHA-256 retrieval
verification/fsync and **284 actual source files** matched frozen pins. Repeated
endpoint saves and duplicate modules were removed with hashes and shared
recovery references; one inspected PNG and the unique original start remain.
No emulator/tool code changed, so a new full build was unnecessary.

Owned box `bx_ra7jt58e` is **archived**; stop
`stop_065aee0d4d1ed5a6` completed normally at
`2026-12-08T20:45:53.892Z`. Its assigned expiry was
`2026-12-08T23:36:02.452Z`. Runtime/media/transports were removed after verified
retrieval. The independent watchdog was disarmed after completed archive.
The run's final `result.json` records publication outcome and cleanup.
