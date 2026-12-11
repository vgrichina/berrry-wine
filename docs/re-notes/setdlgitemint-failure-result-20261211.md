# SetDlgItemInt target lifetime and synchronous result

2026-12-11. Win98 emulator guest dialog/control/message/callback compatibility.
Evidence: `scratch/runs/setdlgitemint-failure-result-20261211T3164/`.

Microsoft's [SetDlgItemInt](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setdlgitemint)
contract specifies decimal formatting, a minus sign for negative signed values,
WM_SETTEXT delivery, nonzero success and zero failure.
[GetDlgItem](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdlgitem)
defines lookup through a real parent/child pair and its creation-time control
identifier, with NULL for invalid parents or missing controls.
[WM_SETTEXT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-settext)
places text handling with the recipient and default processing. Its documented
return includes TRUE on acceptance and FALSE for edit allocation failure, plus
separate list/combo error results. These are documented contracts, not real
Windows VM measurements. No numeric Win98 LastError or exact arbitrary custom
LRESULT-to-BOOL bit pattern is inferred; public tests check zero/nonzero BOOL.

The former handler always returned 1, including missing IDs, NULL or unknown
parents, destroyed controls and custom procedures returning zero. Unvalidated
lookup could also select a root window for NULL/ID zero, or a retired child
whose host publication was still present during teardown. The decimal string
was always ANSI, so a genuine Unicode registered child received an incorrectly
encoded payload. The formatter already used unsigned division after signed
negation; its zero, sign and 32-bit boundary algorithm remains intact.

Only `handle_SetDlgItemInt` changes. It uses the established SetDlgItemText
parent admission, checks the child is live before formatting, and retains the
send result. The existing `wnd_send_settext_ansi` helper supplies UTF-16 for a
Unicode child. The procedure owns caption changes through default forwarding;
there is no eager caption publication. After the synchronous helper returns,
`wnd_send_completed` must be true before freeing the formatter allocation or
returning to the caller. An incomplete bounded callback traps for existing
host-quiescent recovery. The conversion helper independently protects its own
allocation. No shared message/default/allocator helpers or SetDlgItemText
semantics change. Cross-thread behavior and broad allocator/encoding policy
are outside this repair.

`test/test-setdlgitemint-failure-result.js` loads the whole canonical module,
resolves public imports through GetProcAddress, and executes real x86 CALL/RET
and ANSI/Unicode registered WNDPROCs. A genuine DLGTEMPLATE provides a resource
child. Independent public CreateWindowEx/GetDlgItem/GetDlgCtrlID and ordinary
WM_SETTEXT controls establish valid builtin Edit/Button/Static and custom
acceptance, refusal and default forwarding before integer assertions.
Literal formatter expectations include zero, positive one, signed minus one,
INT_MIN, INT_MAX, unsigned 0x80000000 and UINT_MAX, including a high-bit BOOL.
Every public call checks ESP, nonvolatiles, continuation, callback depth and
stack guards. Custom procedures copy the complete string and NUL before and
after nested public calls, log HWND/wParam and original public arguments, and
observe the previous caption inside the callback. Same-target and sibling
nested sends preserve distinct live payloads and ordering. Completed temporary
allocations balance frees. Tests also cover a procedure replacing itself,
changing text then refusing, and destroying the child without later caption
publication. Allocated strings and code are the only pointer inputs.

Missing IDs, unknown/NULL/dead parents, dead children, actual retirement host
reentry, sibling IDs, ID zero/high IDs, replacement and numeric HWND generation
reuse are checked without guest text or host publication effects. The native
RichEdit option uses `WINE_TEST_RICHED20=test/binaries/dlls/riched20.dll`, verifies
a native DLL WNDPROC and ctrl_class zero, checks document text through public
messages for every integer, then destroys and unloads it. Recover the ignored
DLL using the recipe in `setwindowtext-invalid-target-20261211.md`; its actual
hash is in the run logs and input manifest.

A generated NE executes actual far USER.218/94/93/88 calls for modal creation,
integer setting, readback and teardown. It preserves the Win16 API's existing
VOID return and Pascal frames. Existing `win16_coord(0x8000)` maps the word to
the CW_USEDEFAULT sentinel INT_MIN even in this integer adapter. The test
explicitly retains that current emulator behavior, rather than claiming Windows
would format -2147483648 for a Win16 -32768. Repairing that separate adapter
quirk is outside this task; normal -1 and unsigned 65535 controls also pass.

The `--incomplete` mode runs in a separate process, uses a valid registered
procedure that loops on WM_SETTEXT, and expects the bounded completion guard
to trap. It makes no guest export calls after the trap. Disabling only that
guard must fail the control. Other negative modules remove lifetime admission,
force constant success, bypass Unicode conversion, or free the formatter early.
The paired full modules and their raw compiler input hashes are retained;
`binary-diff.json` proves only this handler's code body differs in the pair.

Initial fixture failures are retained: a lazy host text Map needed an empty
snapshot fallback before any window existed, and the newly added Win16 minimum
expectation initially assumed ordinary sign extension before the existing
sentinel widening was inspected. Neither required a production change. Two
scratch compiler helpers initially had a require-path error and a JavaScript
parenthesis typo; their failed logs are retained alongside corrected runs.

Final paired results: **20 PASS / 25 FAIL before, 47 PASS / 0 FAIL after**,
with 518 public x86 calls after and a separate passing NE route. Two nested
negative checks only become reachable after earlier assertions pass, so the
case count differs between modules. Removing admission fails 2 checks, constant
success fails 19, raw ANSI fails 10, and early free fails 29. The no-guard module
returns from the looping procedure and fails the required-trap assertion; the
candidate guard passes in a separate fresh process. The first admission
mutation accidentally matched the `$valid` prefix; a corrected mutation then
passed the initial effect-only assertions because the fallback naturally
returned zero. Added allocation-balance observations distinguish root/retired
lookup reaching the formatter, without changing any prior result/text check.
These exploratory results and helper corrections are retained, not omitted.
The shipped module also passes; 21 focused suites and the Node 24 locked full
build pass. A later unrelated upstream x86 uop merge is checked with a fresh
locked build and public integer/text tests before publication.

The caller seeds completion before invoking the conversion helper, which may
return zero without starting a send if its own allocation fails. This keeps
that no-send return from inheriting an unrelated older completion flag. The
actual send still owns the flag and incomplete-send trap. No allocator failure
injection or allocation policy change was introduced. Final canonical pair,
shipped/public tests and build were repeated for this last scoped refinement.
