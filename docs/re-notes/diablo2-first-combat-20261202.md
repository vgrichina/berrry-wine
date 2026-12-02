# Diablo II first combat: finite slot admission refused

Task T-c2cdfca7, 2026-12-02. Evidence:
`scratch/runs/20261202-diablo2-first-combat/`.
This attempt stopped before starting the game: the maintained weighted-slot
allocator returned **200** after its finite 60,000 ms admission window. No
emulator slot became available. No native supervisor, controller or guest was
started. There is no current screen, town-to-wilderness traversal, enemy hit,
damage, death, quest progress or new combat qualification from this attempt.
This is a local resource-admission blocker, not an emulator defect.

This task concerns Windows 98 emulator compatibility for the original Diablo II
demo. The prepared controls were ordinary guest input only. No game binary,
input or allocation source was changed; no guest patch, cheat, forced state,
imported save, snapshot, WARP, historical module, Wine reference, CPU/FPS
measurement, benchmark box or worker was used. The failed admission was closed
and was not restarted.

## Preparation and exact limits

The installed originals were checked before any fetch: all **25 files**,
135,378,002 bytes, match `diablo2-fixtures-20261019.json`. Nothing was fetched
or copied from the media. The original executable remains SHA-256
`d0aa0d30b55f8313e04026cca560ef0d178ee76b2ece6c3ccdc1fca4af46b3f1`.

The fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed. Its newly
built module was retained as `current.wasm`, 2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
DirectX source is the allowed
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
Git identity, relevant tracked binary diff, source identities after the build,
literal launch/game vectors and the original-media verifier output are retained.
These are preparation identities: there are **zero actual guest source/module
loads**, and no claim of an actual-read compiler audit. Foreign WIP was preserved.

The current maintained gameplay route and earlier field/bridge route notes
were inspected as text before admission. The prepared run used registered
`diablo2_demo`, 50,000 blocks per batch, batch clock at 200 ms, entropy seed42,
`--control-stdin --frozen`, an 1,100-second game guard and finite native
supervision. This ordinary <=512 MB registration requested one of the three
weighted slots through `scratch/usage-watch/emu-slots.cjs --slots=1
--wait-ms=60000`. The allocator never invoked that native command.

Only two intentions were written: step4, then capture `01-current.png`.
Both remain **unsubmitted to a game**, with zero requests/ACKs and zero
keyboard or mouse controls. No PNG was produced or personally viewed in this
attempt. Historical frames and town movement were not substituted for a
current screen. Because admission failed, there is no native quit, runtime
receipt or endpoint to close; launcher exit200/signalnull and the independent
guard's actual parent wait are retained. The owned process IDs are checked
absent in the final evidence.

Independent child-process disk monitors watched build and admission every
250 ms with a 1.7 GB guard and 1.5 GB floor. The observed minima were
1,724,981,248 and 1,709,289,472 bytes respectively; neither guard triggered.
No runtime restart, speculative harness repair or automatic-review rejected
action was attempted.

## Perf preparation remains separate

The canonical allocation-shadow-fixed recipe remains SHA-256
`59cff340dabe88bc84e604ec5e05458398391dcb1f8bd85edd1467fc2cd8c990`.
Its maintained loader passes. Its qualified scope remains town movement,
with all prior exclusions unchanged; it does not establish combat here.

A separate nested immutable entry is at
`scratch/perf-suite/diablo2_demo/first-combat-20261202/diablo2_demo/recipe.json`.
It is `game-preparation`: the default loader refuses it, while explicit
`allowPreparations:true` passes. It records missing fresh gameplay, recording,
restore/strict replay, and timing for this attempted route. No new snapshot or
WARP exists, and both engine timings remain unavailable.

Box ID/state/expiry/create/delete/stop receipt are all null. No box was created.
Next requires a newly authorized attempt with a free emulator slot and enough
disk headroom, then inspection of its actual screen before ordinary controls.
The first-combat objective remains open.
