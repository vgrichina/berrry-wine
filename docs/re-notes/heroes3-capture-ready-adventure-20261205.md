# Heroes III: observed Sea Chest reward, checkpoint still incomplete (2026-12-05)

Windows 98 emulator compatibility work using ordinary guest input and rendering.
No Wine reference behavior was used. Evidence is in
`scratch/runs/heroes3-capture-ready-adventure-20261205T190612/`.
The original game note and peer work remain unchanged.

The task-local capture repair passed harmlessly before the one fresh game:
24 declared one-use PNG outputs, each capped at 2,000,000 bytes, traversed the
original raster-canvas/pngjs renderer, authenticated runtime, persistent stdin
controller and disk writer. Four hundred step ACKs plus all captures consumed
144,388 stdout bytes and 68,182 command/ACK bytes, with both EOFs and process
absence. The existing 512 KiB log and 256 KiB journal caps were unchanged.
All 44 original-source fixtures, the combined desktop/named-event startup
contract and the original CLI pre-allocation fence passed. No maintained code
changed; the locked build also passed.

All 266 original source hosts, Node20, module0408, save044349, 24 media pins and
original argv matched. The bridge and kernel boot observation were explicitly
fresh, with private short socket roots. The session acquired global slots 1
and 2 and passed two actual nonce-bearing controller ping round trips. Normal
Load Game selected `newgame.gm1` and reached the original adventure map at
batch3862. Orrin was selected, Day5, gold23000, ore20.

End Turn reached Day6 and its six-days-left warning at batch4906. The warning
was dismissed. Clicking the already-selected portrait opened Orrin's hero
screen; this was personally inspected and closed before further map input.
Land ore clicks had no visible consequence and are not qualified as pickups.
Orrin was actually aboard the red-flagged boat; the figure beside the land ore
was separate. An ordinary west-arrow press moved the boat and shifted the
map. Two ordinary clicks on the reachable floating chest at guest(270,315)
then produced the **Sea Chest / 1500 gold** dialog at batch6098. After dismissing
it, the settled batch6242 map visibly showed **gold24500**, up from23000, and
the floating chest was gone. These personally inspected frames establish a
useful hero action and its settled visible consequence. Ore stayed20.

A normal `keypress:115` (WM_CHAR s) opened Save Game; keydown83 alone had not.
The attempted filename edits did not change the default, so the normal Save
button and overwrite confirmation saved over the *guest VFS* `newgame.gm1`.
The mounted original host file was never modified. The controller exported
24,576 bytes through a bounded read-only VFS eval. However, the batch6712 frame
still showed the save hourglass, and offline gzip verification reported
`Z_BUF_ERROR: unexpected end of file`. The retained file is explicitly named
`orrin-sea-chest.partial.gm1`: **it is not a recoverable checkpoint**. No normal
restore or complete-END WARP was produced. CPU remains null.

The launcher's 570-second deadline closed the game scope after that export.
The runtime reported LAUNCH_DEADLINE, child exit1, both EOFs, awaited writer
completion and independent child absence. There was no log/journal cap
failure: actual counts were stdout87104, stderr436, commands35053, ACKs81498.
No retry or stale endpoint contact followed. Native supervision finished in
578.429s with exit0 and no leaks; its disk minimum was4,479,537,152 bytes.
The outer tool session returned143 without its own outer-close receipt; that
SIGTERM sender remains UNKNOWN and is not attributed to the game or emulator.
All60 recorded owned process IDs were independently absent, private roots
were removed, and process absence released both owned slot locks.

The concrete remaining blocker is checkpoint completion within the bounded
route, not the now-observed reward. A future separately authorized route
should target the water chest directly after Day6, wait for the save hourglass
to finish, and require a complete gzip before qualifying the export. Leave
explicit time to quit before the launch deadline. Preserve the original
recipe and earlier1740 UNKNOWN; all rejected and closed scopes remain
untouched. No workers or boxes were created: box ID/state/expiry/stop receipt
are null.
