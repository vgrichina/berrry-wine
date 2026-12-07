# Red Alert remaining structure: queue expired before allocation

Run `scratch/runs/ra95-remaining-structure-and-mission-feedback-20261207T0336/`
did **not** advance the mission. Its sole 900-second weighted-slot queue expired
before native synthetic-fixture allocation. No original game launched; advances,
orders, new PNGs and new destruction credit are all zero. Mission feedback and
victory remain unobserved. The standing smaller red structure near (225,148)
is an observation from the prior S35350 image, personally inspected here, not
a new game observation.

This is Windows 98 emulator compatibility engineering using original-game
inspection and ordinary guest controls. The intended continuation was directly
from 0304 **S35350**, never either earlier destruction prefix. Its retained
`earned.wasnap` remains **11,559,127 bytes**, SHA-256
`c4045039d93b7500e82250f57dd7b97e7963319eacb73af26cfe3b8119ac3602`.
Container hashes and 19-part metadata were checked offline. Native MEMM/every
GLOB/all 19 HOST/DIGS restore authentication and an actual baseline PNG did not
run, so no guest input was admitted.

All **275 historical sources** reconstructed exactly from Git and retained
patches. Initial and preclosure checks authenticated all 59 retained input
pins plus provenance, Node, patches and pngjs. The original module is
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`, twin
`bb1ea90e3bfe2327cb5b49668a1db13cd2abfd358b76db22498fab39f4c94fea`.
Absolute Node24.18.1 and original settings were retained. The authenticated
offline parser accepted `planned-runtime.json`: direct S35350, 512 MiB,
batch clock 33 ms, bounded quiet saves at `37150+40` and `38950+40`, maximum
39000 batches, 2690 CLI seconds and 2700 native seconds. These are preparation,
not an original execution or earned save.

The detached controller survived the foreground launch. The driver returned
`{exit:75,status:"queue-timeout"}` at 01:16:43Z. The controller's unresolved
launch request retained its error/`UNKNOWN` journal entry; the driver's receipt
establishes preallocation timeout. Its copied three-minute fixture deadline
also expired while queued. A separate `*-v2.cjs` preparation corrects that
deadline to include the 900-second queue, but was never launched. No second
queue, retry, stale endpoint contact or preemption occurred. Actual native
fixture protocol/PNG/save/quit validation therefore remains **NOT RUN**.

Both driver pipes reached EOF and gzip finished, validated and fsynced. The
controller, driver, board monitor and its awaited tail are absent. No emulator
slot was acquired; none requires release. Guest quit/input release is inapplicable
because no guest existed, and `quitAck:false` is preserved. The corrected
offline closure check passed; its earlier mistaken expectation that gzip
contained the status string is retained separately in `offline-closure-01/`.

The final audit found **27 retained pins missing** that had passed earlier
checks, including historical provenance, ancestor snapshots and the pinned
pngjs archive. All 275 sources still reconstruct exactly, and S35350 remains
intact. `postflight-pin-audit.json` lists every missing path/hash. Their removal
was not performed by this worker. Earlier passing receipts are preserved as
`preclosure-pins.json`; final full recovery readiness is **false**. The first
failing final pin check is also retained. Do not remove missing pins from the
recipe or substitute current source. No continuous native disk minimum exists;
observed free disk stayed above the 1.5 GB admission floor.

Concrete recovery is `recovery.json`, the unchanged-pin `recipe.json`, and
`planned-runtime.json`: restore the missing files to their recorded exact
hashes first, then in a newly authorized scope authenticate every source/input,
create fresh output paths/controller, validate the entire serialized protocol
on a native fixture, and load S35350 with the original full settings/argv.
Authenticate MEMM/every GLOB/all 19 HOST/DIGS and personally inspect the actual
baseline PNG before grounding any order. Neither destruction prefix is needed.
The original remains unused by this task, but this closed controller must not
be contacted. The per-game entry is
`scratch/perf-suite/red_alert_95_demo/remaining-structure-and-mission-feedback-20261207T0336.json`.

No maintained source changed, so no source build was required. Only this note
is committed. CPU/FPS and box ID/state/expiry/create/delete/stop receipt are
null; no Boat, WARP, profile, verifier or worker ran. LF20320 producers, foreign
WIP, historical failures and rejected actions **and parts** remain unchanged.
Publication and ownership release precede `result.json`, written last.
