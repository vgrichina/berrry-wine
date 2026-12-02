# Route build-lock diagnosis — 2026-12-02

The seven examined queues serialize **whole routes**, not just builds. Each
executes `flock -w 2400 /tmp/wine-build.lock node …/scope.cjs`; that scope awaits
the full build, gameplay controller, captures and its postflight work before
returning. More available gameplay slots cannot overcome this exclusive outer
lock. The smallest useful follow-up is to seal the freshly tested module and
facts under the build lock, then run through the maintained explicit module
option outside that lock, with a separate shared-runtime source guard.

This is static compatibility-engineering diagnosis for the Windows 98 emulator.
Only existing source, receipts and logs were inspected. No build, guest,
browser, replay, benchmark, queue change, endpoint contact, signal, media read,
source-tree copy or worker launch was performed. Existing stricter slot rules
remain unchanged. Evidence: `scratch/runs/20261202-route-build-lock-static-diagnosis/`.

## Observed ownership and waits

Times below are UTC on December 2, from existing JSON receipts, not newly timed
work. `D` denotes `scratch/runs/20261202-<route>/`. Admission timestamps occur
inside the lock and bound acquisition from above; they are not kernel lock
events. Terminal queue receipts can lag actual release during cleanup.

| Route | Queue `flock` PID | Queue start | First inside-lock marker | Queue finished | Approx. wait | Build / game supervisor span |
| --- | ---: | --- | --- | --- | --- | --- |
| heroes3-map-creature-encounter | 2434785 | 21:20:36.901 | 21:36:39.147 admission | 21:43:59.330 | 16m02s | 44.385s / 393.627s |
| zuma-second-level-progression | 2452523 | 21:31:51.430 | 21:43:59.360 admission | 21:46:17.100 | 12m08s | 64.630s / 70.503s |
| cavestory-first-enemy-consequence | 2454154 | 21:32:18.519 | 21:46:17.108 lock-acquired | 21:50:19.836 | 13m59s | 70.811s / 168.808s |
| caesar3-occupied-housing-water | 2454741 | 21:33:03.628 | 21:50:20.122 admission | 21:52:34.241 | 17m16s | 44.435s / 87.741s |
| elasto-flat-track-controlled-crest | 2457522 | 21:35:10.741 | 21:52:34.185 lock-holder | 21:55:41.386 | 17m23s | 36.849s / 149.088s |
| pharaoh-self-contained-well-perf | 2468486 | terminal queue receipt unavailable at observation | 21:55:41.386 lock-holder, scope PID 2486062 | unknown | unknown | incomplete scope |
| cavestory-earned-gun-perf-capture | 2470068 | terminal queue receipt unavailable at observation | none | unknown | unknown | not admitted at observation |

`route-receipts.json` retains the exact receipt paths, commands, timestamps and
termination fields. Heroes/Zuma/Elasto use `D/build-native/receipt.json` and
`D/game-native/receipt.json`; first-enemy uses `D/native-build/receipt.json` and
`D/native-game/receipt.json`; Caesar uses `D/build/receipt.json`,
`D/game/receipt.json`, and `D/queue/receipt.json`. Others use
`D/queue-native/receipt.json`. First-enemy and Caesar ended through supervisor
SIGTERM; sender/cause are unknown. Zuma's game receipt exits 1 although its
queue exits 0: a queue success is not a gameplay success.

A single targeted `/proc/locks` observation at **21:56:54.445Z** matched
`/tmp/wine-build.lock` inode **130996**, device **64769**. It listed exclusive
holder **2468486**, with fd **3** resolving to that path, and waiter
**2470068**, also fd **3**. Their literal command lines identify Pharaoh's
`scope.cjs` and Cave Story capture's `scope.cjs`, respectively.
`lock-observation.json` preserves those rows and PID start-token stat records.
These are identities at that instant, not a claim about the holder now.

## Exact source lifetimes

All paths in this table start at `scratch/runs/20261202-<route>/`. Line
references describe the inspected versions, whose hashes are retained in
`inspected-file-pins.json`; ignored helpers may later change or disappear.
During final checking, Cave Story capture's `game.cjs` changed its two step
splits at lines 39/45; a read-only recheck confirmed the same lock-relevant
phase structure and line references. Both fingerprints are retained.

| Route | Outer lock | Work while held |
| --- | --- | --- |
| heroes3-map-creature-encounter | `queue.cjs:3` | `scope.cjs:7–25` admission/media/source/perf preparation; `:27` build; `:29` provenance; `:32` awaited game; `:33–34` postflight. `slot.cjs:3` acquires one of slots 1–3 inside this scope. |
| zuma-second-level-progression | `launch.cjs:1` | `scope.cjs:3` build/provenance; `:4` pins; `:5` slot fd, awaited controller, release slot, runtime/media/module postflight. |
| cavestory-first-enemy-consequence | `queue.cjs:5` | `scope.cjs:9–11` lock marker and up to 120s preparation wait; `:27` build; `:30–31` up to 60s start permission-file wait; `:34` slotted game; `:36` postflight. |
| caesar3-occupied-housing-water | `queue.cjs:3` | `scope.cjs:7–20` preparation; `:22` build; `:27` awaited slotted game; `:28–29` postflight. |
| elasto-flat-track-controlled-crest | `queue.cjs:1` | `scope.cjs:10` preparation subprocess; `:12` build; `:16–17` one-slot controller; `:18` closure. |
| cavestory-earned-gun-perf-capture | `queue.cjs:3` | `scope.cjs:18–21` build/provenance/base copy/snapshot twin; `:22` awaits entire `game.cjs`; `:23` postflight. `game.cjs:33–41` original plus up to 180s review-file wait; `:44–50` restored continuation and roundtrip; `:51` synchronous strict replay proof. All remain inside both build lock and game slot. This is code-proven planned lifetime, not proof these phases ran. |
| pharaoh-self-contained-well-perf | `queue.cjs:3` | `scope.cjs:7–11` preparation/build/provenance/snapshot twin; `:13` original game; **`:14–16` explicitly waits for `release-lock` up to 2,200,000ms after the original finishes**; `:17` stable module hash. `continue-scope.cjs:4–6` separately slots roundtrip/record/correctness while this scope can retain the outer lock. |

Pharaoh continuations inherit the original canonical module argument:
`drive.cjs:3`, `continue.cjs:5–8,18,23`. Cave Story capture already points all
three sessions at its private `base.wasm` (`game.cjs:7,10`), yet still retains
the global lock through them. Its final postflight still verifies the mutable
canonical module/facts (`scope.cjs:23`). Therefore even that existing private
module does not currently shorten the queue.

The lock-owning process is the **outer `flock`**, which waits for the scope
command; the compiler is only a nested child. The scope has no early unlock.
`tools/native-supervise.cjs:60–66,122–131` wraps/spawns the literal command,
waits for exit, then sweeps descendants (`:215–237`). Detaching a process group
or finishing the nested build does not release the still-running outer flock.
No arbitrary stale-lock diagnosis follows from a zero-byte lock file.

## What actually requires serialization

1. **Shared build outputs and metadata.** `tools/build.sh:34–42,664–668`
   truncates/writes shared step/record files; `:611` creates `combined.wat`;
   `:637,651–659` compiles and consumes canonical facts/module. Concurrent full
   builds are unsafe even though module publication itself is atomic.
2. **Choosing a matching tested module/facts pair.**
   `tools/build-compile-wat.js:237–260,289–301` publishes modules by rename and
   facts afterward. `tools/watx-facts.js:90–124,134–147` verifies current compiler
   and actual WAT input hashes plus final module bytes/SHA. Reading across two
   builds can select different generations. Seal and verify under the same
   successful full-build lock, after *all* gates pass. Facts alone do not prove
   a successful full build (`tools/build.sh:670–672` still follows compilation).
3. **Later canonical-path reads.** `test/run.js:1833–1834` reads module bytes
   once for that process; after compilation (`:5433–5435`), guest execution
   uses the in-memory module. Cooperative instances use that same module
   (`lib/thread-manager.js:83–85,512`). A later restore is a new CLI and reads
   again. Guest process children also reopen `WASM_PATH`
   (`test/run.js:4499,4664`). These launches and canonical postflights explain
   why simply releasing the lock after build would weaken today's guarantees.

The guest's ordinary execution/capture does not intrinsically require the
build lock. Source and logs prove a policy/aliasing dependency, not a global
emulator execution mutex. At most one of these seven routes can currently get
past the outer lock; their inner weighted slots cannot provide ~5 concurrent
routes. This does not establish a safe five-route RAM/CPU budget. Existing
1–3 weighted slots remain binding until separately changed by the owner.

Build locking also **does not prevent source edits** by other agents. Shared
runtime JS, app manifests and the generated region map remain dependencies.
Pre/post hashes detect surviving drift, not an edit-and-revert between reads,
and the build lock is advisory. This limitation exists today; pinning only WASM
must not be presented as complete source isolation.

## One minimal follow-up implementation and test plan

Add one maintained admission/sealing helper for **future** route controllers;
do not retrofit the seven live tasks. Keep full builds exclusive. On successful
build exit, verify current provenance; hard-link the just-tested canonical
module and facts to a task-owned, exclusive-created directory on the same
filesystem, verify the linked pair, and record SHA/size, full-build receipt,
Git SHA plus relevant binary diff/new-file patches, compiler/input hashes and
runtime JS/manifest pins. Then let the flock command exit **before acquiring
the gameplay slot**. No source tree copy or historical module is needed.
Include build-driver/generator/transform hashes explicitly: the strict facts
API fingerprints four vendored compiler files and WAT inputs, not every
build-side producer (`tools/watx-facts.js:40–50,65–77`).

Use the existing explicit `--no-build --wasm=<sealed-current-module>` on every
original/restore/child launch. Keep the same path for the route lifetime.
`test/run.js:193–200,1437–1445,1827–1834,5433–5440` already supports explicit
pins, environment pins, missing-path refusal and corrupt-pin failure. No new
runner option is required. Explicit `--wasm` needs `--no-build`; the environment
pin implies it. Snapshot module preparation remains the maintained transform,
not an interchangeable module: `lib/snapshot/session.js:112–117` hashes the
base and prepares its twin; `lib/snapshot/wasm-state.js:24–31` adds run-depth
instrumentation. Record both hashes and retain normal restore/WARP checks.

Hard links consume no second data allocation at admission. Changed future
builds leave the old inode allocated until its last route link is removed;
reserve that small module/facts cost and clean links only after all route
processes close. Do not chmod/write through either link. The supported writer
uses replacement, not truncation; arbitrary in-place writers remain forbidden.
Existing regression coverage is `test/test-build-output-isolation.js:67–85`
(changed output preserves retained link), `:86–112` (identical output does not
allocate/rewrite), and `:114–128` (same-size replacement/symlink/failure cleanup).
This assignment inspected those assertions; it did not run them.

**Source guard is a rollout condition.** Initially admit only a coordinated
cohort sharing unchanged runtime JS/generated-map/manifests, with an explicit
read-ownership agreement barring edits to those dependencies until its routes
close. Preserve their pins and validate before every new CLI/restore launch
and at postflight; reject drift instead of silently using a later source tree.
If that shared-source agreement cannot be maintained, keep the old strict
scope until a maintained source-read lease/load audit exists. A pre/post hash
check alone is insufficient to promise exact loaded source identity. The
sealed facts permit independent artifact verification, but
`verifyBuildProvenance({file,moduleFile})` still checks the **current** source
tree; do not remove that freshness check or claim a later failure proves the
sealed bytes are corrupt. WAT/compiler drift before a new launch must refuse
that launch under this current-only policy. The region-layout check at
`test/run.js:5458–5470` remains mandatory.

The helper's focused fixture test should exercise lock handoff before a
fake long route ends; changed and unchanged atomic publication while its
retained link survives; missing/corrupt pins; wrong facts/module and source/map
drift refusal; later restore/child argument propagation; and cleanup after
failure without releasing retained inputs early. Use tiny synthetic fixtures
in tests, never tracked dependencies on `scratch/runs`. In the follow-up, run
those focused checks and the required locked full build. Only after static
identity checks pass, authorize bounded current-build original/restore
validation with the unchanged weighted slot rules. Any performance measurement
belongs on a quiet `wine-bench-*` box. No speedup or five-route validation is
claimed here.

## Limits and retained evidence

The observed chain explains the long waits without assuming compilation takes
tens of minutes. Unknown: holder before Heroes admission, exact kernel release
times for completed scopes, fairness of future admission, why external SIGTERM
arrived, eventual outcome of Pharaoh/Cave Story capture, and practical
throughput under five simultaneous routes. Disk at evidence collection was
above 6GB; no box was created (ID/state/expiry/create/delete/stop receipt null).

Evidence contains only compact receipt summaries, inspected-file fingerprints,
the targeted lock observation, Git identity/relevant diff, owned note patch
and documentation checks. Source recovery is Git plus the recorded relevant
diff; ignored worker helpers are referenced by exact path/hash without copying
their source trees. Their future availability is not guaranteed. `result.json`
is written last after publication receipts and artifact validation.
