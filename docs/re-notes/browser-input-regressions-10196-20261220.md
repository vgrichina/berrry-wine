# Browser input regression causes and repair — 2026-12-20

Both assigned failures reproduce on unchanged `cf714cbce`. The relative-lock
failure is a DOM fixture lifecycle error; repairing the reentrant fixture then
exposes a real production ownership defect. This work implements guest Windows
98 input inside the emulator. No real-user capture, security work, Wine,
original game, browser process, worker, benchmark box or deployment was used.
The middle-button repair in `cf714cbce` is preserved. No Settlers tutorial
advance, order, world consequence or guest Quit is claimed.

## Causes

The relative test's first scenario assigned `webkitPointerLockElement` on
acquisition and unlock without delivering either `webkitpointerlockchange`.
The bridge therefore retained its old native request. Removing that request's
app and adding a different app in the automatic-policy scenario invalidated
the retained owner; the observed exit was cancellation of that stale request,
not an early recentering timeout. Delivering both real lifecycle events makes
all original lock assertions pass without changing policy or the clock.
Additional real-renderer checks cover strict qualification at 499/500 ms,
recency at 1999/2000 ms and DirectInput cache refresh at 249/250 ms.

The reentrant test supplied no `buttons` bitmap on its second DOWN, triggering
the bridge's intentional lost-event cancellation. Its fixture now tracks
physical buttons separately from the renderer's unmatched-DOWN recorder.
The fixture uses external lock grants: its old no-op request had invented a
pending native request without any eventual native outcome. Pending request
cancellation remains covered by the unchanged neighboring tests. An immediate
lock-loss case now establishes a lock before losing it. Capture listeners run
before ordinary listeners. Release events use a distinct physical point
`(51,62)` to distinguish absolute release from virtual `(411,233)` release.
A fresh press after complete cancellation and unlock is absolute; a press
joining the remaining old relative chord retains its virtual point. These
coordinate assertions follow the bridge's documented `mouseButtonPoint`
contract rather than treating every UP as virtual.

With these seams corrected, unchanged production fails the assertion that a
blur inside a DOWN callback must balance that DOWN. Ownership and capture were
installed only after calling the renderer. Cancellation also cleared the whole
chord before calling any UP, preventing nested cancellation from retiring its
remaining ownership safely. The permanent and capture blur listeners could
both cancel a replacement press during one blur dispatch.

## Production repair

`lib/browser-input.js` establishes press ownership and capture before invoking
the renderer. Each press has an identity in the existing button collection.
Cancellation snapshots identities, checks them before retirement, and removes
each ownership before its UP callback. Nested cancellation can release the
remaining old press exactly once; a replacement of the same button survives
the outer snapshot. Lost-button movement also snapshots these identities.
The relative-coordinate latch persists until the chord is retired. The idle
permanent blur listener cancels pending requests; active press cancellation
belongs to the capture listener, preventing duplicate cancellation of fresh
ownership. Native request tokens, owner identity, late-grant rejection and
middle-button identity remain intact. No timer, input framework, observer,
guest callback transport or guest patch was added.

The existing untracked `.cjs` regression is retained as a CommonJS helper,
including its literal unmatched-DOWN/UP recorder, recursion limits, exact event
orders, replacement ownership and late-UP assertions. A small `test-*.js`
entry makes all 20 cases discoverable in the normal unit tier. Both assigned
regressions are confirmed discovered; no tier manifest was changed.

## Validation and limits

Evidence is in ignored
`scratch/runs/browser-input-regressions-10196-20261220/`. `baseline.json` and
the two baseline logs reproduce the originally assigned failures. The
fixture-repaired old-production control still fails immediate DOWN cancellation.
All 20 reentrant cases pass with the repair. Eight RAM-only negative controls
are rejected by behavioral assertions: old production, omitted generation
checks, duplicate blur, lost relative latch, omitted release, inclusive recency
expiry, relaxed warp qualification and inclusive DI cache expiry. No mutant
source was installed in the checkout.

The required Node 24.18.1 current-source build passed with every normal gate:
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`.
`build.log` records success; the canonical module remains SHA-256
`53bedb6ae8eb536270c62cd19060808d8c282b1eb476ad840efd00c741dc9611`.

Expanded focused validation records **18 passes**, including the assigned two,
renderer middle/masks/modifiers/origins, relative detection/latch, touch overlap,
pending cancellation/lifetime, overlapping failure, guest replacement and guest
capture/retirement/retargeting. Two additional legacy tests fail identically
with the unchanged `cf714cbce` production source: `test-pointer-lock-release.cjs`
expects an additional canvas UP after cancellation, and
`test-pointer-lock-request-failure.cjs` fails its stale-rejection gate assertion.
Their tests and production guards were not relaxed; exact baseline/current
logs and assertions are in `neighbor-baseline.json`. These are disclosed
pre-existing failures, not passing validation. An overbroad test list also
invoked opt-in `test-native-capture-binding.cjs` without its required output
and module-holder environment; it failed at argument resolution before any
native process or guest launch. It was not retried or counted as a pass.

SPEEDY10192 explicitly handed off production/build/module/Git after its tested
docs publication `8c9e56fdf` at 00:51:37 UTC. Only the owned browser source,
two assigned tests, discovery entry and this note are published. Evidence
retains exact patches, relevant foreign binary diff, tested Git/module hashes,
build/focused/negative-control/discovery receipts and publication receipt.
All foreign WIP, manifests, holds, donors, proofs, archives, maps, helpers and
private generations remain untouched. No task box exists: ID, state, expiry
and stop receipt are null. `result.json` is written last after publication,
Telegram notification and ownership release.
