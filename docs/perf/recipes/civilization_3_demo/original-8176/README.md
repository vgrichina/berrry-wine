# Civilization III original setup and startup recovery

Status: **UNREADY for performance/gameplay**. Original GOTY setup, decoder
completion, parent merge, Finish and final registry are complete. The fresh
original game faults before opening a window; no city/unit input, normal game
Quit, gameplay WASNAP or WARP was earned. See the
[dated original run](../../../../re-notes/civ3-original-8176-20261218.md).

Retained state is `scratch/runs/civ3-original-8176-20261218/installed-overlay/`
(existing overlay format) plus `final-registry.json`. All 3522 installed files
were independently rehashed against the actual completed VFS inventory.
This is the completed prefix, distinct from immutable partial 8080 donors.
The original 398157168-byte installer remains at its existing candidate path;
do not download or duplicate it while retained. Required SHA-256 is
`d0207027cf0ace1818d299db8c2b65f3a57067867cbe756d4dc6fa6d3aa96aad`.

`game/wizard-command.json` retains the exact fresh-launch arguments and original
1787905-byte installed game blob. Preserve `--real-calendar`, license limits,
guest bytes and final registry. Use new endpoints/directories and finite
`tools/native-supervise.cjs` supervision, two weighted slots and RAM/disk
admission. The tested canonical Git/WASM pairing and helper hashes are in the
dated note. Exclude foreign shared WIP. Never reuse the closed endpoint.

First blocker is the emulator's initial process-entry stack/caller contract:
the loader supplies zero, and original startup scans backward from that word
for a caller PE header, eventually raising ESHAREDHEAP_ACCESS. A real Windows
VM reference was requested; a guessed success return is not a recovery recipe.
After a correct generic fix, run the unchanged original normally, earn actual
city/unit action and Quit, then save/verify a gameplay snapshot and capture
fixed replay work. Only then add runnable corpus work or quiet-box CPU results.

Lossless archived closed-log/module recovery is documented in the dated note;
the exact gzip maps/helpers remain in the run. No bench box was created;
ID/state/expiry/stop receipt are null.
