# Quake II: living alcove retreat, safer route not established

Evidence: `scratch/runs/quake2-progress-20261205T0427/`.
Original guest input and inspection serve Windows 98 emulator compatibility
testing only. No patch, cheat, forced call, binding change, WARP or CPU capture
was used. The fourth kill and central-slope cover were already done and are
not counted again.

**One attempted escape reaches a metal-lined alcove alive, but costs health
from46 to10. The safer-navigation objective is unmet.** I personally viewed
the nearby guard, retreat, alcove and both actual restored frames. No new kill,
health gain, objective completion or level transition is established.
**Retain0419 living S16462 at46HP as the preferred continuation.** The new
10HP capsule proves short living restoration only; it is not a safer successor.

The exact0419 `central-cover.wasnap` loads normally at S16462; S16463 is
byte-identical to0419 `16-restored.png`. The attempted route is **W40**,
release, settle5 (blocked); **A45**, release, settle5 (left edge);
**A40**, release, settle5 (no useful further advance); **Left45**, release,
settle5 reveals a nearby guard at S16653,22HP. **Enter+S30**, release both,
settle5 retreats with ordinary blaster fire at22HP. **A40**, release, settle5
faces the side opening; **W50**, release, settle5 enters the metal-lined
alcove at S16788,10HP. Another10 batches preserve10HP at S16798. No more
movement or attack follows. Exact commands and consumed key edges are retained
in `commands.jsonl` and `ordinary.stdout.log`; the Left release is consumed
at the subsequent retreat step. No kill-count overlay or kill claim is made.

No new authentic F6 save or F9 reload was issued. The inherited authentic
save and every qualified/open input remain intact. The new normal checkpoint
is **`alcove.wasnap`, S16799**,6504 pages, one instance,19 parts,
**9,866,012 bytes**, SHA-256
`62e1a5e5713c9eb371585753bd93395ff30bbcfaecbab30e4104dadf5c7f5c1b`.
Snapshot status reports done with no refusal, after all issued keys have
been released and consumed. One fresh ordinary process actually restores
the capsule and steps to **S16800 and S16805**, living10HP in both personally
viewed frames. Full PNG pairs match byte for byte:

- `10-saved.png` / `12-restored.png`: `c823127ba35161d49f6584874bb58cdcc67701dc8d60adce49c4d005483c3bb1`.
- `11-plus5.png` / `13-restored-plus5.png`: `fa4511fee1b7698f9b17da7c7752d562f870cf2171b948e31a5c55b986f08c9a`.

Recovery uses the exact0419 normal command, changing only the checkpoint:

```sh
/usr/bin/node test/run.js --app=quake2_demo \
  '--args=+set vid_ref soft +map demo1' \
  --wasm=scratch/runs/quake2-current-objective-20261205T0041/tested.wasm \
  --no-build --no-close --quiet-api --quiet-blocks --screen=800x600 \
  --batch-size=100000 --tick-ms-per-batch=20 --stuck-after=0 \
  --control-stdin --frozen --snapshot-control --max-seconds=900 \
  --max-batches=22000 \
  --snapshot-load=scratch/runs/quake2-progress-20261205T0427/alcove.wasnap
```

Before each guest, `/usr/bin/node` was verified as **v20.20.2**, SHA-256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`;
the retained module matches
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
All229 recorded host-source hashes and96 retained input pins match0419
before launch and after closure. Preparation Git HEAD, relevant binary diff
and untracked library patches are retained; the diff passes reverse-check
against the working files. The driver rechecks every host-source hash before
each guest. Module compilation commit and exact guest-launch HEAD remain
unknown; shared sources were not frozen. This is not a fresh-main build or
strict whole-memory verification. No code changed, so no build was required.

Finite native supervision with a6GB disk guard held global emulator slot3,
acquired by blocking `flock -w900`, for both ordinary guests. Each guest
exits0 with output EOF; the native supervisor exits0 with `leaked:false`.
All tracked identities are absent; slot and board watcher are released.
No failed/unknown runtime, fingerprint override, workers or remote boxes:
box ID/state/expiry/stop receipt are all null. No archive or deletion of any
retained input occurred.

The current0427 **580,000,000-byte whole-fleet reservation** supersedes
obsolete fleet totals. Initial admission and pre-restore headroom both exceed
6GB plus that reservation; the6GB floor is unchanged. Before-write guards
cap runtime evidence at22MB of25MB, preserving3MB for finalization; the
negative cap test passes without creating its target. Native supervision's
sampled minimum free disk is **6,438,813,696 bytes**. Only this note is
committed; result metadata is written last after publication. This task stops
with the lower-health attempt honestly recorded and0419 preferred.
