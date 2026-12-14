# Pinned browser media reader and bounded Rollcage attempt (5600)

The serving defect is fixed; the single new game attempt is **UNKNOWN**.
Evidence: `scratch/runs/browser-pinned-media-brake-20261214T5600/`.
The previous sealed 5596 failure remains unchanged and unqualified.

`tools/browser-pinned-media.cjs` exports named `hash`, `createPinnedReader`
and `createPinnedHandler` APIs. The actual manifest, payload, Git static and
prepared-module response paths use the same checked reader. Every authorized
path requires a length and SHA-256. Git bytes come from the specified full
commit; media and the prepared module are contained disk overlays. Disk files
are checked on every read, including after a successful response. Missing or
changed files fail closed. The `binaries/` alias and WAB1 bundle format remain;
failed bundle members retain individual 404 rows. Nothing writes candidates,
changes the compiler/source/bundles, or exposes an external listener.

The exact old 5596 `bytes()` function, evaluated without changing its source,
returned HTTP 404 with `ReferenceError: sha is not defined` for both the actual
manifest and QMixer requests. The authored HTTP regression passes with the
shared reader and fails when its SHA call is reverted to the undefined name.
It checks exact manifest/media/Git/module bytes, response length/isolation,
bundle contents, same-length mutation, wrong length, missing file, restoration,
unlisted/traversal/backslash paths, escaping symlinks, and missing pin fields.
Run with Node 24: `node test/test-browser-pinned-media.cjs`.

The required Node 24.18.1 PATH-locked full build and LoadPE caller gate passed
before launch. A separate fresh canonical compile used immutable **LOCAL
UNPUBLISHED** committed main `b5fa819e49de390d2c053b6d89ae5be2020392be`.
All 160 WAT inputs and compiler/build fingerprints matched Git. Its module
SHA-256 was
`7e13f829ff1a5c01b8b64212a365163d9ba2d643b23b640843106fa9ec903388`.
The matching hash of the older prepared module does not mean that binary was
reused. Foreign physical WIP was excluded through the recorded Git-byte view;
the shared-tree full build is not a clean-module/source claim.

Before opening Chrome, local HTTP preflight invoked the **same `delivery.cjs`
handler** as the future browser and successfully checked the actual manifest,
all eight original payloads, candidate manifest and freshly prepared WASM,
retaining actual response SHA-256 values. All eight payloads and the browser
manifest matched 5320 before and after the game scope, including the original
Direct3D EXE and QMixer. Declared archive URL/SHA-1 identity matched; the
physical archive was not rehashed. No recovery, extraction, installer, terms,
configuration save, copy-back or candidate write occurred.

Exactly one fresh native-supervised scope was opened with fixed 180-second
primary and 30-second cleanup deadlines. Ordinary ReadMe Close, wheel scrolling
and an uncovered icon preceded one maintained visible launch-helper call;
every connection used `defaultViewport: null`. The registered 512 MiB Worker,
audio, deadline clock, rendering, optimizers, isolation and private VFS defaults
were retained. No guest control, steering, acceleration, brake or resume key
was sent. Actual canvas mapping, live controls and stationary HUD gates were
never reached, so there is no speed, player-car continuity, coast/brake timeline
or causal brake evidence. No second game attempt was made.

The new scope exposed an author preparation error: its explicit static pin
inventory omitted the committed `fonts/` files. The browser received the
correct pinned Rollcage EXE, manifest and prepared WASM, then its font WAB1
bundle contained five 404 members. Launch reported that all five required font
files failed and the maintained launcher subsequently reported readiness
failure. Generic catalog 404s were not treated as terminal evidence. Preflight
had checked media delivery but omitted this boot dependency; a future newly
authorized route needs explicit Git font pins and a font-inclusive preflight.
This scope and its inputs/endpoints remain closed, unchanged and unretried.
The module was actually **served** in this browser; completed compile/load is
**UNKNOWN**, because its compile observer was not retained before failure.

Native exit was 1 after 36.902 seconds, without signal, forced termination or
reported leak. Chrome exited 0; both Chrome and actual outer streams reached
EOF. Native/outer/lock waits are retained. All 39 outer-recorded PID/start
identities were independently absent. The server closed and profile was
removed. One partial host was observed already stopped with memory and instance
released. The released 5588 maintained cleanup consumer ran before browser
close, but did not itself dispatch Stop to that already-stopped host; explicit
Stop-dispatch and render/audio retirement acknowledgments remain **UNKNOWN**.
This is not 5596's empty-host N/A case, nor proof that memory was never allocated.
All physical keys were up and the input queue was empty. Trusted launcher mouse
edges were balanced. `closed.json.failed: false` is a secondary harness flag;
the retained readiness exception and native exit 1 determine the failed outcome.

Sampled free `/home` stayed above 2.73 GB, admission RAM exceeded 2500 MiB,
and one nonblocking emulator slot was held. No remote box was created: box ID,
state, expiry and stop receipt are all null. No CI, Windows parity, performance,
physics, race/lap, audio-quality or brake/resume success is claimed.

Publication uses an exact three-path author commit after final focused checks
and the required locked build. Any foreign-file normal-pull blocker is retained
without stashing, resetting, repairing foreign files or alternate publication;
the exact outcome is recorded in this run's `publication.json` and `result.json`.
