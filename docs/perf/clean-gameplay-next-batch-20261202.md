# Next clean original gameplay quiet batch, 2026-12-02

Task T-797f7d86. Evidence: `scratch/runs/20261202-bench-clean-gameplay-next/`.
This batch measures fixed work from three newly released original game captures
for the Windows 98 WebAssembly emulator. It does not repeat the preceding
Claw, TR2, Cave Story or Elasto batch and makes no optimization comparison.

The batch froze at **13:10:40 UTC**, after Disciples II released. Heroes III
was excluded because the maintained loader refused `producer first segment
mismatch`; its metadata was not rewritten or its checks bypassed. No rejected
DirectX `e5fa6a0d` or historical `c343bec4`, `08c54b76`, `c7d901`, `57a92`
module/capsule was executed or requalified. Route history was not executed.

The subsequent loader repair `b7063cdad` (evidence
`scratch/runs/20261202-heroes3-capture-path-fix/`) compares resolved replay
identities using recipe-relative and capture-relative bases and verifies
producer SHA-256 and optional size metadata against actual files. Its synthetic
regression fails on the previous loader; 109 focused checks and the full locked
build pass. No recorder, host, WAT or producer evidence was edited.

Post-publication validation of the unchanged Heroes III recipe
`cd02cd4c9cb5a6e95ecbb855fe8ea948531272ca10801b71341c07ec40347150`
passes `loadRecipe` and the corrected replay identity check: both paths name
the same 97,882,120-byte file, SHA-256
`865df54478ca780bf96e831383ecdc8786eb9fd87c4e33eb36443ca24272dd27`.
`projectCapture` then refuses **`unique pinned producer receipt required:
correctness.json`**; the released pinned filename is `window-correctness.json`.
That validation stopped before the FULL/count/END/boundary checks. The later
strict window-producer projection is recorded in
`scratch/runs/20261202-heroes3-receipt-projection/`. It recognizes one complete
`window-*` receipt family and rejects mixed or duplicate receipt families.
It statically walks the exact recorded module's typed WARP crossings to derive
stack closure, SNAP instance/global identities, per-instance counts/getter
returns, run calls, contiguous MARKs, FULL hash and END at exact segment EOF.
The compact audit must match those derived values and every segment identity.
No module is instantiated by the projection.

Boundary projection additionally requires hash-pinned raw global records for
every actual instance at both boundaries, the original strict all-global
comparison receipt, snapshot instance identities, the original CLI boundary
lines and mutually agreeing clock/presentation ledgers. Missing, unknown or
conflicting values are refused. Synthetic one- and two-segment positives and
negative grammar/global/receipt/clock/presentation fixtures pass, alongside
109 focused test entries and the full locked build.

The unchanged Heroes III capture passes the new static raw WARP/audit checks,
then refuses **`unique pinned producer receipt required:
window.warp.globals.jsonl`**. The file exists (2,316,033 bytes, SHA-256
`43dc5926836ea3bf5f90b72e1f49a477892134ecc58b18e087ca5234dbcdcbb5`)
and the original run's external `artifact-manifest.json` binds it. However,
the immutable recipe/capture log chain does not reference that raw file or
the external manifest. Its pinned `window-all-globals.json` contains only
PASS, boundary batches, instance counts and global counts, without the raw
values or a raw-file digest. A count-only receipt cannot supply the absent
binding. The loader does not infer a path outside its artifact confinement or
adopt an adjacent unpinned file. No receipt was renamed, repinned or rewritten;
all 112 capsule files retain their original SHA-256 identities. The remaining
boundary/global admission gates were not reached for this original capture.

Heroes III remains **not admitted or queued**. Its declared 4700–4800 window is
10,000 guest ms, 299 run calls and nine presentations of edge-pan only; it
does not establish hero walking. No guest or replay engine ran, no CPU timing
was taken and no benchmark box was created for this repair. The completed
three-game batch below is unchanged.

| Capture | WARP batch window | Actual guest ms | All-instance presentations | Guest run calls | MARKs |
|---|---|---:|---:|---:|---:|
| Caesar III city simulation/housing | 7400–7450 | 10,000 | 41 | 242 | 51 |
| Deus Ex training retreat | 2340–2390 | 9,825 | 21 | 313 | 51 |
| Disciples II leader movement | 2829–3429 | 10,000 | 300 | 4,172 | 601 |

Caesar III's original route demonstrated pause/resume, housing expenditure,
occupied tents, population and calendar changes. Deus Ex demonstrated the
unlocked door, inventory open/close and retreat. Disciples II demonstrated
leader displacement with Move 20/20 to 16/20. These are bounded producer-reviewed
windows, with no level-completion or continuous steady-state FPS claim.
MARKs and run calls are not frame counts. Logical game frames and achieved
browser FPS remain unknown (`null`).

The independently audited canonical recipe SHA-256 values are:

| Game | Immutable recipe SHA-256 |
|---|---|
| Caesar III | `8947b104b20c1a814f63507293724ffb7906cf9b3e6a2e09c01081abd5112f10` |
| Deus Ex | `0d839e519d2d2504102fdbf7ab0da879f56750281fedf197dd3f76e43442e3b3` |
| Disciples II | `9a48246557f3c5fbb5901de7a89545854b7f8b2c07bc1ade5717150b13913c22` |

The advertised Caesar/Deus root `quiet-batch-queue.json` paths do not exist.
The audit uses the exact released author queues, respectively
`20261202-caesar3-clean-record/final/quietqueue.json` and
`scratch/perf-suite/deusex_demo/clean-20261202/quiet-queue.json`.
Disciples uses `20261202-disciples2-clean-record/final/quiet-batch-queue.json`.
All queue work/module/recipe identities agree with maintained `loadRecipe`
and `projectCapture`. No producer artifact was changed.

`input-audit.json` binds each producer's release/result, actual host-read and
module-compilation journals, 152 compiler inputs, original media pins,
strict FULL result and 4,323 mutable globals in every instance at both
boundaries. Original media were checked in place (114 Caesar, 112 Deus Ex,
128 Disciples pins); none were fetched or copied. Original clock and
all-instance presentation ledgers supply the denominators above.

All three original named bases are SHA-256
`9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d`;
the exact executed snapshot twins are
`390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625`.
Compiler fingerprint is
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.
Actual and committed DirectX inputs are
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
Producer source admission is anchored at `cc97c8c007fd084bf04f82b7924aa08f9f35c229`
with retained source patches; Caesar's canonical recipe separately retains its
`0098700473cfc08661652c13661f7728ac1dcc9c` packaging anchor. Both are preserved,
without relabeling source identities. Producer recovery recipes and actual read
journals remain in their released run directories.

A fresh named current-main compile in this task separately verifies all actual
source reads against before/after hashes. Its artifact is retained for admission;
replays consume the unchanged exact recorded twins. No cross-build module
substitution or equivalence claim is made. `postcompile-input-match.json`
also proves all 152 compiler-input hashes and the compiler fingerprint in
each producer's retained facts exactly match this task's fresh compile.

The maintained `bench-box.js` minimum batch size changes from four to three
at the owner's request, after explicit coordination with the uop worker.
The regression accepts three distinct reviewed captures and rejects two.
Strict FULL memory/hash/count/schema checks, native exit and independent
custody requirements are unchanged. The optimization worker's distinct
six-arm contract and files are untouched. The runner is pinned throughout
this batch; shared capacity/lease locks admit at most two running
`wine-bench-*` boxes, including unresolved reservations.

The maintained runner starts an independent detached watchdog before CREATE,
uses a finite three-hour hard lease and shorter server TTL, pins every uploaded
input, and runs each repetition serially. Only wasm/wasnap/WARP segments and
standalone replay JavaScript are uploaded. The pinned native wait4 counter is
compiled remotely from source supplied through its orchestration command.
No game media, repository or credentials are transferred. No timing is taken
on the shared ops host.

Whole-engine user CPU and user+system CPU include startup, compilation,
restore, tier-up and FULL verification across all engine threads. Every
sample has an exact native ELF identity, independent `/proc` start-token
custody observations, no descendants, no leak and unchanged executable/counter
hashes. Custody uses polling, not a kernel fork/exit journal. Medians use five
accepted observations for each game on each engine; separate component medians
need not sum to the median total.

`pureMs` measures guest run exports minus host imports and excludes startup,
compile and restore. `guestMs / pureMs` is a diagnostic speed ratio;
`1000 * presentations / pureMs` is a diagnostic presentation ceiling. CPU
normalizations use the same actual guest time and presentation ledger.
All rates are ceilings, never achieved browser FPS.

**30/30 samples accepted:** five on each engine per game. Every native scope
exited 0 with exact recorded/replayed FULL hashes, counts, run calls and MARK
bounds. No settings, flush, loose mismatches or failed-sample replacement.
The author independently revalidated every raw receipt and all five retained
perf-suite aggregate sets. Every sample and its progress row was durable
locally before the verified box stop.

| Game | Engine | User CPU ms | Total CPU ms | Total ms/guest s | Total ms/present | CPU guest speed | CPU present/s ceiling |
|---|---|---:|---:|---:|---:|---:|---:|
| Caesar III | V8 | 834.578 | 1123.417 | 112.342 | 27.400 | 8.901× | 36.496 |
| Caesar III | SpiderMonkey | 524.163 | 807.741 | 80.774 | 19.701 | 12.380× | 50.759 |
| Deus Ex | V8 | 4281.314 | 4627.154 | 470.957 | 220.341 | 2.123× | 4.538 |
| Deus Ex | SpiderMonkey | 4915.392 | 5124.305 | 521.558 | 244.015 | 1.917× | 4.098 |
| Disciples II | V8 | 16349.100 | 19447.536 | 1944.754 | 64.825 | 0.514× | 15.426 |
| Disciples II | SpiderMonkey | 14061.449 | 15300.408 | 1530.041 | 51.001 | 0.654× | 19.607 |

| Game | Engine | Median pureMs | Diagnostic guest speed | Diagnostic present/s ceiling |
|---|---|---:|---:|---:|
| Caesar III | V8 | 229.344 | 43.603× | 178.771 |
| Caesar III | SpiderMonkey | 253.063 | 39.516× | 162.015 |
| Deus Ex | V8 | 3367.384 | 2.918× | 6.236 |
| Deus Ex | SpiderMonkey | 4487.858 | 2.189× | 4.679 |
| Disciples II | V8 | 14191.828 | 0.705× | 21.139 |
| Disciples II | SpiderMonkey | 12212.608 | 0.819× | 24.565 |


Whole-process CPU speed is actual guest ms divided by median total CPU ms;
its presentation ceiling is 1000 times actual presentations divided by that
CPU time. These include startup and verification, and remain ceilings.
The medians and exact user/total CPU normalizations are in `metrics.json`.

The quiet box reported **AMD EPYC**, x64, **4 logical
CPUs**; full `lscpu -J` is retained. The jsvu engines ran as native ELF children
rather than timing shell wrappers, with default mixed tiering:

| Engine | Version | ELF SHA-256 |
|---|---|---|
| V8 | `V8 version 16.1.13` | `56113219e5a1a559a296e38c9a15c4a04dc399d63f53889150631837b3c5b8a2` |
| SpiderMonkey | `JavaScript-C162.0` | `c0da70d59f492cf481f44d423a7a13217375b91ade7901744f208903b3ea9198` |

V8 uses its jsvu snapshot blob and `--experimental-wasm-return-call`;
SpiderMonkey uses its native library path with default flags. The retained
runner SHA-256 is `e7bf57ed18d040a2f4d4a9f4daeb1a8f2a1ea7dfc30ae67cc88c7dc6abb626dd`;
wait4 counter SHA-256 is `7961fd6cfae16a6d43dfb54f9ea4da9b82b28ae87f3942ee7ad312fceb648c17`.
The fresh compile source anchor is `d43ff691389844eaf748ce9d3b73959f7ff17aa7`;
`compile-admission.json`, `compiler-reads.jsonl`, `compile-before.json`,
`current.watx-facts.json` and `relevant-binary.diff` retain its provenance.
`snapshot-twin-admission.json` separately proves the fresh named module's
static snapshot preparation reproduces the original twin without execution.

Only **18 files, 2172989820 bytes**
were uploaded. The single allocated box is **`bx_pp52fec2`**, named
`wine-bench-clean-gameplay-next-202612021318`, created **2026-12-02T13:18:32.155Z**,
with server expiry **2026-12-02T16:08:32.155Z** and independent hard deadline
**2026-12-02T16:18:18.196Z**.
All unique receipts and records were retrieved and checked before STOP.
The stop operation **`stop_21562bf8125ce77c`** reports stopped at
**2026-12-02T13:31:15.698Z**, independently verified **archived**
at **2026-12-02T13:31:16.234Z**. Cleanup is **COMPLETE**. Delete time and
receipt are null; no DELETE was attempted. No foreign or protected box was
acted on. Task-owned runner, watchdog and board watcher are closed before
root evidence publication.

Reproduction uses the immutable three-recipe manifest with `repeats: 5`:

`node tools/bench-box.js plan scratch/runs/20261202-bench-clean-gameplay-next/manifest.json`

The actual task-local `run-plan.cjs` consumes exactly `plan-reviewed.json`
through the maintained exported `run` function, after checking runtime pins
and compile admission. It avoids regenerating an already reviewed plan;
maintained upload hash checks and per-sample recipe/capture validation remain
active. The one execution is in `runner.json`; never rerun into the same
output. New reproduction runs use new output directories.

`quiet-box/remote/` retains raw native stdout/stderr/termination/custody;
`quiet-box/records/rep-{0..4}/` retains suite-consumable records and logs.
`receipt-validation.json` and `metrics.json` preserve all observations,
medians and denominators. `telegram-table.txt` is ready for coordinator
delivery; this worker sends no duplicate reply. The focused maintained-tool
regression and full locked build pass before the code/document commit.
Root `result.json` is written last, after publication and owned-process
closure, with the box lifecycle receipt and retained-artifact hashes.
