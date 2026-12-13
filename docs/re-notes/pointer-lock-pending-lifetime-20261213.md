# Cancelled browser pointer-lock request lifetime, 2026-12-13

The browser controller lost the identity of a pointer-lock request when its
press was cancelled. A later native grant could retain capture and forward
relative input. A fresh ordinary press could also request capture again and
inherit the obsolete request's gate or unlock cancellation.

`lib/browser-input.js` now retains one request token through native denial or
confirmed unlock and Promise settlement. Cancellation marks that token without
giving its ownership to a later press. A cancelled grant requests one exit and
discards its frozen-coordinate and relative stream until native unlock. Its
unlock cannot release a fresh ordinary press. Promise rejection updates only
its own token and press; untagged DOM error events defer to Promise identity
when the method returns a Promise. Legacy void methods retain their error-event
path. No callback retries a request. Explicitly synthetic DOM downs cannot
request capture. A cancelled press retires its late physical UP once, and
cancellation clears bridge ownership before calling the renderer.

Automatic expiry, explicit capture, external locks with no controller request,
optionless standard/prefixed method calls, and ordinary relative count delivery
remain covered. The renderer is unchanged: its physical absolute reference
guard from `a11c14194` retains SHA-256
`262310c5e53bff379d3d54bf1c0d3b58fc2cee464493d55a37dfb9e21e104ab7`.

## Executed proof and oracle qualification

Evidence is in ignored run
`scratch/runs/pointer-lock-pending-cancel-compatibility-fix-20261213T4616/`.
No original game was used. This is Win98 emulator compatibility and browser
controller ownership, not a Windows capture-policy reference.

`test/test-pointer-lock-pending-lifetime-web.js` uses Chromium 152, actual
production browser scripts, renderer and host imports, and an authored checked
PE. Guest x86 invokes public DirectInput Acquire, GetDeviceState and
GetDeviceData through COM vtables with real guest TIDs 1 through 16. PEEK and
consume must agree and consumption must empty the buffer. Every case first
proves fresh trusted acquisition, native trusted lock-change, a held guest
button (128), its UP, and physical relative counts (+20,-10).

The rare cancellation order is authored: a DOM blur is dispatched through the
installed listener after DOWN and before the genuine native lock-change. The
method wrapper invokes Chromium's real native request synchronously during the
trusted DOWN, but controls its returned Promise's settlement. The exit wrapper
also holds the native exit invocation briefly so an actual trusted motion can
test suppression before genuine native unlock. This is controlled settlement
and exit dispatch, **not native permission latency or a genuine OS blur**.
Duplicate change and synthetic-down controls are explicitly authored DOM events.

The baseline retained lock without requesting exit and delivered (+30,-15)
to public DirectInput after cancellation, despite a balanced DOWN/UP pair.
The first qualified exact-source reversion reproduced 32 assertions across
16 TIDs. The final strengthened oracle also checks synthetic attempts and
duplicate change handling: exact original source restores 64 failures across
16 fresh scopes, with positive held controls and later acquisition still
qualified. Candidate explicit and automatic cases pass across all 16 TIDs;
two further cases exercise Chromium's genuine native methods through the
prefixed-method fallback. Separate browser mutants disabling cancelled-grant
exit and obsolete-stream suppression fail two and one assertions respectively.

`test/test-pointer-lock-pending-lifetime.js` independently exercises the actual
controller handlers with authored DOM/renderer objects and real native JS
Promises. Its 48 cases cover blur/hidden cancellation, cancellation after UP,
fresh ordinary ownership through late grant/unlock or denial, delayed error
after a later request, once-only settlement, no retry, synthetic downs, guest
replacement and completion after cancelled guest closure. They establish rare
event orders; they do not establish native permission timing or guest gameplay.
Five targeted mutants fail: forgetting the cancelled token, omitting exit,
forwarding obsolete motion, letting stale DOM errors clear a Promise gate, and
allowing synthetic request attempts. An initial synthetic-attempt counter ran
after an assertion that production caught; moving the counter before that
assertion made the negative control valid. Its earlier false PASS is retained.
The inherited untracked pending-cancel fixture passes all 36 cases unchanged
and remains untracked.

## Validation and retained boundaries

The Node 24 PATH-locked full build and load-PE caller gate pass. Browser tests
retain module SHA-256
`e6ad6ab58a173a702a2a256cd2659ab6f6d5923efabc858a16a9395bb8092439`;
each report hashes the frozen served scripts. Final full builds include the
concurrently published profile-integer work (`bdff67a808` module), separately
recorded; this task changes no WAT or storage code. DirectInput reacquisition,
foreground focus, held keyboard cancellation, process retirement, pointer
receipts, automatic detection, browser latch and guest replacement checks pass.

Existing release, overlapping-request failure and DirectInput focus-acquire
fixtures remain RED; no expected value or foreign fixture was changed. The
older browser lock-gate fixture changes GREEN to RED because its first section
sets and clears the fake native lock property without delivering either
lock-change event, then replaces the app while its void request remains
unresolved. A run-only qualification adding those two missing events passes
on both original and candidate source, including automatic expiry, explicit,
DirectInput, legacy error and externally acquired lock controls. Its tracked
source remains untouched; the unqualified fixture failure is retained.

Earlier combined native runs hit Chromium's repeated-request limit. Every final
TID therefore uses a fresh finite browser scope, serially, with no permission
or profile override. One added trusted-dispatch probe used a microtask flag that
expired between native DOM listeners; that scope was explicitly terminated and
closed. The corrected probe observes the actual current native DOM event.
Acquisition timeouts, admission-only lock timeouts, and that intentional SIGTERM
are retained separately and are not baseline defect evidence. Closed endpoints
were never reused.

Native WebKit and unidentified duplicate legacy void-API error ordering are
not qualified. Guest retirement checks do not invent a new Win32 capture
policy. Native Windows parity would require a real Windows VM, never Wine.
The browser fixture is page-cooperative: Worker Stop/memory-release ACK is null;
browser closure, pipe EOF and supervised PID absence are separate evidence.
No original game, capture recording, performance measurement, deployment or
Boat box was used; box ID, state, expiry and stop receipt are null.
