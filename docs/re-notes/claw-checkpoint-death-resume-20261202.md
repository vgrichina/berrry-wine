# Captain Claw checkpoint death/resume investigation, 2026-12-02

Run `scratch/runs/20261202-claw-checkpoint-death-resume/` successfully loads the
retained authentic checkpoint through the maintained compatibility checks.
**Ordinary death and checkpoint respawn remain untested:** the integrated disk
monitor terminated the one gameplay scope during its next step. This is
compatibility work on the Windows 98 WebAssembly emulator using original
La Roca media and ordinary guest input.

The full fresh `flock /tmp/wine-build.lock bash tools/build.sh` passed.
All 152 compiler inputs match current source; fresh module SHA-256 is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
The identical retained module at
`scratch/runs/20261202-claw-compact-checkpoint-snapshot/current.wasm`
was verified and used by reference, and remains intact. No historical-module
fallback, new module copy or build-facts copy was made. Exact source commit,
patch hash/recovery references and source/media checks are in `preflight.json`.
All previously loaded source files compared remain unchanged. The allowed
DirectX source remains `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
Focused fingerprint/configuration and control-session lifecycle tests passed.

S remains at `20261202-claw-compact-checkpoint-snapshot/verify/S.wasnap`,
6,551,880 bytes, SHA-256
`643c36b5300190ed0018f3bb9ce5df9eb8673152103de971144621134d19ee27`.
Container/chunk integrity and execution fingerprint verified before load.
The runtime accepted its module/globals/schema and restored batch 2010,
two actual instances and 19 host parts. No compatibility gap was observed.
The predecessor's exact 512-MiB/A-C-R proof is documented in
[the compact snapshot note](claw-compact-checkpoint-snapshot-20261202.md);
this task did not repeat that verifier or create another snapshot.

The first 20 batches let S's queued Right 2012–2020 finish. Personally viewed
`settled.png` at 2030 shows living Claw beside the raised skull flag, health
65, ammunition 10, score 24200 and two lives. The retained capture is a
320×240 nearest-neighbor reduction made in memory before writing; the
CLI receipt reports its original 640×480 encoded size. This repeats the
established checkpoint scene, not new flag or respawn progress.

New ordinary Right down at 2030 and 40 steps were acknowledged at 2070.
Right up was acknowledged as queued, then logged as delivered at 2070.
The following 80-step request was unanswered when termination occurred.
The requested damage capture was never issued. No death animation, life
loss, respawn position or post-respawn movement was observed. No forced
death, cheat, guest edit or imported save was used.

Actual admission was 1,528,885,248 bytes free, above 1,517,500,000 required:
1,505,000,000 guard + 12,000,000 build workspace + 500,000 selected evidence.
The reduced guard was used only with this full remaining budget; no recovery
wait was needed. Build monitor minimum was 1,525,608,448 bytes. The one
512-MiB gameplay run acquired slot 1 with a finite 300-second admission
bound, 900-second CLI bound and 920-second native bound after admission.
At 17:58:29.645 UTC its integrated monitor sampled **1,500,790,784 bytes**,
above the 1.5-GB hard floor but below the guard, and terminated the process
group. This is a sampled minimum, not a guarantee between samples. The
receipt explicitly identifies disk pressure, rather than an unexplained signal.

Native scope 17:58:10.099–17:58:29.799 UTC ended SIGTERM, `leaked:false`;
both tracked PIDs are absent and slot 1 is released. The driver was killed
before writing its child-close receipt; exact guest exit is unknown. Six
requests had five acknowledgments, with balanced requested key edges and
one pending step at termination. No endpoint was contacted afterward and
no restart was attempted. The failed runtime is not an emulator defect claim.

All four original media files, S, retained module, every prior perf file and
the canonical perf recipe remain unchanged. The new immutable nested
`checkpoint-death-resume-20261202/captain_claw_demo/recipe.json` is PREPARATION:
default measurement loading refuses it, explicit preparation loading accepts
it. No inherited timing, WARP, new snapshot, CPU result, browser, profile,
Boat box, worker or deployment. Box ID/state/expiry/create/delete/stop receipt
are all null. Only this note is committed; evidence remains ignored in the
run directory, below 500 KB. No rejected cleanup or GetCaps action was used.
