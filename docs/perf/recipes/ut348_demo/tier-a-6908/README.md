# UT348 fresh Tier A routes, 2026-12-16

TIER-A-UT3486908. Evidence: `scratch/runs/tier-a-ut348-20261216T6908/`.
This work executes original UT348 guest code solely for Windows 98 emulator
compatibility and performance. It changes no guest binary or production CPU
policy. The D3D texture prototype remains retired; its all-six-route and
partial-upload requirements remain OPEN.

## Source and media recovery

The initial strict pull selected Git
`ff8f0f9eb9931470e44a4f0ef75f785b28f5e38c`. The fresh compiler read that Git
source through the retained `source-view.cjs`; its 162 compiler input identities
match Git exactly (`compiled-current-source-proof.json`). Foreign physical
worktree changes were excluded. There are no source overlays. Results bind that initially current revision;
later main commits do not inherit these source, snapshot or replay proofs.

Node is 24.18.1. The freshly compiled canonical module SHA-256 is
`11649e90405f0c425ab17327bc5cc9c1b7f18ce6e3ccbd99594d7702dfbe6b1f`;
the named module used by the producers is
`b2b5733c5f21d95700fde466d2b34d8195676d179b5994c7a70957d677a719f8`.
Retain the original named module and each snapshot's own identities. Never
edit META or reinterpret a historical snapshot under this layout.

`media-identities.json` pins the 607 registered game files and the modern
controls INI. Reacquire missing files from the app's registered sources using
`tools/app-files-feed.js`; do not store source trees or game-media bundles.
`retired-prototype-preserved.json` pins the nine ROOT6892 recovery files, which
remain untouched. The old 6644 artifacts supply only route, media and source
leads. No old producer, replay, layout or qualification is promoted.

## Exact original route

Both renderers boot `DM-MorpheusDEMO -window`, with the original 41-byte input
file (no trailing newline):

```text
450:mousedown:320:240,451:mouseup:320:240
```

The renderer-specific `plan.json`, `game.json` and `input.txt` retain complete
arguments and the private app renderer override. Common flags are
`--branch-clock --entropy-seed=42 --screen=640x480 --batch-size=200000
--clock=service --cpu-blocks-per-second=15000000 --present-frames=600`.
The visible proof uses `--d3dim-renderer=software` or `--gl-gps=software`.
The separately fresh CPU route uses `--d3dim-renderer=null` or `--gl-gps=null`,
matching the original approved pairing (ROOT board14:47:57Z). Each NULL executor
earns its own boot, snapshot, A/C/R and WARP; no existing snapshot has its executor
swapped, no raw endpoint is compared across executors, and no acceptance transfers.
No app renderer default changes.

Software fresh boot saves batch580. The complete original WARP window is600..1200,
including both endpoint marks. The maintained snapshot verifier uses
`--at=580 --k=620` to compare boot continuation, restored continuation and exact
round trip. All three native children run predictably, with finite process
group supervision and actual stream closure receipts. A separate maintained
`--at=600 --k=600` earns the actual batch600 suite snapshot directly from a fresh
boot, independently for each software/NULL renderer route. Never edit META to
change580 into600. The complete original600..1200 WARP must still be earned.

Run the retained task-owned job commands only under ordinary ALL3 admission,
the original RAM/disk guards and finite `tools/native-supervise.cjs` custody.
Each job releases all slots before another admission. A failed or UNKNOWN
process scope is permanently closed; any investigation uses a separate fresh
scope. The run's `job-*.json` files are recovery recipes, not proof they ran.

## Qualification

| Renderer | Accepted versus fresh software frame | Fresh snapshot verification | Original NULL600..1200 corpus | uopGate / instructions:u |
| --- | --- | --- | --- | --- |
| D3D | Byte-identical END1200; zero changed pixels | Software580+620 and600+600 PASS; NULL600+600 PASS | UNQUALIFIED: strict all raw original globals/instances and complete memory at 1200 | Not admitted: baseline prerequisite failed; no PMU |
| GL | Byte-identical END1200; zero changed pixels | Software580+620 and600+600 PASS; NULL600+600 PASS | UNQUALIFIED: strict all raw original globals/instances and complete memory at 1200 | Not admitted: baseline prerequisite failed; no PMU |

No qualified `d3d-null` recipe is published. Preserve the concrete original failure in the run; prepared jobs or incomplete prefixes are not corpus entries.

No qualified `gl-null` recipe is published. Preserve the concrete original failure in the run; prepared jobs or incomplete prefixes are not corpus entries.

See [dated findings](../../../../re-notes/ut348-tier-a-fresh-6908-20261216.md) for all actual gates, the disqualified extra software capture, tests, and limits. Git supplies production sources at the pinned commit. Retain the selected named PNGs, unique module/input/snapshot/WARP bytes, their raw logs and `retained-artifacts.json`; do not bundle source trees or game media. No old6644 state, producer or layout proof is promoted.

The [6924 recorder-contract recovery note](../recorder-contract-6924/README.md)
documents a separate diagnosis of the original strict MARK1200 failure.
The original records remain immutable and unqualified. The two byte-identical
SOFTWARE frame comparisons remain visible evidence only; neither substitutes
for a successful strict NULL replay or earns a performance recipe.
6924 retained a concrete negative: D3D's new byte diagnostic isolates the late
clock byte, but its proposed old-RED test failed for a different observer-view
reason; GL full byte diagnosis was withdrawn before admission. No recorder
change, fresh repair qualification or qualified recipe resulted.
