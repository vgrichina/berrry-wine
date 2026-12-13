# Warcraft III: Hero Abilities and river checkpoint, 13 December 2026

Run `warcraft3-hero-ability-next-tutorial-checkpoint-20261213T4972` restores
the unchanged 4940 scout save through ordinary Load Saved Game, repeats the
four-unit camp encounter, and **learns Chain Lightning Level 1** through the
narrated Hero Abilities UI. The group then reaches and resolves the murloc
river encounter. F12 advances to the treasure-chest pickup instruction;
pickup is not performed. This is the stopping checkpoint, not mission completion.

The requested ability is learned, but successful casting is **unverified**.
During the murloc encounter, ordinary selection, spell-button and target-click
inputs are attempted. The scene changes before the final click; the subsequent
image shows defeated murlocs and a dropped item, while mana remains 330/330.
Do not treat that attempt as a successful Chain Lightning cast. The encounter
resolves through the group's automatic combat. All four friendlies survive;
Thrall is 549/550 HP and 330/330 mana at the save attempt. Individual final
grunt HP is not inspected. F9 after learning still shows Find The Prophet
with both original objectives; no final F9 quest update is claimed.

This is emulated Windows game input/rendering compatibility work. No emulator
defect is established and no production code is changed. No private guest
unit/map arrays, hidden-map inspection, guest writes, save decoding/editing,
modified media/configuration, forced clock, host snapshot, WARP, performance,
Boat, Wine reference or second original is used. All historical rejected
actions remain frozen, including 4840 and the entire 4896 rejected batch.

## Route and visible evidence

All three 4940 exports are size/SHA-256 checked, copied unchanged, checked
again before mounting at their exact guest paths in a fresh private VFS.
The original `save-export.json` identifies the retained input files. Ordinary
Single Player → Load Saved Game → `prophet4940scout` → Load Game → Space
restores the skull-lined scout road and the select-all/attack-move instructions.
Thrall initially shows 426/500 HP and 285/285 mana, regenerating normally.

The 4960 route gathers three grunts by drag and adds Thrall by shift-click,
then assigns Control+1. Four portraits are verified before movement. One rally
and four short road approach orders precede one `A` plus ground click. The
500 ms camera pan overshoots; ordinary recentering and shorter camera pans
reveal the current camp before the attack. All three gnolls fall and all four
friendlies survive; Thrall reaches Level 2, 550/550 HP and 330/330 mana.
No additional targeted combat order is used at the camp.

F12 explicitly directs selecting Thrall and clicking Hero Abilities, then
clicking Chain Lightning. Ordinary hero-icon and command-panel clicks perform
both steps. `29-ability-narrated-choice.png` records the instruction;
`34-learned-ability-tooltip.png` confirms **Chain Lightning – Level 1**, 120
mana cost. The unspent-point counter disappears and the normal spell command
appears. Waiting briefly produces no later instruction, so the four-unit group
continues along the visible road south, then toward the revealed river.

At the river, `48-river-narration.png` records the grunt's murloc report and
the narrator's instruction to cast Chain Lightning on one. Ordinary group
movement approaches the visible river; no hidden targets are inspected.
`53-murloc-encounter.png` shows the live encounter. The single attempted spell
sequence is commands120–122; its success is unverified as described above.
`55-river-encounter-settled.png` shows the resolved encounter and dropped
treasure. `56-river-checkpoint-log.png` records the next narration explaining
monster treasure and the instruction to select Thrall and right-click the
chest. Progression stops there.

## Save, identity and closure limits

Ordinary F10 → Save Game enters the new name `hero4972`, without overwriting
the imported scout save. The game continues to display **Saving Game…** through
the last capture, `64-save-settled.png`. The unchanged primary deadline guard
then closes the scope. There is **no completed new export and no new restore
claim**. The unchanged three input exports remain retained. No cause for the
unfinished save is established; no read-only runtime diagnostic is attempted
after closure and no stale endpoint is contacted.

Launch Git is `4ae21e3354506f42f18454a27923f78c6cd7393e`; all160 source
inputs and compiler/build fingerprints match the published canonical module
`0aedd788592656167257ad844af5daaa51f0ef33c85c45a0786f79c7651aadf7`.
All393 served JS/HTML responses match launch Git. All12 media hashes and the
registered manifest match before and after. Concurrent foreign WIP is recorded
separately in `source.patch` and excluded from the served module.

One Chrome151 SwiftShader original uses default viewport, Worker/512MiB,
expanded cache, registered `-opengl -window`, and ordinary audio/clock/CPU/backend
defaults. Sound quality is unverified. Admission is09:53:25.631 UTC, with the
fixed20-minute deadline10:13:25.631 and cleanup reserve through10:14:05.631.
The driver reports `original hard deadline approaching` after the final save
capture; native exit1 is this run guard, with null signal/termination cause
and `leaked:false`. Normal Stop finishes10:13:12.151, acknowledging runtime
and render retirement, render completion, null memory/instance and closed
audio, without forced retirement, pinned memory, release or cleanup error.
All25 tracked runtime PIDs are absent; process discovery is sampled. The
profile is removed and server cleanup succeeds. Sampled free-disk minimum
is8,937,857,024 bytes. Separate watcher/receiver closure is retained in final
evidence. Box ID/state/expiry/create/delete/stop receipt are all null.

Node24.18.1 source/compiler/module/media/manifest/served-code checks and the
LoadPE gate pass. These are documentation-only tracked changes: no production
repair, authored regression, exact reversion, fresh full build or postfix
original applies. CI is unverified. Evidence retains selected named captures,
ordinary input receipts, unchanged input saves, exact module/compiler facts,
source diff and helper recovery patches; `result.json` is written last.
