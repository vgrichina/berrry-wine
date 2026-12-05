# Authentic stock LF2 reaches an arena and visible combat

Run: `scratch/runs/lf2-authentic-stock-arena-combat-20261205T223130/`.
One fresh original process reached a stock VS arena with two Template fighters.
Personally reviewed captures show CPU attacks, P3 knockback and health loss.
Ordinary Up produces a small visible depth movement. Player attack input also
coincides with a small CPU health-bar reduction, but its strike is not isolated
in the retained stills. This is limited stock gameplay evidence, not a clean
bidirectional movement or completed-match qualification.

## Exact stock identity and ordinary route

The run uses the retained published `049e2a5ab` module, SHA-256
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
`scope-start.json` retains the exact argv and actual Node24.18.1 path.
The original recovered 3,445-byte index, SHA-256
`e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`,
replaces only `c:\data\data.txt` in the isolated VFS. `mount-proof.json`
verifies its exact bytes before the first guest batch. The installed reduced
index is unchanged; there was no reinstall, guest patch or snapshot restore.
Base flags retain 512MiB memory, 800x600, 100000 blocks/batch,
`--clock=batch --tick-ms-per-batch=200`, frozen stdin control and quiet logs.

1. Step2; move to `(400,313)`, step1, mouse down, step1, mouse up, step5.
   Step4000 then450: VS mode menu at4459.
2. Enter selects VS, Enter joins P3. Right chooses Template; Enter confirms
   fighter and Enter confirms Independent team. Step80: CPU-count overlay.
3. Keep the default one CPU and press Enter. Right selects CPU Template;
   Enter confirms fighter and Enter confirms Independent team.
4. The overlay highlights Reset Random. Up twice and Enter choose Fight.
   Step180 reaches the arena at4815. CPU combat is already underway.

Every listed key pulse is down3/up5 guest batches. Each step request advances
at most five total batches; larger waits are sequential bounded requests.
`jobs/001.json` through `016.json` and `commands.jsonl.gz` retain the exact
executed route. Local job017 was never executed or sent to the guest.

## Personally inspected consequences and limits

| Batch | Retained capture/input | Observed consequence |
| --- | --- | --- |
|4815|`arena-start.png`|Two stock Template fighters in a forest arena; P3 life already reduced by CPU combat|
|4832|`movement-left.png`, Left down12/up5|CPU in contact with P3; P3 health falls further; horizontal displacement is confounded by combat and scrolling|
|4852|`attack-contact.png`, Right+Enter down15/up5|P3 airborne after a counterhit; CPU bright-red HUD span changes124→120 pixels and P3 span53→27 pixels from4832|
|5044|`route-settings.png`, ordinary F4/menu choices|Next match retains Template fighters, explicitly selects Lee On Road and Easy|
|5139|`ordinary-left.png`|P3 stands around screen(435,371); CPU nearby with a boomerang; horizontal Left result remains confounded|
|5150|`ordinary-up.png`, Up down6/up5|P3 stands around(532,360), roughly11 pixels higher; HUD span88→89, without a new visible health loss in this bracket|

Positions are approximate screen coordinates, not guest position fields.
The larger horizontal shift includes camera motion. The initial Difficult CPU
and later Easy CPU both attack; neither is a controlled stationary opponent.
The CPU health reduction during the player attack window supports combat
consequence, but no isolated P3 strike animation, exact damage value, kill,
victory or complete match is claimed. HUD pixel widths are rendered evidence,
not decoded HP. `audit.json` retains the exact PNG hashes and sampled widths.
The first forest arena has conspicuous blue gaps in its ground rendering.
Their cause is uninvestigated; Lee On Road renders a coherent road scene.
No emulator defect blocking combat was established, so no production fix,
build or code-test claim is made.

## Control, closure and preservation

This is original-game Windows98 input compatibility inside the emulator,
not real-user input capture. The existing persistent nonce/atomic response
client was used, with its prior harmless Node24 fixture proof retained in the
indexed-GDI predecessor. The new journal audit verifies1170 sends and1170
matching atomic receipts,76 ordered consumed/dispatched key edges, balanced
keys/buttons and zero outstanding guest requests at closure. No UNKNOWN
request, resend or stale guest endpoint contact occurred.

The native supervisor received external SIGTERM at22:36:33.986UTC while parked
after ACK5161; its receipt cannot identify the sender. The600-second deadline
and disk guard did not trigger. Guest exit0 and both EOFs are verified, but
ordinary Quit was not sent, and the controller/native scope exits1 after
unexpected closure. This is an interrupted run, not normal-quit success.
The single-original allowance is exhausted; no second original was launched.
All tracked PIDs are absent and weighted global slot1 is released.
Admission was bounded180seconds, runtime600seconds. Native sampled minimum
free `/home` space was1545609216 bytes, above1.5GB.

All518 predecessor media pins match before and after. The reduced canonical
`0ed643c1e`, S1254/S2495 and existing checkpoints were not written. Pinned
foreign helpers, DirectDraw handler and recorder files match their prelaunch
hashes. The shared game-note prefix is preserved; only an append-only pointer
is added and left uncommitted with its foreign changes. Recovery metadata
references the retained module and prior source recipe; the new compressed
runtime diff is explicitly a postflight inventory, not a prelaunch hash of
every shared JS dependency.

Six selected PNGs and compact verified logs/atomic receipts are retained.
No WARP, full dump, new snapshot, media copy, Wine reference, worker, remote
box, benchmark or public deployment. CPU measurements and box ID/state/expiry/
create/delete/stop receipt are null. Documentation is published by this worker;
`final.txt` precedes compact `result.json`, written last.
