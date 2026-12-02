# Deus Ex Training: next doorway and clean quit, 2026-12-02

**One fresh original run progressed beyond the traversed first door, approached
the far wall, inspected the adjacent red-marked door, and showed an open passage
after ordinary use.** It then quit with an acknowledgment and clean native
closure. Evidence: `scratch/runs/20261202-deusex-training-next-door/`.
This is Dashboard Tier A T-c2cdfca7 compatibility testing using ordinary guest
controls inside the Windows 98 emulator, not real user input capture.

The three captures in the preceding
[extended-window note](deusex-training-extended-window-20261202.md) were personally
viewed before this run. The same original boot route reached the red-floored
room at batch2330, without the unsupported input-state diagnostic. Settings
remained registered `deus_ex_demo`, SoftDrv, cooperative threads, seed42,
200000-block batches, 25ms guest clock, CLI600/native660 guards.

## Inspected progression

Three small160×120 full-viewport captures are retained and personally viewed:

| Capture / batch | Observed scene and controls |
| --- | --- |
| `01-current-room.png` /2330 | Inside the red-floored room beyond the first door, facing the far wall and dark window/panel. This matches the preceding run's room capture exactly. |
| `06-centered-door.png` /2460 | After W2330..2410 and settling10, the close surface was a wall with no readable target label. No use was sent there. Ordinary rightward relative mouse turns revealed the adjacent red-marked door and plant; these were inspected before use. |
| `07-use-consequence.png` /2490 | A final relative look120dx, settling10, right-click at2470 and settling20 show an open passage with a lit blue-gray interior and a farther rectangular doorway. No further movement followed. |

The forward approach visibly changed position beyond the previously traversed
threshold, and ordinary looking located the adjacent doorway. The final look
and use share the last capture interval: an open passage is visible afterward,
but a stationary before/after pair did not isolate door movement from the
change in viewing angle. Opening caused solely by the click is therefore not
independently established. The next threshold was not traversed. Training
completion, conversation, pickup and combat remain unproved.

Four intermediate orientation captures were personally inspected and removed
after selecting the three useful views. `selection.json` records their hashes;
`capture-reduction.ndjson` records original capture hashes and exact nearest
neighbor4:1 reduction recipes. No full-size capture or frame series remains.
The complete48-request/48-ACK transcript records the route and final quit.

## Admission, provenance and closure

One supervised finite2400s build-lock request retained its queue place. The
sole admission under `/tmp/wine-build.lock` measured1556733952 free bytes against
1510371216 required: actual1500000000 floor, measured conservative10121216
build/transient workspace and250000 retained-evidence allowance. The full
`bash tools/build.sh` passed under that lock, which remained held through the
game and post-run provenance check. Any-slot acquisition selected slot1;
this registered app does not request bigMemory.

Preparation HEAD was `608c170d3032eedcacec9b0911ceff88efa660be`. The consumed
2624624-byte module SHA-256 was
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Maintained provenance verified all152 compiler inputs before and after the
game. The read/compile journal confirms this module and134 loaded repository
JavaScript identities. Git identity, relevant binary diff, owned new-file
patches and input hashes provide source recovery. Module and compiler facts
remain only at their maintained build paths.

All held keys and the held menu mouse press were released. The maintained
right-click implementation supplies both edges. Request48 explicitly quit,
returned `quitting:true`, and stdin ended. Child close was code0/no signal with
both stdout and stderr EOF. Build, game, whole-run and queue native receipts
all report exit0, no termination and no leaks; all tracked PIDs are absent.
The lock and emulator slot released. The100ms disk guard sampled a minimum
1553260544 bytes over6032 samples, with no trigger or failure; coverage between
samples is not asserted. No CLI maximum-seconds stop occurred.

Focused controller syntax, balanced-route/control-session checks and the
post-run factual audit pass, including module/source identities, image sizes,
matched ACKs, explicit quit/EOF/child close and cleanup. All125 original
installed files,14 native DLL pins, allowed DirectX source and canonical perf
recipe remain unchanged. No performance number or release promotion follows.

Only this note is committed. Ignored evidence is checked for schema,
containment and artifact hashes; `result.json` is written last after strict
pull/push. No media/module/facts copies, snapshots, WARP, downloads, guest-state
edits, speculative emulator patches, workers or Boat were used. No automatic
review rejection occurred. Box ID/state/expiry/create/delete/stop receipt are
all null.
