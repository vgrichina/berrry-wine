# GetLocaleInfo numeric country output, 2026-12-04

Run: `20261204-refill-1201-locale-number-shared`. This is Windows 98 emulator
guest API compatibility engineering; no real-user input is captured.

The existing public compiled-x86 `test/test-locale-info-shared-output.js`
tests string `SDECIMAL` after a setter, including actual shared allocations.
`test/test-date-time-format.js` tests numeric calendar output through internal
WAT wrappers with linear buffers. Neither is equivalent to this numeric public
shared-heap case; no new locale matrix was added.

Before assertions were authored, Microsoft's primary API documentation was
checked: [GetLocaleInfoA](https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getlocaleinfoa)
and [GetLocaleInfoW](https://learn.microsoft.com/en-us/windows/win32/api/winnls/nf-winnls-getlocaleinfow)
specify TCHAR capacity units and numeric return counts of 4 for ANSI and 2 for
Unicode, each holding one DWORD. The
[ICOUNTRY definition](https://learn.microsoft.com/en-us/windows/win32/intl/locale-icountry)
identifies an international dialing code and gives United States code 1.

The new bounded fixture `test/test-locale-number-shared-output.js` loads an
authored PE, resolves public kernel32 exports, and executes x86 PUSH/CALL/RET
through normal dispatch. It uses only LCID `0x0409` and LCTYPE `0x20000005`
(`LOCALE_RETURN_NUMBER | LOCALE_ICOUNTRY`), with capacities A=4 and W=2.
Expected bytes are independently literal `01 00 00 00`, never obtained from a
formatted-string call or from the linear result. HeapCreate(HEAP_SHARED) and
HeapAlloc allocate the shared destination and a separate 73-byte decoy;
HeapSize/HeapValidate check the allocations.

Baseline reproduced four failures: ANSI linear and shared both returned 2 and
wrote `30 00 a7 a7`; Unicode linear and shared both returned 2 and wrote
`30 00 00 00`. Thus this is a numeric dispatch/output defect affecting both
memory classes, rather than a defect specific to shared addressing. All four
calls returned through the finite guest route; allocation guards, inactive
destination, decoy, 4096-byte caller-stack guards, stdcall cleanup, nonvolatile
registers and span checks passed. Heap, DLL reference and guest allocations
were released even on assertion failure. The first run used the then-current
build; the second reproduced against a retained explicitly named module.

After reproduction, ownership was claimed only for a new exact numeric branch
inside `locale_info` in `src/09a0-handlers-base.wat`. It returns the DWORD size
in TCHAR units, rejects insufficient capacity, and writes DWORD 1 through
`gs32`. Existing negative-count/null checks remain upstream. All string locale
paths and foreign GetStringType/LCMap changes were preserved byte-for-byte.

Validation:

- Mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passed. The retained
  canonical module SHA-256 is
  `700d7beac7303b091d3c1d80ae3da49e1963d3b760b896505def6d26bac8850b`;
  all 152 compiler-input hashes matched the captured source state.
- Canonical and compatibility modules each passed four numeric output queries
  and 27 public compiled-x86 calls, including full guards, ABI, span and complete
  heap/DLL/guest cleanup checks.
- Replacing only the target source fragment with HEAD plus the numeric branch
  also passed all four queries. Other source fragments and host JS remained
  the current shared tree: this is fragment isolation, not a clean-tree claim.
- Untouched original public locale-string coverage passed 16 queries. Original
  `test-locale-info-wat.js` and `test-date-time-format.js` passed. The original
  locale wrapper module was retained; the date test compiled through the render
  harness and its exact module was not captured by the compile-src preload.
- The global evidence checker reported pre-existing foreign-run errors; it did
  not establish a clean global evidence inventory.

The mixed source file and dependent new test remain **uncommitted**, per task
instructions. Evidence retains the minimal reverse-checked `repair.patch`, new
test patch, relevant binary source diffs, compiler facts, exact focused modules,
logs, supervisor receipts and recovery scripts. Only this independent findings
note is committed. Evidence is under the named ignored run directory.

Scope stops at the single explicit successful numeric request. No claim is made
for other LCIDs, flag combinations, other numeric types, cross-page placement,
size-only/error-path runtime coverage, or real Windows execution. No Wine,
browser/game route, deployment, worker or bench box was used; box fields are
null. Each emulator execution used a free weighted flock slot and a finite
native supervisor with a 6 GiB free-disk threshold. The hard task bound is
48 MiB; final measured resource and cleanup facts are in `result.json`.
