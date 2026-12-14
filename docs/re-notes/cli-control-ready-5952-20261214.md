# Owning CLI readiness 5952

This fixes the controller startup ordering demonstrated in 5944: its first
state request preceded the CLI listening event and failed with ECONNREFUSED.
The retained 5932 green housing previews and the explicit 5944 correction
remain unchanged. This is Windows 98 emulator guest UI/input compatibility
work; read-only guest observation only learns emulator requirements.

`tools/cli-control-ready.cjs` reserves one fresh ephemeral loopback port and
spawns one child immediately after releasing that reservation. Every command
awaits the exact complete listening line from that child's stdout. Before
admission and each HTTP request it checks the child's PID/start token, parent,
process group and exact owning listener inode. A conflicting binder cannot
qualify readiness. There is no endpoint reuse, port retry or command replay.
The caller/native supervisor retains cleanup ownership.

Startup, commands, stdout lines and response bodies have finite bounds.
Cancellation, early exit/EOF, wrong/duplicate readiness and identity loss
preserve the first failure and fence subsequent commands. This is a narrow
HTTP helper; the existing stdin framing and native output reservation helpers
retain their separate roles.

The focused tracked test uses authored child processes only. It demonstrates
literal old-order ECONNREFUSED and gated delayed/immediate commands, early
commands, never-ready, early exit, cancellation, foreign PID/socket, wrong
endpoint, duplicate readiness, partial EOF and oversized stdout. It reads no
run evidence. Node24 locked build and check-load-pe-callers pass. No CI claim.

Evidence is in `scratch/runs/cli-ready-caesar-20261214T5952/`. An actual checked
PE/public CLI gate uses the same controller stack with deliberately delayed
listening. It creates a public window, probes the maintained plain-object
window schema before input, paints a green house through guest GDI, captures
an actual PNG, binds its contour/SHA/batch/pointer, rejects four mismatches,
and exercises ordinary mouse/key down/up. The author personally viewed the
full green-house PNG. Both desktop Workers actually exit and their terminate
promises join; native exit/close/both EOF are recorded separately.

The first authored actual gate assertion incorrectly expected status `visible`
instead of the maintained schema's `available`. Its first error is retained;
normal public quit closed it before a fresh authored scope. This was before
any original launch. The final gate executes the exact maintained helper.

Original gameplay and final publication results are appended after closure.
No Boat box is used: box ID/state/expiry/create/delete/stop receipt/watchdog
are null. No agents, workers, Python, Wine, Chrome, Telegram, remote box or
public deployment are used.

## One new original: paid plot, occupancy unproved

The sole original used registered caesar3_demo, service5000, batch1000,
800×600, default512MiB, cooperative execution, audio/rendering and private
VFS. There was no frozen/tick override, guest write, forced call, snapshot
load, reconstruction or replay. Free disk/RAM admission passed and slot1 was
acquired nonblockingly; the primary deadline was600 seconds plus30 cleanup.

Fresh immutable LOCAL committed main was
`c1927d741063b179fe5187912fd9cd21e938c77a` (the exact full identity is also
in original-source-refresh.json). The canonical Git compiler produced
2,842,110 bytes, SHA-256
`abc0e0bf8c2ae58e280703c3e775aee9cd3141d98892779a73cb98df04e05096`.
Physical working-tree WIP remains separately recorded, without a clean-tree
claim. The checked shared inventory performs one parent Git batch and zero
Worker Git batches. The inherited late-event recorder coverage limit remains.

Actual child PID2508035/start107832799 owned fresh port45647/inode135576702.
The initial state command was submitted immediately through the helper and
returned only after the exact owning listening event, PID/start/group and
socket check. A successful empty probe preceded the successful visible Caesar
window probe and every input. The reviewed route was title → Start new game →
private governor C5952 → Assignment1/Aventine → fresh city, treasury2000/pop0.

The personally viewed **fresh green preview at (328,495)** is batch377652,
PNG SHA-256 `09db2c54685214edf1ce6e7210da9a50d5b569d9127c53c550bf23a42e132f6b`.
The housing panel is selected. Its reviewed contour approximately spans
x301–356/y488–517 above the road; the guard binds path/SHA/batch, pointer,
buttons0, queue0, HWND0x10001 and800×600 canvas. No other terrain point or
red neighbor358505 was pressed.

Exactly one purchase down/up followed at the **same (328,495)**. Public input
scheduled down466554/up467650; actual DispatchMessageA down466596/up467707
both carry lParam0x1ef0148. A finite ordinary250ms hold and a live held-state
probe show buttons1 with unchanged pointer. After release the pointer parked
on panel770540. The personally viewed persistent-plot frame at batch468209,
SHA-256 `0f128304eee24aecefa75b98a57681b43e374639dfd23e216e1d2dfe78eb5979`,
shows the plot remaining after the ghost/pointer moved away and treasury
**1990**, a **10-denarius debit**, with **population0**, April500BC. The
fresh paid plot is established; contour/delivery alone is not the purchase
claim.

The next reviewed sidebar-cancel gesture exposed an inherited run-controller
bug: it sent `rmousedown`, which the public CLI rejected as an unknown input
action. This is the first unexpected original harness error, at12:46:40.652Z.
The helper preserves it and admits no later command. No spelling repair,
second original, input retry, endpoint contact, natural-immigration extension,
occupied-house panel, further housing/road/well loop or snapshot follows.
**Occupancy and population>0 are unproved.** Ten gesture intents include that
failed cancel; only one plot attempt occurred.

Cleanup was known caller SIGTERM of the owned CLI, rather than public quit.
The CLI actually exited0 with both EOFs; both actual desktop Workers have
exit1 and joined terminate promises. The supervised outer driver exited1,
signalnull, close/both EOFs, leakedfalse; the owning tool separately returned1.
Native wrapper PID2508028/start107832795 and the exact CLI identity are absent.
Slot1 is released. There is no runtime trap, deadline, unknown signal or
browser retirement acknowledgement claim.

All114 registered media and four preexisting extras (two dangling links),
108 physical PNG/font inputs and23 files in five Win98 oracle families are
checked before/after. The historical full DLL manifest remains absent;
only its fresh95,744-byte SHAa09aec22f6c813cff5152e929b50b4a2d6a9737319fb3a2204c292fb27ceed8c
is pinned. Missing5892 population149 snapshot/no reconstruction/no150 claim,
5932 separate boardwatch143 UNKNOWN and5908 outer143 UNKNOWN remain unchanged.

The code commit received one immediate strict normal pull/push sequence.
Pull exited2 on foreign `lib/host-imports.js`; push was not attempted. The
local commit is retained without foreign repair, stash, reset, rebase or
alternate publication. Final notes receive an explicit-path local commit;
there is no second network attempt against the known foreign blocker.

The first successful locked build had outer0. A later build's tool returned143
with unknown cause despite successful logged gates; it is retained separately.
The final supervised Node24 locked build exited0 with both EOFs. No CI,
performance, Windows reference, browser parity or general playability claim.
Evidence is sealed with bounded gzip and SHA-256/lengths, result.json last.
