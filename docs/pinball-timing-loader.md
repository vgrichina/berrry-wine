# Selected Pinball timing import

This is Windows 98 emulator rendering/timing compatibility preparation.
`tools/pinball-timing-loader.cjs` extends an authenticated source Map before
`pinball-queue-adapter.create().run()`. Supply an absolute root, recovered
`test/run.js` bytes and expected hash, and explicit timing helper bytes.
`prepareTiming` authenticates those bytes, requires exactly one selected
import declaration, retains copies, and pins a derived import-only module.
Include `prepared.selectedFiles` in the adapter's guest role and return the
prepared material from its reconstruction callback. Inside the admitted
callback, `loadTiming(context, prepared)` follows the actual declaration's
relative require through the adapter's private Map loader. There is no live
source or global module-cache fallback. The full CLI runner is not executed.

The original0025 runner hash is
`afcff230db33f39c915b1b9cbac712e23360eaf34088cca93060b1ee770102eb`.
Selection metadata reports whether that declaration provenance matches.
This does not authenticate the helper's historical runtime identity: the
original census omitted its hash. The helper is an explicitly new candidate
from Git `6e743eb49b17d1ddad91ad85a9a8ec40c318c1f7:test/main-timing-waits.js`,
1805 bytes, SHA-256
`3ec365fd8f0f01aaba54433e5b6547f0017915ecc7fbc3fe686f3a95e6e4b6d0`.
Its historical observed hash remains null.

`runTimingChild(context, prepared, {run, guard, signal, runtimeMs, waits})`
consumes the admitted context's private copies. `run` is a fresh absolute
supervisor receipt directory; `guard` takes an explicit allocation byte count.
The selected files include runner bytes as declaration evidence; the runner
body is never imported. A bounded stdin pipe carries exactly these three
records to a fresh Node child under `tools/native-supervise.cjs` with finite
runtime and cleanup deadlines. Its command carries the expected transport
digest separately. The child checks that digest, each record's hash, the fixed
Git helper candidate pin, and independently regenerates and checks the selected
declaration from the transferred runner. It uses the private Map loader with
live source reads forbidden. No transfer file or recovered source tree exists.

This child interface executes the selected timing function against finite
authored stopped-owner wait inputs and returns the resulting counters. It does
not implement a game owner, authority/client execution or the full CLI runner.
Observers are registered before setup, writes or cancellation. The caller waits
for actual supervisor close and both output EOFs; native receipts identify the
target process and its cleanup. Callers must independently check PID absence
when using those receipts as lifecycle evidence.

Focused check: `node tools/pinball-timing-loader.test.cjs`. Its fixtures
exercise real adapter admission with finite fake acquisition, no global slots,
retained copies, cache poisoning, missing/corrupt/drifted source rejection,
role restrictions, closed sessions, inactive waits and timing behavior. Real
children test selected import consumption, missing/corrupt transport, internally
altered records with valid transport digests, running cancellation, pre-aborted
setup and thrown setup failure. Each created scope checks actual close, both
EOFs, `/proc` absence and independent `kill(pid, 0)` ESRCH after close.
Authored owner fixtures do not qualify an original game route.

Evidence: `scratch/runs/pinball-timing-finish-20261205T1534/`.
The fresh run-local integration reconstructs only the original runner in memory
from the recorded Git base plus exact textual hunks in original0025
`relevant-before.patch`; it checks the observed runner hash. It also checks
`untracked-runtime.patch` for selected files (none), recovers the Git helper,
and runs the same meaningful tests through production admission and the real
private Map consumer. No source tree or media is staged. No closed historical
script is executed.

Child-transfer evidence: `scratch/runs/pinball-child-transfer-20261205T1539/`.
Fresh recovery authenticates the original0025 runner from Git plus the recorded
patch as data and tests it under a nonexistent virtual source root. No closed
helper is executed. Its runner hash matches the original observed pin; the
helper's historical observed hash remains null. Missing/corrupt transfers and
the cancellation/setup failure cases also run as fresh supervised scopes.

## Original0025 renderer dependency (2026-12-05)

`tools/pinball-runner-imports.cjs` now consumes the original runner's actual
`canvas-compat` and `renderer` imports, including the previously unsupported
bare `pngjs` dependency. `prepareRenderer({sources, pins, lockBytes, archive})`
requires the original runner hash above and the nine observed renderer source
hashes in `originalRendererPins`. Sources are relative-path Buffer Map entries;
`files` lists the exact required inputs. Recover these from Git base
`6e743eb49b17d1ddad91ad85a9a8ec40c318c1f7` plus original0025 patches as data,
and verify the opening census. No historical helper is executable authority.

The original path is `test/run.js → canvas-compat → raster-canvas → pngjs`,
alongside `renderer → surface / presentation-filter / renderer-input →
region-map / mem-utils`. `dib` is retained for the renderer's lazy import.
The selected declarations are derived from authenticated original runner bytes;
the CLI body is excluded. PNG uses the maintained
`quake2-authenticated-package.cjs` loader: lock metadata and fixed pngjs 7.0.0
SHA-512 SRI authenticate the tarball before in-memory decompression. Package
archive SHA-256 is
`c4b71873d48a692dd5eeb1dcb62185c7aafe40f2180c7cc7f30ec71e89a080be`
(160939 bytes). The package lock is recovered from Git plus patch exclusion,
with no independently observed original lock hash; this limit remains explicit.
Historical timing-helper observed identity remains **null**.

`createRendererAdapter(prepared, guard).run({admission, consume})` carries all
source, lock and archive bytes through the real private queue adapter.
`consume` receives newly authenticated private material. Use
`openRenderer(material)` inside the callback, then `close()` in `finally`.
Its module cache is private; source/package imports never resolve through the
working tree, installed modules or global require cache. Ambient region-map
overrides are rejected. An unprepared lazy import permanently fails the session.
`runRendererChild(material, {run, guard, signal})` transfers the retained bytes
over a bounded stdin pipe to a fresh native-supervised child, which independently
checks transport, record hashes, original observed source pins and package SRI.
It stages no source tree. Allocation checks always receive explicit byte counts.

Finite authored red/green pixels exercise the original Canvas factory,
Win98Renderer constructor, offscreen factory, blit and PNG encode/decode.
The authentic child consumes eight original library modules and 22 PNG modules;
the derived import consumer is separately identified. Ten final fresh scopes
exercise success, missing/corrupt transport, missing/corrupt archive, lock drift,
forged runner/renderer pins, cancellation and setup failure. Every actual target
has close and both output EOF observations, followed by independent PID absence;
pre-aborted setup creates no process. Source missing/drift checks, cache poisoning,
retention through admission, forged pins and unsupported GL imports are tested.

Tracked checks: `node tools/pinball-runner-imports.test.cjs` checks boundary
contracts; its exported `exercise(material, directory, guard)` takes recovered
original inputs entirely in memory. Fresh recovery and full focused evidence:
`scratch/runs/pinball-runner-closure-20261205T1550/verify.cjs`, `graph.json`,
`focused-final.json`. No tracked test reads a run folder. The graph artifact is a
textual literal-edge census plus the actual consumed-module list, not proof that
every conditional/computed runner import is implemented.

Remaining seams: full CLI execution, unselected imports and dynamic imports,
optional GL/native dependencies, and actual authority/client execution remain
OPEN. Original0025's selected 2D renderer path uses pure JS, so no native canvas
addon is required by this test. No gameplay or timing is invented. Perf-suite
T-797f7d86 remains linked only to the original0025 preparation recipe.
Qualified capsules, OPEN exact inputs, historical unknown/refused scopes and
rejected actions are unchanged. No game, emulator slot, snapshot, WARP, box or
worker was created. Only finite test children were created. Perf task
T-797f7d86-2926-4c12-9343-2d1e89762b43 links only
the existing original0025 preparation recipe; this task supplies no gameplay
progress, CPU measurement or new perf-suite entry.

## Original0025 selected parked-I/O body (2026-12-05)

After renderer publications `4073a5a69` and `b75c6ca98`, the next implemented
dependency is the original CLI's lazy ReadFile service. `prepareIo({sources,
pins})` requires the observed original runner hash and the observed
`lib/main-io-wait.js` hash
`41c30f3509232a895b791d5fcaa323e8ed19e58c1985362b5ed1577489ac9ea5`
(4159 bytes). `ioFiles` lists these two inputs. The derived module contains the
original import declaration and these exact executable runner lines:

```js
    if (!syncMain || mainOwner.call('get_yield_reason') === 12)
      await serviceMainIoWait(mainOwner, ctx.vfs, TRACE_YIELD ? console.log : null);
```

The wrapper supplies lexical arguments; both the conditional/await and imported
service execute unchanged. This advances beyond import-only proof without
executing the full CLI. The original timing helper's historical identity stays
**null**; the separate I/O library pin is independently observed in the original
opening census. Recovery uses the same original Git base and authenticated
patches as the renderer, entirely in memory.

`createIoAdapter(prepared, guard).run({admission, consume})` retains copied bytes
before admission and re-authenticates them inside the callback. Use
`runIoChild(material, {run, guard, scenario, signal, setup, runtimeMs})` there.
It shares the renderer's bounded native-supervised transport and close/EOF
observers. The fresh child independently checks the transport digest, record
hashes and fixed observed identities, regenerates the selected body, and loads
the original relative import through the maintained private Map adapter.
No live source, installed package, global require cache or closed historical
helper supplies executable bytes. No source tree or transfer file is staged.

Finite authored owner/VFS fixtures exercise seven paths: completed fill,
latched false-fill fault, thrown fill error, retired owner, absent pending read,
sync guard skip and async inactive yield. Event order proves that the original
helper waits for fill completion before clearing the yield. Thrown fills retain
the park; retired owners reject clearing. These fixtures implement no new
authority/client protocol and do not qualify original game execution.

`exerciseIo(material, directory, guard)` in the tracked test takes recovered
inputs in memory. Its 22 checks include missing/corrupt/forged sources, copied
admission bytes and cache poisoning. Thirteen fresh native scopes cover the
seven behavioral paths, missing/corrupt transport, forged runner/library
identities, running cancellation and thrown setup. Each supervisor closes with
both EOFs and independent PID absence; all twelve actual targets also close
with both EOFs and independent PID absence. Setup failure closes before a
target exists. Pre-aborted setup and missing sources create no process.

Evidence: `scratch/runs/pinball-authority-integration-20261205T1600/`, with
`selected.json`, `focused.json` and `renderer-regression.json`. The renderer
regression retains its 37 checks and ten fresh scopes. No tracked test reads a
run directory. Full CLI, other selected bodies, unselected imports, optional
GL/native dependencies and actual authority/client queue execution remain
**OPEN**. All qualified, UNKNOWN, refused and rejected scopes, original modules
and saves and peer WIP are preserved. Perf-suite
`T-797f7d86-2926-4c12-9343-2d1e89762b43` links to the original0025 game recovery
recipe only; no gameplay or CPU result is supplied. No game, emulator slot,
worker, media staging or benchmark box is used; box ID/state/expiry/stop receipt
are null.

## Original authority/client desktop queue (2026-12-05, completed)

The released queue WIP is now implemented and tested in a fresh scope:
`scratch/runs/pinball-original-queue-implementation-20261205T180356/`.
`prepareQueue({sources,pins})` authenticates the original0025 runner and nine
desktop/COM dependencies against their observed opening census pins. Recovery
uses the recorded Git base and authenticated patches as data, in memory; no
old run helper, source tree, game or media copy supplies executable authority.
The derived consumer retains the runner's exact `ProcessDesktop` declaration,
construction, `poll()` and `serviceSends()` statements. Its lexical arguments
come from the finite harness. Full CLI and actual game execution remain OPEN.

`createQueueAdapter(prepared, guard)` copies and verifies this material through
admission. `runQueueChild` transfers bounded records to a finite native-supervised
child with the current `/home` disk floor of 1560000000 bytes. The child verifies
the transport digest, record hashes and observed source pins independently.
The private Map loader regenerates its maintained Worker bootstrap internally;
each original authority/client Worker authenticates the transferred source
records again before loading `process-desktop.js`. Relative imports stay in
that Map; the live checkout and global module cache supply no original code.
Original Worker data and `postMessage` objects use structured clone, preserving
SharedArrayBuffer backing and alias semantics. Tests observe the original
authority's ready response and the original bridges' completed responses through
the caller's shared views, including reuse of the same request backing.

The original authority, bridges, publication, routing, FIFO and delivery code
execute unchanged. Only the guest export boundary supplies authored finite
windows and a temporarily full guest message queue. Tests prove retry ordering
`1,2,3,4` without duplication, generation rejection, retirement, the 256-message
capacity limit and wrong-token authentication failure. They do not substitute
an authored authority or client queue.

The final queue suite has 55 checks and 21 fresh native scopes, including five
Worker envelope/role rejection cases, independent record rejection under valid
outer digests, forged original pins, cancellation before transfer, cancellation
with the actual three Workers live, setup failure and pre-abort. The live
cancellation fixture keeps Node alive until all Worker exits and socket removal
are observed. Each native scope checks supervisor/target close and both output
EOFs, then independently verifies recorded PID absence. Short task-owned `/tmp`
socket roots avoid Unix socket pathname limits and are removed on closure.
Earlier failed development scopes stay recorded as failed; their recorded PIDs
are absent, and the one leftover owned temporary directory was removed.

The same changed transport passes the original renderer regression (37 checks,
10 scopes) and parked-I/O regression (22 checks, 13 scopes). Tracked tests receive
original material in memory and never read `scratch/runs`. Evidence includes
`queueclosed.json`, both regression JSON files and `scope-closure.json`.
The original Pinball preparation recipe retains its T-797f7d86 linkage and gains
an accurate queue-preparation annotation. Historical timing-helper observed
identity remains **null**. Actual game/CPU work, full CLI, other runner bodies
and optional GL/native imports remain **OPEN**. No emulator/game allocation,
global emulator slot, snapshot, WARP export, benchmark box or worker agent was
used. All box fields are null; no performance claim is made.
