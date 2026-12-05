# Heroes III fresh GM1 recovery and interrupted checkpoint (2026-12-05)

Ordinary fresh boot and the authentic Load Game UI recover adventure gameplay
with the installed boot namespace intact. Orrin ends day 5 and sails around
the peninsula on day 6, exposing more eastern coast. **No new checkpoint was
saved.** An incoming supervisor SIGTERM closed the sole original before the
checkpoint plan could send its first command; the sender is UNKNOWN. This is
partial gameplay success with a harness-error outcome, not completed recovery
qualification or a new saved checkpoint.

This is Windows 98 emulator filesystem, rendering and guest-input compatibility
work. Ordinary guest controls exercise the APIs needed by the original game;
no real user input is captured. Evidence:
`scratch/runs/heroes3-fresh-boot-gm1-adventure-checkpoint-20261205T233646/`.

## Admission and exact inputs

The route and a recursive current JS/JSON dependency closure were prepared
before transport. There are 224 source pins, including the live
`lib/midi-service-write-set.js`, with no unrelated `test/test-*` inventory.
Literal dependencies plus explicit dynamic roots cover the selected runtime.
The ordinary loader checks pinned source bytes at require/read time without
changing file visibility. All 138 unique actually loaded source paths match;
all source pins still match at postflight. Git identity, relevant binary diff
and untracked-source patches are retained, without a source-tree archive.

The prerequisite uses the retained small authored window fixture and its
recorded production host/module inputs, not the Heroes executable. An immutable
nonce binds every request and ACK. Numeric39 down/up and balanced mouse100100
both dequeue and dispatch in production traces; all requests permit at most
five TOTAL steps, and a six-step aggregate rejects before transport. All nine
fixture requests match. Ordinary quit gives native0, guest0 and both EOFs.
The fixture's module identity is explicitly in `input-pins.json`; it is not
presented as the original's module0408.

The sole original uses Node24.18.1 with a fixed 512-MiB old-space limit and
512-MiB guest memory. `game/command.json` records the predecessor fresh-boot
recipe's exact flags plus `--snapshot-control` to enable the requested ordinary
save. No restore or recorder is enabled. The original module is
`heroes3-tls-fix-20261205T0408/candidate-final.wasm`, SHA-256
`a3fcf80caa8229a279b3db2090a9f7782c87840c82d77c6928a5509b69b3ccba`.
The mounted authentic GM1 is `heroes3-progress-20261205T044349/authentic-progress.gm1`,
36,620 bytes, SHA-256
`1d294594804e3335e9be28b6c5993c5eafb0f1883d98a10a5ae57dee6ab92909`,
additively mounted at `c:\games\newgame.gm1`.

All 24 authentic media and the installed system data remain visible to the
ordinary loader. In particular stdole2.tlb remains installed and mounted;
there is no historical existsSync omission, namespace selector, matching bypass,
media mutation or file hiding. Input pins also retain installed system-data
and font identities. All 33 protected predecessor artifacts, including S5346,
module0408, GM1, 24 media and canonical S5102..5202's six retained artifacts,
rehash unchanged. No S5346 restore is attempted.

## Personally inspected route

Historical batch numbers are observations, not the route's admission rule.
The main menu was already visible at batch700, so the historical intro-click
schedule was unnecessary. After personally viewing it, a balanced held click
at648,187 opens the actual Load Game dialog. At894 I personally confirmed
`newgame.gm1`, scenario **Dead and Buried**, before selecting216,134 and
clicking LOAD486,555. The map is personally viewed at2182: Orrin aboard ship
beside the obelisk, gold23000, month1/week1/day5.

Two held target clicks at465,274 plot an orange route but do not move the
boat. The image named `adventure-sailed-east.png` at2460 is explicitly an
**unexecuted path**, not a movement success. Ordinary E ends the turn; at3688
I personally see Day6 and the normal six-days-left-to-capture-a-town warning.
After dismissing its check at400,414, normal held target clicks and bounded
settling reach4010. The personally viewed `day6-sailing-action.png` shows the
boat farther around the peninsula, the map recentered, and newly exposed
eastern coastline/shipwreck. Gold stays23000. This is useful navigation;
no chest reward, buoy visit, landing, battle or town capture is claimed.
The older GM1 does not recover S5346's later Sea Chest reward.

Every held click moves the pointer, steps15, presses, steps4, releases and
steps25; the external helper divides every step total into independent
requests of at most five. Keys and buttons are balanced. All839 original
requests have matching nonce/id/digest ACKs; the last is the PNG at4010.
`game/requests.jsonl` and `commands.jsonl` retain the compact route.

## Interruption and closure

At23:43:14.125Z the native supervisor receives SIGTERM, about373.912s before
its600s runtime deadline. The signal sender is UNKNOWN: Node supplies no
siginfo. The retained signal audit identifies only the supervisor's subsequent
cleanup sends, not the initial sender. There is no disk trigger; minimum
sampled /home free space is2,574,876,672 bytes, above1.5GB. Native and guest
exit0 and both EOFs are recorded, with no tracked leaks, but this was signal
cleanup rather than ordinary original quit.

After closure, the checkpoint plan's first local request (read-only namespace
eval) rejects at the client's closed-scope guard before publication/transport.
No namespace eval, snapshot-save or quit was sent. No WASNAP exists and no
checkpoint recovery recipe is claimed. No resend, stale endpoint contact,
second original or restore verification follows. Future authorized recovery
must recreate gameplay and save/verify its own normal checkpoint.

All seven recorded runtime/watcher identities are absent; global weighted
slot2 releases after native closure. Both scopes use180s admission, finite
native supervision, signal audit and a1.5GB disk floor. No demonstrated
emulator defect justifies a code change. This note is documentation only;
no build or maintained test change is needed. No WARP, CPU claim, media/module
copy, worker or remote box was made. Box id/state/expiry/create/delete/stop
receipt are null. Final evidence is written before result.json, and the worker
releases ownership and stops.
