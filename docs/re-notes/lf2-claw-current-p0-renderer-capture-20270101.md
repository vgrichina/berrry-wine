# LF2 and Captain Claw: current P0 renderer and busy-capture preparation

Run: `scratch/runs/P1-lf2-claw-current-p0-renderer-capture-20270101T1915/`.

Preparation uses current P0 `P0-after-apps-upstream-20270101T1905`, published
`7b094f75932e42d4f7df452239fb2759546d8590`: normal locked FULL53 and nine
focused checks passed without skips. The current schema is read through
`compilerInputs.files`, `canonicalInputs.files`, `runtimeInputs.files`,
`snapshotInputs.files` and `artifacts`; no old `inputs`/`canonical` schema or
historical 1122 acceptance is substituted. Actual bytes of all 169 compiler,
196 canonical, 302 runtime and 46 snapshot-source rows were checked.

This task is Windows 98 emulator compatibility and performance engineering.
Game operation uses ordinary emulated keyboard, mouse and DirectInput controls.
Each full PNG must be personally viewed, then explicitly reviewed in a separate
command before dependent input or saving. No guest-memory patch, snapshot mask,
refusal hunting or failed-scope retry is authorized. The batch closes on any
failure. A checkpoint save-exit is a CLI stop, not ordinary guest Quit.

Current P0 base module SHA-256 is
`85a7f90ed9a6860cf00eaf607431248415f05674bee1f16aebdb29e9b22e36bd`;
facts SHA-256 is
`b13d5e6e00c06e8c38ad7759f1ffe4dd2c8c769cccf7cbfa2a1ba55bb779f908`.
The maintained `tools/wasm-replay.js prep --snapshot` command generated a fresh
snapshot twin directly from that actual current base. It validates as WebAssembly,
exactly matches the current maintained `prepareModuleBytes` transformation,
and has SHA-256
`988baee54ed009a6c31d441a2fcc94f70c97e4500e9751fcb2e9937b60f56081`.
The base/facts also match the historical bytes; this equality is explicit
provenance, not permission to load an old game save. Maintained authored
format, session-preflight and global-observation tests passed under Node 24.18.1.
The snapshot-source fingerprint alone approves no twin or saved state.

The tested genuine pngjs 7.0.0 package-manifest/LICENSE closure is retained.
Actual maintained canvas, raster and Win98Renderer construction, repaint,
offscreen drawing, PNG encode/decode and pixel checks passed locally and in a
fresh dependency-only isolated stage. This preparation proves no remote renderer
or game readiness. Frozen Node 24 renderer proof on the assigned remote host
remains mandatory before the first guest.

Sixteen actual local child scopes passed with recorded normal joins, pipe EOFs
and fsync. Seventeen actual synthetic caller/failure/watchdog cases also passed,
including verifier A/C/R failure propagation, record/review/refusal failures,
HTTP/UNKNOWN/truncated/throwing transport responses and independent finite
watchdog/owner-loss controls. Synthetic outputs earn no snapshot, WARP or CPU
measurement. The frozen source/media/module inventory contains 1,021 rows.

The exact proposed local handle is this run's `capture-job/handle.json`.
API cwd must be `lf2-perf-1915/repository`; absolute process cwd must be
`/home/user/lf2-perf-1915/repository`. Root's explicit path agreement, actual
prearm and watcher must match before grantLAST. Mismatches are refused before
metadata/start API. No alias, late repair or inherited phase authority applies.

The intended result is two genuine busy snapshots with maintained exact
200-batch verification and qualified WARP windows. A separate quiet host may
be requested only after both windows qualify and twenty interleaved samples
are queued: five per game and engine. The metric is whole engine-process
user+system CPU, including compile, restore, tier-up and verification. No
performance claim follows from preparation or wall-clock timing.

The closed 1840/1825 predecessors are read-only and hash-pinned. Their source
refusal and interrupted scopes remain closed; the denied temporary cleanup is
untouched. No production code, guard, game asset or existing save was changed.

Root supplied the exact path agreement at 19:16:47. The renderer/handoff test
passed against it, including wrong-handle/absolute-cwd refusal controls. The
actual real-TTY prearm 3385993/start 265715820 waited without API activity.
Two initial local finalizers failed before any request/API: an invented transport-receipt name,
then a cross-VM prototype comparison of byte-identical metadata. Both failures
are retained. The successful distinct finalizer consumes the actual transport
receipt and verifies the already-written entries byte-for-byte; no frozen
runtime entry, guard, grant or source pin changed.

Root closed this attempt at 19:26:30 with
`CLOSE_CURRENT_LOCAL_PREPARATION_ONLY_REPORT_AND_STOP`: its two owned hosts
were assigned SimCity failure closure and the earlier-ready Cave task. No
capture host, stage grant or capture grant was supplied. The frozen cache-root
contract, runtime entries and task clocks were preserved.

The exact waiting prearm was deliberately retired with SIGTERM and verified
absent. Tool session 16206 ended with exit 1 and empty output; the tool exposes
no signal field. This intentional local retirement supplies no normal runtime
join. No remote endpoint or box cleanup was needed. Host binding, stage/capture
attempts and handles remained absent.

The isolated dependency fixture's 34 duplicate inputs were released only after
verifying hash-exact recovery from pinned originals. Unique PNG/proof/process
receipts and recovery maps remain. The fresh current 1915 missing-manifest
temporary fixture was similarly released after verifying all 23 files; the
historical denied cleanup was untouched.

Actual frozen remote renderer, busy game snapshots, verified WARP windows and
CPU samples are all **UNRUN**. Assigned and created box ID, state, expiry,
creation/delete times and both stop receipts are null. No quiet host or
performance claim was earned. The requested busy capture and quiet CPU result
remain unfulfilled; this is a host-availability shortfall, not an emulator
defect or performance regression.

The report is the only tracked change. Actual local receipts, current Git and
relevant binary/source identities, owned helper/document patches, preservation
checks and recovery recipes live in the run. No fresh full build, production
source change or deployment is claimed. Publication receipts precede
`result.json`, which is written last; ownership is then released and the
single-task worker stops.
