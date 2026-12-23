# Deus Ex visible-picker repair and fresh Training, 2026-12-23

**The caller repair passed focused controls, was published as `ef44c740b`, and
worked in one fresh current-main original. That original reached Training and
traversed the first unlocked door into the red-floored foyer, with visible input
and advancing nonzero audio. The independent native disk guard then stopped it:
5,981,310,976 B < 6,000,000,000 B at23:49:33.345Z.** No desk/key/NPC-window,
onward-door objective, qualifying25-second active busy interval, Worker profile,
normal guest Quit, ExitProcess0/unforced retirement or client.finish was earned.
No further original/reserve/retry or manual disk recovery is authorized or used.

Evidence: `scratch/runs/P1-deusex-visible-picker-repair-20261223/`.
The [corrected recovery recipe](../perf/recipes/deus_ex_demo/visible-picker-repair-20261223/README.md)
publishes the actual caller, precise diff, origin/source hashes and focused
controls. The [previous closed attempt](deusex-training-onward-busy-20261223.md),
its caller/result/manifest and endpoints remain immutable; their hashes still
match. All ordinary guest input/read-only inspection concerns Windows98 emulator
compatibility. No real-user input capture, game/state patch, private game call,
cheat/teleport, Wine/retail reference, media copy or deployment occurred.

## Concrete caller defect and tested repair

The old scope's second request was `dom #app-select`, rejected as
`invisible target` before mouse dispatch. It was a run-local caller mismatch,
not an emulator input defect or resource failure. Pinned source
`d8cb5276574d3619405acf0c8b300cf709f7c31f` proves the cause: `index.html` supplies
native SELECT, initially hidden trigger and popup; enhanced CSS moves SELECT to
left:-10000px, width/height1, opacity0 and pointer-events:none.
`lib/debug-app-picker.js` adds enhanced and unhides `#app-picker-button`; its
click opens search. Trusted input builds result buttons with `data-app`.
The result's ordinary click chooses the option, emits change, updates the label
and closes the popup. Caller-side SELECT assignment/change or private Launch
would skip these semantics and is not used.

The copied caller preserves the original visibility/refusal guard and adds
optional expected text/app-row/selected-game-and-label assertions. The concrete
command repair clicks visible trigger/search/result, reviews selected row and
Launch geometry, then clicks the normal visible Launch button. No production
emulator code changed; no generic helper/automated test-suite entry, full build
or unchanged matrix rerun was needed or claimed.

Eleven offline authored DOM/transport controls execute the actual serialized
`handle -> visibleClick -> mouse` path and current picker handlers. Hidden SELECT,
missing/obscured targets, wrong text/app and stale removed/selected targets refuse
with zero input. Visible trigger/search/result, actual choose/change, reopened
selected row and selected-demo Launch geometry pass. Current source option text
is extracted from index markup. Geometry is modeled, not a real layout engine;
these controls are not browser/gameplay proof. Initial fixture-model overlap
errors were corrected before the passing controls/publication; an early host
check lacked its not-yet-frozen inventory and failed ENOENT, then passed before
admission. Neither was an original runtime or a runtime retry.

In the actual browser I personally viewed each dependent UI: default Notepad,
opened enhanced picker, focused search, single Deus Ex Demo result, selected
label, reopened checked demo row, then selected demo plus unobscured Launch.
Read-only DOM receipts verify selected=`deus_ex_demo`, label=`Deus Ex Demo`,
selected row270×25 at(78.359375,121), Launch59.375×22 at(351.359375,38).
The ordinary Launch selector was `#toolbar button[onclick="launchApp()"]` with
expectedText/expectedSelected/expectedLabel checks; no private launch was called.

## Actual original route and limits

Normal Escape opened the main menu; three separately reviewed Down presses
selected Load Game, Settings, then Training. Enter loaded UNATCO Training
Facilities. W2200 approached the first door. E180 was too distant and had no
visible opening; W700 acquired its **Unlocked** label. E250 opened it, W900
crossed the corridor opening, and W700 entered the red-floored foyer facing its
wall/control panel, plants and left stairs. ArrowLeft450 strafed left under the
registered modern controls; the retained name `19-room-turn` is an intent, not
a camera-turn claim. Total requested held movement was4,950ms. All wrong turns,
entry views, review gaps/quiet tails and rolling slow-bin summaries remain in
commands, captures and `intervals-and-limits.json`; no quieter replacement was
selected or historical route matched.

An ordinary left click acquired pointer lock (`screen`), confirmed read-only.
The next tool write returned the already-terminal TTY exit before a new command
was echoed/accepted; commands/exchanges contain **no nativemove**. No actual
camera-turn consequence is claimed. No accepted guest input or endpoint request
followed failure. All completed key holds have trusted down/up observations;
last completed input state has every physical key false, buttons0 and queue0.

The inherited early state getter reported audio null while the host AudioContext
was already running; a separate read-only analyser check established nonzero
output. Later ordinary state receipts also show advancing44100Hz audio and the
playing worklet voice: time254.119→254.317s and progress44822528→44857344 across
one capture, then time280.149s/progress49414144 in the final mouse reply.
Peak/RMS at that reply were0.112732/0.056634. This is measured output/advance,
not a claim that the investigator listened to it.

Page-side identity reads establish the current host, guest link endpoint1/slot0,
shared536870912-byte memory and a live render manager sharing that memory;
render port1 is `d3dim-gps`, backendWebGL, imageBase277872640. Actual page-child
Worker attachments are retained. **No Worker-side per-instance proof or CPU
profile was attempted before resource stop**; common script URL alone is not
identity. No qualifying active/busy25-second interval was declared or earned,
no simulation counter was installed, and logicalFps/rows remain null/empty.
PageFPS, guestFps, presents and GPS frames are presentation diagnostics, not
simulation steps. Retained rolling percentiles are not a full frame recording.
No sampled Worker frames, whole-browser CPU/GPU utilization, GPU hardware proof,
release/perf-entry/speedup or final shared-host/bench-box A/B claim follows.

## Canonical source, media and custody

Repair publication `ef44c740b33f69b55bc20e2e73217d43644bb21d` preceded native start.
This was also the authenticated current-main runtime source:7,785 configured
OIDs,33 runtime source reads and299 served HTTP responses verified. All12 relevant
foreign WIP files and their binary diff remain unchanged; dirty physical build
and foreign WIP were excluded. Actual browser compilation observed module
`2d63a97ac8e12a138dea741a934e680a7a5ffd9d77a485bfcbfaf2efcd5b1628`,2,950,067bytes.
Preparation verified188 actual compiler reads/176 distinct inputs and165 facts
inputs against the retained canonical compiler/module. Facts are pinned by
reference in `canonical-facts-reference.json`; zero profile IDs require mapping.
Node24.18.1 was first in PATH, NODE_OPTIONS unset. No current source changed
between source-equivalent control preparation and original runtime.

All111 current unique registered media/control paths were hashed in place before
and after, including the three EXE/Core/Entry pins in `test/test-deus-ex-demo.js`.
Historical8104/8776 full111/112 inventory equality and independent fresh installer
derivation remain unknown; the documented existing installer-derived tree was
used, never copied/reinstalled/rehosted. The private-use demo is not redistributable.
Current browserIniSet selects D3DDrv.D3DRenderDevice/fullscreen/32-bit colour;
actual Workers512MiB/slice100000/presentCap0 and WebGL D3DIM were observed.
Original clocks/audio/quality/renderer/controls/relativeMouse/uopGate were retained.
CPU8128/8776, historical SoftDrv/Glide arms and old snapshots remain closed.

Fresh ROOT worker1036584/start189513255/launcher1036574 was checked against its
new named dispatch after ROOT reviewed old worker1024234's terminal closure.
Guardian983123/start189241893/UID1000, actual ROOT TTY5753, expiry
2026-12-24T01:52:59.821Z covered the whole3600+20 allowance. It remains ROOT-owned.
Actual owned tool handle **TTY33124** covered outer1042628/native1042670/client1042671;
native time23:42:57.018–23:49:34.332Z. Heavy lease and all3 weighted emulator
leases were physically held with sole-model checks and short disk TMP
`/tmp/dxp23-qAvVRv`. Admission:6,294,192,128B disk/4,108,259,328B RAM. Exact floors
were6e9/2.5e9, no reservation/added headroom. Local guard minimum6,009,872,384B disk
and2,739,347,456B RAM, triggerNULL; the independent native disk sampler caught
5,981,310,976B and initiated SIGTERM. Combined evidence/TMP max18,071,552B;
process-tree RSS max3,132,293,120B. These are resource observations, not CPU load.

## Physical closure

Native/owned outer joined1, signal null, leaked=false; client joined0 and Chrome
joined0 with both EOFs. Cancellation kept browser `finished=false`; no
client.finish(), manual controller action:quit, normal guest Quit, confirmed
ExitProcess0 or unforced guest/render/memory retirement occurred. Chrome close
helper normal=true/closeRequestUNKNOWN describes an already-exiting browser after
supervisor SIGTERM, not a successful guest Quit. Queue pass=false,
quitAcknowledged=false and parent-cancellation completionUNKNOWN remain explicit;
its `control-quit` label is not a successful finish ACK.

`closed-scope.json` verifies34PIDs absent,2process groups empty, TMP removed and
all4leases free. Both controller streams have EOF, whole-gzip decode, finished
compression and fsync. Incoming receiver disposed/fsynced with0records; native
sender audit retains34attempt/result rows and actual sender1042628. No separate
orderly desktop-wrapper receipt exists; whole-tree joins and absence prove
physical closure only. `postflight-audit.json` passes29exact completed exchanges,
20complete reviewed PNG CRC/decode/ACKs, source/media/caller/foreign-WIP checks and
old closed input immutability. No benchmark box was created: ID/state/expiry/stop
receipt all null. Metadata is written last; release ends this assignment.
