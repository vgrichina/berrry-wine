# FIFA98 integrated route reaches Controller Select and Digit1, 2026-12-13

Run `fifa98-integrated-route-first-player-20261213T4880` fixes the run-only
Friendly classifier integration and completes one actual Team Select
confirmation into Controller Select. One Digit1 DOWN/UP reaches the game's
window procedure, but all four assignment rows remain blank and Ready is not
visible. Keyboard Config. 1, Stadium Select, Play and selected-player response
remain unverified. No emulator RED, production change or second original ran.

This is guest Windows 98 game compatibility/input engineering, not real-user
capture. The existing bounded read-only mouse/menu/target observer is reused;
there are no guest writes, broad heap reads or private controller-array reads.
PlacementAuthority4872 and Daytona4876 work and all frozen/rejected actions,
including the 4840 cleanup batch and `/tmp/fifa4840-guidance.txt`, are untouched.

The published 4868 evidence (`bc7407218`) and all 135 retained artifact hashes
were reviewed. Its raw final image is England/Italy Team Select; its Friendly
wait queried a menu-only classifier without `team`. This task extracts the
actual navigation into exported `route.cjs`, called by `original.cjs`, and
uses the combined menu/stage classifier in both navigation and later stages.
The unchanged stable wait allows 30 seconds per stage under the unchanged
480-second primary deadline. Current screenshots are retained for visual
review, with a finite, geometry-matched review override available when a
classifier is ambiguous; no such override was needed in the original.

Before launch, the actual exported original-to-route-to-stages integration
replays retained real Demo Match, Main Menu, Match Select, Team Select,
Controller Select and Stadium Select images. It makes 61 finite sample calls
and exercises the Friendly wait, corrected ordered-hover predicate, one
confirmation, Digit1, Ready and Play calls with simulated browser inputs.
There is no retained live-pitch reference, so that replay stops without a
direction. This verifies route wiring, not original gameplay. Compact existing
hover, balanced-key, freshness, stable-wait, changed-screen, geometry and
primary-deadline controls pass. No broad qualification or cap suite was added.

The sole original uses published `701a6028fbba494c22cd9a64bb433ca873d228d5`
and canonical module
`76018fbe64569f4286b8b2fb3a1b1be5b21761a5f7eb58ceabd3f8eea5bae40a`.
Published compiler and 160 source inputs, all 231 original media files and
the manifest are pinned; canonical compilation matches the existing build.
Preflight/postflight and `check-load-pe-callers` pass. No fresh full build
is claimed for this documentation/run-only change. The original retains
`viewport:null`, ordinary input mapping, Worker deadline clock, running
22050 Hz audio and run-only VFS, with no CPU/memory/backend changes.

One Escape reaches Main Menu. Match Select and Friendly holds are 90.845 and
90.000 ms. The current inverse renderer/content transform requests guest
`(610,394)` and actual ordinary events reach `(609,393)`, comfortably inside
the rightmost callback-bearing footer target. The natural hit return has
AL 1; a later main mouse-reader receipt assigns that same target as hovered.
The proof correctly permits the earlier hit-return row's old hover pointer.
One balanced confirmation holds 90.345 ms. Actual DOWN/UP owner returns and
main-reader outputs are retained. The release acceptance return matches its
expected stack, changes the active-menu scalar, and independently reviewed
frames show Controller Select. No acceptance result is inferred from closing
counters or from a visual classifier alone.

On verified Controller Select, one trusted Digit1 holds 103.795 ms. The
held key receipt sees VK 49 physically/async down, and the released receipt
has all observed keys and mouse buttons up. Actual owner TID 2
DispatchMessageA returns for WM_KEYDOWN and WM_KEYUP both report EAX 0 with
matching return PC/ESP. Those returns establish dispatch completion, not
keyboard assignment acceptance. Held/released raw frames and all key-return
receipts are retained. Capture promises complete after release, so the raw
held screenshot and held key receipt are not claimed to be atomic.

Requested observations at 0.1, 0.5 and 2 seconds after release actually sample
at 229.965, 580.785 and 2003.900 ms. All remain the normal Controller Select
page with four blank rows; no Config. 1 label or visible Ready/footer controls
are present. The 30-second assignment-review window expires; the reviewer's
explicit stop file arrives after that deadline and is not consumed. Final raw
capture still shows the same page. This review-latency limit is retained,
without treating it as an emulator failure. No Ready click is sent and there
is no Stadium Play, directional input, set piece or match attempt.

Native exit is 0, with no primary cancellation, fatal error or tracked leak.
Before Stop, raw final, all-up key state and seven closing observers with
61 ordered records are retained. Stop acknowledges memory release; Chrome
exits 0 with both EOFs, controller pipes reach EOF, server closes, browser
profile is removed and all 30 recorded runtime PIDs are absent. Separate
native EOF and individual render/audio ACKs remain unobserved; PID discovery
and asynchronous samples retain their normal limits. CI is unverified. No
Boat box exists: ID, state, expiry, creation/deletion times and stop receipt
are null. Ignored evidence keeps selected frames, exact executed helpers,
recovery recipe and hashes; `result.json` is written last.
