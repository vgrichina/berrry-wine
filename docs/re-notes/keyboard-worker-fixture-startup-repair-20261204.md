# Worker keyboard fixture startup repair — 2026-12-04

The retained startup discrepancy was a fixture initialization error. The repaired
`test/test-native-keyboard-removal-state.cjs` passes the original combined ordinary
A down/up case through production renderer producers, host imports, RPC and a real
Worker. This is emulated Windows keyboard/message compatibility for guest programs,
not real-user input capture. Production code and foreign WIP, including LF2 pins,
were read-only throughout; no production defect or original-game result is claimed.

## Exact cause and calling convention

The retained caller manually wrote `[return=0, twelve arguments]` at ESP
`0x510000`. Its expected final ESP `0x510034` was correct for the 52-byte stdcall
frame. The tiny wndproc's `ret 16` was also correct for four callback arguments.
Returning zero versus TRUE could not repair the missing continuation.

`handle_CreateWindowExA` removes those 52 bytes, saves HWND and the API return
address (eight bytes), and pushes a 20-byte wndproc frame for WM_NCCREATE. Thus
the callback enters at `0x510018`. Its `ret 16` consumes 20 bytes and reaches
`0x51002c`, leaving the saved return and HWND at `0x51002c`/`0x510030`. Those
are precisely the two words that the creation continuation must eventually pop.

The authored fixture populated only API IDs, **after** calling `init_thread`.
It supplied no continuation marker entries at all. In production, `08-pe-loader.wat`
publishes CACA0029 (WM_NCCREATE completion), CACA0001 (creation return) and the
activation/focus/move/size continuations. `13-exports.wat:sync_thread_thunk_globals`
discovers these while `init_thread` scans the shared metadata. Without CACA0029,
the callback return target stays zero: execution halts immediately after the first
wndproc instead of executing the continuation. This explains both the exact
eight-byte residue and why zero/TRUE wndproc returns showed the same failure.

`test/test-native-peek-get-confirmation.cjs` uses the same incomplete startup table
and a single `run(10000)`. It records ESP but does not assert startup stack cleanup;
its later message checks cannot establish that the creation chain completed. That
maintained test was inspected and left unchanged.

The repair publishes the seven required marker entries before `init_thread`,
following the loader/Worker contract. It resumes bounded execution through callback
continuations. Like public callers in
`test/helpers/directdraw-live-palette-colors.js`, each API invocation now uses an
authored x86 caller: push arguments right-to-left, CALL the public thunk, record
EAX and ESP, then RET. `call_func` itself pushes four dummy arguments plus its zero
sentinel, so the caller starts at `stack - 20`. Every API must restore exactly
`stack - 20`; the caller RET must leave exactly `stack - 16`. Both assertions
remain mandatory for every call, including CreateWindowExA. Distinct caller code
addresses avoid modifying already decoded x86 blocks.

The wndproc records the actual startup messages and returns TRUE with `ret 16`.
Observed callbacks were `[0x81, 1, 0x18, 0x1c, 6, 7, 3, 5]`; the test requires
WM_NCCREATE then WM_CREATE, literal HWND `0x10001`, and complete caller cleanup
before it signals readiness for input.

## Observed keyboard integration

Exactly one ordinary A down/up pair was produced with the real renderer methods,
with no posted key-shaped messages, input-import override or private keyboard
state setter. Both physical edges were queued before guest retrieval. For each
edge, PM_NOREMOVE followed by GetMessageA returned TRUE and the literal MSG prefix:

| Edge | HWND | message | wParam | lParam |
| --- | --- | --- | --- | --- |
| A down | 0x10001 | 0x100 | 0x41 | 0x001e0001 |
| A up | 0x10001 | 0x101 | 0x41 | 0xc01e0001 |

Synchronous GetKeyState/GetKeyboardState observed A as up before down removal,
down after down removal and through the up PM_NOREMOVE, then up after up removal.
Scalar values were `0`, `0x8000`, `0`; snapshot bytes were `0`, `0x80`, `0`;
GetKeyboardState returned TRUE at every checkpoint. The final filtered Peek was
empty and the renderer queue was exhausted.

Each MSG timestamp was bracketed by actual GetTickCount calls and matched
GetMessageTime. Each MSG point matched GetMessagePos (zero in this run). These
checks follow the actual retrieval-time tick and retained keyboard-position
semantics; the fixture invents neither timestamp nor cursor coordinates.

## Validation and recovery

Evidence: `scratch/runs/20261204-keyboard-worker-fixture-startup-repair/`.
`focused-1.log` is the passing, fresh Worker execution under slot 1, internal
15-second deadline and external `timeout 25s`. The locked full
`flock /tmp/wine-build.lock bash tools/build.sh` passed (`full-build.log`).
The retained prior failure, focused pass and rebuilt module all have SHA-256
`356b5c1cee17c3ad04a77a12168729462209d26d760bb208dea67abf04dd1287`.
Compiler input hashes matched current source and the captured relevant production
binary diff stayed unchanged (`coherence.json`). Thus no module/source substitution
or production change explains the repair. No further runtime attempt was needed.

Git plus the retained relevant binary diff and owned new-file patches recover the
tested source. The exact module and compiler facts are retained. The earlier failed
process scopes remain closed; this task used one fresh Worker and terminated it
in `finally`. No game, browser, download, performance route, Wine reference,
worker agent or Boat box was used. Box ID/state/expiry/stop receipt are null.
The slot and build lock were released and disk remained above 6 GiB.
`result.json` is written last after publication and ownership release.
