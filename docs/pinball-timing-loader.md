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

Remaining seams: full runner import closure, renderer package/native addon and
dynamic import provenance, and actual authority/client execution are outside
this selected declaration test.
Qualified capsules, OPEN exact inputs, historical unknown/refused scopes and
rejected actions are unchanged. No game, emulator slot, snapshot, WARP, box or
worker was created. Only finite timing-test children were created. Perf task
T-797f7d86-2926-4c12-9343-2d1e89762b43 links only
the existing original0025 preparation recipe; this task supplies no gameplay
progress, CPU measurement or new perf-suite entry.
