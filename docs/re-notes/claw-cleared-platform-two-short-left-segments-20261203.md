# Captain Claw: short Left continuation stopped at the margin gate, 2026-12-03

One fresh original-game launch reproduced the unchanged 2198 prefix and
Left4/release/settle2 to **2204**, then completed **one** further
Left-down/step2/Left-up/settle1 segment to **2207**. The second segment to2210
was withheld: personal inspection at2207 found only about **83px** between
Claw's screen reference and the platform's left edge, below the required100px
before another segment. Explicit quit followed with no further movement.

Run: `scratch/runs/20261203-claw-cleared-platform-two-short-left-segments/`.
This is original Captain Claw guest DirectInput compatibility engineering
inside the Windows98 WebAssembly emulator, not capture of real user input.
No emulator repair or production/test edit was made.

| Batch | Personally inspected evidence | Result |
| --- | --- | --- |
| 2198 | `batch2198.png`; byte-identical to retained `current2198.png` | Upright on the reviewed platform beside the small crate. Platform edge approximately154; player reference approximately330, feet300. |
| 2204 | `batch2204.png`; byte-identical to retained `left2204.png` | Upright and supported; edge approximately200. Reference-to-edge margin approximately130px, with nearer foot approximately110px from the edge. First short segment admitted only after this inspection and byte match. |
| 2207 | `batch2207.png`; final capture | Upright in a left-facing walking pose, feet supported near300; platform edge approximately247. Reference-to-edge margin approximately83px, nearer foot margin smaller. Second segment refused; quit. |

HUD remains **75 HP / 2 lives / 10 ammunition / 24,900 score** across these
three captures. No new damage, falling, obstacle or enemy is visible in the
short continuation. The inherited prefix includes earlier damage/respawn;
this is not a damage-free route from startup. The visible platform and fixed
scene details shift right approximately47px relative to Claw between2204
and2207. That is relative rendered displacement, not a decoded world/camera
coordinate or a movement-rate measurement. Floor, world/camera coordinates,
descent and safe landing remain **UNKNOWN**. No descent or second segment was
attempted. The final image is a supported upright walking pose, not proof
that the animation has reached its idle frame.

The original58-request prefix, scheduled input and launch arguments match
the retained successful configuration exactly. Installed Node24.18.1 runs
registered `captain_claw_demo`:640×480, batch10000, tick100, entropy42,
calendar946684800000, repaint1000000, frozen stdin control, `--no-build`,
`--max-seconds=1900`, `--max-batches=20000`. Per-step requests never exceed2000.
The registered app has no `bigMemory` flag and uses one weighted slot.
Fresh task-local control and watch code was authored; no old controller or
watcher was executed or copied. Retained configuration/prefix data were read
and compared, not regenerated into a substitute route.

Canonical `build/wine-assembly.wasm` is2,624,624 bytes, SHA-256
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
Retained successful locked-build log, native exit0/signal-null/leaked-false
receipt and historical preflight pins were hash-verified before launch.
Module validation/export inspection passed. Original installed media match
the maintained gameplay pins before and after the run:

- `clawdemo.exe`: `16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376`
- `clawdemo.rez`: `7e9da15bfbeca783f638e2162d2f1184046d6ef0d9c2546f811f3c65089af97c`
- `mss32.dll`: `cc7e8d381b21049175ff25f2f628347718df7c8070661dfb31ec4c71fc47ab85`
- auxiliary `comctl32.dll`: `28a41e6a35c4509924a32a99841a815cf49e1d3ee6912ec26a823e45472edfa4`

Current frozen enqueue, step, capture and quit paths, and guest DirectInput
physical-state/update/wake paths were reviewed. Maintained
`test/test-control-session.js` and
`test/test-cli-tick-ms-input.js --source-only` both passed. These checks cover
synthetic protocol and production hooks; the one original run supplies the
gameplay observation. A complete runtime file-read ledger is unavailable.

**The current source tree was not wholly rebuilt.** `provenance.json` records
the actual Git commit; source-before/after pins, Git status and compressed
binary diffs preserve relevant foreign WIP. Compared with the reviewed run,
the CLI and command-progress modules differ; two prerequisite test files
were additionally pinned. Other foreign host/renderer keyboard, snapshot,
recorder/scanner and keyboard fixture WIP remained read-only. Sampled source
pins matched immediately before launch and after shutdown. Pins are
observations, not a source lease or proof of every file read. Recovery uses
Git plus the recorded diffs, existing canonical module identified by hash,
and the original installed media; no module/media/source-tree copy, snapshot,
WARP, download or rebuild was made.

All **70 requests** have exactly one matching successful raw ACK. Every
scheduled/live key edge matches the input log: **51 balanced pairs**,
comprising49 inherited pairs, one reproduction Left pair and one short
continuation Left pair. Continuation Left down is queued/injected at2204;
step2 ACK is2206; Left up is queued/injected at2206; settle1 ACK and capture
are2207. A queued key ACK alone does not establish injection. Last request
`two-left-70` is explicit quit; its successful ACK reports `quitting:true`.
No command for a second segment was sent.

Quit ACK at07:52:06.370Z, stdin finish at07:52:06.371Z, stderr EOF
at07:52:06.404Z, stdout EOF at07:52:06.405Z and actual CLI PID3399926 close0,
signal null, at07:52:06.406Z are separately recorded. Native scope exits0,
signal null, `leaked:false`, with no termination trigger. All tracked native
PIDs are independently absent. Board watcher joined on the controller's
SIGTERM. Slot1 released normally and an immediate nonblocking probe passed.
The controller's full2210 completion flag is false because the mandatory
margin gate stopped that segment; this does not indicate a process failure.

Independent bounds were action900s, request ACK180s, personal inspection180s
per capture, quit90s, emergency kill950s, native1000s plus30s cleanup, with
native100ms disk monitoring stopping at6.02GB. Single prelaunch admission
observed **6,089,760,768 bytes**, above6.05GB including50MB reserve. Minimum
native sampled free space was **6,037,184,512 bytes**, above6GB; intervals
between samples are not proved. Raw logs streamed through gzip under a2MB
raw-output guard; actual raw output was14,105 bytes. Exactly three captures
were personally inspected, including2204 and final2207. Evidence stays below
5MB. Hash readbacks and local artifact/schema checks precede writing
`result.json` last; global historical evidence problems are separate from
this run's validation.

Only this tested note is published, using explicit own-path commit and
immediate strict-SSH pull/push; publication receipts remain ignored evidence.
No second launch, further movement, guest patch/write, forced call,
replacement state, RE sweep, benchmark, browser, Boat box, worker, deployment,
foreign cleanup or rejected-action retry occurred. Box ID/state/expiry/
creation/deletion/stop receipt are all null. All owned watchers/processes,
locks and slots are closed; no task temporary directory was created.
