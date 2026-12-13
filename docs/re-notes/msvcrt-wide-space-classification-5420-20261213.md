# MSVCRT wide space and mask classification (5420, 13 December 2026)

The public `iswspace` import is implemented, and `iswctype`/`_iswctype` now
classify the full wide code unit instead of always returning zero. This is a
bounded Windows 98 emulator CRT compatibility repair, using authored PE inputs
only. There is no guest patch or game-specific exception.

The [5412 Load Game failure](warcraft3-next-chapter-first-progress-20261213.md)
establishes the need for the missing API, not its character values. Warcraft
remains parked: its unknown primary SIGTERM, null Stop/memory acknowledgement,
and Chrome SIGKILL remain independent limits. No original/game, media, save,
browser route, runtime monitor, custody layer, or frozen continuation is run or
modified by this task.

## Contract and deliberate limits

[Microsoft's is/isw reference](https://learn.microsoft.com/en-us/cpp/c-runtime-library/is-isw-routines?view=msvc-170)
defines the standard wide spaces as TAB, LF, VT, FF, CR, and SPACE, describes
wide tests as locale-independent, and gives the equivalence between mask
unions and predicates. Its domain description includes WEOF and WCHAR values;
`wint_t` is an unsigned short.
[Microsoft's published header](https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/ucrt/corecrt_wctype.h)
specifies WEOF `0xffff`, `_UPPER=1`, `_LOWER=2`, `_DIGIT=4`, `_SPACE=8`,
`_PUNCT=0x10`, `_CONTROL=0x20`, `_BLANK=0x40`, `_HEX=0x80`, and
`_ALPHA=0x103`; its `iswspace` macro selects `_SPACE`. These primary sources
establish the interface and masks, **not an exact historical Win98 Unicode
table**. The emulator returns the mask intersection, a permitted nonzero
result; exact historical nonzero return integers are not independently proved.

The CRT adapter reuses `ctype1_unicode_flags`'s existing bounded coverage:
ASCII, Latin-1 letters, C1 controls, and seven Unicode CP1252 additions. It adds
the standard VT/FF SPACE bits, printable SPACE's CRT BLANK bit, and ASCII HEX
bits. The existing Unicode/GetStringType provider, narrow classifiers, and
byte-indexed `msvcrt_ctype_flags` are unchanged. No byte truncation or JS
Unicode regular expression is used. WEOF (`0xffff`, also promoted `-1`)
classifies as zero. Other out-of-domain i32 inputs are guarded to zero as an
emulator policy, with undefined C/out-of-domain behavior unqualified.

Other BMP classifications retain the bounded provider's zero fallback.
In particular, U+00A0/U+1680/U+2000/U+2009/U+2028/U+2029/U+202F/U+205F/U+3000
test rows describe that fallback, **not historical whitespace parity**.
Surrogate rows verify absence of low-byte aliasing, not full Unicode category
support. Thread-locale changes use the already-supported public Win32 locale
APIs; no authentic CRT `setlocale` implementation is loaded or simulated.
There is no broad Unicode or locale overhaul and no additional predicate.

Bounded owner reference request: on real Windows 98, record the MSVCRT DLL
version/hash and raw `iswspace`, `iswctype`, and `_iswctype` results for
U+0085, U+00A0, U+1680, U+2000..U+200B, U+2028/U+2029/U+202F, U+205F,
U+3000, and WEOF, in C and supported English/German CRT locales. Include
SPACE/BLANK/CONTROL/ALPHA/combined/zero masks, errno and LastError sentinels,
and cdecl ESP. Until that exists these historical edges remain unqualified;
neither Wine nor modern Unicode White_Space supplies an oracle.

## Implementation and authored evidence

`iswspace` and `_iswctype` append API IDs 5036 and 5037; existing `iswctype`
retains ID 3132. `_iswctype` aliases the same handler. Both generators are run,
and the generator retains explicit argument counts and cdecl conventions.
Handlers change EAX and pop the return address only, preserving errno and
LastError. There are no GetProcAddress-handler changes.

Before production edits, authored public MSVCRT PE/IAT/x86 calls reproduce
the missing `iswspace` trap and the three `iswctype` zero results for SPACE,
uppercase ALPHA and DIGIT (required mask intersections 8/257/4). An initial
test-constructor error and nonblocking slot-admission misses are retained,
not counted as these reproductions. An initial candidate fixture incorrectly
expected an absent-MSVCRT LoadLibrary handle; that failed authored scope
closed, and the fixture was corrected without adding a production facade.

The new tracked test contains only authored fixtures/literal classifications
and never reads run evidence or original binaries. Its 297,360 classification
calls cover six standard spaces/nonspaces, bounded Unicode letters/controls,
high-byte decoys, WEOF, zero/combined masks, repeated calls, supported public
thread locales, EAX, cdecl caller cleanup, six other GPRs, stack guards, errno,
and LastError. It checks real PE IAT IDs, ordinary name-dispatch resolution,
and public EAT resolution of an authored importing DLL. The absent-MSVCRT
LoadLibrary facade is not claimed. Actual `init_thread` instances cover TIDs
1..16; a Node Worker separately receives the module/shared memory and runs
TID16 to normal exit. This is Node Worker transport, not browser Worker/RPC
or host Stop qualification. Process exit closes the authored memory scopes.

All twelve mutants are killed: exact original `handle_iswctype` reversion
(verified byte-identical to the baseline Git function), shared always-zero,
missing wide handler, Unicode low-byte truncation, byte-table substitution,
wrong space mask, ignored mask, Boolean mask return, missing VT/FF SPACE,
WEOF misclassification, cdecl over-pop, and errno clobber. Mutation transforms
exist only in the ignored run; production source is never reverted for them.

The Node24 PATH locked full build and LoadPE caller check pass. Focused
23 focused existing tests pass. Their logs cover narrow CRT/ctype tables, atol prefix handling, Unicode
classification/GetStringType, wchar strings, code pages, locale and library
loading. Exact per-test outcomes are retained in the run.

Evidence: `scratch/runs/msvcrt-wide-space-classification-20261213T5420/`.
Qualified module/input hashes, Git identity, relevant binary patches, final
publication identity, native/outer closure receipts and artifact seal are
recorded separately. The qualified unstamped module is
`40fd3fa9a1835f027014e8ab008b1b4d5e5e3365cc54bb8d779defa93ee32044`;
the canonical module is
`c3763a65f73a3452639a80450a66454637db327d520768c20396b66f04c3858b`.
Adding the expected 37-byte canonical layout custom section to the former
produces the latter byte-for-byte. All160 compiler source-text inputs match
the final tree; canonical facts separately record raw source-byte hashes.
Shared foreign/frozen WIP, including 5356 and zzz review
files, is preserved and excluded from this commit; qualification is not a
clean-tree identity claim. Baseline modules were not retained or hashed;
baseline own-source pins, authored calls and exact old function are retained.
No real Windows parity, Warcraft restore/progress, performance, CI, browser
lifecycle, or complete unsampled process discovery is claimed. No remote box
is created: box ID/state/expiry/create/delete/stop receipt are all null.
