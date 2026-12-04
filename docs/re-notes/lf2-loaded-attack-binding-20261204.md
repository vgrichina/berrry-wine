# LF2 loaded attack binding, 2026-12-04

**At retained checkpoint1131, player/control row 2 uses keyboard S
(`VK=0x53`) for the fifth action/attack slot. Whether the accepted S pulse
at1139 reached that player's action byte remains UNKNOWN.** This is original
freeware LF2 gameplay compatibility analysis inside the Windows emulator.
Only offline original-PE disassembly and retained memory inspection occurred.
Evidence: `scratch/runs/20261204-lf2-loaded-attack-binding/`.

The [guest-key witness](lf2-guest-key-byte-witness-20261204.md) supplies only
four one-byte dumps at guest `0x44aeef`: `75,64,75,75` (pre-down1139,
held1141, released1143, exit1145). Its two transitions prove guest S delivery;
its sampled EIPs are not writers. It retains no object/action-byte dump.

The referenced `20261204-lf2-current-contact-checkpoint/combat.wasnap`
is SHA-256 `d5b7c833d6b0c20e2bca5e0f3a9c8ad84a1ce6196d7fbf8abc287c73a9eced09`,
batch1131, schema `e3e00e329920801b`, base module
`fda8874264be78d387d16968cc9c7408af4726bb223069d8295cccbca8288287`.
All container/trailer hashes verify. Its MEMM encoding is two LE DWORDs
(131072 total 4096-byte pages; 12538 stored nonzero pages), a 16384-byte
bitmap, then stored pages in ascending order; absent pages restore as zero.
All reported spans are in stored pages. This is a full memory checkpoint,
not a contiguous guest-address dump. Direct translation here is
`linear=guest-0x400000+0x12000`.

The exact format/codec/memory-encoding sources were verified against the
acquisition manifest and Git `07cb4bd4ab613e49d499057e416c3cc23c8ae227`.
Current `format.js` differs, so its historical SHA-verified reader was used
in memory. `inspection.json` records both identities and the derived schema.
Original installed `lf2.exe` independently matches SHA-256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
The focused listings and 1676-instruction aligned update span were checked
against that PE's bytes; heuristic/mid-instruction exploratory starts are
excluded from evidence and conclusions.

Player identity comes from the program's context, not sprites or HUD:
`0x4397ad` loads ECX=`0x44e328`; `0x4397b3` calls `0x424d60`.
That routine saves this in EDI (`0x424d7f`), and its state-2 branch
`0x424df5/f7` passes it to `0x41d690`. This saves ECX in EBX at
`0x41d6b2`; there is no other explicit EBX assignment through the helper
call `0x41f767/769` (ordinary callees preserve EBX).
Checkpoint context state `[0x44e328]=2`, update mode `[0x44ebdc]=0`.
The helper starts its object-pointer array at **this+0x194**, while parallel
DWORD selectors start at `0x447fc4`; this offset is not itself a player index.

| Checkpoint1131 value | Address | Retained bytes / meaning |
| --- | --- | --- |
| Second slot pointer | `0x44e4c0` | `cc 9f b5 00` → object `0x00b59fcc` |
| Second slot active flag | `0x44e32d` | `01` (first eight flags `00 01 01 00 00 00 00 00`) |
| Second slot control selector | `0x447fc8` | `02 00 00 00` → row 2 |
| Row 2 device marker | `0x447de4` | `00 00 00 00` → keyboard path |
| Row 2 fifth binding | `0x447df8` | `53 00 00 00` → S |
| Object current action | `0x00b5a09d` (`object+0xd1`) | `00` |
| Object previous action | `0x00b5a096` (`object+0xca`) | `00` |
| Object definition pointer | `0x00b5a334` (`object+0x368`) | `dc ca a2 00` |

Structural corroboration: the same initialization routine allocates 0x420-byte
objects and fills this pointer array (`0x41d8cc`, `0x41d8e5`, `0x41dc67`),
initializes their action and definition fields, and activates the second slot
at `0x41e371` (`c6 43 05 01`). The third slot independently has active=1,
selector=3 and object `0x00b59ba4`; all eight objects/selectors are recorded.
No visual fighter species, opponent identity or health inference is needed.

The seven loaded row-2 bindings at `+4..+0x1c` are
`87,88,65,68,83,9,192`. Rows1/3/4 have fifth bindings101/13/75 respectively;
all four markers are zero. These are retained live values, beyond the
earlier on-disk control-file hypothesis.

Static mechanism: `0x41bdb9` (`8b 4a 14`) loads `row+0x14`;
`0x41bdbc` (`80 b9 9c ae 44 00 64`) compares the selected key byte with100;
`0x41bdc7` (`c6 81 d1 00 00 00 01`) writes object+0xd1=1.
The helper first copies current actions to previous actions, then clears and
rebuilds current actions only when its first stack argument is zero
(`0x41bcf3/f9`). The caller loads that argument from `[0x448088]`.
Its checkpoint value is zero; that is not a pulse-time observation. Nonzero
skips reconstruction; a positive row marker selects the alternate device
path. Neither alternative is asserted to have occurred during the pulse.

**Missing single observable:** one identified row-2 helper invocation during
the accepted S hold, retaining context/slot identity, first argument, selected
key byte=100 and the resulting `object+0xd1` write/value. This would establish
action ingestion; it would still not prove an attack animation, hit or damage.
Checkpoint zero action bytes precede the pulse and cannot supply that witness.
No runtime collector, new run, input, patch, build, download, worker or Boat
box was created. Box ID/state/expiry/stop receipt are null. The offline checks
passed; only this note is committed. Publication and release precede run-local
`result.json`, written last; this one assignment stops.
