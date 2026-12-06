# Stock LF2: configured CPU wins a completed normal match

Run: `scratch/runs/lf2-stock-ai-opponent-match-progress-20261206T003822/`.
One normal fresh boot reaches a stock VS match through original visible menus.
Personally inspected selection shows exactly one **Computer**, John, and human
P3 Template, both Independent. No P2 joins. The retained Summary at batch4928
shows Com **Win (Alive)**, Kill1, Attack600, HP Lost0; P3 **Lose (Dead)**,
Attack0, HP Lost600. Time is00:35. This proves an AI opponent, autonomous
combat, inflicted damage by the CPU and an actual completed round. It does
not prove player-inflicted damage, a successful player strike or player victory.

This is Windows98 emulator rendering/input compatibility inside the original
guest. No guest patch, roster modification, synthetic state, memory expansion
or Wine reference is used. The existing authentic stock index is mounted in
the isolated VFS; the prepared reduced index on disk remains unchanged.

## Choice, route and personal observations

S4942 contains two humans and no CPU. Documentation grounds Esc as Quit and
F4 as restart, without a return to character setup. The fresh-boot option was
chosen before launch; no snapshot load or second original occurred.
The route follows the previously observed stock VS route: title hover/click,
VS Enter, P3 join Enter, Right Template, Enter fighter, Enter Independent,
Enter default one CPU, Enter default random CPU fighter, Enter Independent,
Up, Up, Enter Fight. Random visibly resolves to John before Fight.
There are12 setup decisions including title activation (11 keyboard choices).

At4807 John is labeled Com, P3 is already hurt. Twenty no-input batches move
John and knock P3 left while P3's bright-red bar shortens. P3 subsequently moves
from approximately x43 to x174 under balanced Right input. The apparent short
John bars in intermediate frames are not claimed as damage: the Summary
reports HP Lost0. Three balanced combat actions are Right+Enter20/up5,
Right25/up5, Right+Enter40/up5. The third ends at the completed Summary4928.

A fourth queued balanced Enter2/up8, intended as another combat action,
actually accepts the Summary and returns to the match-settings screen4938.
This confirms a real round transition. It is an additional postmatch menu
acceptance beyond the12-decision setup count when title activation is included;
that bounded-task overrun is retained explicitly. No further Fight was chosen.
The scope then closes through ordinary Quit, native0, guest0 and both EOFs.
Every named PNG was personally inspected, including the checkpoint and the
Summary/returned-settings captures. No successful P3 attack animation is claimed.

## One new normal checkpoint and exact recovery

The supported snapshot-control save writes `ai-match.wasnap` at quiet batch4828,
after the autonomous-combat observation and before player actions. It reports
done with no refusal. `new-resume-exact.json` is the complete absolute Node,
argv, environment, stock mount, module and snapshot identity recipe. It uses
`--snapshot-load` and never the old control endpoints. Future transport must
refresh runtime pins; no restore was executed in this task.

Offline production-format verification checks every chunk/trailer digest and
compares the reconstructed full512MiB memory SHA-256 to the parked live state.
The original module has4411 saved mutable globals; its snapshot wrapper has
4412 live globals. All4411 saved values match separately, and the extra live
`__wrg6202` wrapper depth is0. Changed saved value, nonzero depth and extra
schema-entry controls all fail. No undefined unsaved value is treated as saved,
and no assertion or refusal is loosened. The module remains the retained
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.

## Preparation, closure and preservation

Before any transport the actual runtime closure is refreshed:388 source pins,
522 inputs, MIDI helper, dynamic facts,153 compiler inputs and compiler stages.
The production fixture proves numeric39 and balanced mouse consumption/dispatch,
immutable nonce, max5TOTAL steps, rejection of6 before sending,29 atomic ACKs,
ordinary Quit/native0/bothEOF. The original has2112 matching atomic ACKs, no
UNKNOWN, resend or stale contact. All runtime/media pins match postflight.
`verification.json`, `identity.json`, compressed Git patches and owned-script
patch retain recovery without a source-tree archive. No maintained code changed;
no build or code-test claim is made.

The600s native bound,180s admission, global weighted slot and home disk floor
apply to the sole original. Own processes exit and the slot is released.
No workers, WARP recording/requalification, CPU measurement, boxes, module/media
copies, network other than required Git publication or public deployment.
Box ID/state/expiry/create/delete/stop receipt are null. The complete predecessor
9.6s combat WARP and reduced canonical0ed643c1e are untouched, as are the prior
rejected deletion and its entire combined action. `final.txt` precedes
`result.json`, written last.
