# LF2 current combat and normal checkpoint, 2026-12-05

**Ordinary P3 punches visibly damage P2, and a new checkpoint at actual batch
1202 restores normally. The requested canonical 8–12-second WARP is unmet:**
an incoming SIGTERM interrupted the second native game scope. No emulator fix
is justified by the available evidence; the signal sender remains unknown.

Evidence: `scratch/runs/lf2-current-match-combat-gameplay-20261205T204518/`.
Guest keyboard/input and read-only inspection serve Windows98 emulator
compatibility, not capture of real-user input. No cheats, guest-state writes,
identity overrides, Wine reference runs, workers, boxes or deployment.

The original registered `little_fighter_2` executable matches SHA256
`41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251`.
The existing reduced three-fighter compatibility profile remains in use;
full stock-roster capacity is unqualified. Media hashes are retained and
unchanged. Historical S2495, module/media/recipes and rejected actions remain
preserved. S2495's recorded module differs from current module
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`;
no historical source recovery or identity bypass was attempted.

## Personally reviewed combat

The first native game scope follows the maintained ordinary title/menu route
and reaches arena1131. DirectInput-only state changes did not visibly move P3;
ordinary WM key events did. Short Right input closes the gap. CPU sword
contact at1151 visibly knocks P3 down and reduces P3's third HUD health bar;
1156/1161 show P3 prone. The left-facing P3 punch1173 shows contact sparks
against P2 and a smaller second health bar. No CPU damage is inferred.

In the second scope's normally restored scene1207, P3 stands beside P2,
facing left, while the CPU is visibly distant. Ordinary Enter held for three
batches produces orange sparks, P2 recoil and a shorter P2 health bar at1210.
The second HUD red span at row64 falls from51 to46 pixels. This is a pixel
measurement of the rendered bar, not invented guest health units. The CPU
remains distant during that observed punch. P2 is another human-controlled
slot; this proves P3-caused damage to P2, not defeat of the CPU. The later
1214/1219 captures show continuing live combat. No enemy defeat or match
completion is claimed. `scene-review.json` records the captures and HUD spans.

## Exact normal checkpoint

The first scope saves at1200, then accidentally advances to1201 before taking
`saved1200.png`; that filename is misleading and the pair is **unaligned**.
A subsequent ordinary control save records actual batch1202 in
`startup/exact1201.wasnap`; its filename is also earlier than its authoritative
META batch. `startup/exact1202.png` is the exact saved boundary. Neither
snapshot nor image was edited to hide those discrepancies.

The second fresh native scope normally loads that actual1202 save through all
19 host parts. `game-restore/restored1202.png` is byte-identical to
`startup/exact1202.png`. Independent snapshot decoding reconstructs the full
512 MiB memory and compares its hash to WARP's original start endpoint, along
with every one of4410 saved globals in the sole instance and the added
run-depth global at zero. `normal-restore-proof.json` passes. The first helper
incorrectly expected zero additional instrumentation globals; it was corrected
to require the actual single zero global, without changing any runtime state.

`game-restore/command.json` retains the exact normal restore invocation,
using retained `current.wasm`, `watx-facts.json`, the original registered media
and `WINE_REGION_MAP` pointing to retained `region-map.cjs`. Fingerprint:
`--screen=800x600 --batch-size=100000 --clock=batch --tick-ms-per-batch=200`.
Current module/base facts, snapshot twin, Git identity, relevant tracked binary
diff, new-runtime patches and loaded-module inventory supply recovery inputs.
Loaded paths and post-load file hashes are an inventory, not an actual-read
source audit. No source tree or media copy was made.

## Fixture, interruption and closure

Before either game, the authored actual CLI fixture and a fresh normal fixture
restore prove persistent nonce controls, balanced keys, consumed ACKs, at most
five total guest steps per request, complete END and both endpoint globals,
and closed writer FDs **before** ordinary quit. Both exit0 with both streams
EOF. Strict FULL V8 and SpiderMonkey independently match all512 MiB memory
and all4411 mutable globals at both fixture endpoints. Those are harmless
fixture results, not game-WARP qualification.

Exactly two native game scopes were admitted. Scope1 exits0 with both output
streams EOF. Scope2's supervisor receives SIGTERM at20:53:33.121Z, about453.9
seconds before its runtime deadline. Receiver PID1939069 is recorded; Node
exposes no siginfo, so sender and cause are unknown. No disk trigger occurred.
Supervision sends TERM then KILL, exits137 and reports `leaked:false`.
The last consumed step/PNG ACK is1219. Its final Enter-up was queued at1219;
consumption by a later guest step is unknown. Runner close/bothEOF metadata is
unknown because the driver and guest were killed before writing it.

The finish helper subsequently wrote one step request into the dead driver's
disk inbox before the incoming-signal receipt was inspected. No receiver
consumed it and no ACK arrived; its finite wait timed out once. This is retained
explicitly in `blocker.json`. No resend, third game or later endpoint contact.
The67,108,864-byte partial WARP has no END and only start globals. It is excluded
from canonical admission and was not promoted or replayed as complete. Game
strict FULL V8/SM at both endpoints, 8–12-second capture and CPU are unmet.

The isolated suite at
`scratch/perf-suite/lf2-current-match-combat-gameplay-20261205/` is honestly
preparation only: maintained `loadRecipe` accepts it with preparations enabled
and refuses measurement. Old canonical entries are untouched. `qualify.cjs`
and strict game helpers were authored but never executed; their intended
canonical path was not created.

Each game had180-second admission,600-second native runtime,608-second native
cleanup and775-second outer bounds. A512 MiB guest takes one global flock
slot; native disk guards sampled above the current1.5GB floor. All owned
processes/watchers are checked absent and slots released before finalization.
No code change or build claim. Documentation-only publication; evidence
`result.json` is written last after publication and cleanup. CPU and box ID,
state, expiry, creation/deletion times and stop receipt are null.
