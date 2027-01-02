# SimCity: refresh review when the fiscal budget appears before a gesture

Run: `scratch/runs/P1-simcity-owned-modal-refresh-20270101T1245/`.
This task concerns ordinary SimCity input inside the emulated Windows guest.
The [sealed1200 failure](simcity-review-return-main-20270101.md) remains
unchanged: POWER Load passed, but Exit was refused before input because
focused City Form had been replaced by an owned popup and child. That run
has no post-refusal full budget image and earns no growth, Save/reload or Exit.

The actual sealed1130 complete budget image and full inspectors establish
the ordinary flow. The visible title is `1902 Fiscal Budget`, and the ordinary
button reads `GO WITH THESE FIGURES`. The inspector identifies its focused
owner-drawn button as class1/control1, directly parented to the popup. The
popup is directly owned by the same main, on the same thread and process.
The existing City Form survives with its identity unchanged. This establishes
the observed dialog structure, without explaining its earlier disappearance.

The fresh maintained caller recognizes this specific transition between
review and the first gesture. It requires a previously captured City Form,
both full inspectors, identical main and surviving window identities, exact
observed popup/button styles, fiscal-budget title, control class/ID, direct
owner and parent, process/incarnation/DOM identity, and neutral complete input
state. It sends zero input, invalidates the old review, takes a complete new
capture, and returns `needsReview`, `needsFreshCapture`,
`inputAuthorized=false`, and `reviewAuthorized=false`. The operator must
personally inspect that exact new full image and review its binding before
another gesture. Input during an already-started text or sound gesture
retains the strict original identity check.

Thirty-eight inert controls execute the production capture/review/gesture
handler in queued order using actual sealed1130 full observations and PNGs.
They cover click, key and text transitions, zero input before fresh review,
old-target refusal before and after new review, and a balanced key only with
the newly reviewed binding. Negative mutations cover owner, process,
incarnation, main/form generations, style, thread, title, control class/ID,
parent, missing inspectors, visibility, live/enabled state, held input,
pending input, DOM/context identity, focus, foreground and modal. Negative
mutations and simulated control reviews are explicitly inert test data.

The existing 30 owned-review, 27 review-transition, 36 return-to-main,
one production capture-return, one reacquired-input, 25 focused Load,
four production Load/text handler, two UI and two response-consumer controls
pass. Same-Boot await has nine passing controls; startup readiness has 17.
The new task has an exact fresh 10-minute runtime, 5-minute cleanup and
5-minute whole allowance. Eleven actual local/remote admission controls and
five actual launch-function controls accept only that fresh policy and reject
the old policy and one-millisecond clock changes. No sealed clock is edited.
Ordinary Exit has a six-minute reserve. Both complete retirement census pairs,
explicit natural state, exactly one separately awaited actual finish, and
all normal joins remain runtime requirements.

P01122's actual locked FULL and fourteen focused receipts are authenticated
against current source: 169 compiler inputs, 196 canonical files and 899
physical/current-Git paths. Preparation checks 121 caller syntax entries,
832 file agreements and 63 resolved runtime dependencies. No production
emulator source or shared guard is changed. Local preparation corrections
are recorded separately; none contacts a guest endpoint.

Root separately granted the fresh run after preparation. The single original
was 62769; the submitted Boot 63061 was actually awaited terminal 0 before
Launch. Its clocks were runtime `13:00:33.815`, cleanup `13:05:33.815` and
whole `13:10:33.815` UTC. Observation closed before the six-minute Exit
reserve. No earlier grant or deadline was reused.

The full fresh images show POWER loaded at Aug 1901 with funds 15823, a power
plant and R/C/I zones. After the ordinary File click, the next full image
shows both the open File menu and `1902 Fiscal Budget`. The budget disappeared
before its review handler completed. The existing return-to-main handler
sent zero input and returned `reacquire-01` with a fresh review requirement.
This fresh runtime therefore does not exercise the newly added opposite
transition at a gesture boundary; that path is established by its queued
production-handler controls.

The next personally inspected full capture shows May 1902, File menu open,
budget absent and changed residential buildings. The visible Exit item
opened the ordinary “Are you sure you want to exit?” confirmation. Its full
image shows Mar 1903. After personal review, the visible Yes button completed
ordinary Exit: guest exit 0, memory released, no forced retirement and no held
input. The subsequent full image shows the desktop and “Program exited with
code 0.” Commercial growth and Save/reload were not proved or completed;
the requested full city milestone remains unearned. There was one original
and no retry.

The operator record preserves three review issues. The initial desktop
review incorrectly described SimCity selected when the actual picker showed
Notepad; it was corrected before Launch. The first budget description omitted
the simultaneously visible File menu. The UI then switched to `reacquire-01`,
and a correction intended for the budget was submitted against that new
binding before its exact image was personally inspected. No gesture used
that premature review: a new complete `city-04` capture was personally
inspected and correctly reviewed before the next gesture. The premature
review is not counted as personal acceptance of `reacquire-01`.

After ordinary Exit, the first complete retirement audit passed and explicit
natural state again showed exit 0, released memory and no input owners holding
keys. Exactly one separately awaited actual `finish` returned successfully;
the same original's actual whole poll then returned terminal 0 with no signal.
Local wire verification checks 99 complete RAW responses, gzip EOF, SHA/readback
and fsync receipts, 80 normal local operation joins and 36 normal UI joins.
The final finish audit, native joins and physical cleanup require the retained
closed-file custody described below.

Closed-file custody verifies 239 unique files (4,823,614 bytes) through 519
complete RAW responses, including 15 full inspectors and all eight personally
seen PNGs. Both complete retirement census pairs pass the unchanged production
checks. Chrome, queue, native supervisor, desktop, whole child and whole
watchdog all join normally with code 0 and no signal. Whole stdout/stderr
reach EOF, gzip finish and fsync. No supervisor signal or leak is recorded.
The 121 staged caller files remain byte-identical after the run. The sealed
1200 predecessor's 132 retained pins remain unchanged.

Final physical proof passes 601 pins, all 599 requested literal rows and all
74 recorded task/Root process IDs, including the complete 73-ID author union.
Every recorded process is absent, all seven leases are free, namespace process
count is zero, and the actual workspace and X1 socket/lock are gone. Platform
X0 is untouched. Root released the source freeze. The shared box
`bx_sekxfuc3` remains Root-retained running and unarchived at that proof,
expiry `2027-01-01T14:17:46.696Z`; author-created box ID and stop receipt are
null, and author lifecycle actions are zero.

The task closes with a tested caller repair and normal ordinary Exit, while
the requested growth/SaveReload milestone remains unearned. Recovery retains
exact Git/module/input pins, the empty production binary diff, patches for
135 owned JavaScript helpers, selected named images and complete evidence.
No old endpoint, clock or grant is reusable.
