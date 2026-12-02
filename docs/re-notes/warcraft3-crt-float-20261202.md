# Warcraft III CRT floating formatting, 2 December 2026

T-121de89c; evidence: `scratch/runs/20261202-warcraft3-crt-float/`.
This is Windows emulator compatibility work. Original-game tracing and input
serve only to identify the contracts needed by the unmodified demo.

## Public API repair

`src/12-wsprintf.wat` now handles CRT `%f` and `%lf` as eight-byte promoted
doubles. Each DWORD is translated separately; x86 does not insert eight-byte
argument alignment. The conversion supplies six fractional digits by default,
explicit or star precision, negative precision as omitted, signed zero,
sign/blank flags, sign-aware zero padding, left alignment and the alternate
decimal point. Following arguments advance past both double words.

Finite conversion builds the exact decimal magnitude from the IEEE-754
mantissa and binary exponent, then rounds once at the requested precision.
This avoids overflowing a scaled integer or rounding an already-rounded
floating intermediate. The bounded 1,100-byte digit workspace covers every
finite binary64; output precision can exceed that workspace. Halfway values
round away from zero, matching the documented legacy Microsoft CRT policy,
rather than the newer ties-to-even policy. See Microsoft's
[format specification](https://learn.microsoft.com/en-us/cpp/c-runtime-library/format-specification-syntax-printf-and-wprintf-functions?view=msvc-170)
and [legacy rounding description](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/printf-printf-l-wprintf-wprintf-l?view=msvc-170).
Legacy nonfinite tokens are supported, including the documented
`%.2f` infinity result `1.#J`; unspecified historical trailing digits are
deterministically zero-filled. No Windows VM reference was executed, and
arbitrary NaN payload spellings/tails are not independently qualified.

The CRT branch is gated by the existing dialect parameter. User32 formatting
retains its previous unsupported-`%f` behavior and one-DWORD argument walk;
this change does not add CRT floating conversion to `wsprintf`.

## Regression and validation

`test/test-crt-float-format.js` constructs an original-free PE importing public
MSVCRT/User32 APIs and executes real x86 CALL/IAT sequences. It uses no test
WAT exports, original-game media or scratch-dependent fixtures. The 63 checks
cover all three CRT string-format front doors, separate font-size keys,
unaligned doubles, consecutive doubles, trailing strings/integers, precision,
rounding carry, signed zero, padding, the largest finite double, exact smallest
subnormal expansion, 1,100 fractional digits, truncation, output guards,
nonvolatile registers and cdecl/stdcall stack ownership. Default test-tier
discovery includes the new test.

The identical final test fails on the freshly compiled pre-fix named module
`9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d`
and passes on repaired named module
`a836a51b9c677234c96377747ed8b841423ca6d90a5c570018e485485609f3fd`.
The old output for `%s-%d-%f|%d` was
`Fonts\FRIZQT__.TTF-0-|1066317905`, rather than
`Fonts\FRIZQT__.TTF-0-0.015000|73`. This proves both omitted floating output
and incorrect advancement, independently of any game-construction hypothesis.

Existing `test/test-vsnprintf.js`, `test/test-format-frontdoors.js`, and all
13 controller tests pass. Full locked builds pass; all 152 source inputs are
pinned before compilation, against actual compiler facts, and afterward.
DirectX source remains
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
Compiler readers cleared before source ownership/editing. Foreign WIP and
runtime/recorder files were preserved.

The first candidate fixture incorrectly treated `wvsprintfA` as cdecl;
its retained failure is a test error, corrected to the existing stdcall ABI.
An artifact-preparation invocation also failed before compiling because it
omitted the required absolute `.wasm` destination; its corrected preparation
and actual successful test are retained separately.

## Original-game recheck

Code commit `1e65a8733c62b40ecd0507a57a2fd39779cd6b92` was published before
the recheck. The fresh from-boot run uses the repaired named module above,
the actual current source/media pins, the unmodified original executable and
12 original game files. Original `Game.dll` SHA-256 is
`286823c37a1083e91f07d040e46a9df7af4c4952e01fcbba460589bd4e297654`.
No historical module, snapshot or capsule was loaded. The exact command and
admission are retained in `ordinary2-command.json` and `ordinary2-admission.json`.
It uses cooperative threads, software GL/GPS, seed 12189, 20,000 blocks per
batch, a 9,000-batch / 900-second guest bound and one common weighted slot.
The scheduled PNG events use the valid `batch:png:path` syntax.

**The original still fails the Single Player transition; no gameplay claim.**
I personally viewed `menu-before.png` and `transition.png`: the original menu
remains visible after the failed transition. At batch 8306 the main guest
calls through zero. The actual loaded Game.dll base is `0x00561000`, original
base `0x6f000000`; the null stack returns to runtime `0x005740b0`, original
`0x6f0130b0`. Fresh disassembly identifies the indirect call at original
`0x6f0130ad`, after dereferencing a zero ECX receiver at `0x6f0130a1`.
EAX=5, ECX=EDX=ESI=0 and EDI=`0x0e4700b8` are retained in `ordinary2.log`.

The fresh trace establishes these earlier observations, in order:

- `ProfilePanel` registers at runtime `0x0056e680` with object `0x0e580200`.
  The one detailed registration record must not be presented as a complete
  list of all registered names; later EIP-only registrations lack string dumps.
- Original font-key `_vsnprintf` returns 29 with
  `Fonts\FRIZQT__.TTF-0-0.025000`. Both operands of the following `strncmp`
  contain that key and compare equal. The actual double words are
  `0x80000000, 0x3f999999`; this is the game's converted size, not the public
  fixture's exact 0.015 argument. The font wrapper returns nonzero
  `0x0d9400b8` at original `0x6f009bb2`.
- A later object `0x0e5d0eb0` is constructed and registered. It and its parent
  `0x0e580200` subsequently reach the base destruction entry at original
  `0x6f010880`. Zero EAX at `0x6f012fb8` is only a flag-update result;
  fresh disassembly does **not** justify calling it a failed constructor.
- The first captured missing mandatory-frame lookup is `CancelPanel`
  (runtime name pointer `0x00ad5184`), then `CancelButton` (`0x00ad4f20`).
  Original lookup wrapper `0x6f00d840` returns zero for both. The latter is
  followed by the proven zero-receiver call above. Fresh original string
  bytes and call-site disassembly are retained with the trace.

Remaining blocker: **W3-FRAME-REGISTRY-MISS-NULL-8306-20261202**. Frame
construction/registration is unwound before the mandatory lookups, despite
the corrected floating key and a nonzero observed font return. The trace's
EIP range ends at original `0x6f0130b4`; the complete frame-loading body and
its first failure return lie outside that range. Therefore the first
underlying emulated API/instruction divergence remains unresolved. There is
no evidence assigning it to allocation, font creation, a freed receiver or
an x86 instruction bug. Formatting caused public key aliasing; it is **not
proven to cause this construction failure**, and the repair did not remove
the observed failure. No game patch, forced menu or substituted return was used.

## Evidence and closure

The first ordinary scope used an overly broad startup API trace and was
explicitly closed before the target menu transition. Its native exit 143 is
not a game result. Its log is retained as verified lossless `ordinary.log.gz`,
with round-trip size/SHA in `ordinary.log.compression.json`. A separate fresh
ordinary2 boot produced the result above. Its finite monitor detected the
null marker and closed the scope with native exit 143, no leaks. The polling
and five-second cleanup grace allowed background reads and the scheduled
batch-8400 PNG before shutdown; no healthy post-null progress is claimed.
No stale endpoints were contacted.

Synchronous actual-read auditing proves the loaded module and observed
media/source bytes. `postflight.json` checks all observed files unchanged,
the pre-pinned runtime subset, original/common DLLs, fonts and TLBs, and
absence of surviving audited PIDs. Auxiliary sources outside the explicit
runtime pre-pin set are disclosed separately; for ordinary2 their matching
reads in the already-closed first scope provide earlier observations. This
does not claim auditing every asynchronous or native-library read. Recovery
uses exact Git plus relevant dirty/untracked binary patches, rather than a
source-tree snapshot. The final tested source/module pins remain unchanged.

All native scopes are closed, no endpoints remain and the weighted slot is
released. No playable mission, S/A/C/R, strict FULL gameplay capture,
perf-suite entry or quiet queue was earned. No CPU timing or benchmark box
was created; box ID, state, expiry, creation/deletion times and stop receipt
are all null. Foreign WIP is preserved. `result.json` is written last.
