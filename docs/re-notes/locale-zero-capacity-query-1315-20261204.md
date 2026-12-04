# GetLocaleInfo zero-capacity query, 2026-12-04

Guest Windows 98 emulator compatibility only. This resolves the retained
LCID `0x0409`, `LOCALE_SDECIMAL`, configured `::` non-null destination query
reported by `20261204-refill-1025-localeinfo-shared` without extending locale policy.

Microsoft's official [GetLocaleInfoA](https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getlocaleinfoa)
and [GetLocaleInfoW](https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getlocaleinfow)
contracts state that zero `cchData` ignores `lpLCData` and returns the required
character count including NUL. Thus configured ASCII `::` requires three
characters for either spelling. These current documents list Windows 2000 as
their minimum; no measured Windows 98/native output is asserted or needed for
this documented size-query repair. Wine was not used as a reference.

The current-module reproduction observed all four A/W × linear/allocated
HEAP_SHARED queries returning zero instead of three. Every byte of both
96-byte allocations and the 32-byte setter input remained unchanged. Public
compiled x86 calls checked the full 4096-byte stack, full 128-byte code buffer,
stdcall cleanup, EBX/EBP/ESI/EDI preservation and zero retained/overflow spans.
Shared allocation, heap and guest allocations were released even on failure.

Only `src/09a0-handlers-base.wat::$locale_read_override` changed. The function
matched HEAD before editing and had no active owner. A zero-capacity request
previously forwarded the destination to the registry query with a zero byte
capacity, producing ERROR_MORE_DATA and then ERROR_INSUFFICIENT_BUFFER.
It now passes a null registry destination when `cchData` is zero. Nonzero
capacity, flags, locale selection, override storage and resource cleanup keep
their existing paths.

`test/test-locale-zero-capacity-query-1315.js` adds only the four missing
non-null zero-capacity probes; it does not duplicate the original capacity
matrix. All four passed (25 public calls) after repair. The existing
`test/test-locale-info-shared-output.js` passed all 16 queries (33 calls), and
`test/test-locale-info-wat.js` passed its override and validation checks.
The initial HEAD version of the target fragment with only this function
repair also passed the four probes; other fragments and hosts remained from
the current tree in that isolation check. Test-tier membership passed.

The mandatory locked build passed on retry. Its first attempt failed before
compilation on a concurrent foreign host-audio callback-review hash; that
owner repaired it. The public fixtures both loaded module SHA-256
`297eb842cf83889dbcb4ae50c8fab7c97d757cd384a1db1748106fdc59bacda8`.
The captured build facts matched the locale fragment; one unrelated Win16
dialog input changed by the later observation. Full initial-module source
provenance and full host provenance are not sealed. No module/source/media
copies, browser/game routes or benchmark boxes were made.

Evidence: `scratch/runs/20261204-refill-1315-locale-zero-capacity-query/`.
It retains failure/success logs, finite supervisor receipts, exact relevant
Git diffs, the minimal reverse-checked `repair.patch`, new-test patch, compiler
input hashes and an in-memory isolation recipe. Module identity hashes are
retained; modules themselves are not copied under this task's storage limit.
The mixed-owner production file and its dependent new test remain uncommitted,
as requested. Only this independently ready note is committed and published.
