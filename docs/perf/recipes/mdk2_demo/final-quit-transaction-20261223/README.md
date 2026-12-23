# MDK2 final Quit caller recovery, 2026-12-23

**Caller controls pass; the only native scope fails before boot because the
outer tool session's stdin is closed.** No new original gameplay, final dialog,
Quit, retirement or successful separate finish is claimed. See the
[finding](../../../../re-notes/mdk2-final-quit-transaction-20261223.md).
Evidence: `scratch/runs/P1-mdk2-final-quit-transaction-20261223/`.
That scope and all earlier failed scopes are permanently closed. This task
does not launch a replacement or contact a closed endpoint.

## Correct ordinary route

Read-only pinned original scripts establish that Escape falling-edge dispatch
uses the **current control scheme**, not the stale `menu.current` name alone.
`level0.lua:85` calls `Level.Cancel` under title; lines27–49 require freeze nil
and open exitconfirm regardless of prior showmenu. Do not send Pause.Cancel:
original menu.lua21 chooses game. Do not cite Alt+F4's OnF4 as Escape evidence.

`final-transaction.cjs` intentionally accepts showmenu1 only for **Escape**
when startscreen/title, no pending/freeze, load0 and idle [0,9) agree. New Game
Enter retains showmenu0 and selected0. This source-based distinction addresses
the retained stale Pause condition without waiving loading or freshness.

The actual browser wrapper calls the module through `finalTransaction(q)`:
host lifecycle first, guarded worker menu read, native capture, fresh menu
read, immediately balanced ordinary key. Every read must be current within
1000ms; every operation remains inside the30-second deadline and original
7500ms evaluation limit. Capture crossing into another attract cannot authorize
the key. The independent1500ms release timer is armed before key-down; normal
hold is400ms and release is also awaited in finally. It changes no guest clock.

The `transaction` command modes are:

| Mode | Preconditions and effect |
| --- | --- |
| `canceltitle`, key Enter | Start from a reviewed active original exitconfirm; Escape cancels, title is observed/captured/rechecked, Enter selects New Game. |
| `title`, key Escape | Observe loading to completed title, capture/recheck the Escape-specific predicate, then open exitconfirm. |
| `returntitle`, key Escape | Require loaded `l1`/game/no pending/nil playdemo; ordinary Escape returns toward title and the same transaction continues to the final title Escape. |
| `finalyes` action | After personal review of actual selected Yes, require current active native exitconfirm/highlight0, capture and recheck, latch host-only and send Enter. |

The first three modes can return captured dialogs for personal review; they
do not issue final Yes automatically. A fixture is never a substitute for the
actual final confirmation image. This attempt never reached that review.

The menu reader's new read-only fields derive from the original EXE:
registration4354d0 → mdkMenuSetHighlighted43c3a0 →412c30; active-menu setter
412c00 stores4b6ee0, and412c30 stores the zero-based highlight at menu+8.
Lua userdata accessor442920 reads tag0's intern+14 native pointer. Original
menu.lua creates exitconfirm's Yes item first. Require active pointer equal to
the exitconfirm pointer, current exitconfirm, startscreen/menu/showmenu1,
no pending/freeze, load0 and highlight0. That reader extension is statically
derived here; its guard is fixture-controlled, not freshly validated against a live game.

After accepted final Yes, `retirement-caller.cjs` prevents all guest reads
through promos and retirement. Keep all13 host-only controls. Completion still
requires stopped/nonrunning/ExitProcess0, guest and render retired, memory
released, absent main Worker, zero attached Workers, no error/pin, and unforced
retirement. Only then request separate `client.finish()` and require actual
queue/native/client/Chrome joins and EOF/gzip/fsync. Absence cannot create a join.

## Proof and exact caller recovery

The run retains its exact `original/browser.cjs`, menu/stage/player readers,
native owner, client, preload, authentication/source setup and PNG helper.
`runtime-caller-pins.json` freezes admitted bytes. The browser and transaction
module remain unchanged after admission. The published file-backed capture
helper is byte-identical to the previous published helper; no capture ran.
Keep the selected caller inputs, not a source-tree/media snapshot.

The two patches beside this recipe describe browser/menu-reader changes
relative to the retained predecessor
`P1-mdk2-host-finish-current-20261223/original-transaction/`.
`caller-recovery.json` supplies before/after hashes. The retained current
browser is the authoritative unique run input. Never apply recovery to a
closed transport or reuse its endpoints.

For **offline caller proof only**, place the retained current browser beside
this recipe's five JavaScript/JSON helper inputs, then run:

```sh
node prove-final.cjs
node prove-caller.cjs
```

These are recipe controls with injected transports, not discovered emulator
regression tests or live runtime acceptance. `prove-final.cjs` extracts and
executes actual `handle`, `finalTransaction`, `workerRead` and `armRelease`.
Its18 cases cover retained loading→stale Pause, strict Enter, capture/10-second
attract transition, stale/failed observations, native active/selection checks,
retirement, deadline, hold failure and independent release on delayed DOWN.
The13 caller cases keep host retirement requirements unchanged.

`retained-title-sequence.json` contains two exact old rows and full-file
SHA/indices/143-row provenance. The proof reads this local fixture; tracked
helpers do not read scratch runs. The initially executed run-dependent proof
is retained as `original/prove-final-launch.cjs`, matching its original pin;
`proof-recovery.json` explains the post-closure fixture-path refactor.
Old failure files remain immutable.

## Admission, failure and remaining route

Revalidate current named ROOT grant, exact guardian/roster/expiry, actual
predecessor terminal/physical closure, RAM2.5GB/disk6GB and all four leases
before any future separately authorized original. Authenticate all29 original
rows and all188 compiler reads/165 facts against current published main;
reuse the canonical module by reference only if those still match. This run
admitted17fb75c2f and canonical2d63a97a… but never compiled it in Chrome.

Keep2400s+20 cleanup,15s startup/120s launch/30s helper/7500ms evaluation/
160000ms ACK,1MiB reply/8MiB log/650 commands/256MiB output; default Medium,
Workers/512MiB/640×480/64MiB Device and original clocks/audio/render. Take heavy
and all3 weighted emulator leases. The guardian must outlast the bound.

The task's one native scope started15:08:01.845Z. The outer tool invocation
omitted `tty:true`; write_stdin refused before delivering boot. A session ID
does not establish writable stdin. The inherited client reached EOF and joined0;
no boot command, Chrome or guest existed. Correct the outer interactive
transport before a future authorized attempt; do not retry this failed scope.
Explicit authored cancellation closed the exact owned stage without endpoint
contact. Scope ended15:08:39.922Z: native1, controller1, client0, queue false,
quit ACK false/completion UNKNOWN; both controller pipes EOF/gzip/fsync.
Chrome/guest/host retirement joins are null. Four known PIDs, two process
groups, owned TMP and four leases independently close. Guardian stays live.

Fresh tutorial/grenade/platform, two advancing nonzero audio observations,
original Pause/Quit/Yes attract reload, loaded-title Escape, personally reviewed
final Yes, promos/ExitProcess, natural memory/Worker retirement and separate
queue finish remain required. Follow the
[previous earned route](../host-finish-current-20261223/README.md) as knowledge,
not current completion evidence. No second original, timing retry loop, state
write, guessed sleep, asset change, clock override or endpoint reuse is allowed
in this closed task. No CPU/speed/perf qualification or FULL build is claimed.

Publish only own paths and preserve foreign WIP. Result metadata is last after
publication/evidence checks. No box was created: id/state/expiry/stopReceipt null.
