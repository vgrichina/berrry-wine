# Dungeon Keeper: confirmed Lair control and one constructed tile

Run `scratch/runs/dungeon-keeper-compact-confirmed-lair-selection-20261206T090743/`
identified the actual Lair control, selected it and constructed one affordable
tile with ordinary guest mouse input. This is input/rendering compatibility
engineering for the original Windows game in the WebAssembly emulator.
No emulator code change was needed.

The inherited palette query used display offsets `+0x1d/+0x1f`; the original
GUI hit test at `0x4bbce6` uses `+0x21/+0x23`. More importantly, original helper
`0x491a30` subtracts 40 from raw mouse Y in video mode 13 when `0x509d30` is
zero. Live scale was 1. Thus raw guest `(50,256)` reaches the selected Treasure
Room control, not Lair. The live Lair slot is 25: room 14, tooltip 625, hit
rectangle `(38,242,32,36)` in GUI coordinates. Raw guest `(55,300)` is inside.
After settling, the actual tooltip buffer explicitly read:
“Lair: Where your creatures sleep and replenish their energy. LMB select.
RMB zoom. [17.2]”. Slot 25 had its hover bit set. The earlier paletteTooltip
field describes the selected palette and cannot alone prove a hover.

One balanced down/up at the renderer's current host point `(293,284)` selected
Lair. At S3920 mode changed to 2, selectedRoom and paletteRoom both became 14,
and paletteTooltip became 625. Gold remained 4500. These completed game-state
changes establish handler completion; original main-instance dispatch tracing
still does not observe the window-thread DispatchMessage.

Ordinary Down input panned the camera. The retained projection recipe was
applied to five nearby floor/terrain cells, then the actual live pick grounded
the target at slab `(62,60)`: claimed floor kind 11, owner 0, eligible 1.
The personally inspected `owned-floor-lair-preview.png` shows a green placement
outline on the red claimed corridor floor, Lair selected and cost 100.
A balanced click at host `(457,227)` constructed one tile. At S3967 and again
S3972 the slab was kind 38, owner 0; gold was 4400, exactly 100 below the 4500
before placement. The mouse was released. The evidence includes the pre-click
capture and before/after guest-state observations; no post-construction image
was taken because the two-capture limit was already reached. This does not
establish a 3×3 Lair, tutorial advancement or creature arrival.

One 600-second readiness/slot queue admitted at 09:19:48 UTC after Heroes III
had acquired its two slots. This worker held only slot 3. Compact planned
writes were calculated as 2,060,288 bytes instead of the old fixed 10 MB
reserve. Disk was below the owner's floor during the queue, before any guest
launch; native runtime minima stayed above 1.735 GB and neither guard fired.
All 217 runtime and 210 input pins matched, including exact S3795, D9c8673a
module and b992 facts, retained in place. The fixture omitted the memory flag,
strictly restored full 512 MiB/one instance/4411 globals/19 host parts, and
proved balanced 201/202 dequeue AND dispatch. The sole original strictly
restored full 512 MiB/three instances/4411 globals each/19 host parts.
Actual adapted controller and query syntax were checked before use.

There were 177 original advances, two balanced clicks and five pointer checks
before Lair selection, within the requested bounds. Two PNGs and direct gzip
logs are retained; command/input records are lazy and compact. Both scopes
accepted ordinary Quit and exited native 0 with both output EOF, absent owned
PIDs and no leaks. Slot 3 was released. No resend, second original, WARP,
new snapshot, CPU benchmark, box, storage work, module/media copy, source census
or patch generation occurred. Protected DK074237 and UT060935 actions were
untouched. Box ID/state/expiry/stop receipt are null.
