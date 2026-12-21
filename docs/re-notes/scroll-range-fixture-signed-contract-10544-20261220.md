# SetScrollRange fixture signed contract (10544, 2026-12-20)

Guest emulator USER API correctness only; no real input or security work.
Own scope: this note and `test/test-setscrollrange-invalid-target.js`.
Production source, including released10532's 09e changes, is untouched and
unadopted. Base HEAD: `aec78a900e4a098c8d1aff74d17742e124d7c2e9`.

## Contract and repair

Microsoft's [Windows 3.0 SDK SetScrollRange reference](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setscrollrange)
defines nMinPos/nMaxPos as int and limits their difference to 32767.
[Volume 2 data types](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/)
defines int as signed16. Therefore WORD input 0x8000 means -32768 here,
not creation's CW_USEDEFAULT -2147483648. The [-32768,-1] row has span32767;
its max input WORD65535 means -1, not a span65535 range.

The original current-source fixture reproduced exactly 40 PASS / 8 FAIL
in EACH mode: four full-native minimum expectations incorrectly demanded
-2147483648 and four guarded public USER.65 queries incorrectly demanded
WORD0. Only those two shared row literals change to -32768 and WORD32768.
The comment now states the primary contract. `--compat` selects the maintained
compiler's non-tail-call mode when compiling current source in RAM; explicit
WASM input still takes precedence. Default execution already compiles source.

All original cases and all61 assertion-bearing lines are byte-identical.
The entire Win32 logic and literals are identical after excluding comments;
the entire Win16 logic differs only in the two row expectations. Invalid
targets, admission, live/deleted handles, no-state-mutation, public outputs,
canaries, Pascal stack, nonvolatile registers and continuation checks remain.
Unrelated Win32 -2147483648 values remain. Wide Win32 ranges, retained
out-of-range positions following range updates, numeric LastError, inherited
Win16 forced return1 and redraw suppression are emulator policy controls;
no Windows parity is claimed for them. No Win16 span65535 case was added.
No Windows VM or Wine reference run was used or requested again.

## Focused results

Installed Node20.20.2 with `--experimental-wasm-return_call`; finite fresh
processes and emulator-slot locks; full canonical maintained compiler in RAM.
Current-source module hashes, identical before/after this test-only repair:

- normal: `ab3f0b8562f4a236fbf4468c3a2fbc07a06c6c572311eb5684042c130eb5548b`
- compat: `1b900dd9364f85b64d05b4f53408739ff90102412fe1394582b8ae8172377e71`

Each mode passes repaired Win16 48/48; existing Win32 SetScrollRange201,
SetScrollPos139, GetScrollPos145 and GetScrollRange1891; Win16 neighbors
SetScrollPos40, GetScrollPos43 and GetScrollRange31. Independent10532 public
signed regression passes352 calls/59 guarded queries per mode, both ordinary
and supplemental handler-entry observation versions. The ordinary regression
uses the hashes above. Independent shared-public-output suite passes58 calls,
16 queries per mode, including all allocation guards and resource cleanup.

Replay repaired fixture:

```sh
node --experimental-wasm-return_call test/test-setscrollrange-invalid-target.js --win16
node --experimental-wasm-return_call test/test-setscrollrange-invalid-target.js --win16 --compat
node --experimental-wasm-return_call test/test-win16-scroll-signed.js --source
node --experimental-wasm-return_call test/test-win16-scroll-signed.js --source --compat
```

Intentional RAM-only USER.64 nMin conversion reversion short->coord fails
exactly the intended four full-native signed-minimum and four public WORD
assertions, EACH mode, after all three real window creations pass. Removing
the SetScrollRange live guard causes six original Win16 no-state-mutation
failures per mode. Incrementing range state only on the invalid branch causes
20 Win16 failures and48 Win32 state failures per mode, with normal guest
execution and cleanup. No compile/setup exception earns mutation credit.
An initial overly broad mutation anchor failed its one-match setup assertion;
fresh exact-branch mutations above supply the runtime evidence. A require-only
invocation of10532 did not run its main; it earns no credit. Fresh direct CLI
ordinary and observed runs supplied the352/59 results above. No automatic
review rejection occurred. Failed runtime processes exited; none was resumed.

Syntax, scoped whitespace, no-Python, tracked-test scratch dependency gate,
test-tier manifest (3848 files) and assertion/logic preservation checks pass.
Production09e SHA256 remains
`3a6d2d35b583fdfcb094d079ea1049262c6b67f691a3fa80ac7a43e561334cd9`;
shared window-late source remains
`3dcb1ae680c5420ac3b87cf99b8c884cc09325d9704218a1a55936c6c5fabdb5`.

## Evidence and publication limits

Known below1.5GB floor: RAM-focused/tiny text only. No capacity polling,
full build, game/media runs, persistent modules/source views, run allocation,
cleanup or reservations6531-6848 changes. Conditional
`scratch/runs/scroll-range-fixture-signed-contract-10544-20261220/result.json`
is absent, not fabricated. Exact owned Git/new-file patch recovery and focused
outputs are retained in the session. No binary was written, so no binary diff.
Both owned files stay UNCOMMITTED WIP. Required locked build and publication
remain UNRUN under the floor restriction; no commit/pull/push was attempted.
All foreign WIP, WinRisk10540 apps ownership and Help/offline/CAPS/native
cleanup repairs remain preserved and unadopted. No Python/Wine/workers/boxes,
CPU levers, deployment or DESKTOP_APPS. Box ID/state/expiry/stop receipt: null.
All focused processes exited and owned emulator locks released.
Telegram completion API accepted message6900; owner read status unknown.
