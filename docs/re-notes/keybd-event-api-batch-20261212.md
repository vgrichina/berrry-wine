# Guest keybd_event supported contract audit, 2026-12-12

This is Win98 guest API compatibility for original games. It exercises no
real OS keyboard capture, injection, monitoring or host input collection.
No games, performance runs, guest binary investigation or Windows oracle runs
were used.

Microsoft's [keybd_event contract](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-keybd_event)
defines BYTE virtual-key/scan arguments, the extended and release flags,
opaque extra information and a void return. The
[WM_KEYDOWN contract](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-keydown)
defines scan, extended, repeat and previous-state fields;
[WM_KEYUP](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-keyup)
requires both previous-state and transition bits on releases.
[GetKeyState](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getkeystate)
observes message-time state and distinguishes modifier sides.
These are documented contract checks, not measured historical Win98 parity.

Two demonstrated defects were in `lib/host-window.js:queue_keyboard_input`:

- Previous state used aggregate Shift/Ctrl/Alt state. With the left side held,
  a first right-side press incorrectly acquired bit 30. The renderer already
  tracks the exact physical side and returns its previous state from
  `pokeKeyDownState`; the synthetic producer now uses that existing result.
  Unknown/numeric identities retain the aggregate fallback. Enter keeps its
  existing aggregate message previous-state semantics and distinct DIK owners.
- A release without a preceding press omitted bit 30. Every release now sets
  that bit, as the message contract requires. Bit 31 remains the release bit.

No WAT, callback producer, queue protocol, input payload layout, locking,
renderer, error behavior or ordinary posted-message semantics changed.

`test/test-keybd-event-api-batch.js` loads an actual PE with
`checkLoadPeEntry(e.load_pe(n))`, resolves public imports, executes stdcall x86
calls and real DirectInput COM vtables, and checks guest memory, stack,
register, code and allocation canaries. Its production host/renderer imports
cover all real TIDs 1 through 16 over shared process memory. A physical Worker
executes synthesis and a public retrieval/forwarding call in one turn, with
actual per-slot RPC event payloads and checked retirement.

The batch covers ordinary keys, supplied navigation/numpad/lock-key scan
codes, Enter identities, both modifier sides, repeats, all four supported
flag combinations, every BYTE scan value on TID1 and boundary scan values on
the other TIDs. Lock-key checks here cover supplied message fields and the
down bit only. It also covers full 32-bit extra information through A/W
Get/Peek, PM_NOREMOVE, disjoint filters, focused children/parent filters,
thread-only exclusion, WaitMessage retention, sibling forwarding, 80-event
ring/heap overflow ordering, ordinary posted-message separation, deterministic
import reentry, creator retirement and TID initialization/reuse.

The frozen test SHA-256 is
`3ca6fff72bf05a488a8c66ec282b7104d75d1556ba1984c3aa9fe05e647f3794`.
Both hosts use the exact same canonical module
`a3bf2c06da3a7d1bdd86a46b71fce027e681ffc9e5bfea3659376a067608ff7c`
(published startup activation fix included). Only the host producer differs:

| Host producer | Passing checks | Failing checks |
|---|---:|---:|
| Published baseline | 223398 | 84 |
| Candidate | 223482 | 0 |
| Candidate with side repair reverted | 223431 | 51 |
| Candidate with release repair reverted | 223449 | 33 |
| Candidate suppressing all keydown previous-state bits | 222837 | 645 |

The last control also rejects a simplistic fix that clears repeat state for
every press. Original same-side and ordinary-key repeat assertions stay live.
Counts include ABI and memory guard checks, not that many distinct key cases.

Development failures remain in the evidence: fixture WM_NCCREATE return,
acquisition residue, dormant-instance cache reuse after a physical Worker,
and the context-bit literal build gate. An exploratory unfiltered posted-first
expectation also failed 32 checks: PeekMessage intentionally gives hardware
first refusal in the existing emulator. The promoted test explicitly filters
the ordinary post, then checks retained hardware input and metadata. No Windows
priority parity or repair of that existing policy is claimed.

Historical NumLock/MapVirtualKey physical ordering remains pending owner
Windows reference 4351. Unsupported VKs/flags, ACLs, input attachment,
undocumented error precedence and historical toggle ordering are not inferred.
The existing invalid-VK assertions and fail-fast unsupported paths remain
unchanged.

Evidence, exact runtime module paths/hashes, source controls, finite native
receipts and all development logs:
`scratch/runs/keybd-event-api-batch-fix-20261212T3888/`.

Validation on this exact module and candidate host preserved the unchanged
mouse batches: 55,070 whole-batch checks, 135,431 extended public checks and
21,999 DirectInput checks, all passing. All sixteen full neighboring API
batches passed 422,712 checks, including SetWindowLong 36,480,
SetCursorPos 24,810, SetCursor 13,177 and ClipCursor 2,617.
Native cursor delivery, pointer/keyboard/capture retirement and the current
ClipCursor Worker publication checks passed. The older historical ClipCursor
module overlay is a separate scope and was not relabeled as this module.

Focused checks passed for the original keybd_event, key-message scan/lParam,
queue-synchronized key state, production buffered input direct and RPC,
physical modifiers/buffer, process ownership, immediate input, actual Worker
DLL I/O, PCM 611, DirectInput granularity, Turok cooperative lifecycle 187,
mixed modifier release, startup activation, input slots, terminal stop,
forced retirement, snapshot cursor warp, mouse reacquisition/custom formats
and extra information. A full Node 24 build under the build lock and the
load_pe caller gate passed before publication.

The full companion suite is **not all green**. Original assertions and pins
remain unchanged:

- The physical-native direct/RPC fixture refuses its stale source SHA before
  executing a module on both hosts.
- The relative-outside-viewport failure and four pointer-lock replacement
  failures have identical normalized baseline/candidate diagnostics. These
  JS-only scopes provide no native original-game oracle.
- The unchanged physical-contract-validation test passes the baseline and
  fails the candidate: its literal `i > 0` oracle expects bit 30 on the first
  opposite-side modifier press. That is exactly the corrected defect. Its
  original assertion is preserved, rather than silently updating the oracle.

Subset-WAT tests logged their actual generated module identities separately;
their counts are not attributed to the canonical full module. Development
failures and these remaining red/preflight scopes are retained alongside
passing results. No game run, performance measurement or historical Windows
reference is claimed.

## Physical contract companion correction, 2026-12-12 (3908)

The outstanding physical-contract failure above is corrected in
`test/keyboard-physical-contract-validation.test.cjs`. This follow-up changes
the fixture only; the published host and renderer remain byte-identical.
The original positional `i > 0` shortcut described aggregate occupancy, which
incorrectly classified a first opposite-side Shift/Ctrl/Alt DOWN as a repeat.

Microsoft's [WM_KEYDOWN](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-keydown)
and [WM_SYSKEYDOWN](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-syskeydown)
contracts define bit 30 using the key's prior state. The
[keyboard input model](https://learn.microsoft.com/en-us/windows/win32/inputdev/about-keyboard-input)
identifies physical keys by scan code. The
[keybd_event](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-keybd_event)
contract supplies that scan and its extended flag. The actual host maps
Shift scans 42/54 and Ctrl/Alt ordinary/extended scans to the same exact
identities used by renderer `keyboardPhysicalDik` and `handleKeyDown`.
`pokeKeyDownState` queries the selected modifier owner before updating it;
holding the opposite side cannot make that first press a repeat.

The fixture now uses literal per-event message/lParam expectations, independent
of production encoders and actual renderer state:

| Sequence: left DOWN, right DOWN, repeat right, left UP, right UP | Expected bit 30 |
|---|---|
| Shift, Ctrl, Alt | 0, 0, 1, 1, 1 |
| Enter | 0, 1, 1, 1, 1 |

Enter explicitly preserves the existing emulator aggregate WM policy while
keeping its distinct main/numpad DI owners. This is a compatibility boundary,
not a new historical Windows identity claim. Existing scan, extended, Alt
context, process/extra information, DI FIFO/filter/sequence/overflow, async,
snapshot, acquisition/ownership/lifetime and memory canary assertions remain.

New controls cover initial unmatched UP, unmatched right UP with left held,
same-side repeat, real release and duplicate release for every pair.
[WM_KEYUP](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-keyup)
and [WM_SYSKEYUP](https://learn.microsoft.com/en-us/windows/win32/inputdev/wm-syskeyup)
require both high release bits even without a retained physical owner.
The controls also require no invented DI edge, no lost opposite owner,
correct event snapshots and an independently consumed async press latch.
The corrected fixture passes 602 assertions and rejects the original host,
isolated side/release reversions and a mutation suppressing DOWN previous-state
bits. The original fixture's failure is retained in the evidence.

Evidence: `scratch/runs/keyboard-physical-contract-consistency-20261212T3908/`.
No production function, WAT, source pin or unrelated failing fixture is changed.
Pending real Windows reference 4351 for NumLock/MapVirtualKey ordering remains
unresolved and is unnecessary for this documented modifier/release contract.

Validation preserved the frozen supported keybd batch (223,482 passing checks),
all three mouse batches (55,070 / 135,431 / 21,999), physical modifier/buffer,
buffered DI direct/RPC, immediate/mixed input, queue sync, input slots,
process ownership/retirement, snapshot mapping (3,132 calls, zero failures),
startup activation, DI granularity, Turok lifecycle 187, extra information,
terminal stop and forced retirement. Node 24 full locked build and LoadPE
caller gate passed. No prolonged two-slot neighbor suite was needed for this
fixture-only change.

The separately tried older `test-keyboard-state-snapshot-contract.cjs` fails
before compilation because it extracts `input_sync_toggle_mask` from an old
source location; the unchanged test fails identically with original and current
hosts. That extraction failure is retained, not repaired or counted as a pass.
The preexisting physical-native source pins and other unrelated failures listed
above remain untouched. This does not claim that every companion test passes.
