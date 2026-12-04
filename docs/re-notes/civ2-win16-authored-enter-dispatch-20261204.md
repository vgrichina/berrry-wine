# Original Civ II: authored NE Enter delivery passes

Run `20261204-civ2-ne-enter-dispatch`, 2026-12-04 UTC.
**No new compatibility defect was reproduced in ordinary browser Enter
delivery.** An authored NE guest receives exactly WM_KEYDOWN, WM_CHAR,
WM_KEYUP through full USER retrieval, USER113 and executed USER114 far
callbacks. No production correction or maintained regression was added: the
requested failing contract was not found. Existing per-window LONG isolation
and four-word reset controls were not repeated or changed.

This tests the emulated Windows 98 input API, never real-user capture. No
original executable was run, no game input was sent, and no source-tree archive
was generated. No original turn/year advancement is claimed.

## Newly exercised boundary

The earlier [Return ownership note](win16-return-character-translation-contract-20261203.md)
tested the browser bridge and extracted message-narrowing functions, explicitly
leaving full retrieval and far guest execution untested. This investigation
closes that authored transport boundary, using the current shared dirty source
without changing or publishing another owner's WAT.

`probe.cjs` in the ignored run generates a three-segment NE image with real
USER import relocations and a relocated callback pointer. It compiles the full
production source closure, adding only one setup export to register the window,
focus it and obtain its mapped Win16 handle. It does not replace the loader,
message APIs, memory translators, x86 interpreter or callback return helpers.

A small modeled DOM executes the production `lib/browser-input.js` bridge and
the actual renderer input methods. One unmodified Enter down/up is dispatched;
modeled keypress/beforeinput follow-ups test the bridge's existing suppression.
The character comes from that bridge, with no explicit renderer character
injection or synthetic guest message. Actual browser `host.js` imports feed
the resulting queue to the guest.

Two fresh instances execute these authored guest loops:

- USER108 GetMessage, USER113 TranslateMessage, USER114 DispatchMessage.
- USER109 PeekMessage with PM_REMOVE, USER113, USER114.

Each loop retrieves three messages with keyboard range `0100..0102` and a NULL
window filter. Its far callback executes x86 instructions to log its actual
Pascal arguments, returns sentinel DX:AX=`8765:3210`, and executes RETF 10.
The test checks bounded completion, three successful retrievals, exactly three
callbacks, empty renderer queue, and restored CS/SS/DS/SP/BP.

Both loops produce the same receiving-callback tuples:

| HWND16 | Message | wParam | lParam |
| --- | --- | --- | --- |
| `0101` | `0100` WM_KEYDOWN | `000d` | `001c0001` |
| `0101` | `0102` WM_CHAR | `000d` | `001c0001` |
| `0101` | `0101` WM_KEYUP | `000d` | `c01c0001` |

The full HWND is `00018042`; its low word differs from mapped `0101`, so
accidental handle truncation cannot satisfy these assertions. USER113 returns
zero as implemented, without losing or duplicating the browser-produced
character. Its no-op does not justify an additional Return translator.

## Limits and recovery

This is a modeled DOM, not an actual browser or Worker execution. Window/focus
registration is fixture setup rather than guest CreateWindow. The receiving
procedure is authored, with no Civ II object, selection logic, callback-field
binding or turn gate. Filtered retrieval excludes unrelated startup messages;
no concurrent-input, modal or accelerator claim is made.

The latest [browser route](civ2-win16-shorttmp-browser-turn-20261203.md)
never reached the end-turn prompt, and the
[readiness analysis](civ2-win16-viewing-pieces-readiness-static-20261203.md)
distinguishes Viewing Pieces from that prompt. This passing transport test
does not resolve that original selection-to-readiness boundary or prove the
original byte callback/release store executed. Those remain UNKNOWN.

The run retains its authored generator, exact module and fixture hashes,
receiving tuples, test output, source HEAD and relevant binary Git diff.
The source diffs before and after the probe are byte-identical. Git plus that
diff and the generator recover the test; no original media copy is needed.
The ordinary full `flock /tmp/wine-build.lock bash tools/build.sh` passes;
its log is retained. The authored probe also passes (module SHA-256
`1e1d4d37fee8babcf269d2644162c5faabf1e8f9ecb540aabe691a9adc8f129c`). `result.json`
is written last after publication evidence. Only this note is published.
No box was created: box ID, state, expiry and stop receipt are null.
