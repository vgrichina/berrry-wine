# Owner RPG image corpus intake (2026-12-31)

OWNER1090 supplied an eight-cover image. ROOT visually identified the titles
and mapped each once in `test/candidate-corpus/manifest.json`, consumed by the
maintained corpus inventory. The image establishes title intent, not a local
package, language, revision or verified executable.

| Image title | Candidate ID | State |
|---|---|---|
| Ultima VII: The Black Gate | `ultima-7-black-gate-original` | Pending verified original media; no launch configuration. |
| Ultima Underworld: The Stygian Abyss | `ultima-underworld-stygian-abyss-original` | Pending verified original media; no launch configuration. |
| The Elder Scrolls II: Daggerfall | `gog-free-elder-scrolls-daggerfall` (existing) | Existing original-game record via GOG 1.07 wrapper; exact boxed revision and local payload integrity unverified. |
| Diablo | `diablo-1996-original` | Pending verified original media; no launch configuration. |
| Eye of the Beholder | `eye-of-the-beholder-original` | Pending verified original media; no launch configuration. |
| Lands of Lore: The Throne of Chaos | `lands-of-lore-throne-of-chaos-original` | Pending verified original media; no launch configuration. |
| Baldur’s Gate | `baldurs-gate-1998-original` | Pending verified original media; no launch configuration. |
| Planescape: Torment | `planescape-torment-1999-original` | Pending verified original media; no launch configuration. |

Seven manual records use empty `executables` and `packages`, with no browser/CLI
launch route. Existing Daggerfall is reused rather than duplicated: its GOG
installer wraps the original game, while its precise equivalence to the pictured
boxed revision remains unverified. Its existing recovery recipe is unchanged
and was not executed. No automatic acquisition is enabled by the new records.

Diablo demo/shareware, Ultima IV, Baldur’s Gate previews/Chapters I & II and
Baldur’s Gate II remain separate. Their presence or historical gameplay does not
qualify a full original edition. No original media was acquired or restored,
no music fetched, and no new game/browser/native/API runtime was launched.
This intake does not establish that missing files are safely offloaded.

The concrete remaining prerequisite for the seven pending games is authorized
original PC media with verified edition, complete inventory and entry command.
Daggerfall’s existing declared inventory has 416 of 1660 paths present
(1244 absent), and FALL.EXE is present. This is a path-presence check,
not full payload integrity or proof of safe offload. Local details are retained
in the ignored run, separately from catalog coverage. All eight have no new gameplay validation
from this task. Compiler, frontend, app registry and module bytes are unchanged.

Validation: exact eight-title coverage, unique IDs, preservation of every prior
candidate, real maintained inventory integration, pending-record no-launch
boundaries, and existing corpus-list/fixture-readiness tests. Evidence lives in
`scratch/runs/owner1090-rpg-image-20261231/`; final `result.json` is written last.
No box was created and all task lifecycle fields are null.
