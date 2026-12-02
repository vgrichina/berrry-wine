# Route build pins for future controllers

`tools/route-build-pin.cjs` admits a **current full build**, then retains its
canonical module and facts with same-device hard links. It is an opt-in helper
for future controllers. No running route adopts it. It adds no runner flag,
gameplay slot, source isolation or throughput claim.

## Source ownership comes first

Before calling `admit`, arrange an explicit coordinated **read-ownership
agreement** on the messageboard with every writer of the cohort's dependencies.
The agreement bars edits, replacement, regeneration and edit/revert cycles to
those dependencies until **all** cohort routes and children close. The build
lock does not enforce this agreement. Neither do hashes: checking before and
after a route cannot detect a change that was loaded and later reverted.

The controller's task-owned agreement JSON must name the actual board entry
and consenting owners. For example (replace the illustrative names/reference):

```json
{
  "kind": "coordinated-source-read-ownership",
  "active": true,
  "cohort": "future-current-build-cohort",
  "boardReference": "2026-12-02T... explicit agreement by the named owners",
  "owners": ["controller-owner", "runtime-owner", "build-owner"],
  "paths": ["src", "lib", "tools", "node_modules", "host.js", "test/run.js",
    "test/main-timing-waits.js", "test/input-consumption-trace.js",
    "test/runner-experiments.js", "test/runner-experiment-report.js",
    "test/runner-win-census.js", "test/cli-wave-callback-owner.js",
    "test/public-consumer-observer.js", "test/main-scheduler-observer.js",
    "api_table.json", "package.json", "package-lock.json",
    "scratch/controllers/future-controller.cjs"]
}
```

All paths shown except the task's scratch controller are mandatory, recursively inventoried including additions
and removals. This covers WAT/compiler inputs, build drivers/generators and
transforms, runtime JS, app manifests, generated region map and installed
packages. Add every other controller, preload, external module/data dependency
and generated manifest the route loads. Agree separately on stable game media
identity with the existing controller. The helper is not a loader audit and
cannot discover a controller's arbitrary dynamic imports. File symlinks include
link text, resolved path and target bytes; directory symlinks refuse admission.
No source tree is copied. The Node executable bytes, versions and NODE_OPTIONS
are also pinned; use the same Node environment for verification and launches.

**If this ownership agreement is unavailable or cannot cover the full loaded
dependency closure, retain the old full-build-lock scope through route,
restores, child closure and postflight.** Do not substitute hash checks for the
agreement, invent an implicit lease, or disable current strict provenance.
Changing or revoking the agreement makes later verification fail. Owners must
honor it between checks as well.

## Concrete future-controller invocation

From a task-owned controller in this checkout, using the existing controller's
weighted slot and process-scope functions:

```js
const { admit } = require('/home/user/wine-assembly/tools/route-build-pin.cjs');
const pin = await admit({
  directory: '/home/user/wine-assembly/scratch/runs/FUTURE-RUN/build-pin',
  agreementFile: '/home/user/wine-assembly/scratch/runs/FUTURE-RUN/read-ownership.json',
});
// admit has now observed the flock child CLOSE. Only NOW acquire gameplay slots.
const slot = await acquireExistingWeightedSlots();
try {
  const original = pin.launch(['--app=APP', '--max-seconds=30'], startCliScope);
  await original.closed;
  const restored = pin.launch([
    '--app=APP', '--max-seconds=30', '--snapshot-load=/task/earned.wasnap',
  ], startCliScope);
  await restored.closed;
  pin.postflight();
} finally {
  // This existing scope operation must stop and await ALL descendants and pipes,
  // even when a route fails. Never resolve .closed on root exit alone.
  await closeAllOwnedScopes();
  pin.cleanup();
  await slot.release();
}
```

`startCliScope(args, env)` must synchronously start
`process.execPath` with `[absoluteTestRunJs, ...args]`, cwd at the repository,
and the supplied `env`. It returns `{ closed: Promise }` covering actual close
of every descendant and pipe, including failed routes. Resolve that promise
after known closure even if the route exit status is nonzero (retain status in
the scope receipt). Reject it if closure is unknown: cleanup will refuse.
This is an adapter to the controller's existing maintained process supervisor,
not a new process framework. A starter that throws or omits `.closed` retains
the pin because it might already have launched a process. Do not recover by
unlinking its inputs; establish closure independently first.

Every `pin.launch` checks current identity and supplies concrete arguments:

```sh
node test/run.js --no-build --wasm=/home/user/wine-assembly/scratch/runs/FUTURE-RUN/build-pin/module.wasm --app=APP --max-seconds=30
node test/run.js --no-build --wasm=/home/user/wine-assembly/scratch/runs/FUTURE-RUN/build-pin/module.wasm --app=APP --max-seconds=30 --snapshot-load=/task/earned.wasnap
```

It also sets the existing `WINE_ASSEMBLY_WASM` environment pin. Existing guest
process-child launches in `test/run.js` propagate `--no-build --wasm=WASM_PATH`.
They therefore reopen the same retained module, rather than a canonical alias.
No controller can supply a conflicting `--wasm`/`--no-build` to `pin.launch`.
Explicit controller-created child CLIs must also use `pin.launch`; internal
guest children rely on the ongoing source ownership agreement and existing
runner map checks. If the controller instead uses `pin.cliArgs(args)`, it must
verify immediately before spawning and itself track all children before cleanup.

## Admission, verification and retention

`admit` runs exactly one finite ordinary queue:
`flock -w 2400 /tmp/wine-build.lock NODE tools/route-build-pin.cjs --locked CONFIG`.
The locked child creates a new exclusive task-owned directory (its parent must
already exist), checks >=6GB available disk, and runs **all** of
`bash tools/build.sh` with a 600-second build timeout. It records full stdout/
stderr in `full-build.log` and the successful exit receipt in `full-build.json`.
Compiler-only or historical receipts cannot be supplied through the production
admission API. It checks the source inventory across the build, runs maintained
`verifyBuildProvenance`, links the canonical pair, verifies the retained pair,
and only then writes `pin.json`. A failed attempt leaves diagnostic files but
no admitted manifest; do not reuse that directory or automatically retry.

The manifest records module/facts SHA-256 and bytes, compiler/input and strict
build fingerprints, source/runtime inventories, map file SHA/bytes and layout
hash, full build receipt, Git HEAD and identities of `source.diff` (binary diff
against HEAD, including staged changes) and `new-files.patch` (relevant untracked
files). These recover source through Git plus patches, without source archives.
Facts/module/map layout hashes must agree; the runner's normal map check remains
mandatory. Test-only injected build/lock/Git functions are for disposable fixtures;
they do not authorize a controller to import an old or compiler-only receipt.

Before each new original/restore/controller child launch and at postflight,
verification rechecks the agreement, source inventory, Node runtime, pinned
pair and current strict provenance against the **current tree**. Missing,
corrupt, mismatched or drifting inputs refuse. A source change after admission
can make current provenance fail even when the retained module remains intact;
do not label that failure artifact corruption or weaken freshness checks.

Snapshot module preparation remains the maintained transform in
`lib/snapshot/wasm-state.js` and `lib/snapshot/session.js`. The pin is its base
module, not a substitute transformed twin. Keep the existing snapshot base and
prepared-module hash receipts and restore/WARP checks in any later authorized
runtime validation. This helper does not run or qualify snapshots.

Supported build publication replaces changed files atomically and leaves
identical bytes untouched. Consequently later builds preserve retained inodes.
Hard links do **not** isolate mutable JS, protect against in-place writers, or
make an inode read-only. Never chmod either name or write through either linked
inode. Arbitrary in-place artifact writers remain forbidden. Same-device link
failure is fatal; there is no silent copy fallback.

`cleanup()` unlinks only the task's two retained names after every registered
scope closes, including failed routes. It keeps logs/manifest/patches as
evidence. Do not reopen a cleaned pin, and do not open a second handle while
the first owns live scopes: registrations are local to the owning handle.
On admission failure no route was launched; the task owner may discard partial
links after the flock child has closed. Reserve disk for old module inodes until
the last route link is removed, and maintain the task's >=6GB disk guard during
later execution. No new module allocation occurs merely from linking.

## Focused regression

```sh
node --test test/test-route-build-pin.cjs
node test/test-build-output-isolation.js
```

The first uses tiny synthetic temporary inputs, injected full-build receipts,
process-free launch/lock stubs and real provenance/hard links. It proves API
ordering of lock handoff before fake long-route closure, pair retention under
changed/unchanged atomic publication, refusal paths, original/restore/child
arguments and cleanup after failed routes only when children close. The second
exercises the maintained publisher's actual replacement and unchanged paths.
These are static admission regressions, not measured concurrency, gameplay,
snapshot equivalence, throughput or performance evidence. No active worker
adoption is implied.
