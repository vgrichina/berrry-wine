# Heroes III: new flotsam search and authentic reload

Orrin sailed southeast from the lighthouse position and searched another
flotsam tile. I personally viewed the game's **“You search through the flotsam,
but find nothing”** dialog at S4800. The boat moved, and the searched flotsam
disappeared after ordinary reload. Gold remains 23,000 and the date remains
month 1/week 1/day 5. This is one new adventure-map interaction; there is no
resource award, lighthouse visit, town capture or victory claim.

Evidence: `scratch/runs/heroes3-progress-20261205T0433/`. Original guest
controls and read-only inspection serve Windows 98 emulator compatibility.
No patch, cheat, forced call, fingerprint override, WARP or CPU capture was
used. The overall outcome is **harness-error** because clean process shutdown
was not recorded, despite the completed action and actual authentic reload.

## Exact fresh boot and recovery

The baseline is `heroes3-fixed-reload-20261205T0421.md`, with its linked
allocator diagnosis and repair. This run uses the retained repaired module
`scratch/runs/heroes3-tls-fix-20261205T0408/candidate-final.wasm`, SHA-256
`a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`.
Its owner's compiler facts, Git diffs and source patches remain the module
recovery recipe. No historical snapshot was loaded with this changed module.

The fresh boot mounts the predecessor's 36,595-byte `authentic-repaired.gm1`
at `c:\games\newgame.gm1`, SHA-256
`e9785dc3e0316a7eca2c635be0ab93eee7503c8af388416cc37d87ec74cb74ac`.
Both identities were checked before the guest started. The command uses
`/usr/bin/node`, version 20.20.2; its executable hash and the exact argv0 are
recorded before launch. The controller and guest inherit that executable.
The recipe preserves 800×600, cooperative threads, 200,000-block batches,
one thread slice and explicit 100-ms batch ticks.

Before launch, 231 relevant runtime source identities were recorded.
Tracked files were reconstructed in memory from the admission Git commit
plus their unified diffs and compared byte for byte. Relevant binary diffs
and patches for untracked runtime files are retained without copying source
trees. All 231 identities still match after the run. Comprehensive file-read
provenance during the changing shared checkout remains unverified.
All 52 inherited qualified/open pins match before and after; the mounted
repaired save is separately pinned above. No inputs were archived or replaced.

## Ordinary action, checkpoint and actual short restore

Normal held intro clicks reach the menu at S3050. Load Game, the save row
and LOAD return to the authentic lighthouse map at **S4532**, personally
viewed. Two normal held clicks at (334,345), followed by 180 settling batches,
produce the new flotsam-search dialog at **S4800**. Dismissing it exposes the
new boat position, also personally viewed.

S, SAVE and overwrite confirmation produce **“newgame saved successfully”**
at **S5360**, personally viewed. A normal single-file VFS export retains the
new authentic checkpoint `authentic-progress.gm1`: **36,596 bytes**, SHA-256
`69e8a8e40e27dd1ca2f4bb5574c977a6ea719bb560b65a905d92bab641e8c317`.
It differs from the mounted save. No WASNAP was attempted under this cap.

After dismissal, L, confirmation, the save row and LOAD perform a real UI
reload. After 1,200 further batches the game returns at **S7145**. I personally
viewed `game/authentic-restored.png`: the new boat position, removed searched
flotsam, resources and date persist. This establishes the authentic save/load
checkpoint and actual short restore, not full emulator-state equivalence or
an exact PNG match. Future fresh boots can mount this run's small save using
`game/command.json` with only its host save path changed.

## Shutdown limitation and bounds

After the reload capture, the outer command session returned **143**.
No native supervisor receipt, guest close record or output EOF receipt was
written. The requested additional 20 batches and quit were **not consumed**;
S7145 is the final acknowledged batch. The exact signal source is unknown.
This process scope is closed permanently: no failed-runtime retry or stale
endpoint contact followed. Independent process inspection finds no matching
controller, guest, supervisor or slot waiter; the known claimant and guest
PIDs are absent. The board watcher also ended with status 143. Normal shutdown
and a complete supervisor-tracked descendant census remain unverified.

The launch held global weighted slot 1 for the registered 512-MB app. Admission
used blocking slot locks bounded to 900 seconds and configured native execution
and cleanup deadlines of 880/900 seconds. The assigned whole-fleet reservation
is **380 MB**, superseding obsolete totals; the 6-GB floor is unchanged.
Admission and final free space exceed 6.49 GB. Evidence writes enforce the
6-GB floor and a 13-MB working limit within the 15-MB cap, leaving 2 MB for
finalization. The oversized-write refusal test passes. The absent native
receipt prevents a complete sampled minimum-free-space claim.

Selected named screenshots, the small save, compact logs and recovery patches
are retained under the cap. No large capsule, staging, worker or remote box
was created; box ID/state/expiry/stop receipt are all null. No automatic-review
rejection occurred. This documentation-only publication needs no build. Only
this owned note is committed, followed immediately by strict pinned-SSH
pull/push. Ownership is released, evidence metadata is written last, and the
single-task worker stops.
