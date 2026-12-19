# Win16 game API integration — 2026-12-19, worker 10032

Integrated the released 9968/10020 TimerCount and DefFrameProc work and the
22-line 10024 MapVirtualKey candidate into the production Win16 dispatcher.
This is guest Windows 98 compatibility work; input and binary inspection concern
only the emulated game. No Wine reference, deployment or host input capture.

TOOLHELP.80 samples the guest clock once, writes the two TIMERINFO elapsed
DWORDs only when the caller's size is sufficient, and returns a Pascal BOOL.
USER.445 uses real MDICLIENT state, child selection, geometry and synchronous
activation/focus/nonclient callbacks. Default forwarding removes the extra
client WORD while preserving far arguments and the full DX:AX result. A native
MDICLIENT forwards focus synchronously to its active child; a far subclass gets
the message and retains control. Unsupported child-control-menu operations still
fail fast. The new dispatch continuation has an explicit callback lifetime review.

KEYBOARD.131 reads its two WORD arguments before acquiring the call32 frame,
uses the shared real mapping implementation for documented types 0–2, narrows
the result to WORD and returns with Pascal cleanup. Reserved types and unmapped
keys retain explicit zero semantics. It preserves registers, selectors, flags
and caller input. The first original WinRoids Z/type-0 call now returns scan 2C.
The five union anchors were updated to their exact resulting source lines.

The existing WINDOWPOS test failed on published e05d6dbc and the candidate;
that baseline was not clean. A named in-memory diagnostic caught zero_memory
clearing the fixture's code segment through call32 scratch allocation. The
fixture installed synthetic segment indexes 1–3 but left the next-selector
cursor at zero. Reserving those indexes at test_init matches the NE loader's
invariant. All original assertions remain. Eight causal controls cover published
baseline/candidate × normal/compat × reserved/unreserved cursor: all four repaired
cases pass; resetting the cursor reproduces all four failures. Earlier exploratory
control attempts did not correctly inject the mutation; controls-final.log and
controls.json contain the final effective controls.

Validation passed:

- 16 imported NE USER.445 calls, 15 TOOLHELP.80 calls and 57 KEYBOARD.131 calls,
  each against both complete in-memory production builds and both canonical
  modules produced by the required full build.
- Normal/compat MDI defaults, MDI child resize, WINDOWPOS/focus/modal/keyboard,
  atoms/Toolhelp, OEM buffers and ToAscii neighbors: 18 focused runs total.
- Six Win32 mapping suites: ordinary, modifiers, sided type-0, type-2 controls,
  extended navigation and keypad. All three new .js tests are in the unit tier.
- `flock /tmp/wine-build.lock bash tools/build.sh`, with the documented optional
  combined-WAT output disabled. The initial attempt identified the required
  dispatch callback review; after adding it the complete build passed all gates.

The shared checkout contains unrelated WIP. Source and runtime reads were pinned
to published e05d6dbc66556468daca5674ef50fda585a7df2a plus only the owned files,
using the retained 9968 source-view helper and this run's narrow override.
Normal module SHA-256: 545a0f80652bfb92f3e133a9ed8a9a9aaf709d836bfd0f44070c8a5b91fbd19e.
Compat: 72907a7757a16b1720540a67d699a3028164b2570236e3c18ed42ebb26f1eac2.
Compiler input hashes, build receipt and binary XOR diffs are retained. The build
and originals began only after storage worker 10028's actual freed-space notice;
disk guards stayed above the 1.5 GB floor. No Git index migration was repeated.

Original games used their already verified five-file packages in place:

- WinRoids: File → New Game → Options now constructs its dialog, then fails at
  the next missing KEYBOARD.133 GetKeyNameText, batch 3624, return 0013:0802.
  That failed native scope exited 1 and was closed. A fresh ordinary game run
  accepted Space/Up/Z down/up and exited 0 through File → Quit at batch 3780.
  An idle control has an identical batch-3623 starting image; at batch 3778 the
  action run shows a circle around the rotated ship and a half green/red bar,
  while idle has no circle and a full green bar. Score stays zero in both.
  This proves an input-dependent visible game consequence and guest Quit;
  it does not prove a hit, completed Options, or full playability.
- WinTrek: startup now creates its frame and MDICLIENT, then fails at the next
  missing USER.451 TranslateMDISysAccel, batch 17, return 0010:0229. The failed
  scope exited 1 and was closed; gameplay and guest Quit remain unproved.

No candidate manifest or desktop registration was changed: the Options and MDI
message-loop blockers remain. Foreign WIP, manifests, notes, original packages,
archives, recovery maps/helpers, holds and storage-selected files were preserved.
No boxes, downloads, game/module copies, workers or stale endpoint contacts.

Evidence: `scratch/runs/win16-game-api-integration-10032-20261219/`.
The run's final Git receipt identifies the explicit own-file commit and strict
pull/push; result.json is written last after ownership release and Telegram.
