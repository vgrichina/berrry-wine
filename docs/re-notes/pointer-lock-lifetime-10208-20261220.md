# Pointer-lock release and request fixture lifetimes — 2026-12-20

Both inherited, untracked regressions reproduce the exact failures disclosed
by task 10196 on `cf714cbce` and current `7e3f19a3a`. This task concerns
emulated Windows 98 guest input. No real-user capture, security work, Wine,
original game, native browser, benchmark box or deployment was used.

## Causes and repair

`test-pointer-lock-release.cjs` leaves its final fresh request unresolved
between loop iterations. A physical UP does not settle native acquisition.
Consequently the next iteration correctly shares the old request instead of
incrementing the native request count. The fixture now delivers acquisition
and unlock for that final request. All original acquisition, cancellation,
duplicate loss, late UP, repeated unowned UP and fresh-press assertions remain.
Expected middle identity explicitly follows `cf714cbce`: DOM button 1 crosses
the renderer boundary as `middle`, because renderer numeric 1 aliases left.
Capture listeners run before ordinary listeners, matching DOM dispatch.

The corrected fixture then exposes a real production defect on both baseline
and current source: the first late canvas UP deletes its cancellation marker,
so another late UP reaches the renderer without an unmatched DOWN. The minimal
production repair checks membership without consuming the marker. The existing
accepted-DOWN path already deletes that button's marker. Retirement therefore
lasts until new ownership, remains per-button, and preserves unrelated releases.
The literal repeated-UP assertion remains unchanged and now passes. Standard
and WebKit acquisition/loss, all three buttons, canvas/outside releases, six
ordinary absolute click/drag cases and unrelated-button release are exercised.
Repeated late events are defensive authored coverage, not a native browser
event-frequency claim.

`test-pointer-lock-request-failure.cjs` also assumes physical UP settles its
old native Promise. It calls a second press a fresh request without proving a
second native invocation. The controller deliberately retains one native
outcome; rejecting the old request then correctly clears that shared gate.
The repair first asserts requests=1 across those presses, then rejects the old
Promise and proves that the fresh press keeps balanced ownership and absolute
fallback. Only after settlement does another DOWN issue request=2. The original
stale-gate assertion now checks that genuinely fresh request, including a late
untagged error event and an attempted second rejection of the old Promise.
Native Promises settle once: the second rejection cannot execute its reaction
again. No fake thenable or saved callback fabricates impossible repeat Promise
reactions. Actual old rejection is separately tested while fresh button
ownership exists, for the same guest, cancelled/replaced guest, and retired/
replaced guest without blur. The last case proves guest-generation detection.

The final fresh successful UP uses `(80,90)`, the virtual position established
by the preceding real absolute fallback movement, rather than the fixture's
initial `(320,240)`. No coordinate policy changed. The fixture now also models
capture identity/order and asserts literal unmatched-DOWN/UP ownership.
Synchronous throws, legacy error events, Promise rejection, combined event/
rejection, automatic/explicit policy, prefixed/standard methods, unavailable
API, overlapping buttons, successful acquisition, cancellation, retirement
and relative resumption remain exercised: 26 cases total.

Small `test-*.js` wrappers register both retained CommonJS helpers in the normal
unit tier. No collector, manifest, input framework, clock, observer, native
request generation/cancellation policy or reentrant press machinery changed.
No new callback producer or callback lifetime boundary is introduced.

## Evidence and validation

Ignored evidence: `scratch/runs/pointer-lock-lifetime-10208-20261220/`.
`baseline.json` and logs retain both original assertion failures. `checks.json`
records corrected release still RED against both exact `cf714cbce` and pre-fix
current production, corrected request GREEN against `cf714cbce`, and candidate
GREEN for both. Eight RAM-only negative controls fail behavioral assertions:
consumed retirement, missing cancellation release, missing late-UP guard,
middle mapped to left, forgotten native request on physical UP, stale error
clearing a Promise gate, rejection dropping press ownership, and omitted guest
generation check. No mutant was installed in the checkout.
The eight prior 10196 negative controls also still fail their intended
assertions; their fresh receipts are in `prior-negative-controls.json`.

`focused.json` records 20 current-source focused passes: both assigned tests,
the 20-case reentrant regression, middle/masks/modifiers/origins, relative
detection/latch, touch overlap, pending cancellation/lifetime, overlapping
failure, guest replacement, capture/retirement/retargeting. `discovery.json`
proves both wrappers belong to the unit tier; its initial bare-basename probe
was corrected to the collector's `test/`-prefixed paths.

`build.log` records the required Node 24.18.1 full current-source build with
all normal gates: `WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash
tools/build.sh`. The callback census remains unchanged. This JavaScript-only
repair retains the existing module, middle mapping and `7e3f19a3a` reentrant
ownership behavior. Exact Git identity, relevant binary diff, owned new-file
patches, test receipts and publication receipt are retained in the run.

SPEEDY10204 explicitly released production/canonical build/module/Git/runtime
at 01:03:36 UTC after closing its actual runtime and removing its profile.
No production writes occurred before that current-owner handoff. This worker
tests and publishes the repair and releases ownership after publication.
Foreign WIP, manifests, holds, donors, proofs, archives, maps, helpers and
private generations remain untouched. Box ID/state/expiry/stop receipt are all
null. `result.json` is written last, after Telegram notification and release.
