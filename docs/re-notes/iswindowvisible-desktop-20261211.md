# IsWindowVisible on a live foreign desktop hierarchy

This is Win98 emulator guest USER compatibility: valid allocated guest metadata,
public PE imports and authored x86 procedures. No Windows VM reference or numeric
Win98 LastError parity is claimed.

The full-module two-client Worker/socket and shared-renderer proof originally
reported **1,529 PASS / 166 FAIL**. All failures were foreign observations;
independent owner IsWindowVisible calls, literal public WS_VISIBLE bits and
explicit creation/parent/owner oracles agreed. Foreign queries incorrectly used
renderer visibility rather than the live USER parent chain. They also disagreed
for minimized windows, renderer style/visibility decoys, surface-less controls,
and live destruction callbacks.

Only `get_window_info` selector 1 changes. ProcessDesktop publishes an additional
`userVisible` own USER style bit and walks one authoritative snapshot's parent
links. The existing renderer-facing `visible`/`style` publications are unchanged.
The shared-renderer import walks live USER records, including surface-less
windows, and rejects a known retired USER record before a retained surface can
supply an answer. Unknown renderer-only handles keep their existing fallback.
Owners are separate from parents; minimizing or occluding a window does not
clear its WS_VISIBLE semantics. The walk is bounded by the USER table capacity.

The WAT handler, local NULL/live/retired guards, visibility helper, class and
conversion code, lifecycle, ShowWindow, import signatures, existing selectors
6–19 and publication ordering are unchanged. Concurrent userdata/instance query
work is excluded from this change's staged shared-file blobs.

`test/test-iswindowvisible-desktop.js` executes the complete canonical module
through loader-resolved public imports, actual registered ANSI/Unicode x86
WNDPROCs, native controls and zero-proc rows. It covers every own/parent/grandparent
visibility-bit combination; real Hide/Show and SetWindowLong style transitions;
hidden owners and owned popups/descendants; minimize/maximize/restore and an
occluding window; missing/decoy surfaces; both live WM_DESTROY/WM_NCDESTROY queries;
retirement before surface removal, recursive destruction, generation-changing
numeric HWND reuse and process retirement. Stack, nonvolatile registers, guest
continuations, callback counts, USER/control/lifetime/paint/damage/queue state,
LastError preservation, focus/capture and renderer state are checked. The socket
path has two distinct process identities and HWND namespaces; both observation
directions run. A separate three-guest OS-process desktop regression also runs.

The candidate and locked build each report **1,695 PASS / 0 FAIL**. Disabling
precisely the new JS branches and own-bit field restores **1,529 PASS / 166 FAIL**;
disabling selector-1 transport reports **1,495 PASS / 200 FAIL**. Baseline and
candidate use the same Wasm bytes. All 157 original compiler inputs reconstruct
from Git `7ede5c860ca7137857183690f0b1cf1571b0da7d`; recompilation is byte exact.
The locked build differs only by its 37-byte layout custom section; decoded ABI,
ordinary sections and every code body match. Node v24.18.1 ran the locked build.

Focused validation includes the public visibility and actual NE USER.49 bridge,
hidden-window erase, activation, owned-popup public/Win16 lifetime and restore,
window-position min/max and shared-desktop min/max, public class-info atoms,
class registration/unregistration, Unicode invalid-target PE/NE, title lifetime
and the three-guest process desktop test. The preexisting **untracked** extracted
ancestor CJS fixture cannot compile as supplied: it omits the handler's existing
live/retired lookup dependencies and still expects NULL to reach a host fallback
with a full table. It was restored after temporary investigation. Supplementary
run-local dependency seams and the already-established NULL guard oracle pass;
this is explicitly an extracted-fixture result, not a production or repository
change. Full public/actual NE hidden-ancestor coverage passes without those seams.

Evidence: `scratch/runs/iswindowvisible-desktop-fix-20261211T3448/` (ignored).
Original, candidate, disabled/transport negatives, exact own patches, input/Git
and module identities, focused output, supervisor cleanup receipts and bounded CI
observations are retained; `result.json` is written last. An initial candidate
passed the socket matrix then failed on an undefined JS WS_VISIBLE constant in
the new shared branch; the closed scope and corrected fresh passing run are
both retained. No stale endpoint was reused. No Boat box was created.
