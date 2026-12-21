# Claw destroy notification observation, 2026-12-20

No causal repair is established or committed. One fresh original diagnostic
scope completed the correct normal Quit route with optimized execution still
enabled. This differs from the three earlier failing scopes. The added
observation and its timing have not been isolated, so the success does not
resolve their missing notification or justify a production change.

## Actual observation

The fresh original reached La Roca through Single Player, returned through
Escape / End Game / Yes, and selected main-menu Quit / Yes. Each guest action
was gated on its matching live ACK and personally reviewed named PNG. Six
ordinary Space presses advanced all promotional pages. The last ACK reports
original exit code1, process exited1, stopped, memory released, and no Worker;
the named final screenshot shows the desktop. No quit injection, windowless
exit, guest patch, or counter control was used.

The synchronous API logger recorded the following in the actual owning
instance. All seven retained records report tier1 and guard0.

| Observation | Actual thread | Sync depth | Original return site |
| --- | ---: | ---: | --- |
| DestroyWindow(0x10001) | 1 | 0 | 0x4ac468 |
| PostQuitMessage(0) | 1 | 1 | 0x4ac445 |
| DefWindowProcA(0x10001, WM_DESTROY=2, 0, 0) | 1 | 1 | 0x4ac31b |
| DefWindowProcA(0x10001, WM_NCDESTROY=0x82, 0, 0) | 1 | 1 | 0x4ac31b |
| ExitProcess(1) | 1 | 0 | 0x49a86e |

At actual DestroyWindow entry the row owner is1, procedure0x4ac040,
application object138357584 and virtual table0x4fc3d4. The synchronous
WM_DESTROY fallback and preceding original PostQuitMessage call establish
that this successful scope executed the notification path. They do not
observe its first x86 instruction, nor establish the caller or callback path
of any earlier failure. UOP entry count advances from38,007,830 at DestroyWindow
to38,059,302 at PostQuitMessage, a difference of51,472.

## Observation boundaries

The module is unchanged canonical03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61,
with all163 compiler inputs matching pinned source
a7e44ed1a5b68eead3272336a9207018e21ba293. Browser runtime files were served
from that Git source, excluding all fourteen protected foreign diffs.

One run-local overlay extends the existing lib/guest-rpc.js API forwarding
wrapper with actual-instance getters and a bounded256-record buffer. It was
armed on both Workers only on the final promotional page. DefWindowProcA
was also selected for existing API logging from launch. This is an
instrumented normal-tier success, not an assertion that the observer is
neutral. It can change host-import cost, synchronization, or timing. No
instruction trace, watch, set_count, tier override, or NULL diagnostic was
armed. Before the final press both Workers report tier1/guard0 and NULL
diagnostic count0; all five main hit counters read0.

The existing selected USER causal observer does not cover the internal
wnd_send_message path, so its absence cannot demonstrate missing synchronous
delivery. Existing NULL diagnostics deliberately trap and limit counts;
they were not enabled. The earlier failed original scopes remain failed:
[window ownership](claw-window-owner-quit-20261220.md) and
[prior reduction](claw-normal-quit-cause-20261220.md).

## Stronger negative reduction

A generated guest retained the original WNDPROC784 bytes including its switch
tables, original204-byte filter,41-byte cleanup, and30-byte DestroyWindow
issuer at their original addresses. An authored guest loop performs4,000
SendMessageA calls across paint, key, mouse, and size branches before calling
the original issuer. Unrelated virtual methods use authored stubs with the
original argument cleanup sizes; the complete game object, resource teardown,
and secondary thread are not reproduced.

The canonical module passes with explicit set_uop(1), guard0,8,452 optimized
entries and35,111 blocks: destruction callback once, quit flag2, removed row,
and original issuer's already-requested field1. This is another negative
reduction, not a maintained regression proving a repair. It runs under
Node20.20.2; the actual original runs in Chrome. Seven run-local observer
checks also pass, including forwarding preservation, distinct caller/owner
IDs, inactive behavior, and the256-record bound. No production source changed,
so no code build or maintained regression was added.

## Evidence and closure

Evidence is in scratch/runs/P1-claw-destroy-notification-20261220/:
analysis.json, reviewed-images.json, trace-overlay.patch,
trace-overlay-test.json, exact-reduction-result.json, original byte hashes,
source/module/media proofs, and native receipts. Live matching ACKs were
reviewed in command tool output; the controller retains named commands and
state captures but overwrites its single reply.json. The optional Git-absent
build-info.js error is retained and did not prevent the route. The finish
command closes before an ACK by design; natural-exit.json and closed.json
confirm success, and no command was replayed after closure.

Both supervised runs exited0 without leaks; all29 tracked PIDs are absent,
the task launcher is absent, and the owned Chrome profile is removed. All119
served records verify, all163 compiler inputs still match current main, all
three original media files match, and all fourteen foreign diffs remain
byte-identical. The browser closed at18:16:37.424Z; the reduction and ALL3 scope
finished at18:16:37.794Z. The endpoint is retired. Chrome startup/protocol
bounds remain15000ms; only its child DBUS_SESSION_BUS_ADDRESS was omitted.
No Boat box was created: box ID/state/expiry/stop receipt are all null.
Guest input and read-only game inspection served Windows98 emulator
compatibility engineering. The unresolved failure receives no speculative fix.
