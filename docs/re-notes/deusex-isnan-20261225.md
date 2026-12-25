# Deus Ex demo: real `_isnan`, 2026-12-25

Implements the observed `_isnan(double)` startup dependency for Win98 emulator
compatibility. Evidence lives in `scratch/runs/P2-deusex-isnan-20261225/`.
Read-only inspection of the authorized local Core.dll identifies the guest
API contract; this is not security research or real-user input capture.

The preceding `P1-deusex-probe-first-training-20261225/prepared-v3` original
completed the actual fresh real-TTY nonce receipt before Boot, used the
maintained picker and ordinary Launch, then failed at `_isnan` at 21:55:00 UTC.
Its process scope is permanently closed. Training, sound, doors, keyring,
NPC interaction, Quit, census, awaited finish and normal whole joins remain
unproved. This task began read-only and claimed production paths only after
the author's 21:58:53 exact closure/source-freeze release.

## Observed contract

Installed `system/core.dll` SHA-256 is
`2de35e0b4cf498e3587c76c0d0d332e5c29e1915986a79fa1521d8124a4c6167`.
Its preferred base is `0x10100000`; the recorded runtime base is `0x10bca000`.
Runtime EIP `0x10bed770` maps to original wrapper `0x10123770`. That wrapper
loads the high and low double words, pushes high then low, calls
`MSVCRT.dll!_isnan` through IAT `0x102ab4f8` at `0x1012377a`, and removes eight
argument bytes with `add esp,8` at `0x10123780`. It then normalizes EAX using
`dec; neg; sbb; inc`. The recorded stack retains return `0x10bed780` and
argument low `0x00000000`, high `0x7ff00000`: positive infinity.

The parsed import table contains `_isnan` and no `_finite`. The observed
wrapper calls only `_isnan`; no same-path need for `_finite` is established,
so this change adds only `_isnan`.

Microsoft's [CRT contract](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/isnan-isnan-isnanf)
returns nonzero for NaN and zero otherwise. The implementation returns exactly
one or zero in EAX. It tests the two raw integer argument words: all eleven
exponent bits must be one and at least one of the 52 fraction bits nonzero.
Sign is ignored. Finite values, signed zeros, subnormals and infinities return
zero; positive/negative quiet and signaling NaNs with any payload return one.
No floating-point conversion, guest x87 operation, payload quieting, errno
change or host import is required. Only EAX and the return-address portion of
ESP change. The caller retains both argument words. The API row is appended
and both dispatch and name/hash tables are regenerated.

## Qualification

`test/test-crt-isnan.js` is discovered in the unit tier and supplies its own
PE, executing real x86 calls through both MSVCRT and CRTDLL IATs. It checks
raw payloads, both signs, zeros, smallest/largest subnormals, finite boundaries,
every finite exponent, infinities, quiet/signaling NaNs and each independent
fraction bit. It verifies integer results, observed Core normalization, cdecl
stack ownership, unchanged argument bytes, stack guards and EBX/ESI/EDI/EBP
preservation. No retained run or game binary is required by the tracked test.
The same authored test fails at unimplemented `_isnan` on the exact preceding
published date module.

The first normal locked FULL rejected the straight-line bit expression as a
quiet handler. The corrected handler branches on the exponent before testing
the fraction, preserving the implementation's meaning without changing the
gate or its inventory. That failed build and initial candidate are retained.
The corrected normal locked FULL passes. The final focused test passes all
8,716 calls on each of four modules: physical tail and compatibility, and
clean Git-source tail and production-trampoline compatibility. Each also
passes the existing 273 date/time IAT calls, 233 wide-format cases and 63
float-format/ABI cases. The clean compilation retains 167 actual source-input
hashes, eight actual frontend-read hashes and the compiler executable identity.
Its tail module SHA-256 is
`bbcd84bf64beb8938bb338f92c37cae93d3d3dea3dca1046f6166e2ea301fa9e`;
its production compatibility module is
`a51943ae343a6ec9b1d21953c85592f93a2fe7e6990ad12d75720bff723ad635`.
Publication and any separately admitted fresh original are recorded below.
Physical builds include
foreign WIP and are not published-source gameplay authority. No foreign FPU,
host-import, uop or fold files are edited. No Wine reference run is used.

No box has been created: box ID, state, expiry and stop receipt are null.
There is no performance claim.

## Publication and one fresh original

API commit `935c2af84577ab39496ace5140e0d7be8926fe4d` was immediately
strict-pulled and pushed, with local/origin/remote equality verified. The same
author then accepted ROOT's distinct 22:07:59 handoff on current published
`9403d956d613890b5f91d4804490fc02204fd3ae`, whose additional changes are
reports. ROOT independently verified the clean module, resources, leases,
previous workers' closure and finite guardian identities. The actual run used
`prepared-v5`, not any prior failed scope. Four LIGHT preparation failures
(wrong inherited proof path, old handoff-schema predicate, missing local test
precondition and a wrong guardian mutation index) are preserved as closed;
none allocated a native game scope. A qualified owned-context sticky fatal
observer preserves the first full raw fatal before existing cancellation and
gates future sends; already-inflight requests remain explicitly possible.
Its 12 targeted actual-callback controls and the 14 actual-handoff constructor
controls pass. Historical controls are reused only with exact source hashes.

The ONE actual original began at 22:09:49 UTC. All seven leases preceded source,
module, media and HTTP preparation. The actual real-TTY client was
`409783/start206268548`. Its first command was a fresh transport probe with
nonce `d8f804f0e600e0b7179febbd6a386fc1dea6575cebfc1a0c`.
The receipt was fsynced, read back and checked against live identity at
22:11:03.889, before Boot at 22:11:10.530. The maintained picker and ordinary
Launch produced the retained public launch receipt and actual compiled-module
binding to clean `bbcd84bf…`. Named screenshots were personally reviewed.
The Deus Ex logo and main menu rendered. An ordinary Escape pulse was observed;
audio advanced with nonzero peak/RMS. A mouse click intended for Training did
not transition from the main menu, so Training is not credited.

At **22:14:09.521**, the resource observer failed its strict guardian check:
`AssertionError [ERR_ASSERTION]: live guard expired`. This preceded ROOT's
recorded natural absence of guardian 84192 at 22:14:09.699. Existing supervision
sent SIGTERM and closed the run. The trigger was the guardian transition check,
not RAM/disk pressure or an observed guest CRT failure. No new unimplemented
API or sticky guest fatal was observed. No guard was weakened, no endpoint
was contacted after closure and no runtime was retried. The last admitted
command was the 21st command, capture `training-selected` at 22:13:43.583.
Later generated review/ArrowDown/capture requests have no admitted command or
response and earn no input credit.

Actual outer TTY session 7546 exited 1. Native/client/launch exited 1;
watchdog exited 0. Chrome was actually awaited with exit 0 and both EOFs, but
this externally cancelled route has **no normal whole-join credit**. Training,
doors, keyring, NPC interaction, ordinary Quit, full retirement census and
actual awaited client finish remain unproved. The overall gameplay outcome is
**FAILED before Training**, with the guardian transition assertion as the
runtime blocker. The API implementation and its qualification remain accepted.

Post-close audit proves 330 recorded runtime/preparation/helper PIDs absent,
all seven leases physically reacquired and released, and both temporary
workspace levels removed. It verifies all 7,840 pinned Git entries, 130 actual
source/dependency reads, 167 compiler inputs, eight frontend reads, 295 served
responses including exact maintained WAB1 aggregates, 110 media pins, the Git
control INI, all 52 frozen caller scripts and all 18 foreign physical diffs.
No foreign source entered the gameplay module. Raw joins, stream hashes,
probe receipts, resource trigger and selected screenshots remain in the owned
run. No benchmark box was created; all box lifecycle fields are null.
