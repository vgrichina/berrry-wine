# Heroes III: ordinary defending combat from S6026

Evidence: `scratch/runs/heroes3-ordinary-defending-combat-20261206T031909/`.
This is Windows 98 emulator compatibility, rendering and guest input engineering;
all controls were ordinary inputs inside the emulated game. No workers or guest
state writes were used.

ONE original resumed the predecessor's exact S6026 recipe. The historical module
SHA-256 `a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`
and matching historical facts were referenced without copies. All arguments and
fingerprints were preserved. Immediate strict restore passed for the entire
512 MiB, 23 instances × 4,410 saved globals, and 19 host parts. Current source,
compiler inputs, Git identity and binary/new-file diffs are recorded separately;
they are not claimed as historical compilation provenance.

Before the original, a harmless fixture executed the exact read expression,
read-only `action:snapshot`, numeric keys 27/68/13/32, balanced left/right mouse,
normal save queued then DONE, and ordinary Quit. Explicit Node v24.18.1 SHA and
native zstd were checked in both children. Actual runtime loads, MIDI helper,
compiler closure and all 153 historical compiler input identities are audited.
Two weighted slots and readiness preceded the first original request timer.
Every request allowed at most five TOTAL advances.

Personally reviewed ordinary combat:

- S6026: left opposing 20 centaurs highlighted; right Orrin has 12 pikemen and
  6 archers. Opposing 14 pikemen and 7 griffins plus war machines remain visible.
- S6276: the opponent's centaurs and griffins have advanced. The right 12 pikemen
  are highlighted; hovering the shield button displays `Defend`.
- A balanced ordinary shield click produces S6319's explicit message:
  `The Pikemen take a defensive stance, and gain +1 defense skill.` Enemy hero
  spell effects appear on the archers. By S6399 their count is 4 and they are
  highlighted. This proves accepted defense and turn advancement.
- Hovering the centaurs at (393,235) displays `Attack Centaurs` with a target
  outline at S6419. The selected archers' balanced click is followed by combat
  and war-machine activity. At S6482 the log reports ballista damage and the
  first-aid tent healing centaurs by 6. An isolated archer damage amount is not
  established. S6582 explicitly reports `Next round begins`.
- S6682: Orrin has 8 pikemen and 1 archer; opposing centaurs have 18. The log
  reports griffins doing 36 damage, three archers perishing, and the archer doing
  1 damage. The eight pikemen are highlighted.
- Hovering adjacent centaurs at (676,229) displays `Attack Centaurs` at S6692.
  The balanced attack click produces S6755's explicit messages: pikemen do
  18 damage and kill two centaurs; centaurs retaliate for 34 and kill three
  pikemen. Counts become 5 pikemen and 16 centaurs.
- S6805: the surviving one archer is selected; opposing 14 pikemen, 16 centaurs,
  7 griffins and war machines remain. Battle is unresolved. No surrender,
  adventure click, new-day action or End Turn was attempted.

Three combat choices and five observation hovers used 780 original advances,
within 12 choices, 1,000 advances and 15 minutes. A useful normal checkpoint
was queued at S6805 and reported DONE at S6806 before ordinary Quit:
`game/defending-combat-progress.wasnap`, 24,663,321 bytes, SHA-256
`eccb48e80ff2382359df0ba6f9967d0f6c086737d20bc5e2ac00487b510747e0`.
All 23 chunks/trailer, full 512 MiB, 23 instances × 4,410 globals, 19 host parts
and exact fingerprint were checked offline. `checkpoint-resume-recipe.json`
contains exact recovery arguments. The new checkpoint was not live restored;
there was no second original.

All 434 original raw sends had ACKs; all 186 immutable original requests had
matching replies. No UNKNOWN, resend, stale endpoint, WARP, full dump, module or
media copy, benchmark or box occurred. Both runtimes quit with exit zero and
both output EOFs. All six owned runtime/controller/receiver PIDs are absent,
and two weighted slots were released. Minimum sampled free home space was
3,065,716,736 bytes. Box ID/state/expiry/stop receipt are null. No maintained
code changed; no build was required. The inherited trace window ends at 3100,
so original input-dispatch tracing is not claimed beyond visual acceptance.
