# Quake II: rightward strafe picks up Health; durability incomplete

Evidence: `scratch/runs/quake2-progress-20261205T0501/`.
Guest input and read-only inspection serve Windows98 emulator compatibility.
No attack, jump, patch, cheat, forced call, binding change, WARP or CPU capture.

**One new ordinary health-seeking action succeeds: D50 along the central
structure picks up Health, raising HP46 to56.** Preferred0419
`central-cover.wasnap` S16462 restores normally; initial S16463 full PNG is
byte-identical to0419 `16-restored.png`. D is held for50 batches, capturing
and personally inspecting every5 before continuing. Health pickup text and
yellow pickup tint first appear at S16508 (D45); HP remains56 at S16513.
D release is consumed, then S16518 is still living56HP. No damage is visible
in the inspected frames. No covered onward passage, objective, level transition
or kill is claimed. The latest S15/Right10 retreat, failed green-edge jump,
MetalAlcove route and fourth kill were not repeated.

**The required durable successor is NOT proved.** Authentic F6 is issued only
after the useful health gain: press5, release, then5-batch observations.
S16533 visibly reports **Quick Saving... Saving game... Done.** Four authentic
files totaling436154 bytes are exported unmodified at S16538; guest paths,
sizes and SHA256 hashes are in `authentic-save-manifest.json`.
Authentic F9 press5/release follows. Every5 batches is captured and personally
inspected, but the last acknowledged capture, S16633, still shows LOADING.
No second F9, movement or additional action was issued.

Before the next command reached the guest, the driver's `disk.jsonl` append
guard throws **DISK_FLOOR_BEFORE_WRITE**. Native scope exits1 and sweeps the
remaining tracked child; `leaked:false`. No ordinary guest-close receipt or
output EOF qualification was obtained. This failed runtime is CLOSED: no
stale endpoint contact, runtime retry, reroute or fingerprint override follows.
Normal checkpoint: **none**. Actual normal restore: **none**. Authentic F9
completion: **unproven**. Overall result is **harness-error**, despite the
proved pickup and completed authentic save. Keep0419 S16462 living46HP as the
preferred qualified continuation. The new authentic files are retained as
unqualified recovery inputs, without claiming their reload works.

Before the only guest, all229 recorded guest-host JS/CJS/JSON sources were
independently reconstructed in memory from Git base
`ab55c712f16488bd5c85878008ab862be8680e86`, retained binary diff and four
new-file patches; recovered and current hashes match. All96 retained input
pins match before and after, as do the229 host hashes. Crucially, the complete
native chain **tools/native-supervise.cjs, tools/native-proc.cjs and
lib/cli-child-observation.js** was independently recovered from Git and
SHA-verified BEFORE the guest. `native-recovery.json` records that timing;
this repairs the prior0454 preflight omission without retroactively qualifying
that earlier run. Unique task scripts and their patches are retained.

Driver argv0/executable are pinned to `/usr/bin/node`, **v20.20.2**, SHA256
`6295488653f0d93b0a157841746fef7e72cc4328cfb60c4bbe0ca2668a836ffd`.
The exact retained0041 module is SHA256
`1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`.
Exact launch argv and consumed inputs are in `driver.log`, `commands.jsonl`
and `ordinary.stdout.log`. Module compilation commit and exact guest-launch
HEAD are unknown; shared host sources were not frozen. This is not a fresh
main build qualification. No production code changed; no build was needed.

An earlier pre-guest scope acquired slot3 but had closed tool stdin; its launch
send was rejected locally and no guest existed. It was explicitly terminated,
native143/no leaks. The fresh scope changes the transport to a terminal-backed
channel, repeats recovery, and starts the only guest. Both scopes have finite
900-second native supervision plus30-second cleanup allowance; blocking
`flock -w900` holds global slot3. Quake II is not bigMemory. All tracked
processes and supervisor receivers are absent after cleanup; owned locks and
board watcher close with the processes. `closure.json` retains the checks.

Whole remaining reservation
`scratch/usage-watch/goal12-refill-20261205T0501-reservation.json` remains
unchanged at167519346 bytes; admission requires6167519346 free bytes.
Task cap25MB, runtime guard22MB and final reserve3MB remain unchanged; the
negative cap test passes without creating its target. The runtime disk floor
is6GB. Driver sampled minimum6003806208 bytes and native sampled minimum
6008197120 bytes do not exclude intervening shared usage: the instantaneous
before-write check refused, and a later read-only check observed5965930496
bytes. No refused write was forced. Finalization waited for recovered headroom.

All qualified/open pins remain retained; none was archived or replaced.
Eighteen closed duplicate PNGs were removed only after verifying full byte
equality to named retained captures; `closed-duplicate-captures.json` gives
hashes and copy recovery. All unique captures and authentic files remain.
No workers or boxes were created: box ID/state/expiry/stop receipt are null.
No automatic review rejection occurred. Only this owned note is committed and
immediately published; evidence `result.json` is written last. This single-task
worker releases ownership and stops with durability explicitly incomplete.
