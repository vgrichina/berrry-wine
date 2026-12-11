# SetClassLongA/W whole API audit

This is Windows 98 emulator guest USER compatibility, using authored PE code,
public imports and separately allocated process memories. There are no game
binaries, real user input, external windows, Wine measurements or performance
claims. Evidence: `scratch/runs/setclasslong-foreign-api-batch-fix-20261211T3628/`.

## Contract and scope

Microsoft's [SetClassLongA](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setclasslonga)
and [SetClassLongW](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setclasslongw)
contracts specify replacement of the named class fields, the previous LONG on
success, and zero on failure. A nonnegative LONG offset must fit in the reserved
class bytes. Changing either reservation count does not resize existing storage.
Class procedure replacement governs subsequently created windows; Microsoft's
[window procedure documentation](https://learn.microsoft.com/en-us/windows/win32/winmsg/about-window-procedures)
disallows subclassing another application's class.

| Index | Field | Audited behavior |
| --- | --- | --- |
| -26 | STYLE | Local replacement and sibling visibility; foreign getter publication 22 |
| -24 | WNDPROC | Local previous value; existing window/subclass procedures retained; future windows use replacement; foreign subclassing rejected |
| -20 | CBCLSEXTRA | Local metadata replacement; foreign getter publication 30 |
| -18 | CBWNDEXTRA | Local metadata replacement; foreign getter publication 29 |
| -16 | HMODULE | Local module bits; foreign getter publication 32 |
| -14 | HICON | Local opaque handle replacement; foreign getter publication 27 |
| -12 | HCURSOR | Local opaque handle replacement; foreign getter publication 26 |
| -10 | HBRBACKGROUND | Local opaque brush replacement; foreign getter publication 25 |
| -8 | MENUNAME | Local resource identifier replacement; foreign getter stays zero |
| -34 | HICONSM | Existing unsupported setter/getter zero policy retained |
| -32 | ATOM | Not a documented SetClassLong field; existing zero policy retained |
| other negative | Unknown | Existing zero/no-mutation policy retained |
| 0 | Class extra LONG | Existing supported four-byte allocation, shared by local class siblings |
| 1, 2 | Cross-boundary LONG | Newly rejected before helper access |
| 3, 4, large positive | Outside supported allocation | Zero/no mutation, including overflow-edge control |

The named fields already work through the owner and are published to foreign
readers by GetClassLong3512's existing route. No named-field ownership or
publication failure was demonstrated. A foreign setter has no local class slot
and currently returns zero without mutation for all fields. Foreign WNDPROC
rejection follows the documented restriction. The other foreign setter controls
record and preserve existing policy; they **do not establish Windows permission
or error parity**. Getter access does not establish setter permission.

The existing owner request Telegram4352 for real-Windows foreign extra-byte API
behavior remains pending and was not duplicated. This change needs no result
from that request. It adds no remote mutation, foreign pointer conversion, extra
storage or resize semantics. The menu controls use resource identifiers, not a
claim about cross-encoding string-pointer conversion. Zero-reservation access,
changes to allocation lifetime after a count mutation and larger extra storage
remain outside the demonstrated repair. NULL/builtin/unknown target policies,
LastError behavior and nativeWin16 bridges retain their existing implementation.

## Demonstrated failure and repair

Both tested classes explicitly register four class-extra bytes. Offset zero is
valid; offsets one and two cannot contain a LONG. The old Win32 setter used
`class_extra_addr`, which also serves WORD callers and admits these offsets
because a two-byte access still fits the four-byte stride. `class_long_set`
then writes four bytes. Public SetClassLongA/W changes both the target class's
data and, for the adjacent registered class, its independent extra allocation.
For example, offset one changes the adjacent class canary from `0x55667788`
to `0x556677de`; offset two changes it to `0x5566dead`.

The Win32 handler now admits a nonnegative index only when the complete LONG
fits the existing stride. This check joins the existing retired-target guard
and uses its unchanged return/stack cleanup. SetClassLongW still delegates to A.
The shared WORD helper, storage, getter and Win16 implementations are untouched.
The change is in one function body; all ABI sections and other bodies match.

## Validation

The original module produces 5,192 passing checks and 112 failures, exclusively
at offsets one/two. The candidate passes all 5,304 checks. Removing only the
new bound produces the original module byte for byte. A reject-every-target
control detects overbroad admission. Independently disabling each of the seven
existing scalar publication selectors checks the named-field observations.
Detailed per-field results and module hashes are in the evidence directory.

The tracked test uses public loader-resolved PE thunks, real process metadata
and thread IDs in 1..16, a socket desktop and two shared-renderer processes,
both caller directions, ANSI/Unicode registered classes, hidden/visible
siblings, independent neighboring classes, zero handles, restoration and
retired targets. Complete metadata frames, exact stdcall cleanup, continuations,
nonvolatile registers, allocated memory/code canaries and rejected-state hashes
are checked. Deliberate baseline mutations are restored through valid public
offset-zero calls before subsequent cases. Foreign class extra bytes are never
transported or used as an oracle.

The Node 24 full build passes under `/tmp/wine-build.lock`, and its ABI and code
match the tested candidate. Focused controls retain the original SetClassLong
and GetClassLong lifecycle suites, actual Win16 USER.132/131 calls, getter
desktop batch, GetWindowLong desktop/lifecycle, unregister, native superclass
and Win16 class-info coverage. The load-PE caller gate passes.

An initial negative-run wrapper incorrectly treated admission exit 1 as an
expected negative result when unrelated archive recovery reduced free space
below the shared helper's older 6GB default. Those scopes are retained and are
not counted as negative proof. Fresh scopes require the public test summary,
use real weighted locks and finite native supervision, and enforce the owner's
1.5GiB disk floor without changing shared admission tools. No failed endpoint
was reused. Final receipts and publication/CI observations are in result.json;
queued CI is not green. No benchmark box was created; all box fields are null.
