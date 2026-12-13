# Dungeon Keeper: timely Main Menu move and actual frame display returns (4748)

Run: `scratch/runs/dungeon-keeper-timely-menu-consumer-20261213T4748/`.
Guest input, disassembly and read-only observations serve Windows 98 emulator
compatibility; no host input capture or external target is involved.

**The single timely Main Menu move succeeded in acquiring the semaphore and
publishing a changed hand. Both actual mouse callback returns and original
frame display returns were observed. No kernel defect or repair is proved.**
The earlier raw-258 cause and New Game acceptance remain UNKNOWN. Zero LEFT
was sent; the run stopped normally without a second original.

## Timely scene and actual movement

The controller and observers were prepared before launch. Worker initialization
installed the early creation ledger, qualified 4716 nested-deadline hook and new
frame display binding. The read-only mouse/frontend observers were staged just
after runtime readiness, while hand input was still disabled and before the menu
appeared. Staging made no same-menu assertion and sent no input.

A bounded controller compared two independent orange-letter masks against the
previously reviewed actual Main Menu: its title and Start New Game label.
The retained masks reject the predecessor's credits image. Both new neutral
samples passed the title/control masks, with enabled, uninhibited mode 13.
Their screenshot-start samples are **275.190 ms apart**; screenshot-completion
samples are 279.910 ms apart. They were sampled automatically, with no separate
manual-command delay. All three retained images were subsequently viewed and
confirmed as Main Menu. Captions, page times, raw pixels, ROI counts and hashes
are retained. The neutral images are during the menu's fade; they do not prove
an already visible game-hand hover.

One trusted CDP mouse move completed **389.045 ms after the first stable sampled
menu**. The intended target was one guest pixel right of the sampled hand,
`(321,240)`. The published inverse presentation mapping produced client
`(313.4453125,550)`; the actual trusted DOM event used `(313,550)` and mapped
`WM_MOUSEMOVE(hwnd=98305, wp=0, lp=0x00ee0140)` to **`(320,238)`**.
The inverse calculation alone was therefore not an exact delivery oracle.
No second move or click was attempted.

Real TID 2 / endpoint 2 entered wrapper `4d1f50`, called the dynamically validated
vtable+8 method `4d6920`, and returned at `4d1f6f` with the checked ESP and preserved
registers. The wrapper's actual RET16 resumed at `4d6cdc`, ESP+20 from wrapper
entry. The outer `WaitForSingleObject(917507,5)` returned **raw zero** at actual
`4d7631`, then normalized to one at `4d0258`. The inner object `917508` also
returned raw zero. Secondary return, hand stores and outer release succeeded.

The hand changed from `(320,240)` to **`(639,478)`**, while the reference changed
from `(0,0)` to `(320,238)`. This is a large actual hand displacement, despite
the nearby intended absolute target. The audited relative helper subtracts the
previous reference; the successful update and clipping explain the observed
values. This is not a measured Windows reference or proof of an emulator input
fault. The frontend `4bbb20` executed on TID 1 and returned at `442e2d` with
checked cdecl ESP; a later return sampled the changed hand/reference, no button
edges and result low byte zero. No actual New Game hover or activation was
proved, so LEFT remained zero.

## Frame display binding and synchronization limits

The new binding audits the original static vtable `4f4420` slot `+2c`, target
**`4d6630`**, and frame caller `4ce760`'s indirect call at `4ce786`. Runtime
reads validated object `142607536`, that vtable and target, and ECX/this at the
actual function entry. The actual return address came from guest ESP and had
to equal **`4ce789`**. Return observations check that PC, ESP+4 and nonvolatile
registers. Neither an API exit nor an interior display block serves as RET.
Debug counter probes are independent of the inherited cursor/frontend trace
selectors; all retained records and callbacks share their original caps.

The first frame plus sixteen selected frames retain **17 actual display entry/
return pairs** on TID 1. There were 256 completed observed frame calls in total;
completed unselected frames are counted, not retained as a frame series.
The first pair follows the qualified first acquire and precedes its release.
Selected pairs bracket the mouse interval. For example, TID 1's sampled display
interval ended at native time `1797138490713`; TID 2's selected wait entry/import
return/raw continuation sampled `1797138490716`, with count 1 before and 0 after
consumption. Another TID 1 display entry sampled `1797138490718`. These are
observation bounds, not atomic cross-Worker instruction ordering or a fairness
measurement. The secondary mouse-path virtual+48 display return remains outside
this new frame+2c binding.

Creation ordinal 2, field association 4 and first acquire 6..8 establish dynamic
handle **917507**, generation **1**, created/acquired by real TID 1. At closure
the ledger counts 293 acquisitions, 292 releases and no failed wait/release or
timeout. Its conservative overlap flag is set during the two-TID transfer;
the final unmatched TID 1 candidate is uncertain. A semaphore has no OS owner.
A retained token across a display interval is not evidence of a leak.

The mouse wait's actual synchronous-message depth was **zero**. Published
`guest-rpc.js` selects ordinary `brokerCall` at that depth; the qualified
nested `waitSharedSyncObjects` deadline observer consequently records zero calls.
The immediate import result and actual guest raw continuation are observed,
but **no actual assigned JS deadline or nested consume/expiry decision** was
observed here. Import-entry+5 is not used as a substitute. This successful move
does not explain the earlier credits-scene raw 258 or prove a precise menu
inactivity timeout.

## Qualification, pins and closure

Exactly one compact authored public-API PE ran through the actual owned browser
controller on the current published module. It passed dynamic vtable entry,
actual x86 return PC/ESP and independent EAX `1234abcd`. The prior 7253/4736
sixteen-TID, deadline, selector, lifecycle and custody qualifications remain
retained; neither the large suites nor the old 84-preflight sequence was repeated.

LocaleInfo4740 published before this runtime, so this run uses immutable source
**`53e142c289abd914290130145e137d77084ace9b`** and retained module SHA-256
**`45697546eb5c3a8c914601a56f3599a5f8a9d728c8e0b27c8473763f20c932a1`**.
All 160 compiler-input pins, 168 original/media pins, registered app defaults and
published diagnostic pins match. Only the locale source input differs from the
predecessor module. No source/build ownership or production change was needed;
the published Node 24 full build is reused, not claimed as a new build here.
Run-script syntax and checked-load-PE gate pass.

The original closed at 78 retained records, 2,257 trace callbacks, 1,353 API
callbacks, three host callbacks and 87 audits, with no overflow. All four native
receipts are finished and `leaked=false`; all 40 recorded PIDs are absent. Both
scopes retain normal Stop memory-release ACK, server closure, controller native
terminal/both EOFs before Chrome exit 0/both EOFs, and owned temporary-directory
removal. No primary signal occurred; individual render/audio ACKs remain null.
4736/4716/4692 sealed bytes are unchanged. Frozen4696, pointer WIP and other
workers' files were untouched. No Boat box was created: ID, state, expiry,
create/delete times and stop receipt are null. No capture bundle, WARP,
performance run, campaign or deployment was made.
