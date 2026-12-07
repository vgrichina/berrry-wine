# Solitaire: legal stack continuation and visible exhaustion

Run `scratch/runs/solitaire-visible-stack-rearrangement-and-reveals-20261207T0552/`
continued the same Game **19287** directly from released0528 **S6278**.
The requested alternative outcome, **concrete visible legal exhaustion**, was
reached. There were **zero new reveals or foundation events**. The inherited
J♣ reveal, score160, ten covered cards and seven foundation cards earn no
credit. Final score170 comes from two waste-to-tableau transfers.

I personally reviewed all eight original PNGs before choosing their dependent
gestures. The ordinary legal sequence was:

1. Column1 **10♥–9♣–8♥ → J♣** in column5.
2. Column2 **10♦–9♠–8♦ → J♠** in column1, emptying column2.
3. Waste **K♠ → empty column2**, then newly visible **Q♥ → K♠**.
4. Column5 **J♣–10♥–9♣–8♥ → Q♥**, emptying column5.
5. One recycle and four draw-three stock clicks, exposing **10♣, J♥, 6♦,
   Q♣**. None could be played; no waste card was removed during this pass.
6. Column6 **4♦–3♣ → 5♠** in column3, fully uncovering the already face-up
   **5♣**. This earns no reveal credit.

`original-current.png` shows the restored board; `original-view1.png` and
`original-view2.png` show the newly exposed waste cards; views3–6 show the
four stock fronts. `original-saved.png` shows the last transfer at6418,
before the save. There is no redundant PNG of the saved screen. No new deal,
hidden-card identity inspection, guest writes, forced calls, or invalid
10♠→J♣ gesture occurred. Total **141 advances,11 balanced choices,8 PNGs**.

The visible-card graph in
`offline-exhaustion-v2/visible-exhaustion.json` exhausts **12 reachable tableau
arrangements and36 legal transitions**, including the final arrangement.
Only whole black-King-stack relocations among columns1,2,5 and the reversible
4♦–3♣ transfer remain. None exposes a covered card, advances a foundation,
admits a foundation return, or accepts any of the four observed stock fronts.
Stock is empty, waste contains12 cards, and another recycle repeats these
fronts. This establishes exhaustion of ordinary visible legal continuation,
not knowledge of hidden faces or a claim that the game is won.

The first offline assertion incorrectly assumed only King relocations
remained, overlooking4♦–3♣→5♠. That failed fixture remains unchanged with
`visible-exhaustion-v1-failure.json`; the corrected search ran in a NEW
fixture directory, found the extra transitions, and the transfer was then
performed and personally inspected in the same healthy original process.

The retained latest checkpoint is **S6419**, `milestone2.wasnap`, **590822B**,
SHA-256 `5973c16be0a5489e74bcf408a4bf40654543f3fd7880f0c800959575af6b67ce`.
It saved on the first quiet batch, within quiet+40. Container integrity,
metadata,19 HOST chunks and fsync passed offline. No extra restore occurred.
No first-new-event snapshot is claimed because no new event occurred.

Original admission restored released0528S6278,596667B,
SHA-256 `89a3d5807f2a41ef2c65806af8614dd90e52aeefd0f0390da2918cb4f42d8131`,
exactly: **all512MiB,4411mutable globals,ALL19canonical host digests** at the
actual native restore boundary, plus visible piles and backing equality.
Module `a69b473b7275e862b29bd5d1c3876b1e00fba81aab31f38bb9b2acd2ee79b81c`
and facts `c161b6bec13d5395b4cc9637ec77e405d0a6b4df3bc21bbde2ded991eb8f5d01`
are unchanged. Full0528 argv changed only entry,checkpoint,and nonfingerprinted
max-batches6500→7000. Entropy2505,tick5,batch20000,800×600,GDI audit remain.
Absolute Node24.18.1. No unused ancestor or prefix gates.

The220 pinned original runtime files were reconstructed **in memory** from
Git `e7f351f5205916242b1abc1058fefc10fcc18420` and the immutable0492
working/new-file patches, checking all hashes and22 npm files. Live foreign
DLL-loader drift was preserved; there was no live-source fallback or edit.
Source recovery, loaded-source audits and input/module hashes passed again
after closure. Git plus patches is the source archive, without a tree copy.

Before the sole original, eight complete synthetic controller branches and
an actual native initialized fixture passed. The fixture covered **all8 exact
queries,all8 exact PNG serializations,keyboard initialization and down/up,
the24..608×62..445 coordinate family at origin24,62**, sequential actual
dequeue/DispatchMessage lParams, five-batch edge pacing, bounded drain, quiet
save–CONTINUE–later-save and normal quit. All fixture PNGs were personally
viewed: gray synthetic client or teal desktop, not card-rule evidence.
Original commands matched that query/PNG coverage and numeric input family;
original sequential dequeue/dispatch checks also passed. All PNGs decoded
800×600 below4MiB; maximum compact reply **3359/8192B**.

Detached controller survived foreground return. ONE weighted slot2,finite900s
queue,45minute outer bound,no preemption. Fixture,original,and outer exited0
with normal control quit; **both streams EOF,gzip finish,fsync**, all recorded
owned PIDs absent, all children joined, inputsUP,queue0,slot released.
Sampled minimum free/home **10446086144B**. Publication watcher began after
prepare-only recovery but before native admission; it is joined before final
metadata. No runtime failure or automatic-review rejection occurred here.

Concrete recovery, NEW destination only (template, not original admission):

```sh
/home/user/.nvm/versions/node/v24.18.1/bin/node /home/user/wine-assembly/scratch/runs/solitaire-visible-stack-rearrangement-and-reveals-20261207T0552/recover.cjs /home/user/wine-assembly/scratch/runs/solitaire-after-0552-fresh --prepare-only
```

`recover.cjs --check` authenticates S6419 and original pins without a runtime.
`recovery-offline-fixture-v2/` passed generation and mocked full lifecycle;
the original-admission stage remains intentionally absent. Initial template
generation failed on an inherited preflight metadata filename, before any
runtime; its partial directory and failure record remain unchanged. The
correction was tested only in the NEWv2 directory. A future authorized task
must rebind its own note/perf destinations,author a fresh stage,qualify it
offline and natively,and inspect its actual PNG. No closed endpoint,
request,approval or automatic play is copied. Full argv is in
`recovery-recipe.json`.

Unique per-app entry:
`scratch/perf-suite/sol/visible-stack-rearrangement-and-reveals-20261207T0552.json`.
CPU,FPS and denominators are null. No maintained emulator source fix or build;
only this note committed and immediately strictly pulled/pushed. No
Wine/Python,spawn,worktrees,WARP/profile/bench,Boat,heavy capture or public
deployment. BoxID,state,expiry,create,delete,stop receipt null. LF20320
recorder/transport/scan/qualifier producers,rejected actions AND parts,
Arcanum0508mapping,Perf0544adapters,UTinput,all foreign WIP and historical
failures stayed read-only. Artifacts first,`result.json` LAST.
