# Solitaire: ace-spade foundation and continued same-deal sequence

Run `scratch/runs/solitaire-ace-foundation-and-same-deal-sequence-20261207T0520/`
continued Game **19287** directly from0504 **S6108**. Ordinary legal play:

1. **A♠ → empty foundation**, accepted6123, saved6124.
2. Continue the same session: flip column five's exposed back, revealing **3♦**, accepted6134, saved6135.
3. **3♦ → 2♦ foundation**, accepted6150, saved6151.

These are three new foundation/reveal events; the inherited A♠ reveal earns
no credit. Score **130→155**, covered cards **12→11**, foundation cards **5→7**.
The worker stopped at the requested three-event goal. The newly exposed back
in column five remains unflipped for a future authorized continuation. No
stock draw, recycle, new deal or hidden-card identity inspection occurred.

Each event immediately requested quiet+40 save, with no intervening advance;
all saved on the next batch without refusal. All three are retained:

| Checkpoint | File | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| First earned S6124 | `earned.wasnap` | 598289 | `09d93147f142432efb91ee041b0a740bddaf948d4dda5c35cf460948783c19a6` |
| New reveal S6135 | `milestone2.wasnap` | 598785 | `b59db44bae93a3dd4eee9255ec7b12704c33c0f77c4bedc4a9b43dbb66de549c` |
| Best/latest S6151 | `milestone3.wasnap` | 597888 | `415652e2139646cc3ef2ac36ba3bf3d90440476f83113b4c779a3eb007f3e648` |

Container integrity, metadata,19 HOST chunks and fsync were checked for each.
No extra restore was run. The first checkpoint was retained while ordinary
play continued in the same original session after saving.

Original-game inspection and ordinary guest input were solely Windows98
emulator compatibility/performance engineering. I personally reviewed actual
PNGs at6108,6124,6135,6151. The first showed A♠ in column five and empty
foundations. The second showed A♠ accepted and the exposed back; the third
showed new3♦ and existing2♦; the last showed3♦ accepted and score155.
Canvas coordinates are800×600, client origin24,62: A♠ down397,206 to480,99;
flip397,203;3♦ down397,203 to316,99. All were grounded in the reviewed PNG
and actual visible card geometry, within the qualified parameter family.
Five-batch edge pacing and bounded drain used **43 advances,3 balanced
choices,4 original PNGs**, below350/14/5 bounds.

Before the original, eight full offline synthetic branches passed, including
stock,recycle,tableau/reveal/waste transfers,foundation,flip,save-and-continue
with distinct later saves. The actual native fixture initialized geometry and
keyboard ledger, ran all8 serialized queries,41 mouse edges and2 key edges,
and all5 PNG serializations. Actual dequeue and DispatchMessage lParam matched
family24..608×62..445, including boundaries/interior/known points. All5 fixture
PNGs were personally reviewed: grey synthetic client or teal desktop, not
card-rule evidence. Native quiet saves221,227,233 with continued execution
through238 and normal quit passed. PNGs decoded800×600 below4MiB; maximum
reply3305/8192B. Every original query, PNG path and save path was fixture-covered.

Only one original was admitted. DIRECT0504 S6108 is600318B,
SHA414289ccf82c58c651b66aafb94c9a02ab74009f83bf8f7f9bc81cf2ec0c0f93.
At its actual native restore boundary all512MiB,4411 mutable globals and
ALL19 canonical host digests matched. Full0504 argv changed only entry and
checkpoint: GDI audit,entropy2505,tick5,batch20000,800×600 retained. Exact
module a69b473b7275e862b29bd5d1c3876b1e00fba81aab31f38bb9b2acd2ee79b81c
and facts c161b6bec13d5395b4cc9637ec77e405d0a6b4df3bc21bbde2ded991eb8f5d01
remain pinned references; absolute Node24.18.1. No older route prefix or unused
ancestor equality gate was used.

Detached controller survived foreground return and held ONE weighted slot3,
with finite900s queue and no preemption. Fixture,original,outer exited0 normally;
both streams reached EOF,gzip finish,fsync. Physical inputsUP,queue0. All8
recorded runtime/controller/helper PIDs are absent; all children joined and
slot released. Minimum sampled free/home10690609152B. The publication watcher
began after initial recovery preparation, before native admission; it is joined
before final metadata. No runtime failure or automatic-review rejection.

Concrete recovery of best/latest, NEW destination only (template not run):

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node /home/user/wine-assembly/scratch/runs/solitaire-ace-foundation-and-same-deal-sequence-20261207T0520/recover.cjs /home/user/wine-assembly/scratch/runs/solitaire-after-foundation-sequence-0520-fresh --prepare-only
```

`recover.cjs --check` authenticated all3 checkpoints and required pins.
Generation and complete mocked lifecycle passed in task-local
`recovery-offline-fixture/`, without emulator admission. No closed endpoint,
request,approval or automatic play is copied. A future task must rebind its
note/perf destinations, author a fresh stage, qualify it offline/natively and
inspect its actual PNG. Full native argv is in `recovery-recipe.json`.

All255 pins matched after closure. Recovery reconstructed198 runtime files
in memory from Git e7f351f5205916242b1abc1058fefc10fcc18420 plus immutable0492
relevant patches, and checked22 npm files. No duplicated source archive; the
source recipe references prior patches by SHA. Owned new scripts are retained
as a patch; module,media,facts remain referenced by path and hash.

Unique per-app entry:
`scratch/perf-suite/sol/ace-foundation-and-same-deal-sequence-20261207T0520.json`.
CPU,FPS and measurement denominators are null. No emulator source fix or build
was needed; only this note is committed. No Wine/Python,spawn,worktrees,
WARP/profile/bench/Boat/heavy capture,guest edits,forced calls or deployment.
Box id,state,expiry,create,delete,stop receipt are null. LF20320 frozen producers
and rejected actions AND parts, named peers, UTinput WIP and historical failures
remain read-only. Publication and cleanup precede `result.json` LAST.
