# Clean original gameplay quiet batch, 2026-12-02

Task T-797f7d86. Evidence: `scratch/runs/20261202-bench-clean-gameplay/`.
This is one fixed-work performance batch for the Windows 98 WebAssembly
emulator, using unchanged original game captures. It is not an optimization
comparison or a browser FPS measurement.

The batch froze at **13:00:13.228 UTC** with four fully released recipes.
Heroes III was queued but unreleased; Caesar III, Disciples II, Deus Ex and
Diablo II were also unreleased. Their active files were not read or modified.
Later releases do not change this frozen batch. No historical timing table,
withdrawn capsule, rejected DirectX `e5fa6a0d`, or derived `c343bec4` / `08c54b76`
module was executed. Earlier suspect Claw windows are excluded.

## Fixed work and admission

| Original capture | Batch window | Guest ms | Presentations | Guest run calls | WARP MARKs | Recipe SHA-256 |
|---|---|---:|---:|---:|---:|---|
| Claw clean-record | 1700–1800 | 10,000 | 100 | 500 | 101 | `5fbe7bf09375f1ee1e978046800beaedf0a8ecdd7f208e371a9dffd1108d81c1` |
| TR2 bounded-capture | 5600–5650 | 10,000 | **1** | 50 | 51 | `9fd66851710d60a0375cdb9f4c9216006f84d51495273464517f25221bf700d3` |
| Cave Story clean-record | 2700–3200 | 10,000 | 500 | 624 | 501 | `0bad3c269c2d6497eb2417243b9792a4ee70aed605644bd2e3d2a21f4e482a0d` |
| Elasto clean-record **final/** | 1040–1350 | 9,085 | 336 | 310 | 311 | `664ad14c6faf2fb1ca5eff5c6adb69af9d584230e8145ed82e233bf69bc0872d` |

**TR2 has only one presentation in ten guest seconds. Every TR2 rate here is
diagnostic only and is never usable gameplay FPS.** The route establishes
original Lara/dog gameplay before this mostly presentation-silent window.
**Elasto is a mixed window:** acceleration, airborne fall and failure menu;
its numbers do not describe continuous successful riding or level completion.
Claw contains walking, jumping, firing and health/ammunition changes; Cave
Story contains controlled movement and jumping. Logical game-frame counts and
achieved browser FPS are **unknown (`null`)** for every row. MARKs and guest
run calls never substitute for presentation events.

`input-audit.json` independently binds each released final result, queue,
immutable recipe, actual module reads/compilations, 152 compiler inputs,
media pins, strict FULL result, all 4,323 mutable globals per instance at
both boundaries, and original all-instance presentation/guest-clock ledgers.
Maintained `loadRecipe`, `projectCapture` and `bench-box plan` passed before
transfer. All actual compiler DirectX inputs and committed/current DirectX
bytes are SHA-256
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`;
compiler fingerprint is
`559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a`.

| Capture pair | Admission Git commit | Original base SHA-256 | Executed snapshot twin SHA-256 |
|---|---|---|---|
| Claw / TR2, unnamed exact baseline | `c790098b4785cae527f68be13921ae2454997b1c` | `cc0f27bdfabb54c4ef6a5f0a7612720045ca74d75e4e73436e5c306eb90fde04` | `3ff7836cf01143549aa6620d36899355de7ead20a030101a5326eebd5864b36e` |
| Cave Story / Elasto, named exact baseline | `cc97c8c007fd084bf04f82b7924aa08f9f35c229` | `9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d` | `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625` |

These are separate original module identities; no cross-build qualification,
relabeling or equivalence claim is made. Producer Git commits, binary source
patches, actual read journals and media hashes remain the recovery recipe.
Claw/TR2's runtime-prepin manifests omit five tracked test dependencies and
22 pngjs source files. Their actual loaded bytes were separately matched to
the admission Git commit and the integrity-verified pngjs 7.0.0 registry
tarball, respectively. This establishes exact source provenance; it does not
retroactively make those files prepinned. The audit preserves that limitation
and the producers' disclosed concurrent host-file changes. No old capsule
was promoted or recreated. Original media are referenced in place, not copied.

## Measurement and receipts

`tools/bench-box.js plan/run` supplies the shared atomic capacity lock and
lease, detached independent watchdog before CREATE, finite command/native
deadlines and server TTL below three hours. It counts all active
`wine-bench-*` boxes globally, reserving unresolved allocations, and permits
at most two. The uop worker uses the same maintained capacity mechanism;
its source work was not blocked. The runner was held immutable during this
strict-default batch. No guest/source changes or ops-host gameplay timing
were performed.

Only 15 pinned files (344,254,423 bytes) were uploaded: four module/WARP/snapshot
triples and three standalone WARP JavaScript dependencies. No games, repository,
source patches or credentials were transferred. The maintained wait4 counter
was compiled remotely from its pinned source through the orchestration command.
Remote hashes were checked before the first replay. Each repetition is a
fresh native ELF engine child with its own stdout, stderr, termination and
independent `/proc` custody receipt. Default mixed tiering includes tier-up.

CPU is **whole engine-process user CPU** and separately **user+system CPU**,
including startup, compilation, restore, tier-up and strict verification;
wait4 reports integer microseconds for all engine threads. Custody requires
the exact engine ELF identity, observed process start token, no descendants,
no leaks and unchanged engine/counter hashes. It is a `/proc` polling model,
not a kernel fork/exit journal. The retained per-repetition records preserve
both CPU components. Each displayed value is the median of five accepted
observations; component medians need not sum to the median total.

`pureMs` measures guest run exports minus host imports and excludes startup,
compile and restore. Its guest-speed ratio is `guestMs / medianPureMs` and
its presentation ceiling is `1000 * presentations / medianPureMs`.
Those are diagnostic ceilings, not achieved browser FPS. Whole-process CPU
normalizations use actual guest milliseconds and presentation events, with
unknown or absent denominators represented as `null`. JSON preserves both
user-only and total CPU per guest second and per presentation.

## Accepted results

**40/40 accepted samples:** five per game on each engine. Every native scope
exited 0, with exact crossing counts, run calls, MARK bounds and recorded =
replayed FULL memory hashes; no flush, loose mismatches or changed settings.
The author revalidated all raw receipts and all five suite record sets.
No failed sample was discarded or replaced, and no second batch ran.

| Game | Engine | User CPU ms | Total CPU ms | Total ms/guest s | Total ms/present | CPU guest speed | CPU present/s ceiling |
|---|---|---:|---:|---:|---:|---:|---:|
| Claw | V8 | 785.014 | 1017.442 | 101.744 | 10.174 | 9.829× | 98.286 |
| Claw | SpiderMonkey | 391.318 | 572.805 | 57.281 | 5.728 | 17.458× | 174.579 |
| TR2 diagnostic only | V8 | 727.962 | 944.472 | 94.447 | 944.472 | 10.588× | 1.059 |
| TR2 diagnostic only | SpiderMonkey | 392.697 | 565.776 | 56.578 | 565.776 | 17.675× | 1.767 |
| Cave Story | V8 | 1744.864 | 1903.127 | 190.313 | 3.806 | 5.255× | 262.726 |
| Cave Story | SpiderMonkey | 1122.716 | 1290.385 | 129.038 | 2.581 | 7.750× | 387.481 |
| Elasto mixed window | V8 | 2110.228 | 2424.526 | 266.871 | 7.216 | 3.747× | 138.584 |
| Elasto mixed window | SpiderMonkey | 1579.079 | 1800.588 | 198.194 | 5.359 | 5.046× | 186.606 |

Total CPU speed is `guestMs / medianTotalCpuMs`; its presentation ceiling is
`1000 * presentations / medianTotalCpuMs`. These CPU ratios include the
whole-process costs listed above and still do not measure achieved FPS.

| Game | Engine | Median pureMs | Diagnostic guest speed | Diagnostic present/s ceiling |
|---|---|---:|---:|---:|
| Claw | V8 | 145.822 | 68.577× | 685.768 |
| Claw | SpiderMonkey | 131.056 | 76.303× | 763.033 |
| TR2 diagnostic only | V8 | 21.503 | 465.051× | 46.505 |
| TR2 diagnostic only | SpiderMonkey | 12.780 | 782.501× | 78.250 |
| Cave Story | V8 | 1097.548 | 9.111× | 455.561 |
| Cave Story | SpiderMonkey | 822.856 | 12.153× | 607.640 |
| Elasto mixed window | V8 | 1212.078 | 7.495× | 277.210 |
| Elasto mixed window | SpiderMonkey | 1179.555 | 7.702× | 284.853 |

The quiet box reported **AMD EPYC, x86-64, four cores, four logical CPUs,
one socket, one thread/core**. Full `lscpu -J` is retained. Engines came from
jsvu, with native identity resolved directly rather than timing shell wrappers.

| Engine | Version | ELF SHA-256 |
|---|---|---|
| V8 | `V8 version 16.1.12` | `30827caddfa0ab461716a1524eda45ba9ccc7c306f8c73176170663d09d5bd2f` |
| SpiderMonkey | `JavaScript-C162.0` | `c0da70d59f492cf481f44d423a7a13217375b91ade7901744f208903b3ea9198` |

V8 uses its jsvu snapshot blob and `--experimental-wasm-return-call`;
SpiderMonkey uses its native library path with default engine flags.
The pinned runner SHA-256 is
`e67ceda9cf2922eeca74c04c93aa2b82e4e6a75a6d1d7938d71eca11d13dc2ae`;
the remotely compiled wait4 counter is
`7961fd6cfae16a6d43dfb54f9ea4da9b82b28ae87f3942ee7ad312fceb648c17`.
Module, recording, snapshot, input, engine, counter and receipt hashes are
retained in the plan, records and validation evidence.

## Box closure

The only allocated box was **`bx_ahkx6zpj`**, named
`wine-bench-clean-gameplay-202612021300`. It was created at
**13:00:57.589 UTC**, with server expiry **15:50:57.589 UTC** and local
three-hour hard deadline **16:00:46.729 UTC**. The independent detached
watchdog was started before allocation. All 40 records and final progress
rows were durable locally before stop.

The box was stopped at **13:03:04.771 UTC** and independently verified
**archived** at **13:03:04.997 UTC**, operation
**`stop_0bd8c160e8b56c84`**. `quiet-box/stop-receipt.json` is the retained
receipt. Archived cleanup is **COMPLETE**; deletion time/receipt are null.
No DELETE was attempted, no owner cleanup request is needed, and neither
protected box nor any foreign box was acted on. The runner/watchdog and
task-owned board watcher are closed before final evidence publication.

## Reproduction and retained evidence

The manifest has four canonical recipe directories and `repeats: 5`.
The task-local input audit performs no guest instantiation or local timing.
The one maintained run is recorded in `runner.json`; do not rerun it into the
same output or overwrite released captures.

```text
node tools/bench-box.js plan scratch/runs/20261202-bench-clean-gameplay/manifest.json
node tools/bench-box.js run scratch/runs/20261202-bench-clean-gameplay/manifest.json NEW_OUTPUT
node scratch/runs/20261202-bench-clean-gameplay/validate-results.cjs
```

`quiet-box/records/rep-{0..4}/` contains the suite-consumable records and
hash-pinned native receipts; `quiet-box/remote/` contains the raw outputs.
`receipt-validation.json` records author validation, `metrics.json` contains
exact medians/normalizations, and `telegram-table.txt` is coordinator-ready
text for delivery. The worker sends no duplicate Telegram reply.
`bench-box-tests.log` records the passing focused maintained-tool tests;
no maintained code change or emulator build was needed in this task.
The root `result.json` is written last, after publication and closure checks.
