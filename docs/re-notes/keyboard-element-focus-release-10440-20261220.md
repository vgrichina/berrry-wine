# Synthetic keyboard element-focus release, 2026-12-20

FOCUS-10440, base `aec78a900e4a098c8d1aff74d17742e124d7c2e9`.
Only `test/test-keyboard-focus-held-state.js` and this note are owned changes.
This exercises authored DOM events delivered to emulated Windows guest input;
there is no real-user capture, external OS hook, game run or Windows/Wine oracle.

The original element case reproduced unchanged: native USER returned lParams
`[0x01480001, 0x41480001]`, missing `0xc1480001` at old line 193.
`browser-input.js:handleKeyUp` recognizes the textarea proxy and calls
`releaseKeyAfterHold`; its existing minimum hold is 100 ms measured from the
original down, including genuine repeats. The fixture's `setTimeout` returned
1 without ever executing the release callback. Its non-bubbling element blur
already correctly avoided the window-blur cancellation listener. Neither
native dequeue ownership nor a new CapsLock regression caused this failure.

The causal repair is a fixture-local clock and cancellable timeout queue.
After down and ordinary proxy focus, the key remains held with only one down
queued. Repeat and actual proxy up arrive at 40 ms; at 99 ms both downs remain
queued, then at 100 ms the production callback releases and queues the up.
The original exact three-lParam expectation is preserved. The element case
now retrieves through an authored x86 CALL to the public PeekMessageA thunk,
checking actual HWND/message/VK, stdcall/RET stack and MSG boundary canaries.
A second legitimate press has clear previous-state; elapsed time alone cannot
fabricate its up, and no duplicate delayed release remains. Valid capture and
the physical-versus-queued async high bits retain their assertions.
Production bridge/renderer/host/WAT and ownership guards were not edited.

Node v24.18.1 checks:

- Full held-state suite PASS, normal and `--compat`: blur, hidden, actual up,
  element focus, same-process cooperative auxiliary/foreign first poll, and
  Stop/relaunch. ArrowUp/W/Pause retain both legitimate presses and exact bits.
- Public Worker Peek/GetMessage removal/state/RPC and Pause down/repeat/up PASS.
- Focus seed/transitions, process ownership, reentrant page-dialog capture,
  independent focus/cancellation, mobile keyboard/text/transitions, keyboard
  hook chains/global hook, layout boundaries, snapshot (29) and toggle (71)
  state cases PASS. Setter mapping 4272 calls and snapshot mapping 3132 calls,
  sparse boundaries, allocation failure, ABI and concurrent staging PASS.
- Two RAM-only fixture mutations are caught: discarded timeouts strand the
  physical down; bubbling element blur releases it prematurely.
- Syntax, unit discovery/tier check, no-Python, scratch-dependency and scoped
  whitespace checks PASS. No new standalone test was needed.

Separate failures remain unchanged: `test-keyboard-process-retirement.js`
fails in its extracted process_spawn context at `_processDirectory.set`,
before native input assertions. `CAPTURE_MODE=local` with the canonical module
in `test-setcapture-api-batch.js` fails before instantiation because detached
getImports has no context instance for `kernelHandleInformation`. An initial
argument-free `test-native-capture-binding.cjs` invocation also stopped at
path.resolve(undefined); its required artifact inputs were not supplied and
no native run was launched. None is reported as an input behavior failure.

Normal full-source RAM harness module SHA256:
`4a6f3290fef78cfe495c1aa1abc88f65d115d3f495e23fe2a66b65df11aeea31`.
Compat:
`22e614c04c7bfb705913c5f0902b364eac6da474b6f95fafc70a6ef45099423a`.
These include existing unadopted source WIP and the existing helper exports;
they are not published canonical builds. The 163-file current source manifest
SHA256 is `f8e0d5435c37f8e008bd975c89884d0cc4d39f1cc633fd84ce92c9953662e828`.
The canonical normal module used by the public Worker neighbor is unchanged:
`9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11`.

Initial free space was 1458126848 bytes, below the 1500000000-byte hard floor.
Only authorized RAM tests and tiny text edits were performed. No capacity poll,
cleanup, full build, commit, pull/push, source view, persistent module copy or
run allocation was attempted. The conditional run
`scratch/runs/keyboard-element-focus-release-10440-20261220/` and result.json
remain absent, not fabricated. Exact scoped Git/new-note patches and hashes
are retained in the task session. Publication remains pending safe headroom
and applicable checks; no full-build success is claimed.

CAPS10428, 09e11, Rome5, nativecleanup2, offlineHLP3, nativeHelp3, ordinaltest2
and MSGFILTER10436 changes remain preserved and unadopted. No worker, game,
box, media, deployment or generic observer/custody framework was created.
Box ID/state/expiry/stop receipt: null/null/null/null.
Telegram sendMessage API accepted message 6868; owner read status is unknown.
