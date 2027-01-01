# Heroes III Yes-input and missing exit-page step, 2027-01-01

Original **17231 remains failed**: ordinary gameplay earned 2,000 gold, but
normal guest exit, retirement audit and finish did not occur. The exact
retained caller sent the affirmative click, then made 54 scalar retirement
reads without capturing the resulting screen or sending the demo's final
ordinary key. No emulator retirement defect is established by this evidence.

This is Windows 98 emulator compatibility work. Input inspection concerns
only the emulated guest; it does not capture the real user's input. No Wine
reference, guest state patch, forced exit, teardown change or alias clear was
used.

## Exact failed production sequence

The immutable evidence is retained by
`scratch/runs/P1-heroes3-new-module-gameplay-20261231T2338/` under
`root-original-custody/original-bulk-custody/files/evidence/`, with the original
selected PNGs under `caller/selected-images-v2/`. This investigation references
those bytes in place instead of copying the collection or media.

The personally viewed 1280×900 `10-quit-confirm.png` shows the affirmative
checkmark inside approximately x397..470/y567..602. The exact production
`op-quit-yes.json` is `{"action":"click","x":433,"y":585}`. It targets the
visible affirmative button, rather than a presumed default button or an
untransformed 800×600 guest coordinate.

The actual maintained queue exchange 40 acknowledges that click. Its response
still has two pending mouse messages, so that acknowledgement proves queuing,
not activation or exit. The browser log subsequently records:

```text
00:06:06.550 [input] hwnd=0x10001 msg=0x84  wParam=0x0
00:06:06.578 [input] hwnd=0x10001 msg=0x201 wParam=0x1
00:06:06.645 [input] hwnd=0x10001 msg=0x202 wParam=0x0
```

`host.js` emits these messages after `renderer.takeInput` and the optional
guarded-input dequeue, immediately before returning the packed message from
`check_input`. This proves both ordinary mouse edges reached the guest input
import for its window. It is not a recorded WndProc dispatch or a button-result
receipt. The click itself avoids keyboard-focus/default-button assumptions.

New CRT workers 2 and 4 start at `0x59b830` after this pair and exit with yield2
at 00:06:08.265/.269Z. That matches the historical exit-movie route, but is not
an independently observed current movie identifier.

Exchanges 41..94 are exactly 54 `observeNaturalRetirement` reads. Every response
has running=true, process.exited=false, process.exitCode=259 and pending input0.
No post-Yes capture, key, retirement audit or finish appears. KeyO is released.
The maintained predicate correctly refuses to treat these states as retired;
its bounded failure closes whole17231 with143/SIGTERM. The previous four
incomplete gzip streams and absent normal joins remain failed evidence.

## Necessary caller correction and limits

The established route includes a final promotional screen that explicitly
says **PRESS ANY KEY TO EXIT**. [The native exit investigation](heroes3-post-movie-native-exit-drain-20261208T2060.md)
observed an ordinary Escape pair dismiss it and then the game's own
ExitProcess(0). [The later repaired public route](heroes3-public-regression-20261220.md)
uses ordinary Space after Yes and reaches normal CLI and browser exit. These
are historical demonstrations, not qualification of original17231's module.

The minimal correction is to inspect the screen after Yes, personally review
the actual exit prompt, send one balanced ordinary Space pair, and only then
close and drain observation getters and observe natural retirement through the
existing predicate, independent census and actual finish. The old route closed
getters before Yes; the corrected caller closes them after all final guest
interactions. A timeout, empty queue or running/259 state must never stand
in for that screen review or for successful guest exit.

Original17231 retained no post-Yes image, movie handle or native instruction
trace. Its exact resulting screen therefore remains **unknown**. Waiting for
the promotional page's key is the evidence-supported explanation, rather than
a directly observed current movie state. A fresh admitted original must show
that page and the subsequent native exit before the correction can be called
runtime-qualified. No unchanged retry or closed-endpoint contact is allowed.

The ignored run
`scratch/runs/P2-heroes3-ordinary-quit-cause-20270101T0028/` contains the small
`post-yes.cjs` caller composition and `test-post-yes.js`. It neither creates a
transport nor launches a guest. The caller supplies its existing scalar
observation, natural-retirement sequence and strict predicates. It requires a
real operator review of the exact newly captured exit page before ordinary
input; unknown state, an unrelated image, failed transport or expired deadline
refuses further work. An actual WeakRef to the live original Worker link is
armed before dismissal for later scalar lifetime observations; it holds no
strong Worker/instance/memory capability. After the last ordinary key, the
caller waits for any existing getter poll to finish before invoking the existing
poll-stop method. It retains no guest capability across that wait. Already
retired state receives no capture/key and can drain getters without a Worker
endpoint. A key ACK does not grant audit/finish, and the original deadline
remains unchanged.

Twenty-three authored caller-control groups pass on Node24.18.1 using the actual maintained
natural-retirement sequence, state/census predicates and readiness guard. They
reproduce the old scalar-only omission, check the corrected command order,
reject stale/unviewed/unrelated reviews, refuse transport failures without
retry, and continue to withhold audit/finish when dismissal leaves the guest
running. The exact page arm/drain expressions also run against controlled page
objects, covering an active poll, an already retired guest, absent owner/link,
a stuck poll and closed/failing commands. Existing43 self-contained retirement
controls pass unchanged. These controls are not fresh game, browser or
native-fixture results.
`retained-evidence-check.json` authenticates ten inspected inputs and checks
the exact historical command/response and input timeline. The inspected host
source matches its actual historical HTTP-served hash; all54 retained states
are independently refused by the current unchanged strict predicate. Both
Node24 checks actually join with code0/signalnull; initial Node20 results are
preserved separately.

Read-only disassembly also authenticates the current EXE against original17231's
media pin (`fd9e6616…`). At `0x4cabb4` it selects movie50, calls the movie
routine at `0x4cabb9`, and calls cleanup only afterward at `0x4cabc0`.
The movie's ordinary-input branch reaches `0x52d657` and its close call at
`0x52d666`. The small excerpts and actual finite objdump receipts are in
`static-exit-path.json`. This confirms original code ordering, rather than
proving execution of that path in the failed original.

ROOT's retained `ROOT-ordinary-dismissal-caller-disposition.json` authorizes
this conditional ignored-caller correction and explicitly keeps tracked-source,
API, browser and original admission false. It requires the actual post-Yes frame
before promotional-page input and getter drain after final guest interactions.

No tracked runtime code or tracked test was changed, so no locked FULL build
or new-module qualification is claimed. A light current-source identity check
records397 physical inputs: relative to original17231, only the separately
published SimCity Win16 source fix and its two rebuilt modules/build facts
changed. That work's existing normal locked FULL and shipped-module receipts
are referenced, rather than relabeling historical Heroes qualification. Fresh
original admission and its runtime result remain pending. No box has been
created or assigned to this worker: box ID/state/expiry/stop receipt are all null.

ROOT's 00:43:54Z board disposition confirms no host or endpoint assignment and
the unchanged 00:45 preparation cutoff. This task closes **prepared but runtime
unqualified**; fresh original attempts and finish calls are both0. The proposed
conditional caller step is retained for a separately admitted successor.
Original17231's exact post-Yes state and this correction's current-game outcome
remain unproved. No old scope is reopened, and no clock or task is extended.
