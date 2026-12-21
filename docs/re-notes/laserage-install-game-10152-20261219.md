# LaserAge default installation — 2026-12-19, 10152

The unchanged original completed its default installation and its RAM-only
state merged successfully into the parent (55 changed files, three deletions).
The installed game then launched through the normal shell path from
C:\Ingava\LaserAge\LaserAge.exe. At batch 216293 it trapped on the missing
public API **GetKerningPairsA(hdc, 0, NULL)**. It never reached the first level;
movement/firing consequences and normal guest game Quit remain unproved.
The failed game exited natively with code 1 and its incomplete delta was
rejected. Supervisor exit 0 does not change that result.

This is Win98 guest installer, binary and API compatibility work only. No
Wine, security work or capture of real-user input was involved. The original
SFX installed through ordinary Welcome/Next and default destination
`C:\Ingava\LaserAge`. No incomplete 9848 extraction baseline, seeded INI or
registry, extracted payload mount, dialog bypass, guest patch or replacement
installer helper was used.

## Admission and runtime identity

10140 did not run: its earlier reserve was short by 405,248 bytes. This worker
waited read-only for SYSLOG10148's explicit 22:51:10 SPACE FREED notice. Its
single actual admission at 22:52:05 found 1,740,795,904 free bytes, with an
884,736-byte bounded evidence reserve and 5,255,260 KiB available RAM. No
capacity polling, cleanup or settings changes followed.

The original remains
`scratch/runs/coordinator-laserage-intake-20261219T0241Z/LASERA~1.EXE`, SHA-256
`554a85234fde1b9a27c312aeebbd2d6b19e06bb62884912af2598f140b210f2a`.
Git base was `4c38624eb3349b64f7fe70d243642dcb14510c1b`. The production
normal module SHA-256 is
`e1d91c42e57532fc7caa6ae1849a5100ef6ba6f4eea04341970b68ecf8e1da4d`;
compatibility module SHA-256 is
`a8e74408696a7455433643d2d40ab65b3e65d4f9e8c1e0f511f610d42e51366b`.
All 163 current compiler inputs matched the handed-off compiler facts; seven
foreign source edits differ from published HEAD and are retained in the
runtime binary diff. No module was copied or needlessly rebuilt.

Runs used the documented `--cpu-blocks-per-second=500000`, native cooperative
Shell/child flow, RAM child transport, native-supervise finite deadlines,
build lock and weighted emulator locks 2+3. No other clock, audio, quality or
renderer setting changed. Parent-only frozen control retained RAM while
allowing the independent installer engine to finish. No VFS export, snapshot,
download, module copy or source-tree snapshot was made.

## Original evidence and first cause

Attempt3 reached normal setup completion at engine batch 194174. Its
`setup-complete.png` shows the actual dialog: setup is complete and the
installed program can be run by double-clicking its icon. An ordinary OK
click at batch 194335 preceded guest ExitProcess(0) at batch 194382. Native
child wait evidence records actual OS exit 0, stdout EOF, stderr EOF and
closed=true, followed by the refused guarded merge. The root was then
retired under its supervisor; cleanup reports leaked=false.

An intermediate installed RAM inventory held 17 paths totaling 3,679,535 bytes: sixteen
installed members plus generated uninstall state. Installed LaserAge.exe was
3,064,725 bytes, SHA-256
`b687c9815a34aacaa0fcdc1f57ab496ef69e3f31090d54442ecd8bda1182b22f`.
Only hashes, selected screenshots, structured state and bounded log prefixes
were retained. Installed bytes were not exported for use as a baseline.

Some investigation attempts ended because of worker control mistakes:
nonexistent get_reg, an invalid input action, return outside an eval
expression, or contact before the child endpoint was ready. Each affected
scope was closed, with no later contact to its endpoints. One launcher was
refused by a still-releasing lock and never entered the emulator. These are
worker errors, not additional guest failures. A valid startup snapshot before
Welcome was only a readiness observation and was followed by ordinary UI.

The existing host-only memory transport tests passed, including metadata,
whiteouts, conflicts, open-parent refusal, ownership and IPC negatives:
`node test/test-cli-memory-child.cjs --unit-only`. These do not prove the
original game ran. The first merge refusal identifies an open pathname but
does not by itself establish the operation or justify weakening that guard.
Attempt9 paused the parent earlier (root batch 157587), when its only two
open files were the original SFX and _ins5166._mp. The independent engine
continued at CPU service 500000, reached the normal completion Information
dialog at batch 170029, received ordinary OK, and exited normally. Its guarded
merge succeeded. The earlier paused-parent INI conflict was not reproduced;
no transport guard was relaxed or declared fixed. The transparent read-only
merge diagnostic did not emit a conflict record in this successful merge.

The parent RAM inventory after the merge contains all 17 installed paths.
A normal shell_execute open request used the installed EXE and installed
working directory; it returned 33 and spawned guest pid 1008. The log proves
that the child loaded the installed image and its Xtras/DLLs, then failed at
GetKerningPairsA, with hdc=0x0031001c, count=0 and output=NULL. The full bounded
log and extracted first-game-failure.txt retain the API name, arguments,
guest registers, stack and WASM trap. No endpoint was contacted after failure.

A separate authored public-import PE creates a real GetDC(NULL) DC and calls
GetKerningPairsA(hdc,0,NULL). It reproduces the same named missing-import trap
on the exact current module. Its image SHA-256 is
05dca6b0f7f3b7fba0002a642e6d0a67e9ad30adf7138ce3c6803e1ec5e1ae60.
The 512 MiB instance made zero guest calls after the trap; host-only resource
closure and its finite native receipt report no leaks. This is RED evidence,
not a fixed API or a GREEN result.

Microsoft's [GetKerningPairsA contract](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-getkerningpairsa)
(rechecked in this task) specifies the selected font and a NULL-output count
query. [KERNINGPAIR](https://learn.microsoft.com/en-us/windows/win32/api/wingdi/ns-wingdi-kerningpair)
contains character codes, not glyph IDs, and a signed logical-unit amount.
The existing [5180 contract investigation](getkerningpairs-aw-selected-font-api-20261213.md)
and [5184 reference packet](kerning-reference-probe-5184-20261213.md) already
identify missing real-Windows answers for character alias enumeration, ANSI
DBCS representation and logical scaling. The needed reference must come
from an owner-supplied real Windows VM. No unconditional empty list, invented
alias rule, guest error bypass or untested production change was introduced.
The existing native-reference packet test also passed:
node test/test-kerning-reference.js (deterministic authored fonts/PE/layout and
finite 21-case protocol). It is packet validation, not a Windows observation.

Only this dated note is committed. Production source, normal and compatibility
modules remain unchanged; no new build is claimed for a documentation-only
publication. The worker did not leave a partial implementation or tracked
regression pretending to pass. Canonical runtime/build/module ownership was
explicitly handed to RIVAL10156 at 23:11:35 after all runtime scopes closed.

Evidence and recovery recipes are under
`scratch/runs/laserage-install-game-10152-20261219/`; final disposition is in
its last-written `result.json`. Foreign WIP, manifests, holds, donors, UT
proofs, archives/maps/helpers and Rival restoration inputs were preserved.
No workers, bench boxes, deployment or DESKTOP_APPS changes; box ID, state,
expiry and stop receipt are null.
