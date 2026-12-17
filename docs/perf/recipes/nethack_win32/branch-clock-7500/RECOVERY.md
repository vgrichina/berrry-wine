# Recover the original input before recording

Preferred input is FIRST5424's clean T:2 Save, in the starting room, away
from the later west-door route. Recover its **unchanged original bytes**
from a retained backup or laptop sync, together with the original profile
metadata and export/admission receipts. The official download restores media
only; it cannot recreate this earned character or Save.

| Clean input | Bytes | SHA-256 |
| --- | ---: | --- |
| FIRST5424, T:2 | 18,588 | `4f3292274f9a57b196f36f62faa338998879f60ebab18a2c1d15cc71935fa7d4` |
| 5428, T:7 | 18,719 | `e44ea0f09c29d90259d5cb1c95e642104ff2a11728eb8aebe95a4015105ef139` |
| 5436, T:15 | 18,783 | `25331a87efe62e93240903e16f7d9e2b1abe39b4b3f5ecc6f0317f72c6d993f8` |

All use guest path `c:\user-codex.nethack-saved-game`. The ordinary empty
`c:\record` accompanied the exports. FIRST5424's retained result records
the serialized profile's comparison hash as
`e6229808fb06770c92e4765ba8189c88a5cb5291346f4788f3751d796892ef7e`;
this is not asserted to be the raw profile file hash. The 5428 and 5436
results record their 16,913-byte raw profile JSON SHA-256 as
`751471d65cea048a13ed0e609b08dd232fec96cd5c6ea958e20e46173bc146b9`.
Use the recovered original receipts to validate metadata; do not synthesize
it from these summaries.

Missing FIRST5424 paths, relative to
`scratch/runs/nethack-authentic-save-restore-20261213T5424/`:

- `save/exports/user-codex.nethack-saved-game`
- `save/exports/record`
- `save/profile-registry.json`
- `save/vfs-export.json`
- `restore-admission.json`

The missing redundant Save copy is under
`scratch/runs/nethack-authentic-door-interaction-20261213T5428/imports/`.
Exact further paths and present/absent observations are in 7500's
`save-admission.json`. Do not reuse interrupted level/lock exports from
SECOND5424 or stopped5444, or contact any previous runtime endpoint.

After recovery, admit the full byte size and SHA-256 before mounting at the
original guest paths using ordinary VFS facilities. Preserve original
profile metadata and mount no lock or live level state. Use a fresh finite
runtime and the current visible UI to restore Codex, review the map/status,
and earn individually reviewed clear-floor movement plus inventory/return.
Guidebook lines 580–606 document numeric one-step movement with the supplied
`number_pad:2`; line 707 documents `i`, line 537 Escape, and lines 764–765
capital S Save and automatic restoration. No blind route or closed-door
forcing is part of this recovery.

Earn a current-source branch-clock snapshot, then start subsequent phases
from that snapshot. Prefer maintained snapshot preparation, verification and
production recording tools after inspecting their current admission rules.
Require complete START/MARK/END/FULL/GHASH, restored full state, fixed work,
original HOST/API/GPS/PNG equality and actual Worker exit/awaited joins before
installing any suite recipe. Do not treat this document as an executable
recipe, current runtime qualification or benchmark authorization.

The daily pruning policy in `ops/README.md` protects `.sav` explicitly;
NetHack's authentic export ends in `.nethack-saved-game`. The observed
absence is compatible with pruning, but 7500 has no per-file deletion
receipt and does not attribute the deletion to a particular process.
For recovered unique bytes, keep a hash-pinned unchanged copy named `.sav`
in addition to the required guest-path mounting recipe. Retain the complete
small profile/receipt recovery chain under an explicit preservation policy.
This task changed no pruning policy or protected input.
