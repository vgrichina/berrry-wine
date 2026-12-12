# NFS III default browser attempt, 2026-12-12

**First acceleration is unverified.** One fresh original `nfs3_glide_demo`
browser invocation reached the rainy Rocky Pass grid, cockpit countdown and
live Player 1 HUD. It ended before any acceleration input. This is current
startup/render evidence, not a current browser driving pass or an emulator
repair. The prior 3696 CLI 0-to-12 MPH result remains separate; its interactive
143 UNKNOWN scope and historical browser captures were not reused.

Evidence: `scratch/runs/nfs3-default-browser-first-driving-runtime-fix-20261212T4324/`.
Related: [fixture notes](need-for-speed.md), [original Glide](need-for-speed-glide.md),
[controls](nfs3-original-driving-controls-20261113.md).

## Observed route and input boundary

The registered app launched once, without settings, registry, clock, CPU,
memory, rendering, audio or thread overrides. Selected fresh captures show the
rainy grid introduction, then cockpit at 0:00.00 and 0 MPH during countdown.
The next reviewed view has GO cleared, live Player 1, race 0:04.90 and **1 MPH**,
with no input edges and no physical keys down. Road perspective also changes.
Rain and the opponent move autonomously. This no-input observation cannot be
attributed to acceleration input; the cause of the 1 MPH reading was not
isolated. The required two stable, post-GO 0 MPH views were never earned.
No Up pulse, other guest key, pointer input, steering or later race objective
was attempted. The initial title and Corvette screens were not captured in
this attempt; source/media requests alone do not prove their displayed frames.

The browser requested WebGL and used its ordinary software executor fallback:
the console reports unavailable OffscreenCanvas WebGL. This is not GPU,
audio-quality, FPS, timing-performance, installer or full-game acceptance.
The ordinary default Worker backend, 512 MiB Memory and registered `voodoo`
selection remained in place. All generated guest state remained run-local.

## Termination and controller finding

At 18:15:01.825 UTC the invocation controller failed reading
`/proc/1910437/stat`. That PID was the outer flock/tool shell, start token
`92526399`. The guard had incorrectly included this outer ancestor alongside
the still-running controller, native supervisor and browser. The original
controller source is preserved unchanged in `browser.cjs`.

This establishes why the controller stopped: an overly broad ancestry lease.
It does **not** establish who terminated the outer shell or why. The outer tool
returned 143. No incoming controller signal or native-supervisor termination
cause was recorded. An authored, run-only lease check reproduces the old
failure, accepts a live primary with an absent outer ancestor, and reproduces
the same failure on exact reversion. Negative controls still reject a missing
or reused primary, closed endpoint, cancellation, deadline and disk pressure.
This narrow candidate is an offline controller finding, not a published core
fix and not an original-game revalidation. There was no post-fix original.

The failed scope was closed. A subsequent observe request was refused locally
before endpoint contact. No stale endpoint was reused. The controller used
ordinary host Stop: its final receipt records stopped, not running, Memory
released and no pinned Memory. Chrome exited 0 with both output EOFs. The
native supervised controller exited 1, `leaked:false`; its 60 tracked PIDs
were absent at postflight. The outer exit remains 143/unknown sender, so this
is not a clean outer-wrapper pass.

The collector flushed 44 records with no page, Worker or asynchronous
exceptions. Nine page-created Workers were terminated and nine destruction
events observed. A tenth creation was the nested software-raster helper;
its individual ACK/destruction was not observed. Separate render-endpoint
retirement ACK is also unknown. Final host Memory release and whole-browser
exit are retained separately rather than standing in for those ACKs.

## Identity, preparation and checks

All 135 original payload/manifest pins match 3696 before and after the attempt,
including EXE SHA-256
`0defab3eeb22ee4b6e0007a4d5b26a99d868008ba77e2b9bd3ef770e924548ad`.
Nothing was downloaded, substituted, patched or written to the candidate tree.
The recorded archive source remains a recovery recipe; the absent archive was
not independently rehashed and native installer acceptance is unvalidated.

The delivered canonical module is SHA-256
`fbed68f165a931053e05d97f5e5b58b4bf0a7edeedb272c7151579ec36f106d7`.
All 158 compiler inputs match published main
`32c448c9d2498c20bdc28a0808836d80534bd379`. Browser source is served lazily from
that exact Git commit, with the original fixture and retained canonical module;
719 preflight paths are hashed through the local server. This avoids mixing
concurrent PocketBass4320 and DiskSpace4316 work into the browser. No checkout
or source-tree copy was made. Source patches and disk/published differences are
retained for recovery.

Node 24.18.1 authored checks passed for capture geometry/pixels, trusted
ArrowUp edges, prearmed finite and early release, failed-down release,
stale-endpoint refusal, and three exception-collector controls. Glide 2 ABI,
Glide 3 ABI, batch clock, cooperative deadline clock, service clock, host
terminal shutdown and the LoadPE caller gate passed. Two initial clock test
filenames were wrong; the missing-file results and corrected passes are both
retained. A local support alias check also failed before any browser or guest
launch because it compared published API data with foreign disk WIP; the
corrected prelaunch checks passed before the sole original invocation.

The locked full build attempt failed at the callback-ownership gate on active
foreign `lib/host-audio.js` WIP. It did not produce the tested module, and no
full-build pass is claimed here. The tested module's retained compiler facts
and published-input audit supply its identity. This task changes notes only;
there is no invented runtime repair or new tracked regression test.

No Boat box was created: box ID, state, expiry, creation/deletion times and stop
receipt are all null. Timing values above describe observations only.
