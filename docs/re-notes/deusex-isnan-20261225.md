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
