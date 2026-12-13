# SimGolf initial terrain/cache investigation — 2026-12-13 (4856)

**The renderer cause remains unknown. No compatibility fix or tee placement was
made.** The sole original failed Worker startup qualification and was stopped;
there was no second original. Evidence:
`scratch/runs/simgolf-initial-terrain-cache-cause-20261213T4856/`.

This is Windows98 emulator rendering compatibility work under the
[EA/local-only restrictions](simgolf-demo.md). No original disassembly, private
RAM/stack/opcode or pixel-buffer reads, asset decoding, patch, save/import,
reroll, settings override or guest input occurred. Reference4614 remains pending;
no duplicate Windows reference request was made. Frozen rejection paths and
other owners' source/tests were untouched.

The retained 4844, 4804 and 4788 evidence was reviewed before this original.
4844's live black course and late nonblack UI stores do not prove initial terrain
contents; its saturated terminal observer was not reused. 4804's visible course
and later RGB555 cache restore are not a matched comparison with 4844. 4788's
private GL/depth display-eligibility fix remains valid and unchanged.

The existing path resolves the selected DIB in `gdi_surface_descriptor`, borrows
its canonical bits for bitmap GL, performs same-format RGB555 cache copies in
`gdi_raster_fast_stretch`, converts the chosen source during the final GDI blit,
and uploads the canonical window surface. Same-format copies use `memory.copy`:
the existing computed diagnostics report resolved source/destination identities,
copy bounds and byte counts, without reading those pixels again. A GL generation
number is therefore not a cache-content generation. No speculative state, alpha,
depth or global cache change was justified.

A run-only observer reused the existing default-off computed store counters.
It arms immediately after Worker instantiation, before loader execution, resets
at the next `glBegin` after a retained flush, and uses whole-image ROI 800×600.
It reads static API names and exported computed scalars only, with no guest API
argument/stack/pixel reads and no per-triangle records or forced flush/readback.
Separate initial quotas reserve 96 GL, 160 post-flush cache, 16 pre-flush copy,
32 selection and 16 presentation records; a 64-row tail and dedicated last-copy
and last-presentation records preserve later observations. Bulk copies still do
not yield pixel-content provenance. This wrapper changes no tracked renderer code.

The actual exported 4832/4844 selector and prelaunch app/executable/manifest
assertions passed, including fourteen malformed selectors and sixteen denied
authored media paths. Two actual main-Worker authored RGB555 controls passed:
240,000 computed nonblack stores, three cache copies, final converted copy and
literal public green `[0,255,0,255]`, with zero original media fetches. The second
control used the final reservation policy. The existing
`test/test-gl-fragment-provenance.cjs` also passed on the retained module,
including identical default-off output, literal owned pixels, copying, source
routing and disable behavior. Wrapper forwarding, caps, reserved final records,
preloader arm and absence of private reads passed run-only controls.

The original served published `41ff2191af4d15039229b17815a85f228a9fc8e5`,
all 160 pinned compiler inputs, 1,763 pinned original files and their manifest.
The canonical Node24.18.1 compiler-only module is 2,808,875 bytes, SHA-256
`4d4741d7441ebf0e319ebcee79125e03350ee5b811cd25ac8e0c2b00120987b6`.
No fresh locked full-build claim is made for this documentation-only task.
The preceding first authored control served `bde44c0fa`; its module bytes match.
Default viewport null, requested Worker, 512 MiB, default audio/clock/CPU/mapping
and run-only VFS were retained; actual original Worker/audio readiness was not
qualified.

At 07:44:58.998Z the launcher reported Worker0 not ready within 20 seconds and
fell back to single-threaded execution. At 07:44:59.011Z it reported an
`importScripts` NetworkError naming `lib/ne-load-error.js?v=dev`, with a repeated
report at 07:44:59.027Z. There is no corresponding retained server 404 for that
script. The chronology does not establish whether the failed script caused the
timeout or was interrupted by Worker retirement. No emulator renderer RED follows.
The run controller's fatal-log predicate missed these messages, so its readiness
loop continued with identity null until manual review detected the failure.

The owned primary controller was explicitly sent SIGTERM to close this failed
scope; its receipt records SIGTERM cancellation and exit1. This is a primary
signal, not an auxiliary-watcher exit or an observed guest startup terminal.
No stale endpoint was contacted for further diagnosis and no restart occurred.
Closing host metadata shows root PID1000, endpoint null, no guest input and no
terminal notification. Initial/final original raw frames and computed terrain
provenance are unavailable because readiness never qualified. No course color,
cache contents, initial raster cause or first-tee consequence is claimed.

The remaining boundary is **initial GL computed stores → full RGB555 cache copy
and subsequent invalidation/selection → chosen-DIB conversion → public window
presentation on a qualified original**. The authored controls pass; there is no
causal RED/GREEN/reversion or basis for a production fix/postfix original.

All three browser/native scopes closed (two authored exit0, original exit1).
Stop acknowledged memory release without a pin; all Chrome processes exit0 with
both EOFs, controller streams ended, servers closed and private profiles were
removed. All 101 recorded runtime PID observations are absent. Separate native
pipe EOF and individual render/audio ACKs remain null. The finite board watcher
closed by stopfile with exit0. LoadPE caller gate and pin audits pass. No Boat
box was created (ID/state/expiry/create/delete/stop receipt null). Evidence is
sealed with `result.json` last; CI remains unverified.
