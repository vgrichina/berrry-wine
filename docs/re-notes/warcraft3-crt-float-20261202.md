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

The original-game recheck follows publication of the public API repair.
Formatting is proven defective and repaired; a connection to the text-frame
construction failure remains unproven until this fresh run is examined.
