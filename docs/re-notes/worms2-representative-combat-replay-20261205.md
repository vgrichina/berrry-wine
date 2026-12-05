# Worms 2 representative capture: both bounded scopes closed

T-797f7d86 / T-a3c04bfb. Evidence:
`scratch/runs/worms2-representative-combat-replay-20261205T220529/`.
**No complete game replay or canonical recipe was admitted.** The first
original scope received SIGTERM from an unknown sender. The second stopped
on the actual shared-disk guard before END. These are capture/environment
blockers; no emulator or recorder implementation defect was proved.

This was original Worms2 gameplay inside the Windows 98 WebAssembly emulator.
A missed shot was accepted as useful combat activity; no repeated aim or
opponent-damage prerequisite was imposed. No Wine, guest patch, worker, quiet
box, CPU timing or deployment was used. Historical excluded aimed recordings,
old canonical preparation, original media and retained checkpoints were preserved.

## Fixture and restoration

Node v24.18.1 ran the retained immutable-nonce controller with persistent stdin,
atomic JSON publication, matching request ID/sequence/digest ACKs and at most
five TOTAL guest steps outstanding. The real harmless CLI fixture consumed
balanced key and left/right mouse edges. Recording END and closure of WARP
and global-writer FDs preceded ordinary quit, native exit 0 and both EOFs.
V8 and SpiderMonkey separately passed FULL 512 MiB and all 4,411 mutable
globals for the fixture's single actual instance at BOTH endpoints, 10 and 14.
Those offline fixture checks are not game replay verification or CPU timings.

The fixture client reported a local receipt-wait race: it observed the close
marker before the final controller reply. The actual quit ACK and closure
were retained. The client was corrected to await the immutable quit reply
without treating expected native closure as failure. No UNKNOWN resend or
closed-process contact followed. No second fixture/game restore was attempted.

Both original scopes normally loaded S1124 once. Their normal roundtrip
snapshots preserve the complete 512 MiB memory, all 4,410 saved globals, DIGS
and every host part's decoded state except the explicitly declared future
ordinary budget input in `run-loop`. The actual restored 800x600 PNG matches
every RGB pixel reconstructed from the saved primary surface and palette.
`restore-proof.json` and `restore-proof2.json` detail these comparisons.
META also differs in save time and host Node version; these were reported.

The named module remains
`35dd42d74b6156e51a9f858313792feb8045dfa40be65c9e2768f849e95c3f04`;
its retained snapshot replay twin remains `f677731e…`. The original compiler
facts/source recovery pins were reused, not relabeled as a current build.
Three current WAT files differ from that compiled source because of foreign
work (`01-header.wat`, `09a8-handlers-directx.wat`, `10-helpers.wat`). Current
host changes extend the OOM diagnostic signature; exact source differences
and current Git identity are retained. All 158 original installed media pins
passed before and after the task. No foreign recorder WIP was edited.

## Two original scopes, no accepted WARP

The common execution configuration retained the checkpoint's app, 800x600
viewport, cooperative threading, batch clock, 5 ms/batch, entropy seed 42,
repaint-every 1 and initial 100,000-block configuration fingerprint. Supported
ordinary `set-batch-size` input changed the actual subsequent block budget.
Both recordings requested 1124..3124 with heavy scanning; actual guest time
must come from both recorded endpoint observations, not batch arithmetic.

Scope 1 selected 5,000 blocks at 1124, held Space for 100 batches, released it
and personally viewed missile flight. Last acknowledged batch: **1594**.
The supervisor received external SIGTERM at 22:09:57 UTC, then escalated after
its two-second grace. Sender **UNKNOWN**; the configured runtime and disk
limits had not fired. Its truncated WARP is permanently excluded.

Scope 2 selected 50,000 blocks at 1124. Ordinary balanced Space input produced
a firing effect at 1224 and a personally viewed explosion at 1364. At 1544
and 1674 the explosion had cleared, leaving a circular cutout in the tree
image. Camera motion later revealed **“Nadger contemplates the move”** and
**“PLAYER 2: 10 Sec”** at 2394, proving ordinary turn progression. Opponent
health loss is not established. The filename `03-flight.png` actually shows
an explosion; filenames `04-descent.png` and `05-impact.png` show settled
terrain. Scene review describes the pixels rather than relying on filenames.
The budget changed to 5,000 at 1774; no aim was repeated.

Last acknowledged batch: **2489**. At 22:16:56.817 UTC, available disk fell to
**1,558,016,000 bytes**, below the supervisor's **1,560,000,000-byte** threshold.
The disk guard sent SIGTERM, then SIGKILL after its finite grace. Available
disk remained above the owner's 1.5 GB floor during the observed stop.
The guest did not reach the requested END and did not quit ordinarily.
The exact native receipt identifies disk guard as this scope's cause.

Both WARP files have only their start-global endpoint. The maintained
`tools/perf-suite.js` static grammar walker rejects each with **“truncated
producer payload”**. No game strict FULL V8/SpiderMonkey endpoint comparison,
canonical admission, or 10-second completed-window claim follows. Prepared
verification/recipe helpers were not executed against these partial games.
No output hash was rewritten and no partial capture was accepted.

Each original ran inside a 180-second slot admission, 600-second native
runtime, 180-second ACK and 780-second overall limit, holding one weighted
slot for the 512 MiB app. Both native receipts report no leaks; all owned
CLI/controller PIDs are absent and slots were released. Closed scopes were
never contacted again. Both authorized original processes were consumed;
there was no third process. Box ID/state/expiry/stop receipt and CPU are null.

Recovery uses retained `control.cjs`, `launch.cjs`, immutable command journals,
normal checkpoint, original source/module pins and original media. Another
capture would require a separately authorized fresh scope and sufficient
shared disk reserve. This task changes documentation only; it provides no
compatibility fix or weakened replay comparison.
