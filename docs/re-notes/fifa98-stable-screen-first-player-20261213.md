# FIFA98 stable-screen route waits, 2026-12-13

Run `fifa98-stable-screen-first-player-20261213T4868` replaces premature
run-only route waits. Its single original reaches England/Italy Team Select,
but an integration error in the new Friendly wait stops before confirmation.
Controller Select, Digit1, Ready, Play and selected-player response remain
untested. No emulator RED, production change or second original is claimed.

This is original-game compatibility/input engineering inside the Windows 98
emulator. The existing read-only executed mouse/menu/target observer is reused;
there are no guest writes, private controller-array reads or real-user capture.
Frozen 4840 cleanup actions, including `/tmp/fifa4840-guidance.txt`, and all
other rejected actions remain untouched.

Published 4860 evidence was reviewed and all 113 retained artifact hashes
verified. Its Main Menu end-window image and later Match Select closing image
agree with the classifier: the old fixed 4.5-second helper stopped before the
actual transition observed about 5.738 seconds after release. This does not
establish a classifier false negative or emulator fault.

The new exported `stable-screen.cjs` awaits two current matching frames at
least 100 ms apart with matching geometry and freshness within three seconds.
Each navigation stage has a 30-second bound under the unchanged primary guard
and 480-second original deadline. Mandatory minimum/full 4.5-second windows
and early 4.5-second failure gates are retired for ordinary navigation.
The Match Select helper retains its later fresh recheck; confirmation no
longer waits a full window after stable Controller Select. Finite tests of
the actual exported helpers pass late-5738-ms, early, never-ready,
changed-before-click, geometry-change and primary-deadline cases, retaining
rows on failure. An initial offline deadline test incorrectly supplied an
early ready screen; its fixture correction and failure are retained.

Unchanged inverse/content mapping and the corrected ordered-hover predicate
are retained. Nine hover controls and the actual exported Team Select route
replay pass; these do not prove execution of that stage in this original.
The earlier compact public PE remains RED on its obsolete cap assertion;
preceding input assertions pass independently and that cap was not exercised.
No new qualification suite or TID suite ran. The LoadPE caller gate passes.

The original uses published `7f451dcedd616db9049fc37dbd31d737a7a0ced7`, canonical
module `cb8375b9a1ba695fe308ac2b33891132906d67da53ca74e8e15a8c154b5d1e88`,
160 source inputs, published compiler inputs, 231 original media files and
the pinned manifest. Compilation matches the canonical build module;
preflight/postflight pins pass. Default `viewport:null`, Worker deadline
clock, CPU/input mapping, running 22050 Hz audio and run-only VFS apply.
No fresh full build or production compatibility repair is claimed.

One balanced Escape reaches Main Menu. The Match Select click holds
90.665 ms; one Friendly click holds 88.405 ms. Actual owner TID 2 returns
EAX 0 for each DOWN/UP with matching return PC and ESP. The closing raw image
shows the normal Friendly Team Select page with England and Italy.
No Team Select confirmation or later input is sent.

The new Friendly wait mistakenly used the menu-only classifier, which has
no `team` property, and therefore expired at its 30-second bound despite the
visible Team Select page. This is an authored run-only integration error.
All sampled rows, exact executed controller/stages, raw final and closing
observer are retained. The corrected `route-visual.cjs` exposes both menu and
stage classifications to the actual frame caller. Offline checks against this
original's closing Team Select image and retained Main Menu/Match Select images
pass; a finite synthetic replay reaches stable Team Select promptly. This
correction was made after closure and was not retested in an original.
The exact Team Select transition time is unknown; asynchronous samples and
screenshots are not atomic.

The native scope exits 1 for the route assertion, without signal, page/guest
fatal error or tracked leak. Before Stop, final key/mouse states are released
and seven observers close with twelve ordinary API records. The Team Select
consumer remained unarmed, preserving its acceptance/dispatch budget.
Stop acknowledges memory release; Chrome exits 0 with both EOFs, controller
pipes reach EOF, server closes and profile is removed. All 32 recorded runtime
PIDs are absent. Separate native EOF and individual render/audio ACKs remain
unobserved. CI is unverified. No Boat box was created: box ID, state, expiry,
create/delete times and stop receipt are null. Ignored evidence preserves the
run, helper corrections, recovery recipe and hashes; `result.json` is last.
