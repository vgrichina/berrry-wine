# AoE I Trial: original Homelands objective map, 2026-12-02

**The displayed objective is to advance to the Tool Age. A completed house
is supporting economy, not the stated objective.** Original instructions
explicitly exclude houses from the age prerequisite. The victory narrative
congratulates the player for reaching the Tool Age; its executable predicate
is **unresolved**, not proved by that narrative.

This is static original-scenario inspection for Windows 98 emulator
compatibility. No build, guest execution, replay, download or new gameplay
gate. Evidence: `scratch/runs/20261202-aoe1-homelands-objectives-static/`.

## Original bytes and reproducible boundary

The fixture exists at
`test/binaries/shareware/aoe/aoe_ex/Reigno_1.cpn` (583,434 bytes), SHA-256
`9ac79247cb736f9a0afc389516aa17340eb94c52a8d2d360f45f8229a48a666f`.
Offsets below are file offsets unless explicitly marked **decoded**; none
are runtime pointers. `lib/apps.js:657` maps campaign files into
`c:\campaign\`. No additional resource archive is required for these findings.

| Original location | Checked meaning |
|---|---|
| `0x0000`, `0x0104` | `1.00` campaign signature; little-endian count 5 |
| `0x0108`, `0x010c` | First indexed scenario: length 102,642; start `0x0b30` |
| `0x0110`, `0x020f` | `Homelands`; `Homelands.scn` |
| `0x0b30`, `0x0b34` | `1.10` scenario signature; header span 3,967 after the eight-byte prefix |
| `0x0b40`, `0x0b44` | 32-bit instruction length 3,947 including NUL; instruction text |
| `[0x1ab7,0x19c22)` | Raw DEFLATE payload; exactly 98,667 consumed bytes, ending at the indexed scenario boundary |

The indexed scenario SHA-256 is
`da4217aab0b1663240170175d75451292376c47db22b23a404f6979ecee03290`.
Bounded inflation in memory produces 338,039 bytes, SHA-256
`fb0c131a6713a9297d822e191e86fff22024e2715dd2ca36eafcc80b7b253bc5`.
No extracted scenario or media copy is retained.

Within that decoded payload, these are NUL-terminated display fields with
16-bit lengths immediately before their text:

| Decoded length/text offsets | Length including NUL | Content |
|---|---:|---|
| `0x1120` / `0x1122` | 3,947 | Scenario Instructions; byte-equal to original header text |
| `0x208d` / `0x208f` | 850 | Hints |
| `0x23e1` / `0x23e3` | 548 | Victory and Historical Outcome narrative |
| `0x260a` / `0x260c` | 478 | Historical Notes |

Run `node scratch/runs/20261202-aoe1-homelands-objectives-static/check.cjs`
from this checkout. `byte-checks.json` records identities, exact consumption,
field checks and five bounded excerpts. The complete display fields are not
copied into evidence.

## Objective, prerequisites and unresolved victory logic

Original `0x0cc7` / decoded `0x12a5` identifies the Tool Age objective.
Hints at decoded `0x20d9` require a Town Center, **two different** Stone Age
building types from Granary, Storage Pit, Dock or Barracks, and **500 food**.
Original `0x191d` / decoded `0x1efb` excludes houses. Original `0x19c2` /
decoded `0x1fa0` directs the player to use the Town Center's age command.
The Dock/Fishing Boat sequence is an instructional food-production route;
the displayed prerequisite list allows the other listed building types.

Decoded `0x23ef` ties the victory narrative to Tool Age advancement.
This is **display text**, not a decoded victory-condition record or evaluator.
The bounded inspection establishes the container-to-display boundary above;
it does not establish the serialized goal layout, player binding, age/research
comparison, polling point, loss conditions, or whether any other predicate
must hold. No original executable evaluator address is claimed. In particular,
neither this text nor the house's HP proves scenario victory.

## Existing state and one next action

The [retained house result](aoe1-house-gameplay-progress-20261202.md) already
establishes House 75/75, wood 220 and food 300. Villager production and food/
wood deliveries are already documented in [Age of Empires](age-of-empires.md)
under ordinary Town Center production, food gathering and woodcutting; they
are not rerun or requalified here. These are separate runs, not one cumulative
save. The latest `20261202-aoe1-house-economic-progress/result.json` and
`20261202-aoe1-villager-resource-gathering/result.json` add no fresh visible
economic state after their interruptions.

**Next single construction order from the retained house state: build one
Granary with an available villager on revealed land where its ordinary preview
is valid.** Identify the Build Granary command by its tooltip (120 wood),
not inherited screen coordinates. Expected immediate consequence: wood
**220 → 100**, a Granary foundation, and the villager's Builder panel.
The existing Tool Age research note at the top of `age-of-empires.md` already
supports that ordinary command, cost and foundation behavior.

This adds one eligible building type toward the original objective; completion
of that Granary, a second different eligible building, and food reaching 500
remain requirements to resolve in the actual continuing game. The existing
Tool Age tooltip says two Stone Age buildings and 500 food; its re-evaluation
after construction, research start/completion and the executable victory
transition remain unobserved. No house-completion win or blind click is proposed.
