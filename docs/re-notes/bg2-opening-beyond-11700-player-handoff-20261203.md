# BG2 opening beyond11700: player handoff, 2026-12-03

**One fresh current-build original route reached ordinary Imoen dialogue,
recruited her, returned to the party HUD and moved the selected hero.**
The final capture was personally inspected. No concrete emulator defect was
demonstrated; no source or tests were changed.

Evidence: `scratch/runs/20261203-bg2-opening-beyond-11700-player-handoff/`.
One fresh original route; no closed endpoint, old snapshot or old module was
resumed. This investigates emulated Windows guest input for compatibility,
not real-user input capture. The prior b152c18f7 route's frozen820s cutoff
does not establish a game stall.

## Preparation and finite bounds

The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passed;
its lock was released before the game. Current build provenance, all645
installed originals, the644-support-file manifest, and actual CLI-mounted
standard inputs were checked. BGMain SHA256 remains
`944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b`.
Absolute Node24.18.1/libuv1.52.1 passed clock-domain/procfs qualification;
the actual CLI executable, environment and namespace were checked before
guest advancement. A unique current module and source diffs preserve recovery.

Predeclared action admission1800s, independent quit1860s, CLI1900s,
native1920s and cleanup1930s; per-command ACK45s, max30000 batches,
max2000 per step, max1900 commands. The512MiB app holds weighted slot2.
Clock remains batch/10ms, batch size100000, cooperative threads,800×600.
Disk reservation and native forecast guard require at least6GB free.
Only one rolling/final capture is retained. No performance measurement,
benchmark box, browser, download, guest patch/write, forced call, imported
character/save, alternate clock or worker is part of this route.

Creation replay used the previous successful balanced move/down/up and A
down/up inputs: `a`, male human Lawful Good Fighter, rolled abilities
10/13/14/11/12/17, original proficiencies and appearance. At request5 the
file helper's55s aggregate wait expired while two sequential area-loading
steps were being processed. Existing controller records subsequently showed
every CLI command successfully ACKed within its own45s deadline and the
complete request5 capture at5200. No request was retransmitted; no CLI
failure or unknown runtime was observed. Later advancement requests contain
one step each to stay within the helper's aggregate wait.

## Observations

Creation and the automatic opening matched the previous route through11700.
Further acknowledged steps showed the scream subtitle at12200 and the
red-haired actor moving to the left doorway at12700. At13200 the GUI returned
with one hero portrait and ordinary **Imoen** dialogue: “Wake up, you!”
This establishes the previously unknown live dialogue identity and handoff;
the old820s cutoff was not a diagnosed script stall.

Visible responses were chosen with balanced keys:1, Continue,3,3, three
Continues,1, then two Continues and End Dialogue. The actual command log
and reviewed rolling-image journal retain the precise sequence and text.
At14010 the final line ended “Now let's go!”; End Dialogue triggered the
original game's automatic Saving Game screen at14190. No manual guest save
or diagnostic guest-memory write was requested.

At14490 normal dungeon HUD and **two party portraits** appeared, including
Imoen's. The player chose the cooperative dialogue exit and she joined the
party. Selecting the hero portrait at760,50 and clicking walkable ground at
252,378 then advancing200 batches moved the hero down-left by14750. The
camera also shifted, so displacement is established relative to the companion:
hero-minus-companion screen offset changed from approximately(+27,-30) to
(-39,+60). The companion remained near the cage. This is a player-directed
party consequence beyond the automatic opening, not a camera-only claim.

The sole retained `final.png` shows the normal HUD, both portraits, the hero
on the lower walkway and Imoen beside the open cage. Audio, combat, other
party recruitment, browser behavior and performance are unqualified.

## Checkpoint, identity and closure

One useful current-build checkpoint was requested at14750. After one further
batch, `snapshot-status` reported `done:true`, batch14751, lastRefusal:null.
The unique compressed `control-checkpoint.wasnap` is58305298 bytes, SHA256
`4f93a81cf806c1ecacb49bbec6b42d542bf5f41270f13d993034b1c088665cf7`.
Restore/verification remain **UNKNOWN**; no second route was authorized or run.
Use the retained module, runtime inputs, command flags and recovery recipe
for a separately authorized continuation; do not substitute a newer module.

Runtime source Git was `a2b2231cddf6f173d1d337bbc1d992f36d31334d` plus
the retained relevant binary/new-source patches. Canonical module SHA256:
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
actual maintained snapshot-enabled compile:
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.
The actual-read audit exited0 after818 unique input paths. All645 originals,
CLI standard inputs and actually read paths matched at postflight. Existing
stdole2 was selected/read; absent optional stdole32 was unselected. The logged
BG1 patch-byte refusals and missing real shell32/ole32 warnings did not prevent
this route; they are not newly diagnosed blockers or full DLL coverage claims.

All336 commands have sequential successful raw ACKs matching the controller
values, each inside45s. Forty mouse pairs and five key pairs are balanced.
Actual quit ACK, stdin finish, stdout/stderr EOF and CLI close0 are recorded.
Controller/slot and both native scopes closed0; native `leaked:false`,
`pollError:null`. All five tracked PIDs are absent and the owned slot2 probe
was free at postflight. Minimum native sampled free disk7514001408 bytes
exceeded6GB; postflight free7713243136 bytes. No scope was restarted.

The outer tool session returned143 after the completed native receipts; its
signal cause is **UNKNOWN**, so normal outer-shell exit is not claimed. The
board-watcher tool also completed143 with unknown signal cause. No stale
endpoint was contacted after quit. Box ID/state/expiry/create/delete/stop
receipt are all null. Evidence/result.json is published last after artifact
readbacks and the explicit own-note commit with immediate strict-SSH pull/push.
The initial publication's fetch used HTTPS: appending a command-local remote
URL did not replace Git's first configured URL. Its trace is retained. The
publication correction uses a command-local URL rewrite and verifies actual
SSH upload-pack/receive-pack; no repository configuration is changed.
All ownership is then released and this single task stops.
