# Commandos demo: default browser interrupted during the opening camera tour

Run: `scratch/runs/commandos-browser-first-movement-20261212T4472/`.

The single fresh registered `commandos_demo` browser reached the welcome screen,
main menu, New Game, the visible Mission 1 “Baptism of Fire” briefing and the
opening mission camera tour. Actual primary-controller and native-supervisor
SIGTERM closed the scope before the tour was verified finished. There was no
portrait selection and no ground order. First Green Beret movement remains
unverified in this browser attempt; the earlier 3668 result remains CLI only.
No emulator startup, rendering or input defect was demonstrated, so no core fix,
causal RED/GREEN/reversion or postfix original is claimed. There was no retry.

## Current source and original media

The full Node 24.18.1 build ran under `/tmp/wine-build.lock`. After the concurrent
FilePointer worker published its owned change, a fresh build and authored browser
check were completed before the original. The actual original used published
main `356bce0319bf41bf61afeecd0fb643a244293698`, module SHA-256
`359fd263893896017ba548b7131bf5e84a970b4f2dd102201668ce6860b36dcd`
(2,798,835 bytes). All 158 compiler inputs and 2,185 recorded runtime/source
inputs matched published Git. Postflight verified 240 actual served static or
bundle members, three bundle bodies and 28 supplemental published Git inputs.
The served module was retained; no historical module or source substitution
was used. The first, superseded authored scope is preserved separately and
never launched a game.

All 33 installed file SHA-256 values match the existing original pins from
3668; the 31-member registered browser manifest and its sizes also match.
Executable SHA-256 is
`9eecc4e856bf95fe626c7651f42d89c6799b1a2e9244c904f8b7dc2e87a1b155`;
manifest SHA-256 is
`cd05192a64fd66dcdf2049ea41fab8e98a924cb2000b87cc5f2384f02427a1c9`.
The documented original WinZip wrapper remains absent. Nothing was fetched,
extracted, replaced or accepted under new terms. Installed-payload identity is
separate from native installer acceptance, which remains unverified. Any guest
writes stayed in the fresh browser profile/VFS; installed media remained unchanged.

## Authored checks and observed route

The existing browser-controller execution path was reused: pending/loading and
generic 404s remain nonterminal; production launch failure, Worker/page exception,
page crash, primary cancellation, endpoint closure and deadline are terminal.
Authored controls passed using the real production Worker startup, deliberate
Worker import failure, unchanged 20-second readiness timeout, visible capture
and a trusted mouse hold/release of approximately 503 ms. Startup-stage observation
added no timer or guest lock. Focused Worker startup, launch progress, startup
clock, batch clock and `check-load-pe-callers` checks passed. An initial auxiliary
identity checker needed explicit handling for its deliberately served authored
Worker URLs; that evidence-collector correction did not change emulator code or
rerun the original.

Chrome 151.0.7922.108 used a fresh temporary profile, normal registered settings,
Threads enabled, Auto slice, default clock/capacity behavior, audio enabled and
software DirectDraw. No rate, perf, state, optimizer, sound or guest-patch override
was applied. The existing `profile-web-frames.js` adapter adds a registered app
option if the desktop picker omits it; it does not change the app configuration.
The browser reported ANGLE/Mesa llvmpipe software rendering. No hardware-GPU,
FPS or audible-quality result is claimed, and CLI service-clock numbers are not
browser measurements.

Every route action followed a personally reviewed current browser image:

1. `01-welcome.png`: welcome screen; one balanced Enter press.
2. `02-welcome-enter-main-menu.png`: visible New Game; a 300 ms left click at
   current page coordinates `(302,392)`.
3. `03-new-game-menu.png`: visible Baptism of Fire; a 300 ms left click at
   `(270,429)`.
4. `04-mission1-briefing.png`: still loading; no Escape was sent.
5. `05-briefing-visible.png`: actual briefing and “Press Escape to skip”; one
   balanced 100 ms Escape press.
6. `06-briefing-escape-once-camera-tour.png`: rendered first mission camera tour.
   No further guest input was sent.

Mouse release receipts and guest `WM_LBUTTONUP` log entries are retained.
The document-level input listener did not observe every menu mouse-up, so it
alone is not complete delivery evidence. The last live sample, at
`2026-12-12T21:31:49.439Z`, reported running main endpoint 1, two active guest
threads, no trap, mouse mask 0, no held keys and input queue 0. No selected
actor, two neutral selected-player views, ground click or terrain-relative
movement comparison was reached.

## Cancellation and closure limits

At `2026-12-12T21:31:49.697Z`, the native supervisor recorded incoming SIGTERM
and propagated it into its process tree. The controller also recorded SIGTERM.
The sender and upstream reason are unknown. This was an actual primary
cancellation, not an incidental auxiliary-watcher or outer-ancestor failure.
The finite deadline had not expired and the disk guard did not trigger.

Native exit status is 143 with `leaked:false`. Chrome exited by SIGKILL, with
both browser output EOFs observed. The normal host-stop collector failed with
`Attempted to use detached Frame`; its final observer flush also failed after
the connection closed. Consequently normalStop, guest-memory-release ACK,
nested renderer/audio retirement and normal browser exit are **unknown**, not
successful. The page event collector reported no PE/Worker/page exception
before cancellation and no collector errors of its own. All 168 recorded PIDs
across the seven supervised build/test/browser scopes were absent on postflight;
temporary browser profiles were removed. The closed endpoint was not contacted.
No Boat box was created: box ID/state/expiry/create/delete/stop receipt are null.

This is a bounded interrupted browser route, not a reproduced emulator fix or
first-movement acceptance. The interruption does not replace the missing movement
evidence, and it does not justify inventing a code change or retrying this scope.
