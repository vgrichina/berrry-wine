# RA95 complete-runtime mission preflight (2026-12-05)

Windows 98 WebAssembly emulator compatibility/performance work; guest inspection
and ordinary input would serve only the emulated game. No Wine reference run.

Run: `scratch/runs/ra95-complete-runtime-mission-20261205T182904/`.
The fresh explicitly pinned context preserves the original 246 sources, all
32 original input records, original module and S30789 `mission.wasnap`, media,
argv fingerprint, recipes and every historical UNKNOWN field. The historical
identity of `cli-wave-callback-owner.js` remains UNKNOWN. The same-Git helper
and 24 other imports are fresh candidates from
`d342f6b1583f104bf229c2bfdb3f1be9832ff357`, never fabricated historical pins.

`prepare.cjs` authenticates and parses every retained JS source using Acorn,
then enumerates literal, conditional and computable imports transitively.
`dependency-inventory.json` records 271 sources and no missing literal imports.
`data-and-computed-preflight.json` reviews all six computed sites, optional
packages and 27 fresh in-place font/system-data pins. Optional local
`stdole32.tlb` is absent, as permitted by the original runner. pngjs keeps its
original authenticated lock and SRI archive. Optional skia failure selects the
original raster fallback; native GL paths are unselected. No arbitrary live
JavaScript supplies runtime sources. Git-plus-patch recovery retains original
bytes in memory and materializes no source tree or media copy.

The maintained entry now supports `preallocationFence: true` with the existing
pinned startup fence. Unlike the old module-read fence, this would stop at the
first `WebAssembly.Memory` construction, before allocating guest memory. It
requires a prior authenticated module read, reauthenticates at the boundary,
and refuses early exits and unsupported execution/filesystem operations.
Meaningful focused fixtures exercise late imports, compile refusal, missing
module reads, early exit and temporary-directory refusal without retained-run
dependencies.

**Exact blocker:** original Node24 bootstrap, original `test/run.js`, selected
RA95 argv and the fresh271 context exit 1 with
`unsupported startup filesystem operation mkdtempSync`, called by
`new ProcessDesktop` at `test/run.js:3216` (constructor line514). The complete
preflight receipt is `bootstrap.json`. It records actual close, both EOFs,
ESRCH and `/proc` absence, no guest allocation and no global slots. The earlier
font-pin omission remains separately retained in
`bootstrap-missing-font-pins.json`; it is not upgraded to success.

Recovered `lib/process-desktop.js` then constructs authority/client Workers.
The serial authenticated loader explicitly refuses Workers because their
source-transfer boundary is unsupported. This later requirement was established
by source inspection, not by executing it. No temporary-directory permission,
live-source fallback, Worker substitution or guest replay bypassed the blocker.
No game attempt was made. S30789 restore, a personally viewed mission, ordinary
action and visible consequence remain unqualified. CPU is null.

Recovery: run `node --expose-internals .../prepare.cjs` for the inventory and
original pinned Node24 with `.../bootstrap.cjs` for the exact no-slot refusal,
in a separately authorized fresh scope. See `recovery.json` for tested source
identity and final publication. Existing closed helpers/channels and all
review-rejected actions stay untouched. All task processes/streams and the
board watcher close before `result.json`, written last. No boxes were created;
box ID/state/expiry/stop receipt are null.

Perf-suite task `T-797f7d86-2926-4c12-9343-2d1e89762b43` is linked by
`scratch/perf-suite/red_alert_95_demo/complete-runtime-mission-20261205T182904.json`.
The original `mission-progress-20261204/red_alert_95_demo/recipe.json` and its
EXCLUDED_INCOMPLETE status remain unchanged. The new entry records only the
fresh bootstrap blocker, with no CPU or gameplay claim.

Validation: all 60 focused checks pass on Node20 and original Node24; the
locked full build passes. Original source/input recovery matches, all 80
recorded native/test PIDs are absent and both diagnostic children have both
EOFs. Persistent native-pipe fixture coverage passes; no actual game-controller
handshake was reached. Task-owned transfer files are removed. A preliminary
inventory command exceeded its stdout buffer; that offline diagnostic error
was corrected by limiting the Git path list and bounding its buffer. It was
not a runtime retry or a historical/rejected action.
