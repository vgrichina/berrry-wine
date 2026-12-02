# Heroes III encounter after headroom, 2026-12-02

**Admission refused before build or gameplay. Combat, attack, damage and
victory remain UNKNOWN.** The single measured resource check lacked
8,361,344 bytes of the required conservative headroom. There was no retry.

Evidence: `scratch/runs/20261202-heroes3-encounter-after-headroom/`.
This is guest game compatibility engineering for the Windows 98 emulator;
ordinary pointer and keyboard input stays inside the emulated game.

The author read `heroes3-first-combat-20261202.md` and personally viewed its
`encounter-route.png` before planning. It shows a plotted green route ending
at the visible creature stack with crossed swords, not a combat scene. The
prior disk guard interrupted the approach after batch 6053. That observation
does not prove an emulator defect or a successful encounter.

The prepared route was a fresh original boot, held intro/menu inputs, the
earned chest/gold/south route and current visible ordinary pointer travel.
No historical snapshot was used: maintained compatibility had not been
proved. The finite 35-minute dependency wait began at 19:25:03.782Z and
completed at 19:32:08.640Z. `dependency.json` retains the exact actor and
third-token `SCOPE_RELEASE` lines for:

- `lf2-knockout-after-damage`: 19:22:32Z;
- `deusex-door-after-recovery`: 19:27:25Z;
- `caesar3-normal-housing-service`: 19:29:21.249Z;
- `cavestory-doorway-entry`: 19:32:08Z.

At 19:32:08.824Z, inside `/tmp/wine-build.lock`, the **one** actual admission
measurement found 1,502,851,072 bytes free on `/home`. The requirement was
1,511,212,416 bytes: the unchanged 1,500,000,000-byte floor, 10,812,416 bytes
of conservative build/PNG workspace, and 400,000 bytes of retained evidence.
`admission.json` records actual current output sizes rounded to allocation
blocks, directory slack, and a 1,985,536-byte full-PNG scratch allowance.
The current combined WAT already matched the expected concatenation, so its
additional replacement allowance was zero. Existing allocations were excluded.
There was no 8 GB dependency, second measurement, lowered floor or cleanup
attempt to gain admission.

The stable-lock launcher returned code 75 with no signal; its PID was checked
absent. The lock released on exit. The full build, maintained runtime
provenance check, slot-1 acquisition and proposed 480-second native original
boot were **never reached**. No guest, native supervisor, control endpoint,
snapshot or new PNG existed. Consequently explicit quit ACK, child closure,
both game EOFs and native no-leak receipts are inapplicable, not fabricated
successful checks. The board watcher closed with code 130 and the finite
dependency waiter exited normally. No stale endpoint was contacted.

All 24 original-media records match their prior pins; `original-pins.json`
retains those identities. This proves unchanged original files, not gameplay
or guest reads. `identity.json` records preparation HEAD, branch and Node;
`source.diff.gz` records relevant shared binary diffs as preparation context.
There is no tested source or module identity because nothing executed.

The existing qualified entry at
`scratch/perf-suite/heroes3_demo/start-boundary-20261202/heroes3_demo/recipe.json`
passes maintained `loadRecipe`. Its SHA-256 remains
`bba19fd0d3cd2f9c66fcc4eddc114ddd68624b41cd92c29f9677980ea123c0e0`;
all six recipe references remain unchanged. No performance entry was added,
updated or promoted, and no new performance numbers were measured.

Focused checks cover exact dependency parsing, sole admission arithmetic,
closed launcher, unchanged original pins and genuine performance references,
and the owned evidence schema/containment. Only this note is committed and
published; `result.json` is written last. There are no new runtime captures
to personally review; the only image reviewed was the prior route image.

No memory, save or media edits, raw messages, emulator changes, module/facts/
media/S-WARP copies, downloads, Wine reference, Boat boxes, workers, rejected
action retries or public deployment occurred. Remote box ID, state, expiry,
creation/deletion times and stop receipt are all null. This resource refusal
does not establish an emulator defect or change the prior combat unknown.
