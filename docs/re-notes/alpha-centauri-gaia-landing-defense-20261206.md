# Gaia's Landing defense: preserve Scout movement before Skip Turn

Evidence: `scratch/runs/alpha-centauri-gaia-landing-defense-20261206T061520/`.
Original Alpha Centauri demo compatibility/input engineering inside the emulator.

A narrow offline comparison of the named Scout0 record establishes a new
checkpoint-selection prerequisite for investigating ordinary defense. S7270
(snapshot `9cc8b87555f3a2091ff944fae51f68c7cf4988f1ddca1606811d4ad745407801`)
has Scout0 at (48,18), movement-spent byte +40 = 0 and selected index 0.
S7371 (`13d3c05ab9d9d973f11242e5af860d2d6a161c0c818a8c03f3476bb729d39396`)
has the same position, movement-spent = 3 and selected index -1. Both retain
order 0 and accumulated-work 0 for this Scout. The intervening ordinary Skip
Turn therefore spent movement without moving the Scout. To investigate using
that movement before the fatal Spartan turn, choose S7270's verbatim recipe
and obtain fresh city/unit feedback before issuing any defensive order.

This comparison does not establish that the Scout can reach Gaia's Landing,
that a garrison can be produced in time, or that either route prevents capture.
No recall, defense, combat, survival or mine completion is proved by it.
Mine orders must remain intact; do not repeat the already fatal undefended turn.

`scout-checkpoint-compare.cjs` reads only the known 52-byte Scout0 record and
4-byte selected-unit scalar from each existing compressed snapshot, resolving
the guest region through the layout tool. It never writes expanded guest memory
or dumps a unit table. The maintained format reader validates all 23 chunks
and trailer in each file; metadata gives 512 MiB, three instances and 19 host
parts. Historical module `613b8a3e` and all 512 existing media pins passed
preflight. The task-local `restore-recipe.json` is the predecessor S7270 recipe
unchanged. Current source pins are preparation evidence, not proof of historical
host identity or a successful runtime restoration.

The single 300-second weighted admission ended `queue-timeout`, exit 75, with
no slots acquired. The 1,580,000,000-byte admission reserve was never met:
2,982 samples ranged from 1,486,139,392 to 1,554,165,760 bytes. The shared
filesystem transiently crossed below the owner's 1.5 GB floor while waiting;
postflight free space recovered above it. This breach is recorded explicitly,
not presented as a compliant runtime minimum. No emulator/game/fixture was
started and no input transport was contacted. No lower reserve, retry,
second admission, or cleanup of another scope was attempted. Heroes III's
priority was not displaced: this task acquired no slots.

Fresh city/unit feedback could not be obtained. The new finding is therefore
an offline defense prerequisite, not visible defensive progress. Both original
checkpoints remain unchanged; no new checkpoint was earned. Mine completion,
defense, battle and survival are all unproved in this task. There were zero
advances, choices, saves, guest writes, broad memory dumps, module/media copies,
WARP captures, boxes or workers. Performance remains missing-capture and CPU
numbers are null. Box ID/state/expiry/stop receipt are all null.

Validation: Node 24.18.1 executable SHA/zstd admission, all 512 media identities,
matching module facts, both snapshot hashes/chunks/trailers, three sets of 4411
globals and the named-record comparison passed. 425 prepared transitive source
pins cover current runtime/compiler paths, but zero actual runtime loads occurred;
no fixture qualification or strict live restore is claimed. Shared source drift
is retained in `analysis.json`; no maintained-code change or build was needed.
