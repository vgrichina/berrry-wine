# Runtime bundle dependency closure, 2026-12-29

The local runtime-bundle preparation is repaired and tested. This is shared
infrastructure work: no production emulator defect was established or edited.
ROOT's OWNER1070/1071 instruction at 06:39:33 UTC cancelled the conditional
RCT1 original route; OWNER1072 retained this repair for future SimCity and Cave
scopes. **No remote staging, READY, handoff, browser, native supervisor or
original run occurred in this task.** RCT1 (1999) is distinct from RCT2 (2002);
neither an RCT1 rename result nor RCT2 qualification is claimed.

Evidence and executable repair helpers are in
`scratch/runs/OWNER1063-rct-bundle-dependency-fix-20261229/`.
Only this note is published. The run-dependent tests and controller changes
remain in that ignored, persistent run with exact recovery patches and hashes.

## Defects and repair

The predecessor's two real remote native queue fixtures passed, but its first
driver boot failed before Chrome, server or guest start: the staged manifest
omitted maintained `tools/browser-pinned-media.cjs`. Its scanner followed a
hand-selected set of helper roots and literal relative imports, missing the
driver's `require(root + '/tools/…')`. Syntax checks and byte authentication
could therefore pass with an incomplete runtime. Its failure handler also
called unsupported `client.cancel()`, preventing the workspace-cleanup receipt.
See [the predecessor report](rct-winehq-offload-20261229.md); its failed scope
and 301 frozen pins were not altered or resumed.

`dependency-closure.cjs` now parses every `require()` call in the selected
controller graph, including lazy function bodies and root-relative imports.
It uses the Acorn parser bundled inside exact Node **24.18.1**, then Node's
actual resolver for extension/index rules. Unresolved expressions or external
packages fail preparation. It accepts repository, controller, entry-point and
runtime-root parameters, so future SimCity/Cave workers can use their own
controllers and namespaces. The selected graph contains **21 modules and 90
require edges**. Maintained helper bytes must match tracked HEAD; the actual
browser runtime remains the separately authenticated **196 canonical pins**.
Unused manually selected helpers are omitted. No maintained-source tree is
copied into the run.

The task-owned driver imports its browser/media, canvas, component-argument
and process helpers eagerly, making missing modules an initialization failure
before browser launch. The task-owned outer helper passes an AbortController
signal to maintained `createQueueClient` and aborts that signal in its failure
paths; it no longer calls an API the client does not expose. These are local
helper/template changes, not edits to maintained `tools/`, `lib/` or the emulator.
The inherited remote API transport and local remote-launch adapters were
removed. The retained custody helpers are inert, ungranted test templates.

## Verification

All **66 local host checks** pass: eight dependency/initialization checks, two
real-Node initialization cases, two outer-failure cases, 30 route/input/census
checks and 24 admission checks. Syntax checks cover all retained JavaScript.

`test-node-driver-init.js` executes the actual driver through Node's CommonJS
loader. A test preload maps logical runtime paths to existing maintained bytes
and enforces the proposed bundle's manifest; no source or media tree is staged.
The old manifest fails with `MODULE_NOT_FOUND` for `browser-pinned-media.cjs`
before protocol registration. The repaired manifest initializes the real
protocol and returns an intentionally unsupported command refusal. That fixture
expects exit 1 and `finished:false`; it is not represented as a successful
runtime. Process creation and HTTP server creation are forbidden inside the
initialization subprocess. Only the small host-test Node processes run.

`test-bundle-closure.js` also loads every maintained module's actual source
with the allowlist, checks every resolved edge, and removes both a direct helper
and a real transitive dependency (`native-proc` → `cli-child-observation`) to
prove pre-runtime refusal. The VM substitutes only host side-effect boundaries;
its module bytes and Node resolution are real.

`test-owner-failure.js` awaits the actual outer owner's async failure handler
and finally block, using inert native/HTTP boundaries. The old source reproduces
`cancel is not a function` and lacks its workspace-cleanup receipt. The repaired
source uses the actual maintained queue client's AbortSignal handling, publishes
cancellation, joins the inert server, records failed-scope workspace removal,
and completes both fsync/close paths while preserving exit 1 and
`normalClosure:false`. It does not prove native supervision or browser closure.

These are run-dependent `test-*.js` tests; they intentionally live in the run,
not the tracked suite. No tracked test reads `scratch/runs/`. No production code
commit or fresh build was needed. Preparation reauthenticated P0 source
`9932bb220c0a2e5d2d22f9c538bc391b2e2b1b53`, all **167 compiler inputs**, both
current/retained modules (**1e87… / 6874…**), RAW compiler-fact lengths/hashes,
and current canonical pins. The original **76 authorized local RCT files** were
hashed in place for metadata continuity, without transfer, copying, download or
execution. The supplemental DC-color old/new baseline failure remains OPEN.

## Recovery and limits

`README.md` in the run names the exact commands, Git base, owned new-file
patches and current source diff. `bundle-manifest.json` is a local preparation
inventory, not evidence of deployment. No READY or fresh runtime grant exists.
Any future title needs its own authorized media, current pins, fresh namespace,
distinct ROOT grant and actual remote normal/refusal native fixtures before an
original route. The cancelled RCT1 route must not be resumed. Rename edit,
accept/persistence, Cancel, balanced original input, ordinary Quit, BOTH full
RAW retirement censuses, actual original finish and normal browser/native/
desktop/whole joins remain unearned. RCT WineHQ 53751 was historically fixed in
11.0-rc3; this repair addresses our bundle infrastructure, not a current Wine bug.

Own box ID/state/expiry/stop receipt are **null**: none was created, transferred,
accessed or stopped here. ROOT's already-retrieved local receipt records the
predecessor box `bx_qhqhkemz` / `wine-bench-winehq-offload-202612290616` as
**archived**, stopped **2026-12-29T06:41:03.516Z**, original expiry
**2026-12-29T09:15:06.131Z**, nonforced completed operation
`stop_bfbf7d578213311c`. Its receipt is
`scratch/runs/OWNER1063-offload-20261229/final-state-response.txt`; this task
read that local file only. Predecessor evidence was copied back before ROOT
archived it. There was no stale endpoint contact, manual remote cleanup,
performance/profiling/capture work, public deployment or worker spawning.
