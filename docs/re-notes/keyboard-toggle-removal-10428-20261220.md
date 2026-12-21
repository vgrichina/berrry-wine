# CapsLock removal state, 10428 (2026-12-20)

Uncommitted compatibility repair on `aec78a900e4a098c8d1aff74d17742e124d7c2e9`.
Only authored synthetic input is used; no game, Wine, real-user input capture,
OS hook, browser launch, worker agent or remote box was used.

## Cause and contract

The original `test-keyboard-thread-toggle-state.cjs` reproduced **41 PASS /
30 FAIL**. The original `test-native-keyboard-toggle-removal.cjs` reached the
real Worker GetMessage removal and returned **0x8000 instead of 0x8001** for
the first CapsLock down. Its snapshot was 0x80 instead of 0x81.

The production backend explicitly left toggles unmodeled, and SetKeyboardState
published all 256 entries to the renderer's async map. Renderer message flags,
host ownership and RPC delivery were correct. The fixture's original low-bit
expectation was correct; ThreadManager/context aliases were not the cause.

Microsoft's [GetKeyState](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getkeystate)
defines the down high bit and toggle low bit.
[GetKeyboardState](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getkeyboardstate)
advances the calling thread's table on removal, independently of other queues;
AttachThreadInput is the documented sharing exception, which remains unsupported
by the existing emulator policy.
[SetKeyboardState](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setkeyboardstate)
changes that private table without changing system/device state.
[WM_KEYDOWN](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-keydown)
defines lParam bit 30 as the previous-state/repeat discriminator.
[PeekMessage](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-peekmessagea)
distinguishes PM_NOREMOVE and PM_REMOVE. These are documented contracts, not
measured Windows VM reference results.

Adding private toggle bits exposed a second production defect: retained input
committed state in shared dequeue using stale `pending_input_lparam`, then
committed it again in `keyboard_hook_from_queue`. Previously the repeated down
write hid this; XOR toggles canceled. Shared dequeue now passes its own lParam,
and the hook helper no longer duplicates the commit. Direct removal also passes
its retained lParam explicitly. Callback frames and dispatch remain unchanged.

The repair keeps CapsLock/Kana/NumLock/ScrollLock bits in each existing guest
instance's private USER timeline, resets them on instance reuse, and implements
SetKeyboardState without renderer publication. Mouse reconciliation, reserved
host snapshot bits, allocation failure and partial host failure policies remain.

## Actual checks

Node **24.18.1**, full current source compiled only in RAM through the standard
`test/compile-src.js` helper; no source view or persistent module copy.

- `node test/test-keyboard-toggle-removal.js --source`, and `--source --compat`:
  PASS. Both include all **71 original state cases unchanged** and **29 snapshot
  contract cases**. Real renderer -> WineAssembly host -> RPC -> owning Worker
  executes public USER thunks. Distinct `init_thread(0/1)` instances share memory
  with actual thread IDs 1/2; no state setter/input import is mocked.
- Each mode covers direct removal, repeated PM_NOREMOVE before removal,
  rejecting mouse-filter retention with a stale final host key-up lParam, and
  another thread forwarding input to the window owner. Respectively **5/15/15/15
  retrievals** (direct/retained/filtered/forwarded), exact key payloads and repeat
  flags, CapsLock down/repeat/up/second down/up, scalar/snapshot low and high bits,
  private setters/reuse, physical-up state, async latch consumption and isolation.
  GetMessageTime/GetMessagePos match MSG, with current public tick brackets;
  no message-creation-time parity is claimed. Public callers retain stdcall ESP.
- Three independent RAM source mutations are caught: stale queued lParam,
  repeat flipping the toggle, and double shared commit.
- `test-set-keyboard-state.js`: PASS. Corrected its obsolete async-map assertion
  to query the thread table, adding a separate unchanged-async assertion.
- `test-set-keyboard-mapping.cjs`: **4,272 calls**, including **4,080 split calls**,
  PASS. All original patterns/splits/repetitions/ABI/backing guards retained;
  checks every private table entry and absence of renderer publication instead
  of requiring the old erroneous 256 renderer setters.
- `test-keyboard-snapshot-mapping.cjs`: **3,132 mapping calls / 3,060 splits**,
  concurrent live staging, reentry and injected allocation failure PASS. Its
  oracle now takes toggle low bits from the initialized thread table, retaining
  host mouse/reserved bits and every existing loop/guard.
- Public queue keyboard state (including forwarding, posted-key negative
  control, modifiers and bitmap boundaries), public ordinary keyboard Worker
  removal/time/position, mouse queue state, 47 retrieval-order groups,
  236 hardware-filter cases, keyboard hook chains and global guest hook routing,
  keyboard message lParam, process-owner routing and focus-seed checks PASS.
- Timer Peek/GetMessage filter neighbors: **29 / 28 cases PASS**.
- Manifest, fragment balance, logical AND, handler ESP, no-Python,
  scratch-dependency, unit discovery, owned diff checks, callback census **497**
  and callback review mutation checks PASS. New standalone entry is discovered
  as `test/test-keyboard-toggle-removal.js` in the unit tier; legacy CJS fixtures
  are supplementary helpers. The PeekMessage producer review covers only the
  explicit lParam argument change and existing callback lifetime.

Normal candidate SHA-256:
`5dd3ed70f34a1844c362dd8e9d7f61bb17c38c346cec981e4d78c1c79d7b6d5f`.
Compat:
`32f26e2a9007176146f443a225e58646be8d7944a3847995b14525a361d8f41f`.
These are full current-source RAM candidates, including preserved foreign WIP,
not the unchanged canonical build artifacts.
The ordered `watxSourceClosure().inputs` digest for the current 163 input files
is `b48d27837c5095eab9932bb15ab6c11a203d1d933c833d0e408bb7cb6d47d5e1`.

## Limits and remaining publication

`test-keyboard-focus-held-state.js` fails its element-focus case at line 193:
the expected final key-up is absent. Reverting only the three owned production
fragments to HEAD in RAM reproduces the same failure, so this is pre-existing.
`test-keyboard-process-retirement.js` also fails its unchanged JavaScript fixture
on missing `_processDirectory` before WAT execution. Neither was weakened/fixed.
The two legacy accelerator extraction fixtures also fail compilation on missing
`post_queue_push_flags_observed`; their partial helper selection omits the
current dependency. Both reproduce with the owned source fragments reverted
to HEAD in RAM. Foreign helper WIP and these unrelated fixtures were preserved.

Initial actual free disk **1,475,743,744 bytes** was below the **1,500,000,000**
floor. No capacity polling, cleanup, reservations/waiver, full build, game,
commit, pull, push, deployment or run-directory allocation was attempted.
`scratch/runs/keyboard-toggle-removal-10428-20261220/result.json` is intentionally
absent; session output and this small note retain actual results. Exact owned
Git/new-file patches are retained in the session. All changes remain WIP.

After material safe headroom, the required normal Node24
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`, focused
tests against rebuilt canonical artifacts, own-path commit, and immediate strict
SSH `git pull --no-rebase --no-edit origin main && git push origin main` remain.
No peer WIP was adopted. Box ID/state/expiry/stop receipt are all **null**.
Telegram API accepted the actual status note as **message 6866**; owner read
status is unknown. All owned paths are released at task end.
