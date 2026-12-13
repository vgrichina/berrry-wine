# Warcraft III treasure pickup and upriver checkpoint, 13 December 2026

Run `warcraft3-treasure-next-checkpoint-save-20261213T4988` restores the
unchanged4940 scout save through ordinary Load Saved Game, resolves the camp
and river encounters with the four-unit group, and **picks up the Potion of
Mana with Thrall**. The next actual narrator instruction is to explore up the
river, following the banners. Two group movement orders along the currently
revealed upriver path reach a visible safe checkpoint beside the waterfalls.
All four friendlies survive; Thrall shows550/550HP and330/330mana. This is a
bounded safe checkpoint, with no later encounter, quest update or mission
completion claim. Individual final grunt HP is uninspected.

This is emulated Windows game/input/rendering/VFS compatibility engineering.
No emulator defect is demonstrated and no production code is changed. All
frozen review actions, including4840 and the entire4896 rejected batch, remain
untouched. No private unit arrays, hidden-map inspection, guest writes, save
contents decoding/editing, media/configuration changes, forced clocks/RAM,
host snapshot, WARP, performance run, Boat or Wine reference is used.

## Ordinary route and pickup evidence

The exact three4940 files are size/hash checked before copying and importing
at their exact guest paths into a fresh private VFS. No4972 save is used:
that earlier save was unfinished and had no export. Ordinary Single Player →
Load Saved Game → `prophet4940scout` → Load Game → Space restores the scout
road. `save-export.json`, `save-copy-verification.json` and
`save-vfs-import.json` retain the input identities and paths.

Three grunts are drag-selected, Thrall is added by Shift-click, and Control+1
assigns the group. `11-four-unit-group.png` verifies four portraits. A route
mistake is retained honestly: the initial rally occurred with the village
camera rather than the scout camera, causing extra ordinary road orders.
A right-click on the already revealed scout minimap location returns the group
to the skull-lined road (`22-return-scout-road.png`); no hidden route is read.
Subsequent orders use current frames and ordinary F1 recentering/group recall.
One attack-move resolves the gnoll camp; all four survive. Thrall reaches
Level2 and learns Chain Lightning through Hero Abilities.
`31-learned-tooltip.png` verifies Level1 and120mana cost. No cast is attempted.

At the river the group's automatic combat defeats the murlocs.
`43-river-resolved.png` shows the treasure and all four friendlies.
Thrall is selected through his hero icon. Hovering the actual visible chest
shows **Potion of Mana** (`44-visible-treasure.png`). Command111 right-clicks
that same visible item at DOM815,374. `45-after-pickup.png` shows its world
object gone and its icon in Thrall's first inventory slot.
`46-inventory-tooltip.png` verifies **Potion of Mana (NumPad7), Left-Click to
Use, Restores150mana when used**. Mana stays330/330; the potion is retained,
not consumed. F12 explicitly confirms the chest contained the potion and that
it now occupies an inventory slot (`47-next-narration.png`).

`48-following-instruction.png` records the next narration: explore up the river,
following the banners. After group recall, commands123 and126 right-click the
revealed upriver path, with current-frame review and recentering between them.
`50-upriver-banner-route.png` and `51-upriver-safe-checkpoint.png` show the
four-unit group progressing beyond the pickup site to the waterfall bend.
No additional enemies are visible at the final checkpoint. Banner identification
is not separately tooltip-verified; the actual instruction and followed visible
river path are retained. The final screen shows four portraits, the potion,
and Thrall's full health/mana.

## Save and closure limits

Ordinary F10 → Save Game enters the new name `treasure4988`, preserving the
imported scout save. Command135 starts Save at10:38:46.447UTC, approximately64seconds
before the fixed primary deadline; the requested two-minute lead is missed
because route correction and progression consumed that time. The first capture
shows **Saving Game…**. Bounded read-only public VFS/progress diagnostics during
the live scope report a new `c:\save\profile1\treasure4988.w3z` entry of
2,009,580bytes, without reading its contents. `56-save-settled.png` then shows
normal gameplay with the overlay gone: visible save completion is verified.

**There is no new save export or restore claim.** Stop was issued before the
completion capture was reviewed, so the completed private-VFS bytes were not
exported. No closed endpoint is contacted afterward. Only unchanged4940 remains
a retained verified restore input. The transient Saving Game screen is not a
defect, and no repair is invented. A future task wanting a later restore must
first obtain and export a visibly completed save in its own live scope.

One original launches at10:19:50.215UTC, with unchanged20-minute primary deadline
10:39:50.215 and cleanup reserve through10:40:30.215. Normal Stop closes at
10:39:25.757; native exit0 at10:39:25.783, null signal/termination cause,
`leaked:false`. Runtime/render retirement and render completion are acknowledged;
instance and memory are null, audio is closed, no memory pin or forced runtime
retirement is reported. All25 tracked runtime PIDs are absent; process discovery
is sampled. Browser profile removal and server cleanup succeed. Sampled minimum
free disk is8,361,357,312bytes. Box ID/state/expiry/create/delete/stop receipt are
all null.

Launch Git is `8d8cb6e37d66a9e7eba68df1189505bc9a7fe0a8`; all160 source inputs
match the published canonical module
`df12fa0c` (full hash in `watx-facts.json`). Compiler/build fingerprints pass;
393 served JS/HTML responses match launch Git, all12 media hashes and the
registered manifest match before/after. Concurrent foreign WIP is recorded
separately and excluded from the served module. Node24.18.1, Chrome151
SwiftShader, defaultViewport:null, Worker512MiB/expanded cache and ordinary
clock/CPU/backend/audio defaults are retained. Live audio quality is unverified.
The LoadPE gate passes. Documentation-only change: no authored regression,
exact reversion, fresh full build, production fix or postfix original applies.
CI is unverified. Evidence keeps selected captures, command receipts, exact
input saves/module/compiler facts and recovery patches, with result.json last.
