# Populous byte mode readiness 6064 — 2026-12-14

The run-local width error is corrected and qualified. **The single original
still does not qualify New Game selection:** its index remains0 when the
controller finishes its balanced click. The first selection assertion stops
that scope. No repair, further command, second original or extension follows.

This is emulator guest-input compatibility work. Read-only guest inspection
solely learns emulator requirements, with no host-input or security work.
Read with the game note,6060,6048,6016 and6036. Their reports and evidence stay
unchanged. Evidence is `scratch/runs/populous-byte-mode-menu-20261214T6064/`.

## Width audit and correction

The defect belongs to6060's task-local readiness getter, so the maintained
controller remains unchanged. This task's `readiness.cjs` supplies one
validated typed reader to the authored and original bindings. It uses
`guest_read8` for bytes, unsigned DWORD reads for packed state and pointers,
and signed DWORD reads for coordinates/bounds. It validates each scalar's
contiguous guest translation; it never masks an incorrectly typed mode read
or writes/normalizes guest bytes. Authored labels supply their own addresses,
including their separate DWORD pressed storage.

| Guest field | Original VA | Width / interpretation | Checked instruction provenance |
| --- | --- | --- | --- |
| Mode |0x7a22c0|BYTE|0x41f777 loads AL|
| Phase |0x7a22c2|BYTE|0x49a8c5 loads AL|
| Frontend flags |0x7af927|BYTE|0x49ab85 byte test|
| Screen |0x8a8448|DWORD|0x49ab57 loads EAX|
| Selection index |0x8a845c|DWORD|0x49fe46 stores EAX|
| Mouse object's vtable |0x91f754|DWORD|0x4fb945 stores0x54af58 through ESI|
| Software cursor x/y |object+0x20/+0x24|signed DWORDs|0x4fc080 copy;0x4fbec0 signed clamps|
| Bounds xmin/ymin/xmax/ymax |object+0x38/+0x3c/+0x40/+0x44|signed DWORDs|0x4fbec0 signed comparisons|
| Left pressed state |object+0x48|DWORD|0x4fc01a indexed EDX store|
| Post-init status A/B/C |0x7b0324/0x7ae9f8/0x7af920|packed DWORDs, masks1/0x100/0x80000|0x42033d..0x42034e DWORD ORs|

These are16 scalars/55 bytes per schema read. The checked original PE is
SHA256`d2559c8ba5fc47e8c2d7c383cf80c6909c1ede8491cb9d9c75f4e125521ffa18`.
Ten bounded instruction slices total154 bytes, below3KiB. Additional diagnostic
mode/neighbor readbacks are bounded; instruction slices and the6016 helper's
existing byte reads are recorded in `width-audit.json`. Ring state comes from
the compiler-declared DI region, not guessed guest addresses. PE image base,
vtable, actual live consumer and unchanged code bytes authenticate the binding.

Tracked fixtures use literal raw examples67335/198407/328199. In particular,
198407 is `[7,7,3,0]`: mode7 with a nonzero adjacent sentinel and phase3.
Flags0 also has nonzero authored neighboring bytes `[0,154,183,109]`.
Controls retain wrong-low-byte, phase-neighbor, flags, invalid DWORD screen,
vtable, signed coordinate/bounds, packed-state and pressed-DWORD cases.
Wrong low byte, invalid screen/vtable, set flags and nonmenu pixels produce
zero clicks. Existing stale-instance/frame, off/default, foreign-hook/
replacement, exact retirement, caps and pressed-reset controls pass.

## Closed prerequisite

Both the final actual checked-PE CLI gate and original explicitly use
`--live-present`, default service5000, batch/memory/graphics/audio,
cooperative scheduling and audio-render behavior. No frozen tick/rate override
or presenter change occurs. Default CLI publication-zero remains a retained
negative; this task makes no default-publication or ordinary-pacing claim.

Before the original, the final gate closes normally and proves primary
`100,100 → 320,240`, live public TID2, actual GDI publications and in-process
ROIs. Four accepted frames each preserve raw198407 and both neighbor arrays.
The old DWORD predicate is false and the corrected predicate true on each
**same accepted real WASM frame**. Ordinary Renderer methods deliver a single
`(0,-97)` relative gesture; the actual DI consumer commits `(320,143)` before
down, consumes down before up, resets pressed state, selects1 and publishes a
black next frame. Final records are exactly`(4,-97),(12,128),(12,0)`, ring3/3,
buttons0, empty host queue/keys. Both actual Workers exit and their terminate
joins fulfill. Hooks retire exactly. Named menu/next-frame PNGs were reviewed.
Only after the awaited closed-gate review passes is the original admitted.

A final input-disabled OFF/ON/default run includes the typed source-field
case and proves equal entire512MiB memory hashes, all captured main/thread
GPRs/EIP/EFLAGS, API counts and service-clock value. This is authored equality.
Node24 PATH-locked full build, focused controls and LoadPE caller gate pass
before both local code commits.5856 real-menu positive and Loading/world/
shifted negatives, prior evidence seals, six output collisions/spawns0,
positive output closure and two recorder-environment omission controls pass.

The first staged authored gate closes normally but its nested old-controller
comparison stops at the controller's foreign-hook guard. Its unused admission
record is retained and explicitly insufficient. The final gate instead counts
the old/correct predicates directly from each accepted state, without nesting
hooks. That correction receives a fresh build, local commit, canonical compile,
equality run and final closed gate before any original. No original is used
to develop or repair the getter.

## One original: input consumed, selection not established

Original PID/start`2720998/108717173`, owned port38627/socket inode136389985,
runs15:12:12.573–15:12:24.424 UTC. Exact OWN stdout READY, parent PID/start and
socket custody precede all76 read-only snapshot commands. No command follows
the first failure. Fixed inner bounds are300+30 seconds; the outer native
scope is independently bounded300+30. No public quit is sent because the
selection assertion fails first.

At publication16 the actual current MAIN MENU matches all three ROIs with
mode BYTE7/raw198407, phase3, screen0, flags0, post-init status set and cursor
`(320,240)`. The real mouse consumer is public TID3/internal slot2, entry
0x4fb9e0, parameter0x91f754. Publication18 observes consumed motion and
cursor`(320,143)` before down. Publication20 observes consumed down and
DWORD pressed1 before up. Publication21 observes consumed up, pressed0,
ring3/3, buttons0 and empty queues/keys. There is exactly one relative gesture
and one balanced click; candidate inspections12 and matched callbacks3 stay
within64/8. All accepted frames retain `[7,7,3,0]` and the old predicate false.

However, selection index and screen remain0. The final accepted ROI differs,
but the personally reviewed PNG still shows the MAIN MENU with cursor/tooltip
changes. **An ROI change alone is not a new frontend.** The assertion
`New Game selection index: 0 !== 1` is the first runtime harness failure.
No delay, postfailure command, input repair, repeated click, replay, extension,
second original or stale endpoint reuse occurs. Selection and subsequent
frontend remain unqualified; timing/callback cause is UNKNOWN. This establishes
neither a missing menu nor an emulator clock/input/API defect.

The CLI receives known caller cancellation after that assertion, exits0 with
`terminated: caller cancellation`; the outer launcher exits1. Both output
streams reach EOF, signals are null and native receipts report no leaks.
This is **not normal public-quit success**. All four actual original Workers
have observed exit1 and fulfilled terminate joins; every controller/API/factory/
loader/instantiate hook retires exactly. All13 native scopes'26 exact root/
receiver identities and26 tracked PID observations are absent; owned weighted
slots are released. Cleanup proves native process-exit memory lifetime,
without claiming a browser Stop ACK.

## Identity, publication and limits

Code commits are LOCAL`2a8c9710fe2ba2c0778427bd82417e3d31f4e416` and
`65e343d7e653425d7e80ca44ae35cbb36d48faa6`. Final execution uses the latter's
immutable committed-main source,7,899 Git pins, fresh canonical compiler and
module SHA256`abc0e0bf8c2ae58e280703c3e775aee9cd3141d98892779a73cb98df04e05096`,
2,842,110 bytes. The separately tested physical build contains foreign WIP;
no clean physical-module claim is made. One parent checked Git inventory and
zero Worker Git batches, actual host consumption and112 physical PNG/font/
helper pins are checked. All385 archive payloads/extras0/archive SHA1
`abf9dcba52eac145ae5a893565ec0061c88b6210` and23 Windows98 oracles stay
unchanged; writable VFS state stays private.

The sole immediate strict-SSH normal pull exits2 on foreign
`lib/host-imports.js`, and push is not attempted. The correction and review
companion remain local under the explicit one-attempt limit. There is no
foreign repair, stash, reset, rebase or alternate publication.

Two late empty original ledgers and four inherited raw MEMM/cache exclusions
remain limits. Historical5880 remains unqualified. Prior6048's UNKNOWN
SIGTERM watcher is untouched and not retried. Observer/readback host cost,
CI/performance/Windows/browser/audio correctness, ordinary pacing equivalence
and gameplay remain unqualified. All foreign, parked/frozen/rejected scopes,
physicalzzz1a/zzz2 and `/tmp/tls5624-board-read.txt` are untouched. No agents,
workers, Python, Wine, Telegram, Chrome, remote execution, deployment or Caesar
run occurs. Remote box ID/state/expiry/create/delete/stop receipt/watchdog are
all null. SHA/length seals and bounded gzip recovery retain evidence with
`result.json` written last. Only6064 ownership is released; this worker stops.
