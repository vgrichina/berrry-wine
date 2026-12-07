# Civilization II MGE: native tutorial/button and city-wait investigation

Run `civilization2-tutorial-modal-render-and-dismiss-cause-20261207T1456`,
2026-12-07 UTC. Ordinary guest inspection, input and original executable
disassembly here are Windows 98 emulator compatibility engineering.

The precise blocker remains **city-window progress beneath an older black
tutorial**. Input reaches the custom OK procedure, including its pressed/hot
state and capture lifecycle. The black body is present in canonical native
surface memory. This is stronger evidence than queued input or a screenshot,
but it does not yet isolate a generic emulator defect. No production fix,
city order, later year, new FIRST or BEST, or release promotion is claimed.

The prerequisites are [1388](civilization2-mge-exact-media-and-current-main-gameplay-20261207T1388.md),
publication `e679b00c9`, and [1436](civilization2-rome-city-orders-and-turn-20261207T1436.md),
publication `62b714e1a`. The earlier `mods is not iterable` diagnostic failure
is retained as a controller failure, not a guest bug. Its process scope and
endpoints were not reused. Before this game admission, the corrected
`Object.entries(mods)` expressions passed an authored native stdio control
fixture using the actual published CLI evaluator and an object module table.
This fixture checks evaluator/control and module shape; it is not a game test.

## Exact original and restore

One original restores the unchanged 1388 BEST at batch **3351**, exact path
`scratch/runs/civilization2-mge-exact-media-and-current-main-gameplay-20261207T1388/original/best-earned.wasnap`:
5,729,230 bytes, SHA-256
`cf86d25627a2da25a141f2ffba1adc2d8280da1c81f387407304bd2f7ee4e863`.
Keep this unchanged checkpoint as the recommendation; this task earns no
replacement. The earning manifest authenticates the snapshot and retained
modules, with no rebuild or remint.

The runtime is Node **24.22.1**, published source
`ea360d76b5ad3a19e2792d0934ca2ad63a063c19`, base module SHA-256
`54a1a1a1ea673a95535964540893cb01ad7f49ab2e24dfacc759c9b300b16a6b`,
actual compiled snapshot twin
`9d8b3a949dffa100266ee72e72454d1b5e7e399f0608e1f7ea51596d7a60ce91`.
The five retained fingerprint arguments are `--app=civ2_mge`,
`--batch-size=100000`, `--clock=batch`, `--screen=640x480`, and
`--tick-ms-per-batch=20`. Frozen stdin control and snapshot control remain
enabled. A filtered API/input trace covers **3391–3521** only.

Before STEP, after **all** host serializers, comparison passes all
536,870,912 memory bytes, including 120,154 zero pages, both instances'
4,415 globals, and all 19 complete canonical host JSON/blob parts. Exact
**+40** reaches 3391. Source-loader, descriptor/empty-environment Worker,
full-source, compiler-pin, control, supervisor/custody and negative canonical
host-observer checks pass. The mixed-mode adapter and all **160** media pins
pass before and after the game. There is no refetch, media duplication,
source-tree copy, mutable-source fallback or current-main build claim.

## Native observations and dismissal contract

At 3391, `Civ Tutorial` HWND **65676** already exists behind
`Civ Tutorial: Your First City` HWND **65686**. Both use the guest's
`MSWindowClass`, procedure original EXE VA **0x58141f**. The older window is
owned by main HWND 65542, not parented to it. Its disabled bit is initially
set. First City OK is a separate custom `MSControlClass` HWND **65687**.
Clicking the visible First City OK at (320,163), down 3391/up 3411, enables
65676 and destroys 65687/65686. The filtered API trace records those calls.
By 3491 the older tutorial has a black body and caption, with OK visible.

The older tutorial's outer rectangle is (78,5,496,140), native client origin
(81,9), client size 490×132. Its custom OK HWND **65677** is enabled,
parented to 65676, class string `MSControlClass`, native built-in control
class **0**, procedure original EXE VA **0x56a804**. This is guest button
code, not an emulator native Button or a standard dialog IDOK contract.
Native control text/class getters cannot supply its bitmap label as standard
Button text. Extra-window storage contains its guest state/object pointers;
GWL_USERDATA is zero and is not that storage.

One click at the visible OK (320,119), down 3491/up 3511, drains and
dispatches WM_LBUTTONDOWN/UP to **65677**, with client lParam (232,12).
The black tutorial remains at 3591. To distinguish delivery from actual
guest handling, one further balanced diagnostic click samples its native
state after each edge: down at 3591, inspect 3596 shows **down=1, hot=1,
capture=65677, focus=65677, queue=0**; up at 3596, inspect 3601 shows
**down=0, hot=0, capture=0, queue=0**, with tutorial still live. The guest
button's enabled field is 1 and its stored parent rectangle is
(6,97)–(478,123), consistent with the hit coordinates.

Static original-binary inspection explains the button contract: 0x56a804
looks up the custom state with GetWindowLong offset 0; its down path checks
the guest enabled field, arms state and capture; its up path clears state,
tests the translated rectangle and invokes the guest callback through
0x56b920. The stored callback is **0x5499f8**, with button value 100.
That callback consults the current tutorial object and maps button values
into its result/choice fields. These are static call-path observations;
there is no instruction-entry trace proving callback admission in this run.
At 3641 the live current-tutorial object still references window 65676's
object, with result and choice fields both zero. Their pre-click values
were not sampled, so zero does not prove a transition.

The parked guest EBP chain is inside the **city-window loop**, repeatedly
at **0x4d00a1**, checking the city object's +0x15a0/+0x15a4 and global quit
before pumping messages through 0x407a60/0x55b57f. All three sampled exit
conditions are zero. Beneath this is the main WM_CHAR 98 handler from city
founding. Thus the active continuation is not established to be the older
tutorial's result-reading loop. The older tutorial's continued presence
and the city's wait are observed; their upstream reentrancy/ownership cause
is unresolved. Do not equate an accepted button hit with modal unwinding.

## Native paint, DC, font and bitmap boundary

At 3591 there are **27/512 DCs** and **132/512 GDI objects** in use.
This excludes exhaustion at that sample, not all allocation failures.
The tutorial has a native 496×140, 32-bpp window surface. A bounded column
sample across 80 body rows is all zero; its border is white and its button
sample is gray. The black body therefore exists before Canvas composition.
The surface table addresses were obtained from the pinned compiler's region
layout; they are not reusable guest addresses or source literals.

The trace records balanced BeginPaint/EndPaint and bitmap transfers for
the First City and older OK controls. City HWND **65655** also receives
BeginPaint and successful BitBlt from a guest memory DC, including a
658×458 copy. Those success returns do not visually qualify the city.
CreateFontIndirectA succeeds, including a Times New Roman request; selected
font objects are restored after measurement work. No TextOutA/ExtTextOutA
call appears in the filtered window. That limited absence does not prove a
font defect or absence of other text paths. The trace has **no BeginPaint
for older tutorial 65676** in its bounded window. Further paint invalidation,
bitmap-source and modal-continuation causality would be needed before a
generic GDI/USER change is justified.

Four PNGs are reviewed: 3391 First City, 3491 black older tutorial, 3591
after OK, and 3641 after the sampled click and 40 further batches. The last
two are byte-identical. There is no blind input loop, forced guest call,
guest patch, extra boot or variant search. No new save is requested because
healthy city/order progress was not reached.

## Custody and remaining gates

The original advances **290/1800** batches, including initial +40, uses
**3/14** choices and **4/8** PNGs, and exits through normal QUIT, code 0,
null signal, balanced three mouse pairs, queue zero. Root, keeper, board
watcher and independent finite watchdog join; native scopes report no leaks,
and log EOF/gzip CRC/fsync and known-PID checks are retained. Weighted slot
**3** is released after finite 900-second, live-latest-Heroes admission,
with no preemption. Minimum admission free home space is
**1,857,462,272 bytes**, above 1.5 GB.

Gameplay goal is unmet with the precise native blocker above. City detail,
order, unit displacement, later year, browser, touch, audible output and
release gates stay open. CPU/FPS are **null**. No production changes imply
no new locked-build claim. No heavy capture, WARP, timed benchmark, worker
spawn or temporary box was used: box ID/state/expiry/create/delete/stop
receipt are all **null**. Foreign WIP and automatic-review rejected actions
**and parts**, including LF20320 and Disciples1380 closeout, are untouched.

Evidence, exact commands, native read-only queries, original-binary excerpts,
source/module/media pins and recovery patches live in the named run. Git is
the source archive; `result.json` is written last. Per-app entry:
`scratch/perf-suite/civ2_mge/tutorial-modal-render-and-dismiss-cause-20261207T1456.json`.
