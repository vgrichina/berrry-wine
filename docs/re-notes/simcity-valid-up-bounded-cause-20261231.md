# SimCity: retained button-up and popup tracking without a queued-input pump

Original15732's valid release remains in the renderer FIFO while the guest
repeatedly retries the Win16 popup tracker. The tracker retry path never polls
that FIFO. This is the bounded source-level cause of the stalled release;
no production repair or current original-game acceptance is claimed here.
The investigation uses original SCW/RMTOOLS bytes only to understand the
Windows input/message behavior the emulator must implement.

The task is `P2-simcity-valid-up-message-drain-20261231T2228`. Preparation
initially allowed retained-file analysis and ignored local work, with shipping
source frozen. ROOT's22:34:53 UTC production-fix grant then allowed a minimal
menu/renderer repair and one focused WASM test at a time. That grant was used
for the public authored-NE diagnostic below; shipping source was never edited.
No original game, browser, remote API, box allocation or Wine reference run
was performed.
Original15732 remains CLOSED FAIL. Its earlier RIVER load and simulation
advance remain valid; power selection/placement, powered growth, current
Save/reload, ordinary Exit and actual finish remain unproved.

## Actual retained observations

Before semantic analysis, `investigate.cjs` independently verifies all267
retained files,3,831,768 bytes, against the immutable custody inventory in
`P1-simcity-current-host-20261231T2132/original-bulk-custody-resumed/`.
It then executes the maintained read-only mouse-settlement validator on all41
samples0079–0119. Each has the same complete WM_LBUTTONUP514 for live
HWND65602/generation66, `wParam=0`, `lParam=786444`, guest(55,322), zero buttons,
cursor-warp serial zero and the same live pointer process. Physical keys and
press owners are released, with no observation errors. The last logged DOWN
is21:56:56.125 UTC. Eight subsequent run records park at yield8 through
21:57:04.038 UTC. The samples span21:57:03.210–21:57:04.666 UTC.

The release is valid input awaiting service. It is not the former omitted
MOUSE operand or KEY modifier schema failure. A longer settlement deadline
would not add an input-poll operation to the parked tracker.

## Connecting the parked location to actual original imports

The investigation parses the unmodified originals with the maintained
`tools/ne-dump.js` relocation reader. Their exact identities are:

| Original | Bytes | SHA-256 |
|---|---:|---|
| SCW.EXE | 222784 | `02eef7a455028ba15909da11679985a022e6ed6cca57cb97586ce47bff4d47a0` |
| RMTOOLS.DLL | 134464 | `4c75ef5a2effec2d929ef7bfe77505b1a02c401c8bca42494dddd38a48c47cf8` |

`load_ne` resets the shared thunk allocator, then scans SCW's segments and
relocations in order. Host boot loads its imported RMTOOLS before guest
execution, and that DLL appends its new imports to the same table. Both
originals use ordinal imports. The reconstruction skips the KERNEL absolute
constants only for the relocation address types that production skips, and
deduplicates import keys in their actual order. SCW allocates231 entries;
RMTOOLS extends the table to294. USER.416 is slot242, offset968. Combining
that offset with SCW's47 segments and the default arena value read from the
source gives precisely the EIP in all eight actual park records.

This is a deterministic static reconstruction, not a retained runtime thunk
table read. Its explicit premises are the production boot order, the exact
original files and the default arena that agrees with the observed EIP.
The retained log independently records RMTOOLS loading as module13. The
reconstruction and all294 import identities are retained in
`static-original-thunk-reconstruction.json`.

RMTOOLS segment4 has chained USER.416 call sites at0x0917 and0x093a.
Read-only disassembly shows flags zero and the existing owner argument,
followed by menu destruction. These are original guest calls; no instruction,
menu value, saved city or queued event was patched.

## Source path and the reproduced timing gap

The relevant shipping files are byte-identical to donor source
`3cb18c5819bb88d3bc96f3eb493ce953f18c4370` at investigation time.

1. `lib/renderer-input.js` handles a press through the ordinary client route,
   stamping pointer-process identity and retaining the matching recipient.
   Its `handleMouseUp` produces the corresponding complete UP packet. Menu
   release capture is set by a menu already handled during browser DOWN;
   a later guest-created popup does not establish that renderer flag.
2. `src/09e-win16-api.wat`'s `win16_TrackPopupMenu` preserves the Pascal frame
   and calls `menu_track_call` with RETURNCMD added to retain synchronous
   lifetime. This is the published lifetime fix and must be preserved.
3. `src/09c5-menu.wat`'s active state1 branch calls only `menu_track_park` and
   returns. It neither probes the host FIFO nor handles queued menu input.
   Repeated yield8 retries therefore cannot consume the already queued UP.
4. The cooperative yield8 branch in `host.js` clears the yield, optionally
   pumps VLAN and reschedules. It contains no renderer input poll. Ordinary
   `check_input` elsewhere delegates to `renderer.takeInput(owns)`; that path
   is absent from the tracker retry.

`renderer-only-reproducer.json` executes the actual installed production
`handleMouseDown`, `handleMouseUp`, `_dispatchMouseEvent` and `takeInput`
JavaScript with synthetic window/menu exports. It executes no WASM or guest.
Three controls pass:

- Popup publication before physical UP still queues the exact original
 65602/514/0/786444/(55,322) packet, with zero buttons and the same process.
- Popup publication after physical UP leaves the same packet queued.
- A popup already open before DOWN uses the existing menu mouse-capture path
 and leaves no client release queued.

For the first two controls,41 read-only menu-context checks and wake calls
leave the packet untouched. Positive controls retrieve the exact packet
through normal `takeInput` after its unchanged press barrier. This separates
the available normal dequeue operation from the tracker's missing call to it;
the diagnostic retrieval is not a proposed queue-clearing fix.
An additional control executes the actual cooperative yield8 JavaScript
branch with inert exports41 times: all41 clears and VLAN pumps occur, while
the exact queued release remains. The unchanged observer suite also passes
all236 controls. These are JavaScript checks, not emulator or original runs.

The original's precise popup-publication time is not retained. Both timing
orders reproduce the queue result, so that missing timestamp does not choose
between them. No original before/after fix comparison was run.
The existing Win16 popup test invokes exported menu key handlers directly
after parking; it verifies lifetime/ABI/command behavior but bypasses this
queued-input boundary.

## Public-NE confirmation after the focused-test grant

`public-ne-queued-up.cjs` uses the existing public USER416 authored-NE image
from `test/test-win16-track-popup-menu.js`, the actual normal production WASM
module and real renderer FIFO/`takeInput`, with a small synthetic host adapter.
The module is3,006,750 bytes, SHA-256
`bb0377163d548463016d8f07a5c66a18a4b114618de1885ed62dbb38a7688c29`.
Node24 runs under one emulator slot with a60-second process bound. The
synthetic release targets the fixture's actual full HWND65537, not the
original's HWND65602; its coordinates and message operands match the original.
It is a diagnostic of the public API, not an original-game replay.

Both release-before-popup and release-after-popup cases pass82 total real
tracker retries. Each41-retry case makes **zero host input polls**, retains
the exact queued release, keeps the Pascal stack unchanged and leaves the
menu undestroyed. A normal renderer dequeue retrieves the packet, then direct
Escape completes the existing API and restores the expected Pascal stack.
That diagnostic dequeue is a positive control, not a production repair.

Two preliminary fixture runs exited normally with assertion failure and are
retained: one compared a Win16 handle to a full HWND; the second incorrectly
expected a release hold barrier without preceding DOWN bookkeeping. They
were corrected in fresh bounded processes. An intermediate passing report
counted a post-dismissal PeekMessage poll as a tracking poll; the final report
captures the counter before dismissal and correctly records zero. All these
process scopes are closed; none contacted an original-game endpoint.

## Source boundary and remaining work

ROOT was asked on the board at22:28:25 UTC to dispose of the source freeze,
and explicitly granted edits/tests at22:34:53 UTC. No production patch was
selected or authored. This task closes on its assigned exact-bounded-cause
alternative; it does not claim that a needed fix is impossible or blocked
by the earlier source freeze. ROOT was notified that no new P0/full build
would follow this task and that the reserved shipping paths can be released.
The necessary implementation boundary is the queued-input handoff into the
active menu tracker, centered on `src/09c5-menu.wat:menu_track_call`, with the
existing renderer queue/owner checks in `lib/renderer-input.js` and
`host.js:check_input` as dependencies. This is not authorization to edit all
those files.

A repair must implement actual menu input consumption while preserving the
existing owner/incarnation, FIFO, press-barrier, token/receipt and Pascal
lifetime contracts. Simply changing future `handleMouseUp` behavior cannot
handle an UP already enqueued before popup publication. Clearing the queue,
relaxing settlement, fabricating acknowledgement or prematurely returning
TrackPopupMenu would not establish that contract.

The existing guarded-input consumption paths authenticate owner USER returns
or modal dialog callbacks. Calling one of those receipt paths from a menu
tracker would mislabel the consumption. The actual retained queue observation
does not establish whether the release has a guard token, so a repair must
resolve that boundary rather than assume it absent. The native menu pointer
receipt currently describes synchronous pointer selection/cancellation; it
does not prove consumption of this queued release.

An implementation needs a focused public-NE/production-renderer
regression covering both queued-release timings, open-menu controls, retained
foreign/unrelated input, selection/cancellation and callback/stack lifetime.
The same author must run the affected tests and normal locked full build,
publish only owned paths, and obtain an explicitly authorized original run
for powered-city acceptance. This task supplies the bounded-cause diagnostic,
not those future repair or original-game results. No code change means no
code-commit full-build trigger; the published change is this note only.

## Evidence and recovery

The ignored run directory contains the verifier/reproducer, actual sample and
trace analysis, source hashes and empty relevant binary diff, static import
reconstruction, selected call-site disassembly, owned new-file patches,
publication receipt and final `result.json` written last. Recover source from
Git and the recorded hashes; recover original files through the existing
SimCity intake recipe and exact hashes above. Retained actual evidence stays
in its existing custody directory; no source snapshot, game/media copy or
capture bundle was created. New box ID/state/expiry/stop receipt are all null.
