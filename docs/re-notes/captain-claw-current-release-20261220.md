# Captain Claw current release check, 2026-12-20

This P1 check finds a remaining normal-Quit failure: after all promotional
pages are dismissed, the window disappears but its process keeps running
and memory remains allocated. Fresh ordinary La Roca movement, jumping,
coin collection, an Officer encounter, firearm response and generated audio
work. No release pass is claimed. The first scope's separate optional
profiling dependency failure is preserved below.
Evidence: `scratch/runs/P1-captain-claw-current-release-20261220/`.
Guest input and read-only observations exercise the emulated Windows 98 API.
No original game bytes, game state, CPU gate or emulator code is changed.

Published source `c74d991a4e02b0ec9f95f7277a1fae53f8888243` freshly compiles to
module `03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`.
A Git-scoped source reader excludes preserved foreign proposals. All three
original installer-produced runtime files match the maintained gameplay test's
SHA-256 pins. The browser scope waits for all three emulator locks before its
finite native/control deadlines start. Chrome's child environment omits only
DBUS_SESSION_BUS_ADDRESS; its startup bound remains 15000 ms.
Both scopes use headless Chrome on the shared ops host, normal guest Workers,
the app's default clocks/settings and original native 640×480 mode.

The existing current-main-6396 recipe is a historical fixed-work entry;
its December 15 source and module do not establish current CPU performance.
This check does not repeat the blocked public-game recorder attempts or use
shared-host wall cadence as CPU time. No quiet box or deployment is created.

## First fresh gameplay scope

Ordinary Single Player enters La Roca. The first early screenshot is still
settling and has a partially black scene; the later neutral image is complete.
DirectInput Right scrolls the camera while Claw remains near screen center.
Right plus Space produces a visibly airborne jump and score 0 to 600.
Health is initially 100 and ammunition 10. Continuing right with the sword
key reaches the identified purple, plumed Officer behind the stacked crates;
health drops to 90 and later 40. An Alt shot shows the pistol flash and
ammunition 10 to 9. No enemy defeat, sword hit or crate destruction is claimed.
The native canvas captures retain the full 640×480 surface and HUD.

The separate capture client initially uses Puppeteer's default viewport,
changing the page from 1280×900 to 800×600. Its first cadence window belongs
to that smaller page. The client then explicitly restores 1280×900 and uses
`defaultViewport:null`; the encounter window below belongs to the restored
size. Original native game resolution remains 640×480 throughout.

| Actual gameplay window | Page viewport | Canonical presents / seconds | Presents/s | Complete one-second bins |
| --- | --- | --- | --- | --- |
| Jump past barrel/crates, then neutral | 800×600 | 462 / 8.036870 | 57.4851 | 59, 59, 56, 59, 57, 57, 57, 55 |
| Advance into Officer corridor, contact/health loss, then neutral | 1280×900 | 464 / 8.047195 | 57.6598 | 54, 54, 58, 58, 59, 59, 60, 59 |

Only numeric slot-1 DirectDraw notifications are counted. The respective
924 and 928 slotless wrapper notifications are excluded. Median presentation
intervals are 17.035 and 16.725 ms. These are short shared-host diagnostics
of this corridor, not large-crowd, physical-display or quiet CPU measurements.
The existing GAME overlay reports roughly 55–59/s; its verifier rate is zero,
so it does not supply an independently verified exact step denominator here.
Raw windows and input ledgers are retained in `first-scope-analysis.json`
and `browser-busy/`.

After the firearm action the running AudioContext analyser has peak 0.1650202
and RMS 0.0534915 across its waveform samples. This proves generated nonzero
audio, not physical speaker quality.

## Optional dependency failure

The coordinator's optional profile action requests the untracked foreign
`tools/profile-game-workers.js`. The published-source reader correctly refuses
that unpublished dependency; no helper executes and no profile is collected.
The unhandled run-local error closes the browser before normal Quit. Native
and wrapper exits are 1, signal null, with no leaks; all 27 tracked PIDs are
absent and the private Chrome profile is deleted. This is a coordinator
dependency mistake, not an emulator regression. The failed scope and its
refusal are preserved. No foreign helper is copied into an overlay or adopted.

A separate fresh `browser-quit` scope removes that optional dependency and
keeps the fixed no-resize capture client. It runs under the same three
emulator locks; the closed first endpoint is not reused. The optional missing
Git `build-info.js` request is separately retained and does not cause either
failure.

## Fresh ordinary Quit: window gone, process still live

The second scope freshly enters La Roca, reproduces Right and an airborne
Right/Space jump, score 0→600, Officer-corridor movement and an Alt shot
with ammunition 10→9. Later health is 60; no enemy defeat is claimed.
Its 1280×900-page gameplay-only window records 442 canonical slot-1 presents
in 8.082725 seconds, or 54.6845/s, excluding 884 slotless notifications.
Complete one-second bins are 54, 47, 48, 55, 56, 59, 59 and 59; the median
interval is 17.175 ms. Audio peak is 0.2035657, RMS 0.0948279. These remain
short shared-host observations, not quiet CPU or supported-hardware results.

Ordinary Escape → End Game → Yes returns to the main menu. Quit → Yes
opens six original promotional pages, each dismissed with Space. The sixth
dismissal returns to the desktop. Nevertheless, the retained host reports
`running:true`, memory unreleased, an active main thread and an exited audio
thread. Three read-only guest-Worker observations retain the same
`PeekMessageA` import thunk, previous guest call `0x4ac89b`, quit flag zero
and an empty post queue. No register, queue or guest state is changed.
The static original loop checks WM_QUIT and the original quit method has
a PostQuitMessage call; its actual callback/quit delivery remains to be traced.
Desktop return alone is not a successful process-exit test.

The coordinator explicitly closes this failed scope before its unchanged
480-second control bound. The harness reports “control scope ended without
verified natural exit”; native and wrapper exits are 1, signal null, with
no leaks. All 30 tracked PIDs are absent and the private profile is deleted.
This cleanup is not credited as guest Quit. The live observations, original
loop/caller disassembly and `second-scope-analysis.json` retain the failure
for a fresh causal investigation. No emulator repair has yet been established.

No emulator code was changed. Normal process exit, a representative larger
busy scene, current fixed-work replay/quiet CPU and supported-hardware release
requirements remain open. The older current-main-6396 recipe stays historical.
