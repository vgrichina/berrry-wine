# Original Civ II Win16 End of Turn: static release path, execution UNKNOWN

The original prompt and Return handler share a gating bit, and the handler can
clear a byte used by a game wait loop. **The retained Enter transaction is not
proven to reach that handler. No emulator defect or implementation fix is
established.** This is bounded static compatibility analysis of the original
Windows guest, solely to learn what Wine Assembly must implement.

Evidence: `scratch/runs/20261202-civ2-win16-end-turn-static/`.
No runtime, new input, build, download, worker or benchmark was performed.
The [previous route](civ2-win16-city-production-turn-20261202.md) accepted
Barracks selection, exited the city, displayed “End of Turn (Press ENTER)”,
and remained visibly at 4000 B.C. after one balanced Enter plus 80 batches.
That is neither completed production nor a demonstrated completed turn.

The retained `commands.ndjson` says keydown13 at2280, keyup13 at2290,
step10 to2300, then step80 to2380. More than ACK exists: `stdout.log` reports
`check_input` returning `0x100/0xd/0x1c0001`, then
`0x101/0xd/0xc01c0001`, both with keyboard focus `0x1000b`.
These are host polling/target-selection observations, not proof of guest
DispatchMessage, callback consumption, a gate decision or turn completion.
The selected log interval contains no WM_CHAR report. Its absence is not
proof that no character was consumed through another path. Captures/visual
interpretation are attributed to the prior reviewed route; none were copied
or newly inspected here.

## Original identity and bounded mapping

Original `test/binaries/candidates/civilization-2-win16/cd/CIV2/CIV2.EXE`:
1,741,824 bytes, SHA-256
`c5fce7d293d7825e6f9c5a96ee9c5bb4c7f5428646af037f15cdbdc56268e54f`.
This pins local identity, not external authenticity. Addresses below are
original NE segment:offsets, never assumed loaded selectors or runtime bases.
`static-metadata.json` records segment file positions, selected relocation
references and byte checks; `original-excerpts.asm.txt` annotates fixups.

| Original location (file offset) | Supported contract |
| --- | --- |
| LABELS.TXT lines44/45, zero-based entries27/28 after `@LABELS` count458 | “End of Turn” / “Press ENTER”. |
| `17:059d` (`0x5af9d`), `17:060c` (`0x5b00c`) | `push 0x1b` / `push 0x1c`, each followed by a relocated call to `55:0203`; subsequent calls draw the selected text. The latter is skipped if local `[bp-8] != 0`; that local is initialized to zero at `17:057f`. |
| `55:0203` (`0x11b803`) | Doubles the supplied index, reads the word from the pointer table at `143:0002`, passes it to `55:01dc`. This matches the external label indices; the table's runtime population was not observed. |
| `17:041b–0481` (entry `0x5ae1b`) | Drawing returns early if `88:0215 != 0`, `78:90dd == 0`, `88:0214 == 0`, `78:8b6c & 1 == 0`, or the signed vertical extent `88:020e - 88:020a <= 0`. In particular `17:045f` (`0x5ae5f`) tests that bit. These are draw conditions, not sufficient conditions for processing a turn. |
| `11:17ef` (`0x253ef`) | Byte-valued keyboard-command callback candidate. If word `95:0074 != 0`, values13/27/10 return via `11:181c` without reaching the turn release; other values take another call. This is a gate, whose semantic name (city/modal/tutorial/etc.) is **unresolved**. |
| `11:1ab2` (`0x256b2`) → `11:1ac7` (`0x256c7`) | When `92:0004 == 0`, the callback passes its byte argument to near `11:143e`; otherwise it calls `11:1578`. Earlier callback branches also exist; a complete command table is not claimed. |
| `11:144f` (`0x2504f`), `11:1468` (`0x25068`), `11:147a` (`0x2507a`) | Compare argument with13; test `78:8b6c & 1`; if both hold, `mov byte es:[90dc],0` (ES relocated to segment78), then leave this handler path. Other arguments/states take other behavior. |
| `11:2913` (`0x26513`), `17:2af3` (`0x5d4f3`) | Relocated callback installation: `11:17ef` at object field `+0x5f`, and at `88:0069` respectively. The exact Windows message number that invokes these fields is **not established** by these excerpts. |
| `33:3f69` (`0xbdd69`), `33:3efe` (`0xbdcfe`) | Writes `78:90dc=1`; another loop tests it and leaves that loop when zero. Continued looping also requires nonzero `78:90dd`, nonzero `78:90da`, `92:0004==0` and unchanged compared `78:8b94`. This supports a wait-release role for90dc, not an entire turn/year algorithm. |

Minimal decisive instruction chain:

```text
11:144f  3d 0d 00              cmp ax,13
11:1468  26 f6 06 6c 8b 01     es: test byte [8b6c],1
11:147a  26 c6 06 dc 90 00     es: mov byte [90dc],0
33:3efe  26 80 3e dc 90 00     es: cmp byte [90dc],0
```

The NE resource types are1/2/3/5/12/14: no RT_MENU or RT_ACCELERATOR.
No direct USER.178 TranslateAccelerator relocation was found. These bounded
facts do not exclude indirect calls or dynamically constructed acceleration.
The separate `MENU.TXT` supplies command labels; it is not evidence that the
visible end-turn text is a menu accelerator or a WM_COMMAND identifier.

## Maintained message contract versus execution

Read-only source pins and excerpts are retained. The Win16 adapter
`src/09e-win16-api.wat` GetMessage calls the shared handler and narrows MSG
fields to hwnd/message/wParam/lParam at offsets0/2/4/6.
DispatchMessage reads those fields, resolves the target procedure, and enters
a guest far procedure through `win16_enter_wndproc` when appropriate.
Its TranslateMessage adapter (line11861 onward) returns0, stating translation
happens at host input decoding. In `lib/renderer-input.js`, the ordinary
keydown tail queues a key message; `handleKeyPress` separately queues0x102.
For a keydown action, the harness invokes that character path only when
the parsed event carries a `charCode`. This describes source paths, not which path this Enter took;
intervening dialog routing and the original callback binding remain unobserved.
It does **not** justify prescribing a character variant.

Win16 TranslateAccelerator widens MSG and calls the shared accelerator
handler; a Win16 match posts WM_COMMAND. Its comment describes the queued
handoff, and the shared handler confirms it. That maintained facility's
existence does not show CIV2 called it for this Return transaction.
Original `1:1f55–1f7e` supplies one GetMessage → TranslateMessage →
DispatchMessage loop; it is not identified as the active gameplay pump.
Current source identity/relevant dirty patch are retained separately from the
prior runtime's module `f34cf840…`, HEAD `799b7fc48…`; no new build is claimed. The two WAT files and renderer-input.js match the
prior source pins; test/run.js differs, recorded in prior-source-comparison.json.

## One unresolved boundary and smallest discriminating observation

**Unsupported boundary: the polled Return transaction for focus0x1000b →
original `11:17ef` → gated release store `11:147a`.** We have neither a
message-to-callback binding nor execution/state evidence for that handoff.
The draw bit shared with the release path narrows the investigation but
unchanged pixels cannot locate the failure.

In a separately authorized future ordinary route, retain one bounded,
correlated trace around the existing visible Enter transaction: the guest
message tuple and resolved far procedure, callback `11:17ef` argument, its
`95:0074` / `92:0004` branch decisions, and `78:8b6c & 1` / `78:90dc`
before and after `11:147a`. Resolve loaded segment selectors from that run.
No new key variant, forced call, guest write or repeated input is proposed.
A delivered guest message without callback entry leaves routing/binding open;
callback entry plus a taken gate establishes consumption without release;
a release store followed by a loop exit moves the ambiguity beyond input.
No callback hit alone, and no store alone, proves a completed turn.

The displayed prompt documents the user action requested. The prior route
already attempted it. Whether a remaining city/modal/tutorial gate demands
another user action is unknown, and95:0074 must not be named from its number.
Only a subsequent original turn-state/year/production consequence would
establish turn completion. No new gameplay or promotion gate is added here.

Reproduce static checks only:

```sh
node scratch/runs/20261202-civ2-win16-end-turn-static/inspect.cjs
```

Nine tiny exact byte checks, twelve bounded ranges, two label indices and
resource parsing pass; all16 original/source/retained-log pins match readback.
The first inspection helper invocation had a Node execFileSync options-type
error after producing static artifacts; corrected helper completed. No guest
was launched. Relevant original/source hashes and selected excerpts are retained;
Git plus `relevant.diff` and `owned-new.patch` recover the reviewed text/source.
The global evidence checker reports97 unrelated containment errors,62 missing
references and280 invalid records; it ran before this run's result publication.
New evidence stays below10MB and free/home above6GB. Own-note-only commit,
strict main pull/push; `result.json` last. No rejection or box was created:
box ID/state/expiry/create/delete/stop receipt are all null.
