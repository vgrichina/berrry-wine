# BG II fresh browser check, 2026-12-20

**Assigned scope passed:** a fresh original New Game in the default browser
Workers completed manual character creation, the opening and Imoen dialogue,
deliberate hero movement onto the right walkway, nonzero generated audio and
the original normal Quit sequence. This is an opening-route result; combat,
subsequent areas, audio fidelity and a full release qualification were not tested.

Run: `scratch/runs/P1-bg2-current-browser-release-20261220/`.
Corpus candidate: `baldurs-gate2-demo`; browser app: `baldurs_gate2_demo`.
Guest input is solely Windows 98 emulator compatibility work.

## Original media and published source

Before launch and after closure, all 645 installed comparison files matched,
totaling 850839386 bytes. BGMain.exe SHA-256 is
`944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b`.
All 644 browser support entries resolved uniquely to original files and guest
paths; the executable was mounted separately. The manifest remained unchanged.
There was no imported save/character, replacement media, guest patch, settings
override or readiness bypass.

The single attempt used published main `7be3755d79eca28eb08bb3d76463bb7fa2252374`,
selected after ALL3 admission, and its canonical 2946661-byte module SHA-256
`72d3f9024fdb7d30092536784c7350c2879fda7daee69f9e5c40a29ee8c4b92e`.
The Git source loader excluded concurrent worktree edits. The audit verified
292 distinct consumed source paths, 165 WAT/compiler inputs and 247 served
resource records; consumed source also matched then-current main
`3678f1e038301cf488ed73e231a2edf821edbed1`. The protected foreign source/test
patch remained byte-identical. Chapters and laptop Braid paths were not edited.
This was a canonical compilation under the build lock, not a full build.

## Reviewed original route

Chrome `151.0.7922.108` used the ordinary browser Worker route: six guest Workers
and 536870912-byte guest memory. The host FPS overlay was hidden with its normal
checkbox so it did not cover guest controls. Startup stayed at 15000ms, each
evaluation at 7500ms; only inherited `DBUS_SESSION_BUS_ADDRESS` was omitted
from the Chrome child environment. Absolute Node 24.18.1 supervised the native
scope. Missing, stale and wrong-command ACK controls passed; all 78 actual
commands had exact UUID/ACK and named PNG/hash review before dependent input.
No uncertain command was replayed. The 820 evaluations completed in at most 62ms.

Single Player → New Game reached the original creation screen. Manual choices
were male Human, plain Fighter, Lawful Good, the unchanged default abilities
14/10/14/11/16/11, six proficiency points (Bastard Sword four, Long Sword two),
default portrait/appearance/sound, and name `a`. The completed sheet was reviewed
in `36-name-done.png`, followed by original Accept in `37`. One short plus-button
click had no visible effect; after reviewing the unchanged count, ordinary
held-button input allocated the remaining points. No API defect was established.

Accept was issued at about 18:51:05Z. Loading/copying and opening animation
continued normally; Irenicus appeared before Imoen's reviewed dialogue at
18:55:28Z. Ordinary numbered replies and Continue completed the cooperative
conversation, ending with the original End Dialogue control in `55` at 18:58:01Z.
The Dec 11 CLI first-movement proof and Dec 7 externally stopped creation scope
remain separate historical evidence.

Hero selection was reviewed, pause/unpause used the ordinary Space key, and
`1` selected the hero alone (`60-hero-only-key-selection.png`). An earlier
floor click (`57`) did not establish displacement; no cause is inferred.
The reviewed command `61` clicked the actual right walkway at browser (460,515).
It showed the hero moving around the cage. After an input-free wait,
`62-hero-right-walkway-arrival.png` showed the hero on the right walkway while
Imoen and cage geometry stayed fixed against screenshot `60`. This proves
character displacement, rather than a camera pan. A later pointer move toward
the edge did scroll the camera (`63`); the pointer was returned and ordinary
hero selection recentered it (`66`), showing the resulting separation again.
The yellow four-arrow pointer is not treated as a destination marker.

The original audio analyser reported a running AudioContext and 256-sample
nonzero output during the opening (`41`: peak 0.3072413, RMS 0.1444765) and after
movement (`64`: peak 0.0185680, RMS 0.0093771). The earlier loading sample `38`
was suspended/zero and is retained honestly. These measurements establish
nonzero generated audio, not listening quality or continuous sound coverage.

## Normal Quit and closure

Escape did not visibly open Options; the original left-side Options icon did
(`69`). Quit Game → quit without a manual save returned to the original title
(`72`). Title Quit and its confirmation led through four original promotional
pages, advanced by ordinary clicks (`74`–`78`). Original `ExitProcess(0)` was
logged at 19:04:46.416Z, followed by the ready browser shell. Host Stop was not used.

`natural-retirement.json` recorded guest retired, no guest Worker, memory
released, forced false, exit code 0, no guest windows and no retirement error.
There is no separately recorded render-retirement ACK field; no extra assertion
is made about that field. Two post-exit `unexpected message sliceDone` log lines
were retained; they did not prevent the observed natural retirement. Chrome
closed with code 0 and both stdout/stderr EOF; its temporary profile was removed.
The native supervisor exited 0 with no signal, termination cause, polling error
or leaked process. Independent PID and watcher cleanup evidence is in the run.
No failed/stale endpoint was revisited.

The ALL3 request queued at 18:24:04Z and admitted at 18:43:26Z. Native execution
started at 18:43:41.329Z, with independent deadline 19:19:41.313Z and cleanup
bound 19:20:11.313Z. Natural scope closure and lock release occurred by
19:04:49.166Z. The earlier board entry's malformed deadline text is corrected
by these receipts. The disk monitor's minimum free space was 10552569856 bytes,
above the required 8GiB throughout; no disk cleanup intervention was needed.

`audit.json`, `postflight.json`, `capture-retention.json`, `RECOVERY.md`, original
command receipts, selected named screenshots and `result.json` preserve the
scope and recovery information. Only this findings note is published. There
was no production change, focused-fix test, full-build or performance claim.
Box ID/state/expiry/stop receipt are all null; no box or public deployment occurred.
