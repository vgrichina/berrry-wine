# BG2 current-main Minsc cell release, 2026-12-04

**Ordinary dialogue opened Minsc's cell and reached his free-state
conversation. Recruitment remains unverified:** an external SIGTERM closed
the run during the following dialogue. No emulator defect was established
and no production code or tracked test was changed.

Evidence: `scratch/runs/20261204-bg2-minsc-current-gameplay/`.
This is original-game compatibility engineering in the Windows 98 WebAssembly
emulator. Guest input and read-only state inspection serve that purpose;
there were no forced game calls, guest patches or guest memory writes.

## Current module and recovered route

Read the current game notes, qualified-party-gameplay benchmark prerequisite,
corrected DirectInput export-coverage recipe, earned party capsule, and original
Minsc dialogue map. The December 3 earned S14751 checkpoint requires canonical
module `f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Current maintained build-provenance verification instead passed all 152 compiler
inputs and canonical module
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
The maintained snapshot transform actually compiled was
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
The incompatible old snapshot was declined offline, without attempting restore
or substituting its historical module. No new snapshot was saved.

The documented opening route was recovered through 302 unchanged ordinary
commands, omitting old capture/save/quit commands, to batch14750. The personally
viewed `opening-handoff.png` showed the normal HUD, hero and Imoen, two portraits,
and the selected hero on the lower walkway. A ground approach580,320 followed
by an ordinary occupant click682,210 reached MINSCA0 at15150. Jaheira's key and
rescue were unnecessary for this separate Cell02 route and were not repeated.

The runtime used absolute Node24.18.1/libuv1.52.1, cooperative guest threads,
800×600 output, batch100000 and the unchanged10ms batch clock. Runtime Git was
`7d84719135075ffb6c8ff29c692100c1b76e59a6` plus retained tracked binary diffs
and untracked-source patches. The unique tested current module and compiler
facts are retained; game media and source trees were not copied. All645 original
files matched the retained inventory before and after the run. All838 actually
observed input paths also matched their runtime hashes at postflight.

## Viewed dialogue and guest-state evidence

Every dependent dialogue image was personally viewed before the next choice.
The route matched the [original MINSCA/IMOENJ map](bg2-minsc-original-recruitment-dialogue-static-20261203.md):
0→1→8→20→IMOENJ7→43→32→24→11→26. It used the visible first warrior-spirit
response, third outburst threat, intervening Continues, third weak/leave
response and first insane/stay response. End Dialog at26 then executed the
ordinary authored release transition t46.

At15750, `minsc-released.png` shows the changed cell-door geometry and the new
MINSCA40 conversation saying the bars bend and Minsc and Boo are free. The hero
has moved closer through the doorway. Continue reached MINSCA41 at15800,
acknowledging that the hero made him angry enough to break free
(`minsca41.png`). These are concrete object/dialogue consequences beyond the
existing floor movement. A further balanced Continue and50 total batches
produced the same image at15850; transition42 was **not** observed. No reason
for that unchanged image was established before process closure.

Read-only extraction of the game's own automatic `BALDUR.GAM` supplies an
independent **baseline**, not post-release membership evidence. Its GAMEV2.0
party count is2: hero `a` and the creature using `IMOENJ`, both in AR0602.
`baseline.gam`, `baseline-state.json` and the exact extraction command are
retained. The small run-local decoder checks header/party/embedded-CRE bounds
and signatures; seven synthetic field/bounds checks passed. Layout was checked
against [GemRB's GAM importer](https://github.com/gemrb/gemrb/blob/master/gemrb/plugins/GAMImporter/GAMImporter.cpp).
The initial control snapshot and final guest-thread register/wait states are
also retained in `guest-state-evidence.json`. No final raw Cell02 flag, new
party save, Minsc portrait, new XP award or independently controlled Minsc walk
was captured. The release claim rests on the viewed object change and the
authored free-state conversation, not on treating the baseline save as final.

## Termination and limits

All419 actual commands received successful matching raw ACKs; mouse and key
edges balance. At23:18:25Z the native supervisor received external SIGTERM,
before its declared deadline and without a disk trigger. Signal source is
**UNKNOWN**. CLI close0 and both EOFs were observed, but there was no quit ACK
or stdin finish, so normal quit is unproven. Native receipt reports no tracked
leaks. All four tracked game-scope PIDs and the owned board watcher are absent.
A subsequent local request16 was written before its helper noticed the close
file; the helper refused it and the controller dispatched none of its actions.
No endpoint was contacted again and no second game ran.

The route used one weighted slot for the512MiB app. Its owned flock process is
absent; a postflight free-lock probe found slot1 busy, so global slot freedom
is not claimed. Sampled minimum free disk was7,419,035,648 bytes, above6GB.
The native disk guard was6.1GB. Actual finite guards were45s per ACK,2760s
action admission,2820s independent quit,3000s CLI and3120/3140s native/cleanup;
the inherited `command.json` bounds subobject contains older values, while
the retained executed scripts establish these actual bounds. Maximum batches
was30000; the run ended at15850. No wall-time performance claim is made.

Only this note and the game-note pointer are committed, with immediate pinned
SSH pull/push. No fresh full build was required for these documentation-only
changes; the runtime used the verified current compiled artifact above. Selected
named screenshots, exact commands/ACKs, source recovery patches, guest-produced
baseline and native receipts remain in ignored evidence, with result.json last.
Recruitment, combat, browser/audio behavior and restore equivalence are untested.
No benchmark, Boat box, download, worker, public deployment or rejected-action
retry occurred. Box ID/state/expiry/stop receipt are all null. Ownership and
owned resources are released at task end; this single-task worker stops.
