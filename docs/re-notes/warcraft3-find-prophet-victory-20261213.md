# Warcraft III Find The Prophet / Chasing Visions victory, 13 December 2026 (5104)

Run `warcraft3-find-prophet-first-quest-finish-20261213T5104` finishes the first
Prologue chapter through ordinary gameplay. Approaching the Prophet at the
northern rocky pass triggers his conversation with Thrall. The scene concludes
with the visible **Victory!** dialog. Continue is never clicked; no later chapter
or full-campaign completion is claimed.

This is emulator game/VFS/input compatibility engineering. No concrete emulator
RED, production repair, guest patch, hidden map, private unit-array inspection,
execution diagnostic, host snapshot or performance run is involved. Historical
Saving-stall causes remain UNKNOWN. No new Save is attempted in this run.

## Exact restore and gameplay

The three unchanged5072 exports are host-size/SHA verified, copied and reread,
then in-page hashed into a fresh private VFS at their recorded guest paths:

| Guest file under `c:\save\profile1\` | Bytes | SHA-256 |
|---|---:|---|
| `campaigns.w3p` | 309 | `690c56f28d1e841a457402825a03790bf6671d4a1a5a8a62a65fb4848a0e5550` |
| `campaigns.w3v` | 102 | `fe6ce189a800fa713434ce0da2f893793046550a410683ba59cb976e14f81ddf` |
| `river5072.w3z` | 2,062,343 | `0d5bec8a0fb413736d70ea943139172e68ed754227d9ac2dc536a39f44823584` |

Ordinary Single Player → Load Saved Game → river5072 → Load Game → Space
restores the river site. Group1 recalls Thrall and three grunts; the visible
hero panel confirms Level2,550/550HP330/330mana. The inventory tooltip confirms
Potion of Mana. The incomplete ogre5084 output is never used.

The group follows the revealed road past the waterfall and Prophet circle,
east/southeast around the lake, then through the southern forest bends to the
sleeping ogre. Ordinary A then left-click on the visible ogre defeats it;
bones remain and all four survive. No ability or item is used. Double-tapping
1 provides ordinary camera recentering; current geometry controls each order.

Without an intermediate Save, the group follows the new road southeast, east,
then north through forest and rocky bends. All four are alive and Thrall remains
550HP330mana with potion retained at the last approach. Command086 right-clicks
the newly visible Prophet circle at page400,315. The actual cinematic follows:
the Prophet directs Thrall to rally his people and leave these shores; Thrall
recognizes that the demons are returning; the Prophet says they will speak again.
Command092 captures the resulting Victory dialog. No F9 checkbox is inspected
in this run; the chapter's own Victory screen confirms completion.

Selected evidence: `05-load-list.png`, `11-river-ready.png`,
`12-potion-tooltip.png`, `13-thrall-level.png`, `31-beyond-ogre.png`,
`43-upper-rock-pass.png`, `45-prophet-narrative.png`,
`48-prophet-conclusion.png`, `49-prophet-final-scene.png`.
Commands and camera-key receipts retain the actual ordinary route.

## Identity, bounds and closure

One published original uses launch Git `cec39b00a40a38a2c505d16bac3aff57ab047071`
and canonical module
`2de18837ae83f90e4d33b257f5a1bb319ebd051475db98d41107b08e4c14c4f0`.
All160 published source inputs, canonical compiler/build fingerprints,
12 original media pins and registry match; all393 served code responses match
launch Git. Node24 LoadPE caller gate passes before and after. No production
source changes or new full build apply to this documentation-only result.

The new30minute primary scope is fixed once at admission:
13:03:29.137–13:33:29.137UTC, with40seconds cleanup reserve. Normal defaults,
privateVFS,512MiB Worker,expandedcache,SwiftShader,audio,clock,CPU/backend and
`defaultViewport:null` are retained. The final normal Stop closes early at
13:24:18.146UTC after Victory, without advancing the campaign. Runtime and
render retirement, render finish, null memory/instance and closed audio are
acknowledged, with no forced retirement or pinned memory. Native exit0,
leakedFALSE; all35 sampled runtime PIDs and the outer receiver are absent.
Server closure and profile removal pass. Process discovery is sampled; audio
quality and CI are unverified. Minimum sampled free home is6,679,916,544bytes.

No new completed-save/export/restore claim is made; river5072 remains the
retained restore input. No Boat box is created: box ID/state/expiry/create/
delete/stop receipt are all null. All frozen actions, including4840,
entire4896 and exact5008/5056 temporary removals, remain untouched.
Evidence is under the run directory with `result.json` written last.
