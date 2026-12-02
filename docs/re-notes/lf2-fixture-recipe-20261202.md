# LF2 manual fixture recovery, 2026-12-02

Evidence: `scratch/runs/20261202-lf2-fixture-recipe/`. This is a bounded
compatibility-fixture recovery recipe for the existing local-only app IDs
`little_fighter_2` and `little_fighter_2_installer`. No app registration changed.
Claw, Cave Story and Elasto Mania retain their existing recipes.

The recorded original is `lf2_v19.exe`, 12,669,116 bytes, from
`https://archive.org/download/lf2_v19/lf2_v19.exe`. The candidate manifest and
the Little Fighter 2 v1.9 section of `sources.md` record SHA-1
`708c6be6dc4a195c1011fde480157862c60fbdee`; the existing
[LF2 note](little-fighter-2.md) records installer SHA-256
`1e4e93510fc47ac636c918cdde97c645e02bcac611ec9d3181f4ecaf9733b819`.
The local `.candidate-source.json` corroborates acquisition of that same URL
and SHA-1 (its historical `into: "."` is receipt metadata, not a new recipe).

The installed `lf2.exe` has a separate recorded SHA-256,
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
There is no complete independent pinset for every installed payload. The
retained review inventory `20261202-review-games-b/little-fighter-2-installer.json`
and the existing LF2 preparation note describe 519 declarations and 130
available review hashes. Current inventory identities and manifest presence
are not proof that every asset matches original installer output. None of
those hashes is promoted into a new authentic provenance pin. The recipe
does not depend on scratch files.

`fetch-fixture.js` supports bounded ordinary ZIP extraction; the recorded LF2
format is an original Win32 installer, not a supported direct ZIP recipe.
Both app IDs therefore use a manual plan and never download, extract or run
anything. Missing originals are reported as `missing-after-loss`, separate
from unsupported extraction and never-acquired candidates. Invalid local
originals are distinguished from absent files. Partial sync is preserved.
Changed mappings, additional packages, dependencies and extraction steps fail
closed. The existing manifest path and symlink validation remains in use.

Manual recovery follows the existing LF2 note and candidate gate: recover
only the exact original, verify both installer hashes and its size, complete
Welcome -> Directory (default) -> Confirmation -> successfully installed End,
stop there and export the VFS. Validate the installed executable hash, readme
and background, preserve the original installed tree and prepare the local
browser manifest at the registered `installed/` destination. The maintained
preparation intentionally replaces `data/data.txt` with the reduced three
fighter compatibility index. This is separate from original stock-roster
capacity. Preserve retained sync and reject repacks or substitute DLLs.
These are recovery instructions, not installation actions taken by this task.

`little_fighter_2_installer` can be `local-complete` only for its verified
installer identity. `recovery.installed.gameplayReady` remains false.
`little_fighter_2` remains `local-partial-sync` when installed files exist,
including a complete-looking manifest and matching executable, because the
full payload pinset is unavailable. Neither result claims restored gameplay.
Absence of the installer does not invalidate a matching retained executable.

Validation: 32 compile-free fixture checks, including synthetic missing,
partial and complete-looking manifests, wrong hashes, disagreement with either
installer hash, extra dependencies, replacement provenance, symlinks and unsafe
paths; existing Claw/Cave/Elasto checks remain included. Explicit hash mocks
exercise verified-state branches using synthetic data, not game media.
Read-only checks on the actual local installer and installed executable match
their existing source pins; no other installed asset is newly qualified.
The full locked build result and exact Git/diff identities are retained in
the evidence result. No download, installation, game run, module/media copy,
Boat box or public deployment occurred. Box ID/state/expiry/stop receipt: null.
