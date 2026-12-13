# Warcraft III river restore and beyond-waterfall ogre, 13 December 2026 (5084)

Run `warcraft3-river-save-beyond-waterfall-prophet-20261213T5084` restores the
exact retained ordinary `river5072` save and advances beyond the known waterfall
to the sleeping-ogre tutorial encounter. One ordinary group attack-move defeats
the ogre; its bones and the idle surviving four-unit group are visible afterward.
Thrall remains Level2,550/550HP330/330mana, with Potion of Mana retained.
F9 still lists Follow the narrator's directions and Find The Prophet. This is
new encounter progress, not mission completion.

This is emulator game/VFS/input compatibility engineering. No concrete emulator
RED or production fix is established. Historical5004/5052 Saving stalls remain
UNKNOWN;5072's successful Save proves neither a cause nor a fix. No stall-only
probe or execution/wait/stack diagnostics are run in5084.

## Restore and visible route

The5072 `export.json` selects exactly three files. Host size/SHA checks, unchanged
copies, host reread and in-page hashes pass before ordinary Load Saved Game.
The private VFS receives only those files at their recorded guest paths:

| File in `c:\save\profile1\` | Bytes | SHA-256 |
|---|---:|---|
| `campaigns.w3p` | 309 | `690c56f28d1e841a457402825a03790bf6671d4a1a5a8a62a65fb4848a0e5550` |
| `campaigns.w3v` | 102 | `fe6ce189a800fa713434ce0da2f893793046550a410683ba59cb976e14f81ddf` |
| `river5072.w3z` | 2,062,343 | `0d5bec8a0fb413736d70ea943139172e68ed754227d9ac2dc536a39f44823584` |

Ordinary Single Player → Load Saved Game lists river5072, Chapter One:
Chasing Visions. Load Game → Space restores the retained river site; group1
recalls Thrall and three grunts. The Level2/full health/full mana state,
Potion of Mana tooltip and retained pickup narration match5072. Restore is now
verified, without camp replay, fallback, save decoding or editing.

The group follows the current revealed upriver road past the waterfall, then
the road above the river to a new Prophet circle. F12 records the wolf howl
and nightfall warning; F9 retains the two original objectives. The visible road
continues east/southeast, around the lake and through southern forest bends,
to the sleeping ogre. F12 says: "An ogre! We'd have a fierce battle on our
hands if the beast weren't sleeping!" The hint says sleeping monsters wake
when attacked. The group receives ordinary A then left-click on the visible
ogre (commands093/094). The ogre disappears and bones remain at its site;
all four friendlies survive and settle idle. No ability or item is used.
Individual grunt HP and intermediate combat damage are uninspected.

Some ordinary F1 camera sequences do not visibly recenter. Current frames
are checked, and already revealed minimap clicks restore useful camera views.
Ordinary drag selection and Control+1 refresh the group. These observations
do not establish an emulator input defect or a production repair.

Selected proof includes `07-restored-river-group.png`,
`08-restored-potion-tooltip.png`, `09-restored-narration.png`,
`12-beyond-waterfall.png`, `18-quest-settled.png`,
`32-east-pass-camera.png`, `33-sleeping-monster-narration.png`,
`34-sleeping-monster-quest.png`, `35-sleeping-ogre-pass.png`,
`37-ogre-resolved.png` and `39-new-checkpoint-group.png`.

## New Save and closure

Only after the ogre is defeated does command104 start ordinary new `ogre5084`
Save, at12:54:50.047UTC,255.012seconds before the fixed primary deadline.
It remains visibly Saving through161samples and the finite guard. The
2,209,256byte selected metadata entry is not a completed export. No new save
bytes are exported or restore-tested. Verified5084 progress is the visible
ogre encounter, while river5072 remains the newest retained restore-verified
input. Save completion/stall cause is UNKNOWN; no diagnostic probe is added.

The sender's120second timeout is retained. All104commands are accepted exactly
once;103reply, with only the failing Save missing its reply. The accepted
command is never replayed. Native exit1/nullsignal records the helper deadline,
not an emulator crash. Normal Stop closes at12:58:40.790UTC: runtime/render
retirement, render finish, null memory/instance and closed audio are acknowledged,
with no forced retirement or pin. All23recorded owned PIDs are absent; browser
profile removal, server closure and finite board-watcher Stop succeed. Process
discovery is sampled. Minimum sampled free home is6,793,678,848bytes.

## Identity, bounds and limits

One current-published original uses the published5076 canonical module
`c9240af4361e978a74eeca42464c14465c47c68f9fb8c3056eb0adc3431724db`,
validated against all160 published source inputs and canonical compiler/build
fingerprints. Twelve original media pins and the registry are checked, and
served code hashes are reconciled with launch Git. No production source is
edited; no new full build, exact reversion or postfix original applies.
Launch Git is `b99ee9246b1eaa4a07dba544f8a4d3e9da44b3bc`; all393served
code responses match it. Node24 LoadPE caller gate passes before/after.
The actual Save helper simulation passes completion/export/host verification/
Stop ordering with zero execution reads; it is not a real save-completion claim.

The primary deadline is fixed at12:39:05.059–12:59:05.059UTC, with40seconds
cleanup reserve. Normal defaults/privateVFS/Worker512MiB/expandedcache/
SwiftShader/audio/clock/CPU/backend/defaultViewport:null remain. Audio quality
and CI are unverified. No hidden map, private unit arrays, guest writes,
config/asset patch, host snapshot, WARP, performance run, Boat box or stale
endpoint is used. Box ID/state/expiry/create/delete/stop receipt are all null.
All frozen actions, including4840, entire4896 and exact5008/5056 temporary
removals, remain untouched. Evidence and final closure are in the run's
`result.json`, written last.
