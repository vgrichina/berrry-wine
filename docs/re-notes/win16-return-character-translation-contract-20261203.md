# Win16 Return character ownership: browser producer versus raw CLI key

Run `20261203-win16-return-character-translation-contract`, 2026-12-03 UTC.
**Return translation belongs to the browser input bridge in the current
ordinary browser path. Ordinary CLI `keydown:13` is a raw virtual-key action;
it does not have the same character contract. Neither host poll nor USER113
fills in that missing producer step.** This explains the source contract
behind the later `b700dc4dd` observation without demonstrating an emulator
bug or justifying a new translation fallback. No production or maintained
test file was changed.

This is emulated Windows input compatibility work. No real user input was
captured. No game, actual browser, guest binary, download, guest write,
forced call, alternate-key trial, replay, timing, Boat box or worker was used.
The ordinary Return path was examined in source and small fixtures only.

## Source contract

| Layer | Current responsibility |
| --- | --- |
| `lib/browser-input.js`, `charCodeFromKeyEvent` and `handleKeyDown` | For unmodified `e.key === 'Enter'`, calls `renderer.handleKeyDown(vk, info)`, then `renderer.handleKeyPress(13)`. Calls `preventDefault`; sets `suppressTextInputEvents=2`. |
| Same bridge, `handleKeyPress` / `handleBeforeInput` | Suppresses ensuing text events while that counter is positive, preventing another copy from ordinary keypress/beforeinput. This is a finite event suppression policy, not arbitrary event deduplication. |
| `lib/renderer-input.js`, `handleKeyDown` | Publishes physical/async state and normally queues WM_KEYDOWN. Records the keystroke lParam in `_charLParam`; does not infer a character from Return. Dialog, menu and native-edit consumers can intercept keys. |
| Same renderer, `handleKeyPress` | Consumes `_charLParam` (or repeat count 1 without a keystroke); normally queues WM_CHAR. Native edit routing can instead send directly; suppression/ownership guards remain applicable. |
| `test/run.js`, scheduled and control `keydown` handlers | Calls `handleKeyDown(ev.code)`; calls `handleKeyPress` only if `ev.charCode` was supplied. Ordinary `keydown:13` supplies no such value. No explicit character input was used in this investigation. |
| `host.js`, `h.check_input` | Calls renderer `takeInput`, records the event and returns packed msg/wParam. Separate imports preserve full wParam/lParam and route keyboard input to the polling guest's focus. No Return translation. |
| `test/run.js`, replacement `h.check_input` | Selects pending/cross-thread/button input first, otherwise `renderer.checkInput()` (which delegates to `takeInput`). Same event forwarding, no Return translation. |
| `src/09e-win16-api.wat`, GetMessage / PeekMessage adapters | Call the corresponding Win32 retrieval handler, then narrow the returned MSG. HWND goes through `win16_h16`; scalar keyboard wParam remains the same low word; keyboard lParam remains intact. No character generation in these adapters. |
| Same file, `$win16_TranslateMessage` (USER113) | Returns AX/EAX=0 via `win16_api_return(4)`; does not examine or change MSG or queue a character. Its comment's delegation to host input is accurate for the browser producer, not a promise that `check_input` translates raw keys. |
| `src/09a5-handlers-window.wat`, Win32 `$handle_TranslateMessage` | Relies on browser characters too. Its special custom-control Backspace fallback does not cover Return. Virtual-key return values differ from USER113, but this investigation does not change those API semantics. |

The existing [Civ II base note](civilization-2-mge.md#gameplay-city-screen-naming)
already documents that `ctl key` sends keydown/keyup only and that letter
commands require a separate character action. The CLI parser's action comments
also distinguish keydown from keypress. Treating an ordinary CLI keydown as an
ordinary DOM keystroke therefore assumes parity the current interface does
not promise. Whether the CLI should gain such parity is a separate interface
policy question; adding unconditional Return translation in USER113 would
also translate an already translated browser key and risk two characters.

## Characterization and regression findings

The ignored run's `inspect.cjs` executes the production browser bridge against
a modeled DOM, actual renderer methods and both host poll implementations.
A tiny compiled closure contains verbatim Win16 GetMessage finish, point
narrowing and USER113. Under each host, the expected Win16-shaped tuples are:

```text
ordinary raw CLI producer:
  (011f,0100,000d,001c0001)
  (011f,0101,000d,c01c0001)
modeled ordinary browser Enter, including keypress/beforeinput follow-ups:
  (011f,0100,000d,001c0001)
  (011f,0102,000d,001c0001)
  (011f,0101,000d,c01c0001)
```

All four producer/host combinations pass exact order, parameters and queue
exhaustion assertions. Browser cases contain exactly one character, preserve
its down-event lParam, and remain unchanged across USER113; raw CLI cases
contain only their two physical edges. This is bounded positive fixture
characterization, not proof of complete character absence in the earlier game
run. No synthetic character workaround was applied: only the production
browser bridge emits the character in the browser fixture.

Seams are explicit: modeled DOM rather than a real browser; Worker ownership
token without a Worker; fixed handle-map result `011f`; scalar parameter
helpers and API-return stub; fixture population of the intermediate Win32 MSG.
**The test does not execute full GetMessage/PeekMessage hardware retrieval,
far guest dispatch, or the original game. It is not the maintained end-to-end
regression required before claiming a concrete emulator correction.** No such
correction was demonstrated, so no maintained test or source ownership was
acquired. The fixture stays with its run evidence rather than becoming a
misleading conformance test.

Existing input checks also pass: `test/test-browser-key-reentrant-extra.cjs`
(modeled DOM ownership/cancellation) and
`node --max-old-space-size=256 test/test-cli-tick-ms-input.js --source-only`
(production CLI scheduling, dequeue/dispatch, duplicate records, balanced
input, priority and trace bounds). The first is existing untracked shared WIP,
read and executed without modification; its patch and hash are retained.
Inspected `test/test-translate-message.js` covers Win32 MSG immutability,
return values and custom Backspace, not ordinary Win16 Return delivery.
Existing untracked `test/test-translate-keyboard-generated-input.cjs` and
`test/test-win16-getmessage-filter.cjs` likewise disclose retrieval seams;
their source inspection cannot qualify a full input-to-guest regression.

The tiny WASM fixture ran once under a free weighted emulator slot (1), with
30-second test and 60-second outer bounds. It passed and released its lock.
The two JS-only existing checks do not instantiate an emulator. No full build
was run: this publication changes documentation only. No rejection occurred.

## Exact remaining boundary

The [later original run](civ2-win16-character-release-handoff-20261203.md)
positively observes ordinary Return WM_KEYDOWN → USER113 AX0 → USER114 →
original wndproc. Its output cap prevents downstream evidence. Its phrase
“positive upstream translation gap” must not be interpreted as proof that
host translation is broken: the raw CLI producer differs from the browser.
The [word00d0 rejection](civ2-win16-command-selection-table-static-20261203.md)
remains correct and was not reinvestigated.

Original WM_CHAR receipt, P+39 byte handoff, release store and turn advancement
remain UNKNOWN. The smallest missing regression is an ordinary producer
through actual USER retrieval and Win16 dispatch with a receiving guest,
preserving HWND/wParam/lParam/order and exactly one character. This task does
not claim that fixture or a Windows reference result. A source change needs
that concrete failing contract first; neither USER113's no-op nor the
truncated game observation supplies it alone.

Evidence includes test outputs, exact source hashes, relevant Git binary
diffs and untracked dependency patches. Source hashes are post-read pins,
not an exclusive lease over shared WIP. `result.json` is written last after
publication. No box exists: ID, state, expiry, creation/deletion and stop
receipt are all null. All owned processes and locks are released at close.
