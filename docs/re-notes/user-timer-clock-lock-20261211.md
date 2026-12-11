# USER timer clock and callback lock regression coverage

The untracked `test-user-timer-clock-lock.cjs` fixture failed fourteen cases
before execution: its extracted two-argument wrapper called the missing
`timer_check_due_filtered`. The current selector also needs the real message
predicates and the six-argument `post_queue_push_flags_observed` seam. These
are fixture dependency/signature repairs, not a demonstrated runtime defect.

The promoted fixture retains all fourteen original assertions: no-due writes,
balanced locks, unlocked clocks, MSG tail, cadence, queue ordering, captured
identity across replacement at unlock, owner selection, wrap/coalescing, and
queue rejection. An additional explicit compile/validation/instantiation check
separates dependency failure from behavioral failure. Guest MSG loads/stores
and the observed enqueue arguments are also checked at their seams.

`test-user-timer-clock-lock.js` is maintained unit coverage through the whole
canonical module, a generated PE, public GetProcAddress thunks and an authored
x86 WH_GETMESSAGE callback. It adds twelve checks covering:

- PeekMessage PM_REMOVE, PeekMessage PM_NOREMOVE and GetMessage due delivery;
- not-due PeekMessage, and a genuinely parked not-due GetMessage whose original
  frame survives a spurious production `resume_message_wait` and later resumes;
- whole-period consumption, retained generated WM_TIMER after KillTimer,
  excluded ranges and HWNDs leaving periods/messages available;
- host clock observations before selection and after captured header stores
  but before MSG-tail timestamp storage and queue publication;
- a guest hook observing the completed MSG and calling public GetTickCount,
  plus synchronous public KillTimer/PostMessage reentry during delivery;
- stack/register preservation, guarded MSG writes and balanced shared lock state.

The host observer only reads owner/depth from shared WND metadata, with its
member offset derived from the production declaration and its region base
from the generated map. It observes actual table/MSG/queue state; no extra
export or production instrumentation is added. Extraction-only release-hook
replacement remains a separate seam test, not a claim about concurrent timing.

The default test runs a bounded subprocess control that compiles the entire
module with exactly one in-memory mutation: the selector's initial host clock
sample is moved after WND acquisition. The observer throws immediately at
owner 1/depth 1; the parent requires this specific assertion and exit 1, with
no signal or timeout. This is a deterministic contract sensitivity check,
not a contention/deadlock experiment or a real Windows reference test.

Run with Node 24:

```sh
node test/test-user-timer-clock-lock.js
node test/test-user-timer-clock-lock.cjs
```

Evidence: `scratch/runs/user-timer-clock-lock-20261211T3060/`. The initial
baseline reproduces all fourteen compile failures. The full-module checks
pass without runtime changes. An intermediate new parking assertion assumed
reason 1; inspection established the existing GetMessage reason-7 contract,
and the test now uses its actual scheduler resume path. No original assertion
was waived. Interval normalization, clock policy and production timer/queue
implementations are unchanged; no Windows parity or performance claim is made.

Adjacent validation passes eleven of twelve selected suites, including filtered
Get/Peek, starvation, WaitMessage newness/reentry, phase, capacity and retirement.
The additional untracked `test-settimer-foreign-thread.cjs` probe reports nine
passes and nineteen failures on unchanged dependencies. Repeating that probe
against exact published Git inputs produces the same nineteen failures; the
extracted dependency hashes match. Its foreign-HWND rejection expectations are
outside this clock/lock repair and remain unmodified, with both logs retained.
