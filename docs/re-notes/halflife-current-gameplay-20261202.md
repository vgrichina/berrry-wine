# Half-Life Uplink: current original execution, controller termination boundary

Task `T-3446ed2f`; evidence `scratch/runs/20261202-halflife-current-gameplay/`.
This supersedes the earlier compile-free restriction only. It does not
supersede the earned headcrab history or claim to recover its missing saves.

All **65 unique registered installed paths are present**, including all
65 file mappings and the duplicate default.cfg/autoexec.cfg source mapping.
Every registered size matches. The original EXE and PAK match the documented
SHA-256 pins (`e459ef7d…` and `c9eac139…`). No fetch, media edit, guest patch,
console command, imported save, Wine run, worker or benchmark box was used.
The November headcrab run directories checked here are LOST locally, not a
regression. This investigation starts a new original New Game.

The ordinary route uses registered `halflife_uplink`,
`--gl-renderer=software --tick-ms-per-batch=16 --batch-size=10000`, quiet
logging, frozen CLI control and snapshot control. The registry selects
OpenGL rendered by SoftwareGL; the guest window is actually 1024×768 while
the CLI capture canvas is 640×480. Guest keyboard/mouse actions serve only
the original game inside the emulator. Each guest scope uses the maintained
native supervisor, a finite deadline, and one slot from the shared weighted
three-slot helper. The app has no bigMemory opt-in; its actual snapshot
memory extent is512MiB, with16876 nonzero4KiB pages in the later save.

The executing base module is retained as `runtime.wasm`: 2622881 bytes,
SHA-256 `4f19a71d3996c8c91c465bec07b66437de933d57bbfa5fb634e70e113608eb66`.
Snapshot META independently confirms that identity. Initial checkout HEAD
and origin/main were `8a482a753207a67c6949cfe96e8ad7f193b876c2`;
the relevant binary working diff is retained. The module was an existing
shared build, not a new task build; a complete compiled-source provenance
claim is not made. Later foreign builds do not replace the retained module.

## Personally reviewed boundary

The first run-local HTTP client aborted a 6000-step request after 60 seconds.
Its outcome is UNKNOWN. That scope was closed; its endpoint was never reused.
The native receipt records exit143, leaked=false and all tracked PIDs absent.

A separate fresh ordinary scope uses maintained `tools/ctl.js`. Intro frames
at500/1000/3000 and the complete main menu at4000 were personally inspected.
Held/released mouse input selects New Game. The first Easy gesture is early:
the New Game dialog is not yet visible in the preceding capture. The actual
Easy menu is reviewed at5030, then a second held/released Easy gesture reaches
original Loading artwork at6050/8050. That correction is an ordinary UI
gesture, not a compatibility fix.

A later live capture shows the original black title sequence, SUBJECT:
GORDON FREEMAN, Ph.D., with100/0 HUD. A read-only native observation at10149
reports222 SoftwareGL presentations and20413 triangles. These are actual
presentation counters, **not replay marks and not gameplay or performance
measurements**. An earned snapshot saves at9986, then a later one at10322;
both have two instances and19 host parts. The second scope is author-stopped
before its unchanged deadline because the pending3000-step request is too
coarse. Its entire local controller group is closed before the guest group,
preventing its chained PNG command from contacting a stale endpoint. Native
exit143/leaked=false is retained. This is cancellation, not ordinary Quit.

Fresh ordinary restore of `title.wasnap` succeeds at10322 with the same base
module/configuration, two instances and19 parts. Its full capture is personally
reviewed: CURRENT LOCATION: LAMBDA REAC… and100/0 HUD. This is title sequence
recovery, not responsive movement or headcrab checkpoint recovery.

## Current reproduced blocker: HLU-CTL-TERM-10322-20261202

On that fresh restore, the maintained controller's ordinary `step 100`
process ends with status143 and an empty ACK file, while the guest remains
alive. The step's completed batch is UNKNOWN. The guest group is immediately
terminated; there are no subsequent endpoint requests. The outer execution
also returns143 **without a native-supervisor receipt**. Its cause is UNKNOWN;
no maintained controller or emulator defect has been established and no fix
is justified by these observations. All explicitly observed owned PIDs are
subsequently absent; that independent absence does not replace the missing
parent receipt or prove how the processes ended.

This exact boundary, the empty `resume-step10422.json`, restored-frame capture,
supervisor command/deadline and independent closure audit are retained. The
first client timeout and author-stopped coarse step remain separate failures;
they are not relabeled successful or retried through their closed endpoints.

The first disk monitor records a9.74GB minimum; the final monitor records
8.41GB and closes normally. The middle monitor itself ends143 without a
receipt. Sampled checks stay above1.5GB, but continuous floor compliance for
that middle interval is UNKNOWN. No `/dev/shm` scratch is used.

**No current responsive gameplay, normal action, A/C/R equivalence,
representative8–12guest-second workload, WARP, strict replay, or sealed quiet
batch queue is qualified.** The historical recipe stays byte-for-byte intact;
the additive `current-execution-20261202.json` preparation explicitly refuses
measurement. No CPU/FPS timing is collected or reported. No code change,
focused runtime regression claim, or new full-build claim is made. Publication
is documentation only. Box ID/state/expiry/create/delete/stop receipt are all
null.

For recovery, retain both unique `.wasnap` files and `runtime.wasm` with the
media manifest. Resume with the exact app/render/tick/batch flags above and
`--wasm=<retained runtime.wasm> --snapshot-load=<title.wasnap>`. Do not reuse
ports18446/18447/18448 or infer successful control from an empty ACK. Resolve
the unexplained local controller/supervisor termination before another
onward attempt; preserve actual release and cancellation outcomes.

Ten run-local evidence check groups pass: unchanged original media and
canonical recipe, snapshot digests/configuration/module/memory, both available
native receipts, honest missing third receipt, absent owned PIDs, empty failed
ACKs, and explicit measurement refusal. The global evidence checker exits1
on the unrelated existing `20261202-resize-transitions` ENAMETOOLONG artifact
reference; its full output is retained, without modifying foreign evidence.
