# Populous activation cause 6080 — 2026-12-14

**Finding: 6064's `index == 1` is an invalid New Game success contract.**
The real button callback either changes screen to **2 without writing the
dispatcher index**, or selects dispatcher index **2** and screen **20**.
Index0 can legitimately survive activation. This proves an assertion error,
not successful activation in the retained original: its observed screen stays0.
The next bounded task is an **authored frontend activation gate**, separating
mouse-thread receipt from frontend event polling and callback completion.
No original retry, extra hold, click matrix or emulator repair is justified.

This is emulator guest-input compatibility analysis. Read-only game code
inspection solely learns emulator requirements, with no host input or security
work. Read with [the game note](populous-the-beginning-demo.md),
[6064](populous-byte-mode-menu-6064-20261214.md),
[6060](populous-live-menu-6060-20261214.md),
[6048](populous-first-menu-frame-6048-20261214.md),
[6036](populous-idle-transition-6036-20261214.md) and
[6004](populous-menu-transition-cause-6004-20261214.md).
Only this new note and `scratch/runs/populous-activation-cause-20261214T6080/`
are owned; historical notes/results are unchanged.

## Identity before interpretation

Reverified all322 SHA256/length entries in6064's manifest
`0d36eb18929a2cf0108eb121847963c9f63ed554422eb3f26153d2597cb9fbf9`
(56,695 bytes),51 bounded gzip recoveries, all7,899 Git blobs at LOCAL
`65e343d7e653425d7e80ca44ae35cbb36d48faa6`, and the retained2,842,110-byte
canonical module SHA256
`abc0e0bf8c2ae58e280703c3e775aee9cd3141d98892779a73cb98df04e05096`.
All385 current archive payloads match, extras0, archive SHA1
`abf9dcba52eac145ae5a893565ec0061c88b6210`;112 physical pins and23 Windows98
oracle pins also match. This does not claim that the current physical module
is clean. `retained-audit.json` records these checks.

New PE inspection is39 ranges/8,156 bytes, within40/8KiB; `pe-ranges.json`
records offsets, lengths, bytes and SHA256. The verified software PE is
SHA256`d2559c8ba5fc47e8c2d7c383cf80c6909c1ede8491cb9d9c75f4e125521ffa18`,
image base0x400000. All addresses below are original **guest** VAs, not emulator
region bases. Existing6004 table records and6048's641-byte DI slices were used
first; the latter were decoded from their retained, hash-checked hex, without
a new PE read. No whole-game dump or execution occurred.

## Actual contract: three different boundaries

1. **Mouse-thread receipt and state.** The retained6048 slices show
   0x4fbc24 copying software coordinates through0x4fc080, constructing a type2
   event with code0xf0 and down/up state, setting object+0x48 through0x4fc010,
   then enqueueing through0x4fb3a0 at0x4fbd06 (queue object0x91f738).
   The pressed setter also updates byte0x91f8b8. Motion commits only after
   the record loop. A completed GetDeviceData handler, updated object press
   and empty emulator DI ring do not prove this queued event reached the
   frontend consumer.
2. **Frontend poll and hit recognition.** Normal frontend0x49a8c0 checks
   0x4f57f0's ready flag0x56b79c. Its ready branch clears double-click bit2
   in DWORD0x8a8564, then calls0x4f66a0 with callback table0x568810.
   The table's mouse callback is0x49ba40. The decoded type1 dispatch arm
   0x4f6774..0x4f67c2 calls it with code/state/coordinates. The upstream
   normalization between the producer's type2 queue and this type1 arm is
   not resolved by these bounded slices:0x4f66a7 calls0x4f97e0 before draining,
   and0x4f66de calls0x4f6830 to obtain each dispatch record. For code0xf0,
   nonzero state ORs
   bit1 into0x8a8564; release clears bit1. Bit2 is the elapsed-time
   double-click classification;0xf1 uses bit4. These are frontend flags,
   distinct from object+0x48 and frontend debug byte0x7af927.
   This path represents held-button state while dispatching the frontend;
   no separate requirement to activate on the release edge appears here.
3. **Tile callback and destination.** After polling and copying current
   coordinates to DWORDs0x8a855c/0x8a8560,0x49ab5d calls0x49d330(screen).
   Mouse activation requires flag0x20, flag mask0x5 nonzero, and hover-any
   DWORD0x8a844c nonzero (0x49d487..0x49d4a8). An enabled type5 tile with
   tile+0x0c nonzero sets action DWORD0x8a8450 to1 for left-button state
   (3 for the other path), clears mask0x5, and calls0x49d960. Type5 selects
   0x49d996: action must equal1, then it calls tile+0x28.

The main screen's first table entry at0x5580b8 is type5, tile0x556780;
its text id is0x135 and callback0x428c60. Its normalized x/y are0/0x4555,
with horizontal centering: at640x480 the text anchor is `(320,129)`.
The next text entry uses y0x5555 and callback0x42aa80; the first entry's
position/order maps to the visible NEW GAME row, not an arbitrary fixture
selection enum.

The real hit rectangle is **dynamic text geometry**, not controller ROI.
0x49de69→0x43d600→0x43d940 measures the loaded string/font, positions it,
then0x43d370 tests signed WORD bounds against the frontend's copied cursor:
`left < x && x <= right && top < y && y <= bottom`, additionally requiring
flag0x20 and capture DWORD0x8a8454==0. It writes hit DWORD1 and hover-any1.
0x49ded4 copies the returned12-byte rectangle/hit record to tile+4/+8/+12.
Thus the precise live control is0x556780, rectangle words0x556784..0x55678a,
hit DWORD0x55678c, callback0x5567a8. Those mutable rectangle/hit bytes are
**not retained** in6064; no numerical live rectangle is invented from glyph
pixels. Static initial zeros cannot stand in for the rendered rectangle.

Rendering first clears hover-any at0x49bb90, draws the current screen via
0x49dbc0, and recomputes these hits. Input dispatch uses the stored tile hit
record. Publications are renderer observations, not proof of a particular
frontend poll, draw or callback. A down and up can both be consumed by the
mouse thread without proving a frontend dispatch saw bit1 set. That is a
possible path, **not an executed diagnosis** of6064, and supplies no reason
to recommend a longer hold.

## Why index1 is wrong, and the correct predicate

At0x428c60 the actual New Game callback tests byte0x7a9069 bit0x40:

| Actual callback branch | Call and immediate result | Appropriate bounded endpoint |
| --- | --- | --- |
| bit0x40 clear |0x428c6b→0x49cbf0(2); screen DWORD0x8a8448=2; index untouched|Authenticated tile callback followed by its return0x428c70 and screen2|
| bit0x40 set |0x428c74→0x49fe40(2); DWORD0x8a845c=2, then0x49cbf0(20)|Authenticated tile callback followed by return0x428c79, screen20/index2; later index2 callback is a separate endpoint|

0x49fe40 is a dispatcher selector, not a New Game boolean.0x49fe60 reads
24-byte table0x5597b0 using that DWORD and tail-jumps to its callback.
The index2 row points to0x42ace0; the index1 row has a different callback
0x42aca0. Index0 is also the initialization dispatcher state. A read of0 is
neither New Game success nor failure without the screen/branch context.
This field's DWORD width is correct; this is a **semantic predicate error**,
not another byte-width error.

The exact immediate state predicate, after an authenticated New Game callback
and its branch-specific return, is:

```text
flagAtCallback = read8(0x7a9069) & 0x40
flagAtCallback == 0 ? screen == 2 : (screen == 20 && index == 2)
```

Capture the flag at callback entry rather than guessing it from later state.
For a next interactive frontend, additionally qualify the destination's
current screen/control state and pixels. A pending screen20 dispatcher is
activation progress, not completed destination callback/gameplay. Neither
release consumption alone nor an arbitrary ROI change is that endpoint.

The entire task-derived assertion chain was checked:6064 `launch.cjs:34`
checks `frontend.index===1` immediately on controller phase `done`, then
checks last-frame `menu===false`. The maintained controller defines `done`
as released DI receipt/object press0/neutral queues on a publication; it
does not inspect frontend events or a real tile callback. The tracked
authored fixture's DI worker writes a separate `selected=1` directly on
the down record at the target, and its main pump paints black when nonzero.
It therefore proves delivery but omits the original's intervening frontend
poll/hit/action/callback contract. Its successful fixture predicate cannot
justify the real game's index1 assertion.

## Retained execution: what is and is not observed

I personally viewed6064 `original/accepted-0.png` and `accepted-3.png`.
Both show MAIN MENU with NEW GAME white; the latter has the software cursor
at the row and altered title/text pixels. The white label already appears
before the motion, so whiteness alone cannot identify activation or even
uniquely prove a fresh mouse hit (drawing also highlights the selected menu
entry). Offline RGBA checks match all recorded anchors. The controller ROIs
are `[178,5,295,110]`, `[253,130,45,27]`, `[228,280,190,60]` (x,y,w,h),
not click rectangles. First and second hashes change; third remains equal.
This is not a qualified next frontend.

| Publication | Retained controller phase / action | Actual state |
| --- | --- | --- |
|16|waiting / emit motion|cursor320,240; ring0/0; screen0/index0|
|18|moving / emit down|consumed motion; cursor320,143; ring1/1|
|20|pressed / emit up|consumed down; object pressed1; ring2/2|
|21|released / mark done|consumed up; object pressed0; ring3/3; buttons0|

All four states retain typed mode7/raw198407=`[7,7,3,0]`, phase3,
post-init readiness and screen0/index0. These preserve6064's16-scalar/55-byte
typed readiness proof and one correctly staged balanced input achievement.
The actual mouse consumer is public TID3, entry0x4fb9e0, object0x91f754.
Its three epochs retain completed GetDeviceData handler exits, return
0x4fbb90, successful EAX0 and stdcall ESP delta24, each with one record:
`(4,-97)`, `(12,128)`, `(12,0)`. These are **handler receipts**, not executed
frontend callback or caller-branch probes.

There are76 driver snapshots. The last held-state samples are publication19
at15:12:24.084 through24.167 UTC. Publication20's sample at24.242 still has
pressed1 and no consumed-up receipt. Publication21 at24.294 has pressed0,
all three receipts, controller done, screen0/index0; the immediate assertion
then cancels the caller. The gap between these last two samples is52ms of
host observation time, not measured frontend work. Shutdown records one
additional publication22 and still screen0/index0; it has no accepted image
or frontend PC/branch/flag/rectangle record. No future activation or measured
late-activation latency follows. Native CLI0/caller cancellation, outer1,
both EOFs and four Worker exit/terminate joins remain the historical outcome.

The precise missing executed boundary is **frontend0x49a918 polling the
queued0xf0 state into0x49ba40, then0x49d506/0x49d996 dispatching tile0x556780
to0x428c60**. Frontend ready flag, mask0x8a8564, copied cursor, capture flag,
tile hit, action and flag0x7a9069 were not sampled. Existing API exits and
epochs cannot recover them. Both a missed frontend dispatch and an unfinished
activation remain possible; neither is established by the incorrect assert.

## One next task, with no original authorized here

**PopulousAuthoredFrontendActivationGate:** first resolve the producer-type2
to frontend-type1 bridge with a separate bounded static slice of0x4f97e0,
0x4f6830 and their directly reached queue operations (at most12 ranges/3KiB;
no whole-game dump). Do not assume both queues have the same record type.
Then minimally extend the existing
authored fixture in a separately owned task so its DI worker only updates
mouse state and queues type/code/state/coordinates; its primary frontend
separately drains events, maintains bit1/bit4, renders/stores the hit rectangle,
consumes left action once, and calls a New Game callback. Exercise both real
branch results above, leaving index0 on the direct-screen2 branch and using
index2/screen20 on the dispatcher branch. Record callback entry and post-call
destination separately from released input and next-frame appearance.
Include negative cases for consumed-up with no frontend down dispatch,
hover/ROI change without callback, wrong tile/action, and pending dispatcher
without destination completion. These target the missing contract; do not
replace it with a new selected1 flag or a timer-based hold recommendation.
Retain the typed readiness and ordinary staged motion/down/up checks.

The gate's success must join **balanced delivery + authenticated activation +
branch-correct destination evidence**, allowing activation before release and
never evaluating an index assertion merely because release was consumed.
This note implements no fixture/controller/production change and authorizes
no new original, WASM, replay, input or breakpoint diagnostic. Any original
frontend-boundary observation requires separate owner authorization after
that authored gate qualifies.

Notes-only validation checks hashes, links, owned diff and evidence containment;
no redundant full build or runtime claim is made. The first offline audit had
a CommonJS `module` variable SyntaxError before executing; it was renamed and
the audit passed. Three bounded slices started inside instructions (0x42a800,
0x49b6e0,0x49cda0); those prefixes and decoder output crossing jump tables are
excluded from interpretation. Total ranges/bytes include them honestly.
Two late empty ledgers, four inherited raw cache exclusions and historical5880
unqualified status remain. CI/performance/Windows/browser/audio/gameplay,
ordinary pacing and API defect claims are absent. No agents/workers, Python,
Wine, Telegram, Chrome, remote execution, deployment, new emulator slot or
Caesar run occurs. Box ID/state/expiry/create/delete/stop receipt/watchdog
are all null. Foreign6076/6072, all parked/frozen/rejected scopes, exact cleanup
paths and physicalzzz1a/zzz2 are untouched. Only own scope is released; stop.
