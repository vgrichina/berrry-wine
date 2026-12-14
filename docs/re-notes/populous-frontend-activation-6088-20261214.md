# Populous frontend activation 6088 — 2026-12-14

The producer-type2 to frontend-type1 bridge is resolved. An independently
authored, checked PE now exercises the frontend activation contract rather
than equating released physical input with `index == 1`. Both literal
callback branches pass, including screen2 with the dispatcher index unchanged.
This is emulator guest-input compatibility work: read-only guest inspection
only establishes required emulator behavior, never real-user capture.

Read with [6080](populous-activation-cause-6080-20261214.md),
[6064](populous-byte-mode-menu-6064-20261214.md),
[6060](populous-live-menu-6060-20261214.md), and
[6036](populous-idle-transition-6036-20261214.md).
The new test is [test-populous-frontend-activation-6088.cjs](../../test/test-populous-frontend-activation-6088.cjs).
Evidence belongs only to
`scratch/runs/populous-frontend-activation-20261214T6088/`.

## Bounded normalization bridge

Four read-only PE ranges total832 bytes, below12 ranges/3KiB. Their exact
bytes, file offsets, SHA256 and bounded decodes are in `bridge-ranges.json`
and the four named text receipts. The software EXE remains SHA256
`d2559c8ba5fc47e8c2d7c383cf80c6909c1ede8491cb9d9c75f4e125521ffa18`.

| Range | Bytes | Boundary established |
| --- | ---: | --- |
|0x4f6830|272| Dispatch-record builder and five-entry type table |
|0x4f97e0|128| Bounded PeekMessage/TranslateMessage/DispatchMessage prelude |
|0x4fb3a0|320| Enqueue copies DWORD+DWORD+WORD, preserving all10 bytes |
|0x4fb4dc|112| Dequeue copies the same10 bytes unchanged |

Queue object0x91f738 is shared by producer enqueue and dispatch dequeue.
The latter is called from0x4f6830 with `(1, &localRecord)`.
The raw type byte is decremented for the jump table; rawtype2 selects
DWORD0x4f6918, whose literal target is0x4f68a0. This writes output byte0=1,
raw byte2 to output byte1 (code), zero-extended raw byte3 to output WORD2
(state), raw WORD4/WORD6 to output DWORD4 (coordinates), and raw byte1 to
output DWORD8 (source). Producer type2 therefore reaches the frontend's
consumer type1 arm; the queue itself does not change the type.
The message prelude is not this normalizer. Decoding after return into the
table/padding is excluded from instruction interpretation; the table row is
checked as data. No additional original ranges or original execution were
used to resolve this bridge.

## Independent executable contract

The new PE is authored x86 assembled with `MiniPe`, loaded through checked
`load_pe`, and executed on actual initialized public TIDs1–16. It contains
separate producer, ten-byte queue, normalization, frontend poll, mouse-state,
dynamic text measurement/hit latch, action dispatch, indirect tile callback,
callback return and next-draw boundaries. The host supplies no guest state
changes after loading this authored PE. It does not import game code.

The producer enqueues code0xf0 with down/up state. The frontend separately
drains records and maintains held mask1. Motion updates the copied cursor
and latch0x20 before drawing; activation requires that latch, held mask0x5,
hover, an enabled type5 tile and its stored hit. It consumes mask0x5, creates
action1, and invokes the tile's callback pointer with the tile argument.
The callback-entry receipt authenticates that argument and its return PC.

The synthetic tile models actual tile0x556780's layout: signed WORD bounds
at+4/+6/+8/+10, hit DWORD+12 and callback pointer+40. Bounds are recomputed
from an authored text-advance array on every draw; the controller ROI is
never a hit rectangle. Default width144 gives left248/right392 and top129/
bottom153 at640x480. A second metric array gives width60. Literal boundary
controls require `left < x && x <= right && top < y && y <= bottom`.
These are synthetic metrics, not invented live original rectangle values.

The two positive branch expectations are literal:

| Flag BYTE bit0x40 at callback | Screen DWORD | Dispatcher index DWORD |
| --- | ---: | --- |
| clear |2| unchanged, including a nonzero0x123400 control |
| set |20|2 |

Screen20 is pending dispatcher progress; it is not qualified gameplay or a
completed destination callback. The authored next draw is only the finite
fixture's next draw. Index1 alone, consumed-up alone, and changed hover pixels
are insufficient activation evidence.

The22 cases include both flag branches, unchanged nonzero index, oldindex1
without activation, wrong raw and normalized types, down/up coalesced before
frontend poll, stale latch, not-ready, wrong mode/phase/flags, disabled tile,
wrong tile type, capture, strict left/top, inclusive right/bottom, outside
right/bottom and different text metrics. Each runs on all16 TIDs. Positive
cases assert one callback before up, exactly one return, balanced release,
two consumed queue records, action1 and no repeat activation. BYTE mode,
phase and flags are read at their actual widths; their nonzero adjacent
bytes remain unchanged. Screen and index use DWORD reads/writes.

Eight one-shot diagnostic sites retain bounded read-only receipts. Positive
order is poll, initial inactive activation check, normalization, mouse,
type5 dispatch, callback entry, callback return, next draw. Each receipt
captures actual TID/PC, stack source/argument, flag, action, mask and screen/
index. The first activation receipt precedes down; it is not falsely labeled
as the later successful action. Callback entry/return provide that evidence.
These probes are not an original runtime frontend receipt.

Disabled input OFF/ON/default runs compare all16 register banks, API counts,
ordinary production service clock and SHA256 of the entire512MiB memory.
All three are equal after retirement. Retirement zeros all eight owned
diagnostic slots, clears counts/mask and restores the exact owned import
hook. The observer never modifies guest memory/registers, invokes guest
functions, changes an API implementation or overrides the clock.

## Validation and original boundary

`contract-final-typed` passed all22×16 cases and disabled-input equivalence;
its module SHA256 is
`03c8064e52a49fa96a939825ea9cbfafcf31c344cc96c06c1bf0639314babf8a`.
The flocked full build passed, as did `tools/check-load-pe-callers.js` and
the existing6048 controller unit suite. Native receipts preserve actual
outer close, both EOFs and no leaked owned process scope. No emulator/API/
controller production code changed. This does not claim a clean module,
CI, performance, Windows reference behavior, browser, audio or playability.

The first authored run exposed retained count-slot bytes in whole-memory
equality. The next passed but review found empty observer receipts: replacing
an import after instantiation had not rebound the actual import. A stable
forwarder installed before instantiation fixed that. A subsequent run
exposed an incorrect expected order and an interior instruction that was not
an executed block entry. A separate authored type5 dispatch function supplies
the valid entry. All failed runs and native closures remain retained; none
is promoted to the final gate. The first offline oracle audit assumed an
optional length property; the corrected audit checks every SHA and available
length. `first-failures.json` identifies these authoring failures.

The6080 manifest was freshly verified:64 SHA/length entries, four bounded
gzip recoveries. Its retained6064 audit covers322 entries/51 bounded gzip
recoveries and7,899 committed Git blobs. Current385 media hashes, archive
SHA1 `abf9dcba52eac145ae5a893565ec0061c88b6210`, extras0,112 physical pins and
23 unchanged Win98 oracle pins passed this task's fresh review. Historical
6064 balanced physical delivery remains evidence of physical delivery only;
its cancellation and missing frontend receipts remain UNKNOWN activation.

No fresh original has been admitted at this code commit. The contract test
is finite authored frontend execution, not a new physical DirectInput/CLI
qualification. Any permitted fresh original still requires immutable local
committed main source/module/served/runtime pins, current recorder env,
unique owned ready port, all-or-none resource admission, the unchanged6064
physical staging, at most eight actual frontend receipts, a finite wait after
release/index0, public quit and full process/Worker closure. Its final
admission/publication outcome is recorded in this run's `result.json`.
No late activation or emulator API defect follows from an absent callback.

Only the two new tracked files and this run are owned. Foreign changes,
physicalzzz1a/zzz2, historical runs, all rejected/parked scopes and their
exact cleanup paths remain untouched, including `/tmp/tls5624-board-read.txt`.
No agents/workers, Python, Wine, Telegram, Chrome, remote box or deployment
were used. Box ID/state/expiry/create/delete/stop receipt/watchdog are null.
