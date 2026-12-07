# LF2: strict S790 restore, human counterattack and earned combat saves

Run: `scratch/runs/little-fighter2-player-combat-and-earned-state-20261207T1444/`.
One restored original continues the published1324 two-human, zero-CPU CUHK
arena. P3 Enter causes another contact and shorter P2 red bar. Ordinary human
P2 S then causes contact, P3 injury and recovery. Ctrl-held P3 receives another
P2 strike without a red-span decrease; Shift produces a jump and landing.
FIRST S838 and BEST S886 each continue exactly40 batches with released input.
Normal Quit965 exits0. No knockdown, death, numeric HP or CPU credit is claimed.

This is Windows98 emulator compatibility engineering through ordinary guest
input and read-only inspection. No guest writes, forced calls, Wine reference,
game configuration change or emulator code change was used.

## Exact retained input and restore

The source is published main `381f0506f368888cad2fd67c92f7f358706a8a65`,
the earning source of [1324](little-fighter2-isolated-player-response-and-earned-save-20261207T1324.md),
whose note was published as `198af97a0e8d96056e6bc1b0757d77ff4b06942c`.
It predates the separate BG Lock and CP932 changes. This task does not
substitute current HEAD or remint a checkpoint/module.

All three retained files are under
`scratch/runs/little-fighter2-isolated-player-response-and-earned-save-20261207T1324/`:

| File | Bytes | SHA-256 |
|---|---:|---|
| `best-earned-isolated-player-strike.wasnap` S790 |18,354,074|`b3a299130a2724853d67456d6d7b1c93e014d4c4b87159a11dc6ba929cff470c`|
| `current-main.wasm` |2,645,132|`46144a11e52cb8ff66f4e37b8ef321ab62c723a285ef89cc06507b257cf25c22`|
| `current-main.snapshot.wasm` |2,702,028|`c8965cc377438c2afa120c8964e88dc731bca3ab0d9452076e6d40292c9740f8`|

`identity.json` is the absolute-path manifest. The actual native compile
observes only the exact snapshot twin above. All153 earning compiler source
pins are rechecked through immutable Git reads, without rebuilding/reminting.
`source-runtime.json`, `source-compiler.json`, `source-helper.json` and the
post-run observed-read audit retain source identities. The published low
resident Git loader has no mutable fallback or copied source tree. Run-local
descriptor sealing and the explicit-empty-environment/execArgv Worker check
pass. Compiler/helper scope isolation and control lifecycle/input checks pass.

Before the first STEP, `strict-restore.json` proves:

- Every byte of512MiB:131,072 pages, including82,491 zero pages.
- All4,415 saved mutable globals of the only instance, with matching native
  identity and wrapper run depth0.
- Complete canonical JSON and every blob of all19 host parts, including
  run-loop data whose standard digest is empty, plus the standard digests.
- Memory/globals are checked **after all host serializers**, at S790.

The authored negative check rejects changed run-loop JSON even with19 equal
digests. Exactly40 neutral batches then reach830 before any new input.
There is no second original, fresh boot or restore retry.

All521 media pins match before and after the run. The only overlay remains
the proven read-only `c:\data\data.txt`, recovered at
`scratch/runs/lf2-installer-completion-stock-index-20261205T214825/stock-data.txt`,
3,445 bytes, SHA-256
`e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`.
The installed reduced index and all original media are unchanged.

## Observed combat

Node24.18.1 uses512MiB,800×600, frozen stdin control,100,000-block batches,
explicit batch clock200ms, the recorded stock mount and cooperative scheduling.
No selection/menu replay occurs. The inherited1324 movement, jump and first
contact remain prior evidence; this task observes new consequences:

| Batch | Ordinary input / observation | P2 red pixels | P3 red pixels |
|---:|---|---:|---:|
|830|Restored+40, both standing|122|124|
|832|P3 Enter830/down,831/up; contact spark and target reaction|117|124|
|837|Released, both standing again|118|124|
|878|FIRST838+40, both standing|121|124|
|880|P2 S878/down,879/up; contact spark and P3 reaction|121|119|
|885|Released, both standing again|121|119|
|926|BEST886+40, both standing|121|122|
|929|P3 Ctrl926/down; P2 S927/down,928/up; guarded contact|121|122|
|938|Ctrl929/up; Shift936/down; P3 visibly airborne|121|122|
|960|Shift938/up and neutral continuation; P3 landed|121|122|

These are actual bright-red HUD pixels at row64, P2 starting x278 and P3 x476,
not numeric HP. Neutral-time increases are reported as pixel changes only.
The first direct attack and the human counterattack have different victims
and isolated bindings; no CPU/autoplay attribution is involved. The guarded
contact has a different P3 pose and unchanged red span; exact internal block
flags or numeric damage are not claimed. P2 receives only its grounded S
attack binding, separately from P3's Enter/Ctrl/Shift.

Read-only decoding of the unchanged stock `template.dat` retains native
standing/punch/contact-box/defend/jump/injured/falling/lying definitions in
`stock-frame-contract.json`. This describes the native animation contract,
not a live actor-memory/frame-number observation. The visible actors recover
and remain standing; falling/lying, death, victory and round completion were
not observed. No generic emulator bug was demonstrated.

## New quiet saves

Both files are in this run directory:

| Save | Batch | Bytes | SHA-256 | Exact neutral endpoint |
|---|---:|---:|---|---:|
| `first-earned-new-player-strike.wasnap` |838|18,354,112|`b8c4c895ade98c30042ea6c6941f9ba0c094aefdb3c40c38e9e894bf3e323187`|878|
| `best-earned-human-counterstrike.wasnap` |886|18,353,915|`5fc6104d6343f1f1823a74d1e9923bd6de84d1733a456da2aa8541e78a0deee2`|926|

Each is queued immediately at the first next quiet loop top after the reviewed
settled consequence. Saved-batch metadata, not request batch, defines the40
following batches; both endpoints are exactly40, not39. Selected endpoint PNGs
show two recovered living fighters. Integrity-verified containers carry512MiB,
all4,415 globals and19 decodable canonical host parts. **Fresh native restores
of these new saves remain OPEN** under the one-original limit. Strict native
restore proof applies to the input1324 BEST S790 only. No WARP or equivalence
claim is made. Preserve the1324 original saves as well as both new saves.

## Input, custody and remaining gates

All10 requested keyboard edges are actually dequeued and dispatched in order
as five balanced pairs. Final queue0, physical keys and async keys released;
normal Quit965 acknowledges and exits0 with both EOFs. The preliminary
createHostImports observer is displaced by final CLI callbacks; its empty
counters establish no input coverage and are excluded. The actual built-in
input trace supplies the consumed/dispatched proof. Dispatch identity
correlation and direct async-poll API counts remain unavailable.

One weighted slot2 is admitted under finite900-second waiting and latest live
Heroes priority, without preemption. The detached guardian, independent
finite watchdog, native supervisors, original, keeper, root and board watcher
all join. All known owned PIDs are nonrunning; slot2 releases. Gzip CRC and
fsync pass. Sampled minimum home free space is2,284,466,176 bytes. The original
uses175/1600 advanced batches,23 STEP commands, five gameplay choices and
ten personally reviewed PNGs, within40 minutes. A sixth review file requests
Quit only. No endpoint is contacted after closure.

Two preparation failures precede admission: a reserved CJS binding in the
generator and an incorrect generated descriptor-seal binding. Their correction
and the failed focused-check log are retained. The successful focused check
script's inherited console sentence says four checks, but its log records all
six actual cases. Its mention of a stale tick-marker failure is inherited
wording, not a new test execution. No runtime failure or retry occurred.
Post-run perf-entry validation initially rejected a directory/app-name mismatch
and extra preparation fields. Both failures are retained; the final five-field
preparation schema passes and is refused as a measurement.

Only this new standalone note is committed. The core game note has foreign WIP
and is preserved. The unique per-app preparation entry refuses measurement;
CPU and FPS are null. No production edit or new full-build claim, heavy
capture, timed benchmark, box, spawned worker, deployment or Telegram send
occurs. Box ID/state/expiry/create/delete/stop receipt are all null. Browser
parity, audible audio, full numeric actor/death behavior, new-save native
restore and quiet-box performance gates remain OPEN. Foreign WIP and rejected
LF20320 actions **and parts**, recorder/scanner/legacy qualifiers, libgdi and
Disciples1380 closeout are untouched; no old finalizer is used.
