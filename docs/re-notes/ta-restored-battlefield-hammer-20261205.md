# TA restored battlefield and Hammer attempt, December 5

Run `scratch/runs/ta-restored-battlefield-hammer-20261205T183959/` is one
fresh bounded attempt at useful Hammer support/maneuver. This is emulator
compatibility engineering using ordinary guest input and game state. No Wine
reference, guest patch, source fallback, worker agent or benchmark box was used.

The repaired startup restores the original S25896. A detached task-owned
persistent controller proves a random nonce across its actual writable pipe
before launching the guest, then receives exact ping and PNG ACKs. Its independent
780-second timer remains active throughout; slot admission is bounded at 180
seconds and native guest execution at 600 seconds with a 615-second cleanup
deadline. The original execution argv is unchanged, with no `--spawned-child`.
All 118 original source identities and four original module/save/argv/recipe
pins pass pre/post checks, together with the original Node/media recovery pins.
The original startup performs 16 authenticated source reads and prepares its
27 system mounts. No maintained code was changed; the prior 35-group tests and
locked build remain prior evidence, not newly executed checks.

I personally viewed the restored eastern grassy cliff with red units and
wreckage. Replaying the retained Hammer recovery input route does **not**
reproduce its historical selected-unit image in this attempt. The image named
`hammer-before-32777.png` inherits that plan's filename but its exact ACK is
S32776: it shows the same eastern terrain, now gray/fogged, and the message
“Metal Extractor: Under Attack”; no selected Hammer HUD appears. The old route
had started with an additional step; that difference is recorded, not asserted
as the cause. A subsequent balanced left minimap click and 108 batches leave
the camera unchanged at S32884; the cursor moves. Queued input ACKs and cursor
movement do not establish game selection, a new Hammer order, or a useful
consequence. The retained route is not promoted to current gameplay evidence.

An ordinary control `snapshot` inspection then fails with
`missing private source ../lib/cli-native-user-windows from /home/user/wine-assembly/test/run.js`.
This is a concrete lazy dependency omission in the recovered execution closure,
not permission to consult arbitrary live source. No source was added or changed.
The scope closes immediately, with no subsequent endpoint contact or retry.
The current native incoming SIGTERM follows the driver/controller failure path;
this does not explain the earlier scope's UNKNOWN incoming SIGTERM sender.

The task-local controller's failure handler also sends SIGTERM to its driver
before that driver's native-close callback can retain its final output. Therefore
native stdout/stderr EOF observation is **not proven** here. The controller does
observe both driver EOFs; native receipt records guest exit 0 and `leaked:false`.
Independent kill0 and `/proc` checks prove all 11 recorded owned PIDs absent,
including both desktop Worker scopes' owning process; desktop and matching
temporary alias are absent, all slot-owning processes are absent, and the
controller/watchdog is gone. This teardown limitation must remain explicit.

The game lasts about 118 seconds, below its 600-second limit. Disk minimum is
5,257,154,560 bytes, above the 1,560,000,000-byte floor. Supplemental perf linkage
has zero measurements and CPU null. The historical 1730 UNKNOWN, environment
UNKNOWN, transfer UNQUALIFIED, every rejected action and the original frozen
recipe remain unchanged. Useful observed Hammer support/maneuver and settled
consequence remain OPEN. This bounded task is stopped.
