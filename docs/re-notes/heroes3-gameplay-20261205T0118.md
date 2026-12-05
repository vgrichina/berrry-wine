# Heroes III: second southern chest, authentic save and normal restore

**Orrin collected the second, southern chest for 1,000 additional gold:
21,500 → 22,500.** The game saved `NEWGAME.GM1` successfully, its ordinary
Load Game UI reloaded that save with the pickup retained, and a new normal
checkpoint restored successfully. After four continued batches its full PNG
bytes exactly match the original continuation. This is new object pickup,
beyond the historical first chest and southward route.

Evidence: `scratch/runs/heroes3-gameplay-20261205T0118/`. Original guest
mouse and keyboard controls exercise Windows 98 emulator compatibility.
No guest patch, cheat, forced call, WARP recording or CPU capture was used.

## Starting state and retained inputs

The assigned pinned movement capsule was inspected without modification.
Its `heroes3_demo/S.wasnap`, `recipe.json` and `window.warp` were already
absent at inspection; `preparation.json` records ENOENT. Its retained
`snapshot-twin.wasm` still hashes to `81160253…`, and its movement review
images remain. No old restore was attempted, no failed restore was retried,
and this worker did not move, archive or alter the pinned capsule. The cause
and recovery of those missing files are unknown.

The authorized bounded current normalboot therefore supplied this route.
The actual module was pinned once as this run's `module.wasm`, SHA-256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Admission Git was `1ce6ae94c936a3dc445e47eb623f132261b00dac`, with relevant
uncommitted binary diff retained. This is the existing built module, not a
claim that the shared working tree was rebuilt or unchanged. The environment
was Node **20.20.2**, cooperative threads, 800×600, 200,000-block batches,
one thread slice and explicit 100-ms batch ticks. Both commands are retained.
All 24 registered original-media files matched their recorded hashes after
the runs. Complete runtime source-read provenance remains unverified.

## Personally reviewed action and authentic save

1. The normalboot reached the map at **4700**, gold **20,500**. The first
   chest's dialog at **4968**, gold selection and southern destination
   reproduced the historical route. They are navigation, not new progress.
2. `game/south-before-new-action.png`, **5644**, shows **21,500** gold and
   the uncollected southern chest at guest **(239,408)**. Two held clicks
   there reached its actual reward dialog at **6012**: 1,000 gold or 500
   experience. Selecting gold at (336,365) and accepting at (400,477)
   removed that chest. `game/new-pickup-after.png`, **6160**, shows Orrin at
   the southern shore and **22,500** gold.
3. The original readme documents **S** for Save Game and **L** for Load
   Game. S opened the real Save the Current Game screen. Its default
   `NEWGAME` name was accepted through the SAVE button. At **6592** the
   game explicitly displayed **“NEWGAME saved successfully.”** Read-only
   VFS inspection found `c:\games\newgame.gm1`, **34,981 bytes**; the normal
   `vfs-export` action retained it as `authentic-newgame.gm1`, SHA-256
   `4eb499ea2c7742aaaea81a1330200c4ae18aeb2e3ec169281883b587f809c53e`.
4. L, the game's load confirmation, selection of `NEWGAME.GM1`, and the
   LOAD button reloaded it normally. The personally reviewed **7577**
   image retains the southern hero position, removed chest and **22,500**
   gold. There was no save-file injection or guest-state edit.

Every selected image is retained at full resolution. Commands and matching
ACKs record the held controls and exact progression.

## New checkpoint and short normal restore

The ordinary snapshot-control command saved `new.wasnap` at **7578**,
`done:true`, without a refusal. It is **31,801,515 bytes**, SHA-256
`95a6ba52986b44b90659d6ad866770e18c9f4b30cfab5f5f49f13a554f0f8586`.
Metadata names the same module, nineteen host parts and twenty retained
instances. `checkpoint-metadata.json` explicitly checks metadata/framing
only; the separate actual normal restore is the runtime validation.

The original continued to **7582** and captured `game/checkpoint-plus5.png`.
That historical filename reflects the requested five steps before discovering
that the save occurred at the next loop top, 7578; it is **four batches after
the saved state**. A separate fresh ordinary `--snapshot-load=new.wasnap`
run continued exactly four batches to 7582. `restore/restored.png` is
byte-identical: **676,667 bytes**, SHA-256
`bb126fe354b17b80f82d5b1417e6556374a1f74fd1f2df8479ab8db751c01a5a`.
I personally reviewed the restored position and gold. No full-memory,
host-part or import-crossing equivalence is claimed.

To resume, use `restore/command.json` and the retained `module.wasm` and
`new.wasnap`; its fingerprint flags are preserved in the snapshot metadata.
The authentic save provides an additional game-owned recovery input.

## Closure and publication

Both actual guest processes acknowledged quit, exited **0**, and reached
both stdout/stderr EOFs. Both finite `native-supervise.cjs` process scopes
exited **0**, `leaked:false`; all their tracked PIDs are absent. The restore
launcher also exited 0. The original outer exec/slot launcher returned **143**
after the guest and native supervisor had recorded successful closure; the
sender/cause is **unknown**. That outer outcome is retained separately and
does not become a clean outer-exit claim. No endpoint was reused after closure.

Each runtime held only one free global weighted emulator slot; all owned
slots are released. Disk guards sampled over **10.6 GB** free, above the
actual 6-GB floor. Task evidence is under the reserved **100 MB**. Current
and comparison inputs were not archived or deleted. No remote box was created:
box ID, state, expiry and stop receipt are all null. No workers were launched.

Only this note is committed. Focused evidence checks cover the media hashes,
authentic save, checkpoint identities, command/ACK pairing, exact normal
restore PNG and process closure. No production code changed, so no build is
required. The global evidence scan reports 201 foreign containment errors,
25,799 missing references and 1,273 invalid records; it is not a global pass.
Publication uses the required immediate pinned-SSH pull/push; own
note patch and publication verification are retained. Ownership and all
resources are released before `result.json` is written last.
