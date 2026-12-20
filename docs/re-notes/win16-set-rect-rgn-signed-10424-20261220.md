# Win16 SetRectRgn signed coordinates

Task 10424, 2026-12-20: Windows 98 emulator compatibility, no original game
run or claim about actual WinRisk calls. No Wine/reference Windows behavior.

Microsoft Windows 3.0 SDK Reference [volume 1](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/),
SetRectRgn, specifies four int coordinates and an existing region handle.
[Volume 2](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/),
Data Types and RECT, defines int as signed 16-bit and RECT as four ints.
Thus 0x8000 means literal -32768 for region geometry. CW_USEDEFAULT belongs
to window placement; the global window conversion and other APIs are out of scope.
The SDK3.0 SetRectRgn declaration returns void. Success/failure AX checks in
this test retain existing emulator bridge policy, not a historical return
contract. Reversed inputs normalize and empty bounds become zero under the
existing region backend policy; neither is newly inferred from Windows.

The independent test/test-win16-set-rect-rgn-signed.js authors an NE image,
loads it through public load_pe, checks actual import relocations, and executes
real FAR calls to GDI.64/172/134/47/69 and USER.66/68. No production exports,
source transforms, dispatch replacements, guest code patches or retained run
inputs. Per-call checks include exact Pascal argument/far-return cleanup,
caller return marker, full register canaries, CS/DS/ES/SS, guest-observed FS/GS,
upper/lower stack guards, literal signed RECT16 output and surrounding bytes.

Before own production edit, normal and compat Node24.18.1 source compilations
both reproduce actual producer RED: initial public CreateRectRgn/GetRgnBox
control passes; SetRectRgn(-32768,2,-32760,12) succeeds under existing bridge
policy, but public GetRgnBox reports [0,2,-32760,12], expected literal
[-32768,2,-32760,12], complexity 2. Source SetRectRgn uses win16_coord four
times, translating 0x8000 to INT_MIN, whose low WORD becomes zero.
Source file SHA256 at preparation: 45bb6bc33f5a18d80c549783169619f15c8e6c919ad8295f915cc7331192b877.
Fixture SHA256 f8f4056d1b9bbded7bde59775e1cd0b64a5df6dec85d705ae36bb266fdaef55a.
Pre-own-change source module SHA256:
- normal bcdded10790c7dd57fc43a6c38699e8c0b1c26bd43e2cb61c4152419f3534a61
- compat f2326150ef803bf05843e8b515d0272dae24c06197698c54a2a22b9b2427db08

Canonical normal module instead fails at the initial consumer GDI.134,
diagnostic CA16A9F1/key00030086; that missing bridge is unrelated to the
coordinate RED above. Canonical normal SHA256:
9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11.
Existing unresolved-ordinal diagnostic baseline failure recorded in task10416
remains out of scope; no expectation was relaxed.

Initial ownership: this test and note only; MSGTIME10420 owns shared 09e and
all dependent Palette/Debug/Rgn/MsgTime WIP until its FINAL release. Other
Rome5/native2/offlineHLP3/nativeHelp3 WIP remains unadopted and preserved.
Base aec78a900e4a098c8d1aff74d17742e124d7c2e9.

Initial actual free disk 1478819840 bytes is below the 1500000000-byte floor.
RAM-only focused tests and tiny text only. No capacity polling, cleanup,
reservations6531 changes or execution of pending proposal6848. Required normal
Node24 WINE_SKIP_COMBINED_WAT=1 locked tools/build.sh is UNRUN; no commit,
pull or push without it. Conditional scratch/runs/win16-set-rect-rgn-signed-10424-20261220/
and result.json remain ABSENT, not fabricated. No persistent module copies.
Box ID/state/expiry/stop receipt are all null. No workers or deployment.

## Implementation and source GREEN

MSGTIME10420 FINAL release at 06:48:49 was observed before editing. At
06:50:23 this worker explicitly adopted all nine released dependent paths:
shared09e and Palette/Debug115/Rgn134/MsgTime tests and notes. Their assertions
and implementation remain preserved. The sole own production change replaces
four win16_coord calls with win16_short in win16_SetRectRgn. Other API uses
and the global window-placement conversion are unchanged.

The final fixture adds ordinary guest MOV instructions setting nonzero valid
FS/GS selectors before the call, then checks the exact selector values and
preservation. Its SHA256 is
07968c8d83fa2a94eabf7b1c87a62f222c720929deac519b26c87d7019824ee9.
This final fixture also reproduced normal current-source producer RED before
the production edit, with literal observed [0,2,-32760,12]. Earlier normal
and compat RED used the f8f4056d fixture above; only selector checks changed.

Node24 normal and compat source GREEN each passes 68 public calls, 32 queries,
20 successful mutations. Every coordinate position independently carries each
sign extremum. Small near-extreme rectangles avoid oversized differences;
reversed inputs check existing normalization, with literal expected bounds.
Ordinary negative/positive/mixed-sign, nonempty-to-empty-to-nonempty, zero and
extreme degeneracies, genuine complex-to-simple replacement and five invalid/
deleted/wrong-type handles pass. Errors leave a separate live region intact.
No assertion accepts wrapped zero in place of -32768. Resources are released;
the backend span cursor is zero. Final source SHA256:
aa10befc89fbc533a75d16452e12a947ed1b3b74b4f64a0630f9ca89cc9c1227.
Candidate module SHA256:
- normal 4b3f84b9337bb4bfc5d14873e47143450b6b1655f9e4021047e6e53c6605944c
- compat a48dfc26184d386466a21b7d3c811a5246a4b45f6e15e3719179377833677204

Against each exact source candidate, adopted GetRgnBox passes 43 calls/24
queries, Palette37, Debug11517/seven exact logs and MsgTime42 plus mixed
public Win32 retrieval/NE-DLL USER120/Win32 timestamp sharing. The unchanged
public Win32 GetClipBox/GetRgnBox test passes 116 queries/919 calls in each
mode with resources closed. Candidate bytes reached its standard file input
through a normal shell pipe, never a persistent module. A prior spawnSync
socket-fed /dev/stdin attempt failed ENXIO before assertions; this was an
ordinary invocation error, not an automatic review rejection. Before-fix
orchestrator JSON flags reflected its argv; explicit mode headers and hashes
identify those modules. After-fix flags correctly identify both source modes.

After the four-conversion fix, region backend19, rectangle bridge4 ordinals,
palette backend11 grouped checks,
Win32 OutputDebugString, DebugBreak/FatalAppExit and queue-status14 pass.
The breakpoint diagnostic printed by DebugBreak is an expected tested event.
Manifest/fragments/logicalAND/handlerESP/silent-stub/scratchdeps/unit-tier/
syntax/diff/parens checks pass. Earlier in this task, NE image/extent/sources,
noPython, callback census497, census mutation and anchored review-chain checks
also pass. None of the recorded unrelated ordinal/keyboard/filter baseline
failures were repaired or relabeled.

The required locked full Node24 build remains UNRUN. Canonical modules remain
unchanged; no commit, pull, push, original game or publication occurred.
All eleven owned/adopted paths remain clear uncommitted WIP. Next requires
material safe headroom, normal Node24 WINE_SKIP_COMBINED_WAT=1 under
/tmp/wine-build.lock with tools/build.sh, focused canonical reruns, explicit
owned-path commit and immediate strict-SSH pull --no-rebase --no-edit origin
main / push. Shared 09e includes the four adopted API implementations, so
those tests/notes must accompany any commit of that source file. Do not
unknowingly commit them as foreign WIP.

Exact base/diff and owned new-file patches/hashes are retained in the session.
No persistent binary diff exists because no module was written. Conditional
run/result.json remains absent under the disk-floor limit. All originals,
holds, donors, recovery maps and UT proofs remain untouched. No boxes:
ID/state/expiry/stop receipt null.

Modal timer routing also passes its 110 isolated production cases plus whole-
module NE guest callback/far-return/reentry checks. Telegram sendMessage API
accepted message 6864; owner read status UNKNOWN.

The additional physical-device palette public API regression also passes
1133 checks with zero failures after the source fix (separate from the
11 grouped palette backend checks). All owned test subprocesses exited.
