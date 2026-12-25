# MDK2 native launch: pending observation keeps the same operation

The run-local launch caller now separates a 15-second observation window from
the underlying operation deadline. An expired observation returns `pending`
with the same immutable owner handle, then polls that handle again. It neither
cancels nor relaunches the operation. One actual delayed native fixture passed,
and the fresh MDK2 operation reached readiness after24.439 seconds on the same
handle. Boot then failed at the visible app picker before guest launch. The
readiness repair passes; tutorial/checkpoint/sequential-restore acceptance
remains false. The failed original is permanently closed without retry.

Evidence is `scratch/runs/P2-mdk2-readiness-observation-20261225/`. No maintained
production source has changed. Original input and read-only state inspection
serve Windows 98 emulator compatibility; no guest state is patched.

The [previous attempt](mdk2-after-cave-frontier-20261225.md) actually failed and
was cancelled. Its endpoint remains permanently closed. Its native queue
started 35.619 seconds after the owner, while `start-scope.cjs` used one shared
15,000 ms observation timer across capture-budget, watchdog and client/queue
readiness. The actual operation grant allowed 25 minutes. Later readiness does
not reverse that historical failure or its cancellation.

The new caller keeps the original PID/start/UID/process group, a fresh operation
nonce, directory identity and absolute operation deadline in an owned handle.
It launches the watchdog and client once as their prerequisites become ready.
Observation expiry preserves that object and all live parts. A terminal receipt,
lost identity, actual failure, owner cancellation, resource/protection event or
the genuine operation deadline closes startup through the supported owned
cancellation markers. A failed operation cannot be polled back to readiness.
The operation nonce does not replace the real writable FIFO nonce before Boot.

Thirty small authored controls pass with virtual time and no native process or
endpoint: nineteen observer controls and eleven launch-state-machine controls.
The recorded 35.619-second delay passes after two pending observations; the
historical shared timer remains a failing witness. Controls also cover live
pending, terminal exits, PID reuse, nonce mismatch, cancellation, missing
readiness parts, slow inspection and the unchanged operation deadline.

Seventy-six selected small authored runtime callers were recovered from the
closed predecessor, with source and recovered hashes. Reader/save, full held
snapshot, retirement and finish paths remain unchanged apart from namespace
substitution. Their named earlier controls are reused rather than rerunning a
broad fixture campaign. The final published e12 receipt at
`P0-lf2-consumer-review-20261225/published-module.json` remains the required
authority. Admitted preparation and final pins proved actual current-Git equality
for all167 WAT plus11 frontend inputs and the complete compiler inventory.
The2,993,958-byte module SHA-256 is
`e12cc98a52e3cd4571deb916fc499ce0fe41377c908c259af6d0b611b5e75d5d`.
Final pins cover7,836 published source OIDs,35 media inputs and17 unchanged
foreign physical tracked hashes at `2a54c8e0a7cb1df0bf8304cf8137234717b8e507`.
Original and restore preflights, schema/all-parts checks and the actual normal
compiler receipt passed. No stale prepublication receipt or hash mask was used.

The requested future window was reported before allocation: at least five
minutes for one bounded actual delayed-readiness fixture, followed by90 minutes
for fresh tutorial/platform02, complete held WASNAP, sequential restore and
onward consequence, plus10 minutes cleanup and15 minutes publication. ROOT
acknowledged the need at15:08:30.950Z and supplied future bounds at15:16:18.329Z:
runtime17:25, cleanup17:35, whole17:50 and latest adequate admission15:50. These
were acknowledged before allocation. Guardian3962291 expires18:05:48.559Z,
leaving15 minutes48 seconds beyond whole. Cave published `2a54c8e0a` and
released after actual cleanup. ROOT's15:21:45.332 final admission required this
sole task model because Cave's earlier two-model minimum RAM was2.555GB.
Own exact full-chain guardian, natural375 closure receipt, successor readiness,
canonical rows, watchdog, resource and authority checks passed before allocation.
No native/browser/HTTP/build or source/module/media bulk access occurred during
LIGHT. Admitted native work held all7leases with Node24.18.1, the pinned PATH
and NODE_OPTIONS unset. Global resource thresholds and guards stayed unchanged.

The single actual native fixture delayed readiness35.622 seconds. Two unchanged
15-second observations returned pending on the same live PID/start/nonce handle.
Operation, watchdog and client launched once, then joined normally with exit0,
actual close/EOF, gzip/fsync and all targets absent. Evidence is
`delayed-fixture/driver-result.json`, `joined.json`, `native/receipt.json` and
`delayed-fixture-qualification.json`; it was not repeated.

The fresh original likewise crossed one15-second pending observation and became
ready after24.439 seconds. Its owner was3992425/start203839038, nonce
`bf9daaf5c57d0de64a93109dea1f7e69c867d5bb3aef23d84b1f787356adeaee`.
The original absolute25-minute operation deadline stayed15:50:50.799Z.
Actual writable TTY/FIFO nonce transport passed before Boot. Boot failed at
`original/picker-route.cjs:4:68`: `visible picker control`, on the first picker
click before selecting MDK2 or launching the guest. The caller stopped accepting
traffic; no endpoint was contacted afterward. Supported owned cancellation
markers requested normal maintained cleanup. No hot edit or new native attempt
followed.

Published `index.html:1480` starts `#app-picker-button` hidden.
`lib/debug-app-picker.js:427` initializes its enhanced picker only when the URL
contains `debug`, then exposes the trigger. The failed browser URL was
`?candidates&perf&perf-stream`, without `debug`. ROOT identified this source
cause; the author's narrow published-source checks confirm it. Separate
`browser-next.cjs` changes only that query to `?debug&candidates&perf&perf-stream`.
Ten small offline source/input/syntax controls pass in `picker-next-controls.json`.
The candidate retains the actual visible picker and selected MDK2 assertions;
it has no CSS override or private launch bypass. The failed browser remains
byte-identical. The candidate has not run in a browser and needs a separate
fresh assignment/admission; this task performs no retry.

Two ordinary authored-helper assertions failed and remain recorded. Preparation
initially selected an own newer proof of375's closure instead of the inherited
exact pre-expiry live proof. Six focused prior-proof controls and corrected
preparation pass without changing protection/resource decisions. The first
closure audit expected client-custody exit0 from an older failure pattern; the
actual failed Boot correctly returned1. Corrected audit passes with acceptance
false. Both original helpers/logs and `preparation-validator-failure.json` /
`closure-audit-failure.json` are retained. Neither failure caused a native retry.

`original/closed-scope.json` proves physical closure:269 recorded scope PIDs
absent, independent process census empty, all7leases free, workspace/FIFO removed,
and nine gzip streams decode. Native/outer/client-custody exits are1. Chrome
joined with actual wait and both EOF, exit0, but its close was not normal guest
Quit. No actual finish or normal whole acceptance is inferred. The resource
guard sampled156 times: maximum RSS2,013,020,160B, minimum available RAM
3,784,572,928B and free disk11,355,504,640B; trigger is null. No automatic review
rejection or resource/protection cancellation occurred. Final pins ran after
closure under all7leases. No maintained code changed and no new FULL/build
claim is made; only this report and the existing MDK2 TODO row are published.

No new tutorial/checkpoint/restore, audio/input, ordinary Quit, full16-host/
7-alias census, actual finish or normal whole joins are claimed. No external
box was created: box ID/state/expiry/stop receipt are all null.
