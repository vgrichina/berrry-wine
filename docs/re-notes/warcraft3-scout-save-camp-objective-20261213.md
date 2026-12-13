# Warcraft III: ordinary scout save and group camp encounter, 13 December 2026

Run `warcraft3-scout-save-camp-objective-20261213T4960` loads the retained
ordinary scout save, gathers Thrall and three grunts, and resolves the gnoll
camp with **one group attack-move**. All four friendlies survive. F12 advances
to the explicit next instruction: select Thrall and click **Hero Abilities**
to spend his hero point (`32-next-hero-point-instruction.png`). That instruction
is not performed. F9 remains the main Find The Prophet quest, without a
completion marker. This verifies camp/tutorial progress, not mission completion.

This is Windows 98 WebAssembly game compatibility/rendering/input engineering.
No emulator defect or production fix is established. No private unit/map arrays,
guest-memory writes, save decoding/editing, forced clock, cheats, host restore,
Wine reference, performance, Boat, deployment or second encounter is used.
All historical rejected actions remain frozen, including 4840 and the entire
4896 rejected batch. This single-task worker launches no agents or workers.

## Save restoration and identity

The three exports from `warcraft3-first-prophet-objective-finish-20261213T4940`
are verified against **every** `save-export.json` size and SHA-256, copied to
this new run, fetched and hashed again before mounting at their exact guest
paths in a fresh private VFS:

| Guest path under `c:\save\profile1\` | Bytes | SHA-256 |
|---|---:|---|
| `campaigns.w3p` | 309 | `690c56f28d1e841a457402825a03790bf6671d4a1a5a8a62a65fb4848a0e5550` |
| `campaigns.w3v` | 102 | `fe6ce189a800fa713434ce0da2f893793046550a410683ba59cb976e14f81ddf` |
| `prophet4940scout.w3z` | 1769055 | `148f1ad8a4ec2461a4bf994cc60f1eb8137259a0c2ff7ce56b1aa1cf2bd77ead` |

No candidates/media are written. Ordinary Single Player → Load Saved Game
lists `prophet4940scout` and Chapter One: Chasing Visions. Load Game reaches
the normal PRESS ANY KEY prompt; Space resumes the saved world. The skull-lined
road, rock spires, fallen scout and Thrall position match retained 4940
`53-save-finished.png`. Initial restored Thrall is Level1/439of500 HP/285of285
mana, regenerating toward full health. F12 retains the defeated-scout and
select-all/attack-move camp instructions; F9 retains both original objectives.

Launch Git is `396f3199a7da49c485802632973f2d1a80d0fad9`; all 160 source
input hashes match its Git blobs. Compiler/build fingerprints and canonical
module SHA-256 `4b064fcafda515f0e5bbb740e199e3b51f8c25ef9ff977cbbb8962c1bce48362`
match the published BrushPoint4948 module. Concurrent source WIP is recorded
in `source.patch` and excluded from that module. All 393 served JS/HTML
responses match launch Git; all twelve original media match before and after,
and the registered app manifest matches the retained media manifest.

One headless Chrome151 SwiftShader uses `defaultViewport:null`, registered
`-opengl -window`, default Worker/512MiB/expanded cache/audio/clock/CPU/backend.
AudioContext is running; sound quality is unverified. Current composited DOM
geometry is x10/y194/940×681, backing canvas800×600, viewport1280×913.
Decisions use composited screenshots and visible game UI.

## Group selection and one encounter

Ordinary minimap camera clicks return to the revealed village. A drag selects
three grunts (`17-grunts-selected.png`): three portraits, full green bars and
active grunt680/680 HP. Shift-clicking Thrall's top-left icon adds him; the
change becomes visible after the next camera observation. Control+1 stores
the four-unit group. Balanced double-F1 centers Thrall; `1` restores the group.
`20-four-unit-rally-view.png` shows Thrall plus three grunt portraits and
Thrall500/500 HP/285/285 mana.

One right-click rallies all four beside Thrall on the scout road
(`21-group-arriving.png`). Four further ordinary right-click approach orders
use currently revealed south road, preserving the group with the same normal
camera/group keys. No hostile is engaged on this approach. A brief balanced
ArrowDown pan reveals three standing gnolls in the camp, beside the hut,
fallen tree, mushroom-covered rocks and dirt road (`26-revealed-camp-camera.png`).

The sole attack-move is ordinary `A` then left-click on visible open camp
ground at DOM630,527 (commands049/050). At eight seconds,
`27-one-group-attack-move.png` shows all four friendlies engaging the three
gnolls and the game's automatic-engagement hint. One further15-second
observation, with no combat input, shows no standing enemies and all four
friendlies alive (`28-camp-settled-interval.png`). Thrall is Level2/550of550
HP/330of330 mana. The three grunt portraits retain green health bars; exact
individual postcombat numeric HP is not inspected. No additional targeted
order, ability, healing, withdrawal or combat/micro loop occurs.

Postcombat F12 explicitly says “Good job,” explains the gained level and hero
point, and then instructs selecting Thrall and clicking Hero Abilities.
Short bounded observation between F12/F9 captures lets that narration finish;
no further gameplay order is issued. Final F9 is unchanged. The run stops at
this next tutorial instruction without spending the point or moving onward.

## Closure and limits

Admission is slot1 at09:37:52.012 UTC, with the fixed20-minute deadline
09:57:52.012 and cleanup reserve through09:58:32.012. Ordinary primary Quit
closes early at09:47:57.133: runtime and render retirement acknowledged,
render finished, memory/instance null, audio closed, no forced retirement,
pinned memory, release error or cleanup error. Quit reply is successful.
Native exit0, null signal/termination cause, `leaked:false`; all24 tracked
runtime PIDs and the outer receiver are absent. Process discovery is sampled.
The task's separate finite board watcher is stopped before sealing; its receipt
and final PID checks are retained. No closed endpoint is contacted or restarted.
Sampled free disk minimum is9,286,041,600 bytes.

Node24.18.1 pins/media/manifest/served-code checks and the LoadPE gate pass.
This task makes documentation-only tracked changes: no production repair,
new PE, authored regression, exact reversion, fresh full build or postfix
original applies. CI is unverified. Box ID/state/expiry/create/delete/stop
receipt are all null. Evidence retains selected named DOM captures, ordinary
input receipts, exact save bytes, module/compiler facts, source diff and own
helper recovery patches; `result.json` is sealed last.
