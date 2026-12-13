# FIFA 98 executed menu consumer, 2026-12-13

Run `fifa98-executed-menu-consumer-20261213T4816` proves actual Main Menu
input consumption and transition to Match Select. No emulator defect or
production repair was established. Keyboard assignment remains untested:
an owned controller latency assertion ended the sole original before the
Friendly DOWN. That harness error was corrected and tested offline; no
second original or closed endpoint was used.

This investigates Win98 emulator compatibility. Original guest disassembly
and named scalar reads only establish what the emulator must execute; no
guest code/RAM writes, private controller arrays, host input capture or
external target were involved. It extends the public callback evidence in
[4808](fifa98-prompt-keyboard-assignment-20261213.md), rather than treating
Wndproc return `0x453c46` as proof of menu acceptance. Earlier
[4776](fifa98-live-worker-menu-consumer-20261213.md) and
[4792](fifa98-friendly-settled-consumer-20261213.md) successes remain separate
observations. The reason 4808 did not advance is still unknown.

The narrow static path is Wndproc `0x453874` → DOWN `0x453708` /
UP-MOVE `0x453758` → mouse writer `0x46f654`, returning at `0x45374f` /
`0x45379c`. The writer stores mask/X/Y at `0x5c2eac`, `0x5c2ea4`,
`0x5c2ea0`. Reader `0x46f738` returns three scalar outputs at `0x43353b`
in the active input path. Main frame `0x43c9fc` calls input `0x4379bc`,
whose mouse path queues through `0x42de30`, and menu update `0x435cbc`.
That update calls target acceptance `0x43afb8` with the target, pressed
value and coordinates; its DOWN/UP return sites are `0x435e81` /
`0x435fd5`. The target callback reaches screen event dispatch `0x43c8b4`.
The fixed menu scalars include active menu `0x58d590`, pressed target
`0x58d5a0`, hover target `0x58d5c4`, cached coordinates `0x58d5c8/cc`,
input mode/ready `0x5a7538/0x5a75a0` and queue count `0x58c7dc`.
Byte `0x58d5ec` is a coordinate dirty/recompute flag, **not** the held
button. Retained observer labels `menuMousePressed`,
`menu-pressed-mouse-branch` and `menu-reads-released-mouse` are historical
names; the last two sites mean recompute/read coordinates, not proof of
pressed/released state.

The run-only observer uses existing block-entry `log_eip`/count probes at
audited executed instructions, with exact return PC and expected ESP
pairing. It does not use interior block anchors or synthetic API exits.
A host diagnostic SAB provides reservation ordinals across Workers;
separate Worker scalar samples are not an atomic memory snapshot and their
local clocks are not directly comparable. Bounds stayed 256 records with
16 closing reserve (240 ordinary records globally), eight pending calls,
20,000 API/trace events and 16 sites. Changed-value records, suppressed
counts and closing snapshots are retained. The final seven live endpoints
held 181 records, including 173 consumer records, with zero record,
pending, sampled, API-budget or trace-budget loss and no pending calls or
observer errors. TID 1 suppressed 952 unchanged observations; TID 3
suppressed 35. Every contact checked current membership/lifetime; the real
window owner was TID 2 and main input/menu execution was TID 1.

The decisive retained reservation ordinals are:

| Ordinal | Actor and executed evidence |
| --- | --- |
| 117 | Owner TID 2 returns from mouse writer at `0x45374f`, mask 1, X/Y 182/67, matching ESP. |
| 121 | Main TID 1 reader returns at `0x43353b`, outputs `[1,182,67]`, matching ESP; queue and menu-update entries follow. |
| 129–130 | Target acceptance receives pressed 1 and returns at `0x435e81`, matching ESP. |
| 135 | Owner TID 2 writer returns at `0x45379c`, mask 0, matching ESP. |
| 139 | Main TID 1 reader returns `[0,182,67]`, matching ESP. |
| 149–151 | Main TID 1 accepts release for the same target, executes screen dispatch `0x43c8b4`, then returns at `0x435fd5` with matching ESP. Active menu changes 141959520 → 141959680 and pressed target becomes zero. |

The first-click phase counted 144 main input-frame entries, 144 queue
entries, 150 mouse-reader returns and 133 menu-update entries. These are
execution counts, not a performance measurement. Raw post-hover,
immediate-UP, full-window and final PNGs were retained and reviewed. The
immediate-UP frame highlights Match Select on Main Menu; the end-window
and final frames show the actual Match Select page with Friendly visible.
All 24 post-window rows were collected despite the early transition; they
span 4,408 ms and end 4,839 ms after UP. The sole menu click was trusted,
94.670 ms, 722 ms after first valid Main Menu, at browser `(180,306)` /
client `(182,67)`.

The original used published source
`65d2407fe38fb6575065eb15ed833c499d95e136` and canonical module
`67dfae19cc5acfa57dc8dfd96045258d25d937e3679248aa7609a017f535d8fe`:
160 compiler inputs, 231 original media files, exact manifest and served
source verified before/after. Runtime came from that Git revision, excluding
then-unpublished GetWindowRect work. Default viewport `null`, ordinary
input mapping, Worker deadline clock, running 22050 Hz audio and run-only
VFS/profile were retained. External requests were blocked. No substitute
assets, settings inflation, capture/WARP, performance claim or deployment
followed.

An independently authored compact public PE exercised the actual browser
controller, real `load_pe` guarded by `checkLoadPeEntry`, window owner and
trusted 95.415 ms click. It verified executed RET after store, later consume
ordering, unchanged suppression and cap behavior. Two earlier authored
attempts exposed owned harness mistakes (premature readiness and rejected
WM_NCCREATE), were closed and corrected before that passing control; they
are not emulator failures. Node 24 syntax, LoadPE gate and pin/closure
checks passed. This documentation-only publication claims no fresh full
production build.

After the complete original observation window, the controller mistakenly
dated the next click from the first Match Select frame. That frame was
3,259 ms old at the Friendly hover check, so its 3,000 ms assertion stopped
the scope before DOWN. The tested controller bytes are preserved separately.
The corrected controller validates a fresh stable pair after the full
window and receipt collection. Finite tests exercise the actual helper,
the retained old-latency failure, a normal early transition, two screen
races and a late unstable transition; races authorize no input. This
correction has no second-original validation. Friendly, England/Italy
confirmation, Controller Select, Digit1/Config. 1, Ready/Play and controlled
player response remain untested in 4816.

The original ended with controller/native exit 1 for that assertion,
without primary signal, page/Worker/PE fatal error or tracked leak. Before
Stop it saved raw final PNG, scalar state, held-key receipt and closed
observer snapshots. Stop acknowledged memory release in all four scopes;
Chrome exited 0 with both EOFs, controller pipes reached EOF, servers
closed and owned profiles were removed. All 121 unique recorded runtime
PID identities were absent. Separate native EOF and individual render/audio
ACKs were not sampled. No Boat box was created; ID/state/expiry/create/
delete/stop receipt are null. Ignored run evidence contains static excerpts,
observer/PE sources, tested controller, raw frames, ordered records,
receipts, hashes and `result.json` written last.
