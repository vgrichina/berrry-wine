# Disciples II current movement and capture blocker, 2026-12-05

Task T-c2cdfca7/T-797f7d86; evidence:
`scratch/runs/disciples2-current-battle-gameplay-20261205T201220/`.
This is guest-input/rendering compatibility inside the Windows 98 emulator.
No real-user input capture, guest patch or forced state was used.

The single fresh ordinary startup reached the personally inspected main menu,
then followed the canonical quest input recipe. Personally inspected
`leader-before.png` at batch 2517 shows Huun'reh at the capital with Move
20/20; `leader-after.png` at batch 2829 shows displacement and Move 16/20.
All 128 original media files matched the retained pinset before execution.
Every granted control request contained at most five total guest steps,
with a nonce identity check before its commands. The canonical scheduled
mouse/key presses all have releases before batch 2829.

The retained gameplay WASNAP was checked offline with the production container
reader. Its module identity is
`9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d`;
the actual current base module is
`15217e722d8331b58623307ce79915eaf2ea03c893d89eafdc4908bcda69db83`.
`lib/snapshot/session.js` therefore refuses with
`snapshot: module sha256 <current> != saved <saved> (a different build)`.
This is an exact offline preflight finding, not a claimed runtime restore.
No checkpoint contents or identity gates were changed. The authorized fallback
was the one ordinary startup above.

At 20:16:37.439Z its native supervisor received SIGTERM, before its 600-second
deadline. The native receipt records incoming-signal and a graceful guest
harness exit 0, with no leaks. Sender information is unavailable to the Node
signal callback and remains UNKNOWN. The disk guard did not trigger; its
minimum was 3,142,467,584 bytes. This is interrupted execution, not normal
task completion or a game defect. The next controller attempt encountered
ECONNREFUSED during its identity request, before sending the intended mouse
command. That failed scope was closed; no further endpoint contact or second
ordinary game startup followed. No battle consequence is claimed.

That attempt exposed a concrete controller gap: the scratch controller checked
the nonce but did not check a local terminal receipt before transport.
`tools/disciples2-bounded-cli.cjs` now requires `isClosed`, checks it before
identity transport and again before guest commands, refuses grouped requests
exceeding five total steps, serializes ACKs, and permanently closes on transport
failure, nonce mismatch or quit. It accepts ordinary guest controls only.
Focused tests cover pre-existing closure, closure during identity verification,
wrong nonce, grouped credits, quit and sticky UNKNOWN.

The initial harmless actual CLI fixture passed balanced keys and a two-batch
recorder window. A separate fresh harmless fixture on port 19223 exercised the
maintained controller: the five-step grouped request included key release,
the WARP reached END at batch 12, both boundary records existed, and a process
FD scan proved the writer closed before quit. A post-quit request was refused
locally without any transport. Both fixtures exited 0 without leaks. These
small fixtures establish the controller/recorder contract, not game replay
qualification.

No new gameplay snapshot or gameplay WARP was made. Strict FULL V8/SpiderMonkey
gameplay replay, all-instance memory/global endpoints, 8–12-second guest work
and presentation denominators consequently remain unavailable. The additional
perf-suite entry is explicitly excluded with CPU null. The canonical recipe
and all qualified captures are preserved. No shared-host final CPU, quiet box,
worker or public deployment occurred. Finalization's shell command was rejected
because it included `rm -f` cleanup of the task-owned temporary board-read file.
That cleanup was not retried or bypassed; the harmless file remains in `/tmp`.
The rejection is preserved on the board and in the result. All historical
UNKNOWN and rejected scopes remain untouched. Box ID, state,
expiry, create time and stop receipt are null.
