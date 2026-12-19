# WinRoids USER195 directory combo — 2026-12-19

Evidence: `scratch/runs/winroids-directory-combo-10084-20261219/`.
Guest directory, file, input and binary inspection here serve Windows 98 emulator
compatibility only. No Wine reference run, real-user input capture or security
research was used. The complete original five-file package retained by 10016
was reused in place, without downloads, extraction or repeated provenance work.

## Contract and implementation

The primary [Windows 3.0 Programmer's Reference](https://bitsavers.trailing-edge.com/pdf/microsoft/windows_3.0/Windows_Programmers_Reference_1990.pdf),
pp4-102/103 and table4.6, specifies `int DlgDirListComboBox(HWND, LPSTR,
int, int, WORD)`: a far Pascal frame, AX Boolean return, mutable path,
directory change, optional combo and static IDs, filename/attribute filtering,
bracketed directories and drives. A successful empty search still returns
nonzero. The [Windows 3.1 SDK Volume 2](https://bitsavers.trailing-edge.com/pdf/microsoft/windows_3.1/Microsoft_Windows_3.1_SDK_1992/PC28916-0492_Programmers_Reference_Volume_2_199204.pdf),
pp235–236, describes CB_RESETCONTENT/CB_DIR dispatch. The adjacent DlgDirList
reference, pp233–234, explicitly documents the directory-only `*.*` default;
USER195 uses that same pathname notation. Extracted primary text is retained
in the run. There is no new real-Windows oracle claim.

USER195 now decodes its six argument words, resolves the far pointer, validates
its bounded segment extent and uses synchronous native CB_RESETCONTENT/CB_DIR
with the existing VFS directory implementation. It updates the caller's wildcard
buffer and optional static directory text. Native combo sorting, contents and
selection reset remain authoritative. It does not route through the old VB
listbox adapter. DDL_POSTMSGS and guest-subclass procedures fail fast rather
than inventing callback execution. Invalid pointers, paths, IDs and unknown
flags return zero under an explicit emulator error policy. The legacy USER100
adapter is unchanged, including its distinct existing drive enumeration policy.

## Validation and original game

The new unit-discovered `test/test-win16-dlgdirlistcombobox.js` builds an authored
NE with actual imported far calls, distinct SS/DS and public native controls.
It checks 29 USER195 calls plus a USER100 legacy control: real files/directories,
wildcards, attributes, drives, sorted rows, selection reset, static label,
changed path/CWD, empty success, invalid cases, unsupported modes and independent
register/selector/flags/stack/buffer guards. Its first call trapped against the
preceding canonical module. Fresh functional normal and trampoline compatibility
modules passed after implementation.

The required locked full build passed all 53 gates with Node24.18.1 and the
expressly authorized `WINE_SKIP_COMBINED_WAT=1` text skip. Thirteen focused
canonical test executions passed, including normal and compatibility USER195,
MDI451, DOS directory attributes and keyboard neighbors; three MDI/window
neighbors also passed. Existing listbox sort (9), combo (70), native directory
controls and callback census stayed green. Exact compiler input hashes, both
canonical module hashes and the shared-tree binary patch are retained in the
build receipt; foreign source WIP was tested but remains outside this commit.

Original WinRoids File → New Game (102), File → Options now advances past the
previous USER195 trap at batch3624. At batch3634 Options shows the original key
labels: rotate left Z, right X, thrust L, fire M, shield Space. Opening the MIDI
combo shows the application's blank sentinel plus DREAMS.MID and WINROIDS.MID.
The dropdown and OK close through ordinary UI controls; no MIDI playback claim
is made. Selected screenshots and complete small control transcripts are retained.

Two fresh bounded native scopes use the same frozen 5ms/batch route. Both reach
an identical PNG at batch3647 after Options closes. Holding L/M/Z for 150 batches
and releasing for five produces a different ship position/orientation at3802
from an otherwise identical idle control; energy displays1960 versus1980.
Score is zero in both. This establishes input consequence, not scored hits or
an isolated proof of each held key. No score/hit claim is made.

Ordinary File → Quit (105) was attempted in both scopes. It reaches the next
unsupported API at batch3804: MMSYSTEM.702 MCISENDSTRING, return `001f:0658`,
with a `stop` command in the caller's stack. Both processes exit1 at this
fail-fast. Guest Quit has NOT completed. The separate multimedia family is
left explicit rather than returning fabricated success. Each scope is closed,
has no leaked process and was never contacted after failure. Supervisor receipts
record no forced termination. No snapshots, boxes, module copies or pinned
source views were created.

## Shared-file publication

WINTREK10080 explicitly released 09e before this edit. The coordinator authorized
adoption of its released USER451 WIP at21:35:23. This worker reviewed and adopted
the USER451 adapter, imported-NE test, dated note and five union source-line
adjustments so the shared 09e file could be published with explicit owned paths.
Those focused tests and the required full build passed here. This does not claim
a new original WinTrek run. Other owners' WIP, manifests, archives and recovery
helpers were preserved. Runtime/build evidence remains ignored, outside Git.
