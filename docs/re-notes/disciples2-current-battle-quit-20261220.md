# Disciples II: current browser battle and original Quit — 2026-12-20

One fresh original `disciples2_demo` / candidate `disciples2-demo` reached
The Search for Timmoria with Undead Hordes, moved Huun'reh, won the northeast
human encounter, earned **XP +25**, returned to the map, generated nonzero
audio, and exited through the original menus and promotional screens with
**ExitProcess 0, forced false**. These gameplay and exit observations are
reviewed. **Strict whole-route acceptance remains UNKNOWN** because some early
setup annotations were written before the image tool returned to the model.
This procedural error is retained rather than counted as prior personal review.

Evidence: `scratch/runs/P1-disciples2-current-battle-quit-20261220/`.
Guest input and read-only original inspection served emulator compatibility.
No production code, installed media, configuration, save or registry seed changed.

## Source, media and admission

All 128 original files, **174,933,888 bytes**, match their retained size/SHA-256
pins before and after the run. EXE:
`adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8`.
The original 127-file mount manifest also remained unchanged. The old compressed
inventory was absent: preparation stopped with ENOENT before any launch.
Reconstruction from unchanged authenticated source hashes and manifest order
reproduced the historical inventory digest
`4228e96ba28c9b563f2943fe7828e4da5176f26594943130158a59b2856e85d8`.

The existing ALL3 queue admitted this task at **19:25:14.346Z**, after preserving
MDK2, corrected root Win16 and fresh MGE queues. Strict pull and canonical
compile occurred after admission, using published main
`cbf7c5c28d35f4486f7a121834fd274c37f5b5df`, excluding foreign WIP.
Module: 2,946,661 bytes, SHA-256
`72d3f9024fdb7d30092536784c7350c2879fda7daee69f9e5c40a29ee8c4b92e`.
Audit verified 296 consumed source paths, 165 compiler WAT paths and 270 served
resources. A later published `lib/dll-loader.js` change is outside this run's
coverage; `audit.json` identifies the exact base/current difference. Protected
foreign code/test diffs remained byte identical.

The fresh headed browser began at the supported visible `?debug&candidates`
toolbar picker. Default Worker backend, 512 MiB memory, Auto slice (100000),
Threads enabled and app-default quality were observed; perfVerify was false.
Chrome's 15-second protocol limit, 7.5-second evaluate bound, short disk-backed
profile and child-only omission of DBUS_SESSION_BUS_ADDRESS were preserved.
No desktop guard was forced. No imported save, guest patch/write, hidden readiness,
clock/uop override or cooperative substitution was used.

## Reviewed movement and encounter

Current screenshots, rather than a historical coordinate schedule, grounded
movement. After story dismissal and ordinary Tab selection, Huun'reh showed
20/20 movement. A ground route was separately plotted and confirmed; actual
movement changed **20/20 to 16/20**, with displacement and camera follow.
The newly reviewed northeast human party was then separately plotted and
confirmed. The leader approached it, reached 0/20, and entered battle after
passive settlement. This corrects Dec 19's merely plotted 20-to-18 route.

Named evidence checkpoints:

| Checkpoint | Observed state |
| --- | --- |
| 36 / 38 / 40 | Selected 20/20; plotted route; moved 16/20 |
| 42 / 44 / 45 | Northeast plot; confirmed approach; battle baseline |
| 45 / 46 | Huun'reh150/150; two Peasants40/40; Thug65/65; reviewed upper target |
| 48 | Upper Peasant skull0/40; Huun'reh131/150 after response |
| 53 / 54 | Reviewed lower Peasant body; lower dead, Huun'reh106/150 |
| 55 / 56 | Reviewed Thug65/65; attack reduced it to15/65, Huun'reh79/150 |
| 57 / 58 | Reviewed final target; fourth effective attack killed Thug; XP+25 |
| 59 | Ordinary Escape returned to original map; Huun'reh present, Move0/20 |

A first acknowledged lower-Peasant click had no demonstrated effect. After
passive settlement, its HP remained40/40. A new body hover positively displayed
Peasant40/40 before a new deliberate successful attack. No uncertain input was
replayed and no input bug was inferred. Historical head coordinates were not
assumed valid. There were four **effective** attacks and one ineffective click.
Enemy responses caused real HP loss; the victorious leader retained79/150.

Generated audio on the returned map was running, 256 sampled values,
peak **0.01324462890625**, RMS **0.005269059142369035**. This proves nonzero
output at that sample, not audio fidelity or every sound effect.

## Actual original exit

Escape on the map opened original Options. Original `interf/interf.dlg`
identifies BTN_QUIT at383550..421590; hovering and clicking that icon opened
“Do you want to terminate the current game?” The animated prompt moved before
settling, so the first hover was discarded without a click. A new hover visibly
showed **Yes**, then confirmation returned to the main menu. The app was still
live: Options Quit only terminates the current quest.

The visible main-menu **QUIT** was separately hovered and clicked. It opened
the first promotional screen. Read-only original evidence identifies the
splash constructor at0x4a9129, keyboard handler0x4a921c and dismissal0x4a923a:
the first dismissal constructs the second splash, and the second enters the
application closing path. These are original-image addresses, not emulator
memory-region constants. Both full-screen dialog resources have no child buttons.

After personally reviewing each distinct promo (checkpoints68 and69), ordinary
Escape dismissed each in turn. No guessed buy/website target was clicked.
Checkpoint70 shows **ExitProcess code0 / Program exited**, teal desktop and
Ready. This establishes the missing original-exit proof beyond the earlier
live-promo Quit caveat. Harness stop was never invoked; browser closure followed
original process exit and guest retirement.

## Lifecycle and limitations

Native scope: **19:26:41.890Z–19:45:22.113Z**, exit0, noLeaks. ALL3 was released
at19:45:22.118Z, about20m08s after admission including compilation. Browser
runtime was18m40s; actual original launch was19:28:19.946Z. The admitted allowance
was at least20 minutes, and normal completion preceded finite deadlines.

Natural retirement reported process exited0, forcedfalse, memoryReleasedtrue,
guestRetiredtrue, no guest Worker and no retirement error. Render retirement's
individual flag was not reported; the shared renderer closed with the browser
scope. Chrome exited0 with both stdout/stderr EOF. All32 recorded native,
launcher and watcher PIDs were absent, profile removed, watcher stopped.
Disk sampled minimum10,403,262,464 bytes; no manual disk work, box or deployment.
Box ID/state/expiry/stop receipt are all null.

Seventy exact command ACKs matched their named receipts and PNG hashes before
selection of28 retained screenshots; all74 review-record hashes matched. The
initial preparation and postflight syntax-check failures are retained and did
not launch a guest or execute cleanup respectively. Evaluate calls:690,
maximum63ms. Stale/mismatched ACK negative tests and evaluate-bound tests passed.

**Review-order limitation:** commands8,13,15,17,20,23,25,28,33,34,35 followed
annotations composed in the same tool call as image viewing, before the model
could inspect its result. Two story paraphrases were inaccurate and corrected.
`review-order-correction.json` records this explicitly. From checkpoint35 onward,
image results and subsequent review/actions were separate tool calls. The
current movement, battle, audio and original Quit evidence is reviewed, but this
run does not satisfy strict prior-personal-review gating for every setup action.
Its overall acceptance result is UNKNOWN, not a clean Tier A release pass.

No emulator fix was demonstrated or committed, no full build or all-tests-green
claim is made, and previously reported three D3D focused failures remain
uncleared. Timer2164 was not reopened. Turn-based callbacks do not establish
logical FPS, quiet CPU, performance qualification or full release readiness.

Publication comparison: later main `5f2ca964a9839bdd968e08a87ffdcc00957a98d1` changes 1 consumed paths (lib/dll-loader.js). Those later changes are untested by this one launch; no restart or broader acceptance is claimed.
