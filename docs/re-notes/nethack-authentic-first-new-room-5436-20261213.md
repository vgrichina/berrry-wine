# NetHack: west corridor progress, first new room unknown, 5436

One fresh original scope left the starting room through its already-open west
door, revealed a corridor, and stopped before another closed door. **The first
new room was not revealed or entered; that goal remains unknown.** No specific
incorrect emulator operation was observed. This is Windows 98 emulator
compatibility engineering using the original UI and authentic game-written files
to establish guest gameplay, rendering and file behavior.

The only imported checkpoint was the clean ordinary Save from
[5428](nethack-authentic-door-interaction-5428-20261213.md):
`c:\user-codex.nethack-saved-game`, 18,719 bytes, SHA-256
`e44ea0f09c29d90259d5cb1c95e642104ff2a11728eb8aebe95a4015105ef139`,
plus empty `c:\record` and verified profile registry metadata. Full host
readback, in-page byte comparison and independent in-page baseline SHA-256
match. Files used their same guest paths in a fresh private VFS. No interrupted
SECOND5424 lock/level files, snapshot or guest memory was imported. Save bytes,
UID, header, configuration, locks and lifecycle flags were never edited.

Before input, the supplied Guidebook (SHA-256
`262a2dd5ebe59d9925d7857328cdffb1f99f52ae28c4ec01b3dfbe73a90c9dcd`)
was read for commands, numeric one-step movement and Look (504–606, 814), and
capital S Save/suspend with automatic restoration (764–765). Packaged
`number_pad:2` remained unchanged.

The ordinary candidates desktop showed Read Me, whose visible Close was used
first. One trusted 650-pixel wheel gesture exposed the uncovered NetHack icon
at `(12,330,80,84)`; the unchanged launcher helper was called once. Welcome,
name `Codex` and name OK automatically restored the Save. There was no Play
or new character. The original message welcomed back the human Samurai;
status showed **Codex the Hatamoto, T:7, HP:15(15)**, with the known starting
room, west open door, pet and floor objects.

Eleven separately issued movement keypairs were personally reviewed against
the current visible native map after each: `4,4,2,2,4,4,4,4,4,4,4`. This is a
record of completed input, not a path script. Each next step used visible
passage. Two read-only Looks used `;`, one cursor direction, then `;`:

- After step 2, the south tile was **a lit corridor**.
- After step 11, the west tile was **a spellbook or a closed door (closed door)**.

Map geometry establishes progress beyond camera or pet motion. Initially the
hero was at display `(320,194)`, immediately east of the open door `(304,194)`
in the starting room's west wall. The first two west steps put him on the door
and outside it. Two south steps shifted the room's horizontal walls upward;
its west wall stayed at x304. Further west steps revealed a continuous narrow
corridor to a new closed door at `(160,194)`, with the hero on adjacent corridor
tile `(176,194)`. The starting room remained east of that passage. No second
room floor/wall geometry was visible. The closed door was the stopping
condition: no movement into it, opening, kicking, forcing or other door command.

Visible captured turn values were `7` before movement, then
`8,9,9,10,11,11,12,13,14,15,15`; the final settled map and Save prompt still
show T:15. Some changed-map captures repeat a counter, so no exact
one-command/one-turn timing claim follows. HP stayed 15(15). Pet motion was
natural; no hostile, combat, encounter or hazard was observed. There was no
run, travel, autoexplore, wait farming, pet pushing, item action, stairs or
level transition. No private map-grid inspection was used.

Actual new map progress and a living hero qualified the single ordinary Save.
Capital S displayed **Really save? [yn] (n)**. After reviewing that capture,
one `y` completed Save: console `ExitProcess` code 0 and Program exited,
natural stopped state and memory release. The observational onExit callback
did not record a callback; it is not claimed. No Stop or further guest input
followed known retirement. The late `unexpected message sliceDone` diagnostic
is retained.

Read-only full export and independent in-page SHA-256 match:

| Actual guest path | Bytes | SHA-256 |
|---|---:|---|
| `c:\user-codex.nethack-saved-game` | 18,783 | `25331a87efe62e93240903e16f7d9e2b1abe39b4b3f5ecc6f0317f72c6d993f8` |

Empty record and full profile metadata are retained, with no remaining
level/lock files. No second original or restore verification of this new Save
was run.

Qualified runtime was exact published Git
`2ab9870e28643b75fe1259f7291485c812c2a02d`, freshly compiled with Node 24 under
the build lock, canonical module SHA-256
`3c3b4cdacad5c5c200d5d1e52894a211e88f2bca7dd7ed4acc4d739e5bbbb2dd`.
All 160 compiler inputs and compiler/build fingerprints match. All successful
served responses are checked against this Git, original media or the module;
the actual browser observed that module hash. The 13 original files plus
manifest match the 4032 pins before and after, including configuration.
Physical foreign/frozen WIP was excluded through read-only Git reads without
rewriting it. Final publication pins are separate from runtime qualification.

The fresh private Chromium used `defaultViewport:null`, actual 937×773,
cross-origin isolation, default 512 MiB Worker/deadline clock and unchanged
registration/audio/rendering/optimizers. AudioContext was running on movement
and suspended in retained idle observations; no audio setting was changed.
Admission checked available RAM above 2,500 MiB, disk above 1.6 billion bytes,
and one nonblocking emulator slot. Fixed primary/cleanup bounds were 720/30
seconds; actual native runtime was 184.132 seconds. Chromium exited 0 with
both EOFs; native, actual outer/tool and lock waits were 0; server and private
profile closed. Recorded PIDs are checked literally absent. Discovery was
sampled, some compiler historical start tokens are unavailable, and nested
render/audio ACKs are not independently qualified. Balanced trusted keyboard
records, released final keys and empty input queue are retained; document-level
guest mouseup records are incomplete.

Evidence: `scratch/runs/nethack-authentic-first-new-room-20261213T5436/`.
Selected named captures, full custody, exact imports and earned exports,
qualified/final pins, artifact seal and final `result.json` are retained.
Notes only: no production change, new tracked test or unnecessary full build.
No worker, subagent, Python, Wine, Windows oracle, remote Boat box, deployment
or Telegram. Box ID/state/expiry/create/delete/stop receipt are all null.
No full map, downstairs, quest, physics, RNG, performance or full-playthrough
claim. The single original scope is closed; no retry or further original.
