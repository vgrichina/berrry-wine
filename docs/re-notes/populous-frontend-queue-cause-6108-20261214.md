# Populous frontend queue cause 6108 — 2026-12-14

**The concrete gap is the release predicate:** physical DirectInput down
consumption does not establish frontend activation consumption. The retained
original entered the real frontend poll with two records queued, after up had
been issued. Its first dequeued record is authenticated down. The code can
consume down and up in that poll before checking activation, losing the held
bit. This is the smallest supported explanation, **not a proven executed
second-record/up diagnosis**: neither that record nor the post-poll mask/check
was retained. Original New Game activation remains UNKNOWN; no emulator API
implementation defect is established.

This is emulator guest-input compatibility. Read-only guest inspection only
learns required behavior, never real-user capture. No original, emulator,
WASM, game, browser, input, replay or synthetic PE was executed in6108.
Only this new note and `scratch/runs/populous-frontend-queue-cause-20261214T6108/`
are owned. Read with [6088](populous-frontend-activation-6088-20261214.md),
[6080](populous-activation-cause-6080-20261214.md),
[6064](populous-byte-mode-menu-6064-20261214.md) and
[the game note](populous-the-beginning-demo.md). The historical game note's
batch-duration advice is not the delivery contract proposed here.

## Sealed identity and provenance

`retained-audit.json` freshly verifies6088's265 SHA256/length entries and all51
gzip recoveries, each bounded to64MiB. Its manifest is42,378 bytes, SHA256
`871709bc49da5e78e2e0ebc81746fa86ed83c366b5fc4bf0f32c81d71d154cdd`;
its final result is4,338 bytes, SHA256
`7a76d84867df498ed4adb89bd56a4d301fc2422c60200d5469197e917acca6f0`.
The64-entry6080 and322-entry6064 hash/length chains also verify.
All7,905 Git blobs verify at local canonical main
`57ee3c4d9220d6755e4aae2f1d3b81073c019027`, and the retained2,842,110-byte
module recovers as SHA256
`abc0e0bf8c2ae58e280703c3e775aee9cd3141d98892779a73cb98df04e05096`.
Current385 media payloads, extras0, archive SHA1
`abf9dcba52eac145ae5a893565ec0061c88b6210`,112 physical pins and23 Win98
oracle identities match. This does not certify the current physical module.

6088's final result owns authoring commit
`34c6fb85e406954923f8e36be03c0458a38397db` (15:53:20Z); its note/source said
no original at that code commit. Git proves57ee (15:54:43Z) is its immediate
child. The later original ran15:57:07.461–15:57:27.337Z against57ee andabc0,
not against an invented post-run code commit. The earlier physical authored
gate module was instead SHA256
`03c8064e52a49fa96a939825ea9cbfafcf31c344cc96c06c1bf0639314babf8a`.
The authoring commit, later tested canonical commit, and final report ownership
are separate facts; the final result does not retroactively date the original.

The retained runtime review records parentGit1/workerGit0, five inventories,
main306 rows and two desktop14-row ledgers. The two late named-event service
ledgers are empty and remain a source-consumption limitation. CLI/outer exit0,
actual close/both EOFs, public quit, four actual Worker exits plus terminate
joins and exact retirement remain healthy closure, not activation evidence.
The owner's personal view of accepted3 is retained as owner-provided review:
SAME MAIN MENU, white NEW GAME and current cursor; no next interactive
frontend.6108 does not relabel an ROI change or white text as activation.

## Bounded bytes, instructions and data

New PE expansion is **three ranges/840 bytes**, below12 ranges/3KiB.
`pe-ranges.json` stores exact bytes, file offsets, hashes and decode lengths;
`static.cjs` only reads the authenticated software EXE, SHA256
`d2559c8ba5fc47e8c2d7c383cf80c6909c1ede8491cb9d9c75f4e125521ffa18`.
All addresses here are guest VAs, not emulator memory region bases.

| New range | Bytes | Interpretation |
| --- | ---: | --- |
|0x49a8c0|768|Frontend instructions: phase/ready, poll call/return, copied cursor, movement latch, activation call; final incomplete instruction excluded|
|0x4f67f8|24|Poll loop tail, return, then alignment NOP; no jump table interpreted as instructions|
|0x4f6930|48|Queue-count accessor is only MOV EAX,[0x91f74c]; RET through0x4f6935. Remaining padding/next-function bytes unused|

6080's retained exact mouse/poll/action/text/dispatcher bytes and6088's
normalization/enqueue/dequeue bytes were read before expanding. Tables at
0x4f6810/0x4f681c,0x4f6914,0x49d914/0x49d92c,0x49db94 and0x568810 are
**table data**, not instructions. Old decoder lines crossing them are excluded.
In particular0x568814 holds mouse callback0x49ba40;0x568820 is zero, so the
fallback mouse call at0x4f67c2 is the real route. No block-entry diagnostic
is treated as an interior instruction execution or a completed return.

## What the actual frontend requires

The10-byte raw record is BYTE type/source/code/state, signed coordinate WORDs
at+4/+6, then two opaque bytes. Actual raw
`02 00 f0 01 40 01 8f 00 00 00` means type2, source0, code0xf0,
state1, coordinates320/143. Normalization maps type2 to dispatch type1;
code remains0xf0; state is zero-extended into a WORD; coordinates are packed
in a DWORD, and source becomes a separate DWORD. Source0 is not button-up:
state1 is down. The fallback call converts state using unsigned WORD>=1 to
boolean1, signs the x WORD and obtains y from the packed high WORD. The
observed four DWORD arguments `(0xf0,1,320,143)` therefore match the record.
The fifth fallback argument is poll user-data0; it is not raw source.

Actual mouse0x49ba40 calls its timer helper before testing code. For0xf0,
0x49bab6 tests DWORD state; nonzero reaches0x49babe and ORs held bit0x1.
Zero reaches branch target0x49baf1 and clears bit0x1. Down additionally
classifies elapsed-time double-click bit0x2; the frontend clears that bit
before polling.0xf1 sets/clears bit0x4;0xf2 sets/clears bit0x8. The required
mask0x5 means **any bit in {0x1,0x4}**, not mask==5 or both buttons down.

The actual sampled mask112 is0x70 =0x10|0x20|0x40, so `(mask & 5)==0` at
all three recorded entries. It contains neither left nor right held state.
0x10 is coordinate-change state (set at0x49ab36, cleared on unchanged
coordinates at0x49a991);0x20 is the latched hit/activation permission set at
0x49ab50 when motion is flagged, also set by menu initialization. The bounded
slices do not assign0x40's broader purpose; it cannot satisfy test0x5.
Mask0x70 is sampled **before the mouse body writes held state**. It is not
evidence that down failed to set bit0x1, or that0x70 survived the whole poll.

The screen loop's branch target0x49d487 tests low BYTE bit0x20, then0x49d494
low BYTE mask0x5 and0x49d4a1 hover-any DWORD. Enabled tiles have flags bit0
clear. For the actual type5 entry at0x5580b8, tile pointer0x556780, target
0x49d506 checks tile hit DWORD+12, chooses action DWORD1 for left held (3
otherwise), clears DWORD mask0x5 and calls0x49d960(entry). The type5 table
arm0x49d996 requires action1, then invokes tile+40 with the tile pointer.
Capture DWORD0x8a8454 controls hit generation: text hit requires capture0
and latch0x20; it is not a new unconditional capture check inserted into
that type5 arm. Actual sampled tile flags0/capture0/hit1, signed WORD bounds
255/385/129/157, cursor320/143 and callback0x428c60 satisfy sampled geometry.
Those prerequisites alone do not prove later held-state/action consumption.

Mode0x7a22c0, phase0x7a22c2, debug flags0x7af927 and callback branch flag
0x7a9069 remain BYTE reads. Queue count0x91f74c, held mask0x8a8564, hover,
action, capture, screen0x8a8448 and index0x8a845c are DWORDs; bounds are signed
WORDs. The callback flag sampled3 at poll is not an authenticated callback-entry
flag. Debug flags, source, state and held mask are distinct fields.

## Drain order and retained chronology

The real frontend0x49a91d calls0x4f66a0(table0x568810, limit0, userData0).
After its message prelude the poll reads queue count via0x4f6930. With limit0
it captures **N=current count**, saves that budget in EBP and drains exactly
N records through0x4f6830. The loop tail0x4f67f8 returns to0x4f66d9 while
EBX remains. It does not activate between these mouse callbacks. Records
arriving after the count snapshot are not automatically included; “drain all”
here means all records in that captured budget, not an unbounded until-empty
loop. Queue2 at function entry precedes that accessor and the message prelude;
the actual returned budget was not recorded.

Only after poll returns to0x49a922 does the main frontend obtain/copy cursor
coordinates and update motion state.0x49ab5d then calls0x49d330(screen), whose
activation check is later. Thus an f0 down followed by f0 up **within that
budget** can set1, clear1, then fail test0x5 despite a valid hit and released
physical input. This is a guest-code consequence, not evidence of an emulator
API defect or a requirement to activate on release.

`analysis.json` derives these first changed observations from the sealed453
samples. Times below are host snapshot observations, not instruction or exact
injection times. Sequence labels are renderer publications, not frontend cycles.

| Host observation UTC15:57:17 | Publication | Evidence / controller decision |
| --- | ---: | --- |
|.505|13|Relative(0,-97) issued; no completed DI record yet|
|.528|14|Motion handler receipt/current320,143|
|.617|15|Accepted moving frame verifies motion/current cursor before issuing down|
|.640|16|Completed down DI receipt; object pressed DWORD1|
|.740|17|Accepted pressed frame verifies physical down, issues up; frontend rows still empty|
|Between .740 and .801 observations|18|TID1 poll→normalizer→mouse-entry receipts, queue2→1→1; no per-receipt timestamp|
|.801|19|Completed up DI receipt; object pressed0/ring3/3/buttons0/empty host queue+keys; controller done; all three frontend rows first visible|

The DI consumer is actual publicTID3/internal slot2, entry0x4fb9e0,
object0x91f754. Handler exits return0x4fbb90 with completed single records:
`(offset4,-97,timestamp2152041,sequence0)`,
`(offset12,128,timestamp2272369,sequence1)`,
`(offset12,0,timestamp2420466,sequence2)`. These timestamp integers remain
in the DI record's domain; they are not converted into frontend timing or hold
latency. The accepted boundary frames remain13/15/17/19; earlier observation
at14/16 does not change those accepted publications.

The frontend actor is actual publicTID1. Poll entry ESP0x74ffe80 has real
stack return0x49a922 and table argument0x568810. Normalizer0x4f68a0 is an
internal branch entry, not a call: its observer's `source`0x568810 is stack
workspace, **not a caller PC**. Its raw10 bytes come from ESP+4. Mouse entry
ESP0x74ffe4c has actual return0x4f67c4 and the four recorded DWORD arguments.
The entry counter is disabled immediately after its first hit; later down/up
calls cannot be recovered from its absence. Action/type5/callback probes have
no receipt, which does not prove nonexecution or independently certify their
coverage as actual executed block entries.

Proven: up was issued before this frontend poll; two records were queued and
one was authenticated down. DI motion updates coordinates without using this
button enqueue path. **Supported inference:** the other queued record was up,
so both edges awaited one frontend cycle. **Still missing:** that second
record's raw bytes/order, the accessor's captured budget, completed mouse-up
return, completed poll return and actual activation-check mask. Queue occupancy
is not record identity; a message-prelude/other producer/concurrent change
cannot be excluded from this evidence. Accordingly6108 resolves the predicate
and drain-order gap without declaring the actual second-record path proven.

The finite10,010ms post-init/9,444ms after DONE wait was not cancelled at index0.
Final mode2/flags16/screen20/index10 has no authenticated callback association
and could be idle/rolling-demo progress. There is no late-activation or next
interactive destination claim.6064's balanced delivery, its immediate-cancellation
limit,5880 unqualified status and all other historical UNKNOWNs are unchanged.

## Smallest corrected authored gate and delivery predicate

6088's existing22×16 gate already contains a coalesced-down/up negative. Its
positive authoring explicitly queues down, calls poll/activation, **then**
queues up. Its producer only queues physical state; its mouse routine sets/
clears held and its poll activates after draining. Therefore its stepwise
positive can pass while a controller that releases on physical DI receipt
coalesces both records into the real poll. This is a **supported scheduling
contract mismatch**, not a discovery that the gate omitted the negative.
Its drain loop is until-empty, whereas the real loop snapshots count; that
model difference matters for arrivals during polling, and must be corrected
before using it to qualify that schedule. No current test/fixture is edited.

The next separately authorized authored task should preserve the current typed
readiness, staging and balanced-delivery cases, and add this smallest gate:

1. Independent DI producer consumes down and queues it, while frontend polling
   is withheld. A physical-down receipt alone must leave release authorization
   false. As a negative, up admitted here produces two queue records; one
   snapshot-count poll handles down then up, ends with mask&5 zero and zero
   callback, despite correct cursor/hit and balanced DI.
2. In the corrected path the same controller holds release authorization false
   until actual frontend activation consumption. Poll captures N=1, handles
   down, reaches the real-equivalent activation check with mask&1 nonzero,
   latch0x20/hover/enabled type5/hit and capture history valid, consumes action1,
   invokes the tile callback once and returns. **Only then authorize ordinary
   up**, followed by DI-up and frontend-up return/neutral-state receipts. Do
   not infer held state from a post-consumption mask: action clears mask0x5.
3. Add a single concurrent-arrival control: enqueue up after N is captured;
   that poll must not extend its budget to include up. Keep the existing
   both-before-poll negative and both literal callback branches. This tests
   snapshot semantics without a hold-duration matrix or fixed extra delay.

Concrete release predicate for an active gesture/cycle is authenticated
frontend type5/action1 consumption and callback entry/return for that same
queued down and tile. Merely seeing mask&1 at mouse entry/return is an
intermediate receipt, not activation consumption. The strongest small gate
waits for the authenticated callback return before ordinary up; an activation
check alone may authorize release only after it has consumed action1, with
subsequent callback/return still required for success. Timeout is failure/
UNKNOWN with bounded neutral cleanup, never success, reclick or longer hold.

Success joins balanced physical delivery **and** authenticated New Game
callback/return **and** branch-correct state, sampled flag at callback entry:
bit0x40 clear → screen2/index unchanged from entry; bit0x40 set → screen20/
index2. Screen20 is pending dispatch, not a qualified interactive destination.
A fresh destination publication must separately authenticate current controls
and reviewed pixels. Index1, object pressed1, DI ring empty, controller DONE,
changed ROI, white text and final screen20/index10 cannot replace these joins.
No production/controller/API repair is proposed from absent execution receipts.

## Minimal next read-only receipt plan, only under new authorization

Eight actual code sites suffice; this is a specification, not authorization
or an armed observer. Retain repeated ordered records (bounded per gesture),
not first-hit-only poll/normalize/mouse receipts. Associate every record with
actual publicTID1, scope/instance, cycle ordinal, publication, monotonic observer
sequence/time, PC, ESP, validated code bytes and the correct stack layout.

| Site | Purpose / essential fields |
| --- | --- |
|0x4f66a0 function entry|Authenticate caller0x49a922; DWORD table/limit/userData; queue count and active poll stack; start cycle|
|0x4f68a0 branch entry|Each type2 raw10-byte record from ESP+4, ESI normalized-output pointer, queue remaining; label stack workspace correctly|
|0x4f67c4 real fallback mouse-call return|Each completed mouse code/state/x/y/userData from stack before ADD ESP, mask DWORD after body, queue count; correlate with that cycle's raw record and callback-table target|
|0x49a922 real poll-call return|EAX actual drained count, same poll stack/arguments, remaining queue and resulting held mask; do not mistake it for entry|
|0x49d487 branch target|Actual pre-check mask/latch, hover/action/capture, screen/index, copied cursor; associate with completed poll; preserve subsequent outcome rather than predicting it|
|0x49d996 type5 branch target|Action1, ECX entry type5/pointer, tile flags/bounds/hit/callback, mask after consumption; associated activation cycle|
|0x428c60 callback entry|Stack return0x49d9aa, tile0x556780, caller-of-dispatch0x49d53e and entry pointer; BYTE branch flag and DWORD index-at-entry|
|0x49d9aa real tile-callback return|Same stack tile and dispatch chain, preserved entry flag; exact screen/index branch result and callback completion|

The common return0x49d9aa is after the whole New Game callback, avoiding two
additional branch-specific probes. At that return stack top is tile argument,
not a return PC; authenticate the saved dispatch return one DWORD above it.
Record code/source/state widths and both pre/post states. If normalized calls
use a different table arm, it remains UNKNOWN for this fallback-only plan.
No per-instruction EIP is inferred from sampled interiors. To prove second
queued identity specifically, repeated normalize and completed mouse returns
must show state1 then state0 within one completed poll; missing/overflowed
records leave that claim UNKNOWN. Next-publication review is separate from
these eight guest sites and does not add another original in this task.

## Validation and boundaries

Notes-only validation checks sealed hashes, bounded gzip recovery, canonical
Git/media/physical/oracle pins, exact new byte budget, retained chronology,
relative note links, evidence containment, owned diff and foreign-index
preservation. No redundant build or runtime test is warranted. Run-local
scripts only perform static read-only analysis and evidence bookkeeping.
The note is committed with its explicit own path, followed by one normal
strict-SSH pull/push attempt; the outcome is in6108's final result/RECOVERY.
No publication retry, foreign conflict repair, stash, reset, rebase or alternate
publication is permitted.

All rejected continuations5348/5216/5248/4696/2928/SlaveZero and exact cleanup
paths, especially `/tmp/tls5624-board-read.txt`, remain untouched; no retry,
rephrase, reuse, alternate repair, delete or release. All parked originals,
especially Caesar's unknown exec-service143 and PocketTanks, remain parked.
Physicalzzz1a/zzz2 and foreign files/owners/index remain untouched. Only6108's
scope is released. No agents/workers, Python, Wine, Telegram, Chrome, remote
box or deployment; all box ID/state/expiry/create/delete/stop receipt/watchdog
fields are null. No CI/performance/Windows/clean-module/gameplay/pacing claim.
