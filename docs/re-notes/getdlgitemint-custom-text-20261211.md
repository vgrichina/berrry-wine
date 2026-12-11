# GetDlgItemInt retrieves the control procedure's text

2026-12-11. Guest Win98 dialog/control/message/callback compatibility only.
Evidence: `scratch/runs/getdlgitemint-custom-text-20261211T3172/`.

Microsoft's [GetDlgItemInt](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdlgitemint)
contract sends WM_GETTEXT, skips leading spaces, converts decimal digits until
a nondigit, and distinguishes successful zero from failure through optional
BOOL output. Signed conversion recognizes a leading minus; positive signed
and unsigned overflow return zero.
[GetDlgItemTextW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getdlgitemtextw)
and [WM_GETTEXT](https://learn.microsoft.com/en-us/windows/win32/winmsg/wm-gettext)
define character capacity including NUL and a copied count excluding NUL.
[Automatic message translation](https://learn.microsoft.com/en-us/windows/win32/intl/automatic-message-translation)
includes WM_GETTEXT and distinguishes Unicode from Windows code-page procedures.
These are documented contracts, not Windows VM observations or a numeric Win98
LastError policy.

The old handler resolved a child ID and read its state pointer as
ControlTextState. Custom children and native DLL procedures need not own that
layout. Public RegisterClassEx/CreateWindowEx/GetDlgItem controls establish the
problem independently: matching SendMessageA/W WM_GETTEXT calls return `123`
from actual x86 procedures, while the caption remains `Cap` and GetDlgItemInt
formerly returned zero/FALSE. Authentic native RichEdit reproduces the same
failure with its document deliberately different from its caption.

Only handle_GetDlgItemInt changes in the emulator. It now obtains UTF-16 text
through the existing, unchanged dlg_item_text_encoded W selector, including
parent/child lifetime admission, procedure encoding, builtin class conventions,
and synchronous dispatch. The invocation owns its allocated retrieval storage
across nested calls. It checks completion before parsing, freeing or publishing
the caller's BOOL/result. The selector independently guards converted storage.
An incomplete bounded callback traps for existing host-quiescent recovery;
its buffers remain allocated until that process scope closes. The completion
seed permits an allocation refusal before a send to release normal storage.

The parser retains the original space/minus/digit decisions and arithmetic,
including the existing negative arithmetic. Its character reads now use gl16
on the retrieved UTF-16 buffer. A parser AST comparison verifies the entire
decimal loop is identical except for that load. No control-owned opaque state
is inspected. The layout checker consequently drops its obsolete attribution
of this handler to ControlTextState; other attributions and checks remain.
SetDlgItemInt's formatter, result, lifetime and Win16 adapter are unchanged.

The initial allocation holds 64 characters. A saturated response is retried in
larger storage so existing long leading-space/zero inputs do not acquire a new
fixed truncation cutoff. Before a retry the original child's live generation
and parent/ID association must still match. Completed short reads do not inspect
HWND state after the callback, so self/sibling destruction preserves the output
already returned. Capacity arithmetic is bounded before doubling; this is not
a historical Windows buffer-size or arbitrary changing-document fidelity claim.
No WM_GETTEXTLENGTH or caption length is substituted for the owned document.

`test/test-getdlgitemint-custom-text.js` loads the whole canonical module,
without extra exports or source substitutions for its public checks. A generated
PE uses loader-resolved imports and real x86 CALL/RET/WNDPROCs. It covers ANSI
and Unicode custom children, builtin A/W Edit/Button/Static/RichEdit, default
forwarding, actual native RichEdit DLL procedures, NULL/non-NULL translated
outputs, zero, signed negatives and INT_MIN, INT_MAX/UINT_MAX, positive overflow,
leading spaces, trailing nondigits, empty/non-numeric text, and long existing
parser inputs. All pointers refer to allocated, valid guest buffers. Every
public call checks ESP, nonvolatiles, continuation, callback depth and stack
perimeters. BOOL perimeters, document preservation, window/title/paint state,
callback arguments/counts and completed allocation/free balance are checked.
Same/other-child integer and text reentry, callback refusal and destruction,
missing/NULL/retired parents and children are covered. Optional native coverage
uses `WINE_TEST_RICHED20=test/binaries/dlls/riched20.dll`; the DLL hash is logged.
Its recovery recipe is in `setwindowtext-invalid-target-20261211.md`.

`--win16` runs a generated NE through actual far USER.218/94/93/95/88 calls,
checking delegated GetDlgItemInt UINT narrowing, two-byte translated output
with adjacent guards, signed/unsigned controls, Pascal stack/register restoration
and teardown. This does not claim custom Win16 far-procedure text dispatch.
`--incomplete=A|W` runs a real bounded nonreturning WM_GETTEXT and checks retained
output allocations, untouched translated output and no continuation, then ends
the process. `--acquire-refusal=A|W` uses existing production invocation-depth
exports as explicit setup to exhaust capacity; no procedure/output/continuation
runs after refusal. Those process scopes also end immediately.

The matched canonical pair reports **162 PASS / 109 FAIL before, 271 PASS /
0 FAIL after**, with 779 public x86 calls after repair. Only one compiled code
body differs; every other module section is identical. The before module is
also the callback-bypass negative control. Disabling selector encoding produces
64 failures. Removing both completion guards makes the A/W incomplete tests
fail for a missing required trap. The actual NE checks pass before and after.
The ordinary Node 24 build passes under `/tmp/wine-build.lock`.

The historical `test-dlgitemint-positive-overflow.cjs` remains untouched. Its
literal zero/boundary/positive-overflow/NULL-output oracles are represented by
the new public control checks; its browser/capture harness was not promoted or
run. Three additional extraction fixtures (edit-gettext-guest-copy,
combobox-gettext-guest-copy and listbox-gettext-destination) retain 24/21/64
failures. A dependency audit proves they exclude this handler and compile to
identical bytes with the before or after handler. They are reported separately,
with no test weakening or scope expansion. A dialog-custom-dispatch focused
attempt refused concurrently changing compiler inputs; a fresh run after the
shared sources settled passes. The final focused count is 21 passing distinct
suites and three unchanged failing extraction fixtures. Exact focused results and publication/CI observations
are recorded in result.json.

Initial observations are retained: the first generation local had the wrong
Wasm type (i32 instead of the API's i64); one build rejected a capacity literal
that coincided with a region base; the next identified the obsolete control
layout attribution. The initial incomplete test counted the generated CALL
allocation outside its usual heap interval and was corrected to include it.
A first post-merge negative-control attempt raced module compilation and
reported missing files; those logs are retained and excluded from proof. The
verified rerun waits for all modules and checks loaded hashes and the required
assertion reason, rather than treating any nonzero exit as a negative proof.
Each failure is kept under a distinct filename. No rejected safety actions
were retried. No Wine, Python, workers, remote boxes, game captures or deployment
were used. This adds no complete Unicode/code-page, arbitrary negative-overflow,
cross-process/thread, allocation-error or broad Win98 fidelity claim.
