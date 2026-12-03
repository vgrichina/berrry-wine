# BG2 original Jaheira recruitment and control, 2026-12-03

One original-demo continuation recruited Jaheira and demonstrated ordinary
control of her character. After the reviewed key/cage route, the visible
release response 1 and End Dialog produced her third party portrait. Selecting
that portrait and clicking the walkway moved Jaheira out from the cage
threshold while the other two actors stayed in place. The run quit immediately
at batch18716. No emulator defect or source change was needed.

Evidence: `scratch/runs/20261203-bg2-jaheira-release-recruitment/`.
This is compatibility engineering of emulated Windows guest input for the
Windows98 WebAssembly emulator, not real-user input capture.

## Original continuation

The earned14751 checkpoint was referenced in place:
`20261203-bg2-opening-beyond-11700-player-handoff/control-checkpoint.wasnap`,
SHA256 `4f93a81cf806c1ecacb49bbec6b42d542bf5f41270f13d993034b1c088665cf7`.
The canonical module is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`;
its maintained in-memory snapshot twin is
`81160253c01e0b30e7de87aa4c97f7e955f385ec3e4b027e24ad14068fae3217`.
Restore passed the current module/configuration/schema/part-digest gates,
six instances and19 host parts. No overrides or opening fallback were used.

`reviewed-route.json` recovers the218 non-capture commands from the previous
key/cage run's actual `commands.ndjson`. `route-validation.json` proves this
run matched that prefix exactly, from14751 through18296. The yellow key
visibly moved from the left container to the first right backpack slot at
16311 (`key-row.png`, `key-transfer.png`). The cage opened and fresh relief
dialogue appeared at18296 (`release-dialogue.png`), matching the reviewed
unlock. All named captures were personally inspected. Early image-view and
next exact-route segment operations shared tool calls; this is not a claim
that every early segment dispatch waited for model review. The later key
response, release, recruitment and movement decisions followed image review.

## Recruitment and movement

At18296, release response1 reads “We will leave immediately, and celebrate
once we are out of this hole.” Ordinary balanced VK49 selected it. At18376,
Jaheira says it is good to share the hero's company again and offers End
Dialog (`companionship-response.png`).

An ordinary balanced click at403,569 ended the dialogue. At18506,
`recruited-party.png` shows Jaheira as the third right-side party portrait,
a green ring beneath her at the opened cage, and the party experience message.
This establishes membership beyond dialogue text alone.

Clicking her third portrait at760,235 selects her at18536: only her portrait
is highlighted, and the action bar changes to her abilities
(`jaheira-selected.png`). She stands near454,125 at the cage threshold.
One balanced ground click at431,215, followed by150 batches, moves her to
roughly431,207 on the walkway at18716 (`jaheira-movement.png`). Her third
portrait remains selected; the hero, Imoen and cage geometry stay fixed.
The pointer move away was queued without another gameplay batch, so the
capture still shows the prior ground cursor. The actor displacement and
portrait selection, not that cursor, establish her movement consequence.

The positive result was personally inspected, then quit followed without
further gameplay. Post-release work was420 of1000 batches and four of eight
interactions: response1, End Dialog, third-portrait selection and one ground
move. No second route, restart, combat extension or forced dialogue occurred.

## Checks, identity and closure

The full ordinary `flock /tmp/wine-build.lock bash tools/build.sh` passed;
the lock was released before gameplay. Focused control-session,
snapshot-control/configuration, snapshot-session preflight and actual CLI input
source checks passed. Tiny emulator tests held weighted slot2. The registered
game uses the default512MiB memory and held one free weighted slot2 throughout.
Absolute Node24.18.1/libuv1.52.1, the actual CLI executable/environment/time
namespace,645 originals,644 manifest entries and27 standard CLI-mounted inputs
qualified. All819 audited runtime reads, media, module, checkpoint and source
pins matched postflight. No module, media or checkpoint copy was made.
Git identity and relevant binary/new-source patches preserve source recovery.

All267 raw ACKs match their commands. The29 mouse pairs and nine key pairs
are balanced, with no held edges. Maxstep was220, below2000. Actual quitACK,
stdinfinish, bothEOF and childclose0 were observed. Native supervision exited0
with no leaks; all four tracked PIDs are absent and slot2's free probe passed.
The process scope is closed and was never contacted again. Build/focused
commands returned0; separate native receipts for those checks are not claimed.

Independent action/quit/CLI/native/cleanup deadlines were
1380/1440/1500/1520/1540 seconds, with45-second ACK bounds. Native minimum free
disk was6211866624 bytes, above6GB; retained evidence is below40MB.
The append-only board watcher is joined at publication. Only this owned note
is committed, followed immediately by strict-SSH pull/push; result.json is last.

Remaining uncertainty: the key's exact tooltip identity, whether it was
consumed, and the door's internal state were not inspected. Browser/audio
behavior and later gameplay are untested. Recruitment and short character
movement are established separately from those unknowns.

No guest patch, forced call, hittest instrumentation, synthetic interaction,
new snapshot, browser, WARP, timing measurement, Boat, download, deployment,
rejected-action retry or worker spawning occurred. Own box ID/state/expiry/
create/delete/stop receipt are all null. Ownership and processes are released
at completion; this single-task worker stops.
