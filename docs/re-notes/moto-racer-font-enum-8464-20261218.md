# Moto Racer Win16 font callbacks (8464)

2026-12-18, MOTO-8464. Emulator compatibility engineering, no subworkers.
Evidence: `scratch/runs/moto-racer-font-enum-8464-20261218/`.

GDI.330 EnumFontFamilies now has a real Win16 FAR Pascal callback adapter.
The authored public NE regression proves baseline FAIL and fixed PASS,
including independent receiving-task data. **Installation, installed shortcut,
solo racing, owned driving, lap progress and normal Quit remain UNREADY.**
The two authorized original scopes are exhausted. The original postfix tested
an earlier candidate, which entered the font callback but exited on an
integer divide exception. The final receiving-DS correction has authored
coverage but no original retest. No original success is claimed.

## Contract and implementation

`src/09e-win16-api.wat` dispatches ordinal330 and resumes its callbacks at
its distinct FFEC continuation. The existing Win32 font catalog and record
builder in `10b-gdi-font.wat` supply the installed raster strikes and supported
scalable faces. The foreign WIP in `09a4-handlers-gdi.wat` is excluded and
untouched. No fonts, guest bytes or API success results are fabricated.

The 14-byte API argument frame contains HDC, an independent family FAR pointer,
a callback FAR pointer and the complete DWORD lParam. Each callback receives
independent SS-relative FAR pointers to packed ENUMLOGFONT16 (50+64+32 bytes)
and NEWTEXTMETRIC16 (31+4+2+2+2 bytes), a 16-bit font type and the unchanged
lParam. The existing TEXTMETRIC narrowing helper preserves its Win16 field
order. The 640-byte continuation record is on the receiving stack, below the
API frame, and retains scan/filter/result state across nested enumerations.
The API returns the actual last callback AX; zero stops immediately. An empty
match returns zero without inventing a callback result. NULL/empty family
lists unique families; a named family uses the provider's strike/style walk.

The callback starts with the receiving task's saved DS and AX. Code-owner
DGROUP is not necessarily that task's current data instance. Final completion
restores SP, DS/ES/SS/FS/GS, BX/BP/SI/DI and the original far CS:IP return.
The existing GDI.70 EnumFonts implementation is unchanged. Helpers are appended
and two existing dispatch lines are extended to preserve frozen line anchors.
One new independently anchored callback review covers these continuations;
no frozen reviews or ownership framework is edited.

The [Microsoft Windows 3.1 SDK guide, section18.4.2](https://bitsavers.trailing-edge.com/pdf/microsoft/windows_3.1/Microsoft_Windows_3.1_SDK_1992/PC28919-0492_Guide_to_Programming_199204.pdf#page=440)
describes font enumeration callbacks, raster TEXTMETRIC versus TrueType
NEWTEXTMETRIC, and family styles. Microsoft SDK header declarations reproduced
in the [3.1 header](https://gist.github.com/markusbkk/8028606096290b965e69a552fc1bde72)
define the packed 16-bit structures and `int` font-type argument. No Windows
VM reference or Wine run was used; the guide and declarations are contract
sources, not a reference execution.

## Public regression and candidate correction

`test/test-win16-enumfontfamilies.js` is discovered in the unit tier and reads
no retained run. It builds an authored NE executable with real GDI.330 loader
relocations, public GetDC/GlobalAlloc calls and genuine callback instructions.
It checks NULL/empty/case-insensitive named/missing families, stop after one or
two entries, noncanonical positive and FFFF return values, full lParam,
ELF/TM field layout, nested enumeration, and Pascal stack/register restoration.
Family strings use a separate allocated selector. Actual init_thread contexts
1..16 run all nine cases (144 cases); merely selecting a register bank is not
used as context migration. Bundled fonts are mounted through the normal host.

The first eight-case candidate passed128 cases plus related controls, but it
incorrectly selected callback DS with `win16_proc_data_sel`, the code owner's
DGROUP. After the original postfix exception, an independent public control
allocates a distinct receiving data instance through KERNEL.GlobalAlloc and
executes the same callback code against it. The earlier candidate writes its
callback count into the wrong data instance and fails. The final adapter uses
the receiving task's saved DS instead; that control passes and the code-owner
data remains untouched. This proves an adapter context defect. It does not
prove the live original's DS values or establish that this was its sole cause.

Development failures are retained: missing ordinal baseline, invalid initial
review kind, a misspelled FS global, a control initially querying a selector
index through the segment-register export, the receiving-DS negative, and the callback fixture initially copying into its
source selector instead of the independent receiving data selector.
The evidence checker's default Git output buffer was too small for a source
fragment; increasing that run-local buffer completed the audit. A final module
copy performed after releasing the shared build lock picked up a peer module
and failed the ordinal control. That failed `final-controls` run is retained.
The replacement `sealed` module and facts are copied inside the build lock,
then independently checked and tested. None of these
is counted as a passing emulator test.

## Two original scopes and remaining qualification

Main was pulled first at76cd2a2d198c9c5506ef44da255039c48d414cfc. Original scopes
use that same pinned Git JS/WAT view, plus only the owned adapter for postfix.
Foreign host/FPU/uop/allocator and live S3 loader/generator edits were neither
adopted nor overwritten. Build/source logs, owned patches and HTTP/served asset
hashes recover each view; no source-tree snapshot exists.

Original1 uses module9f333b33ccf99624491653442ee0c9750b6784658f474bd1f340c36e4162e3bf.
It reproduces native key0003014a, GDI330, EIP00730147, return00730163, at the
original installer's 100% preparation screen. It is closed, independently of
8448. The resolved copy/broadcast/GetMenuString diagnoses are not repeated.

Original2 uses earlier candidate81d855abb07f0f56300011aded9ac02ad3c5771a69c76509ea90d8f77ee6cb60.
It passes the missing ordinal and executes the original font callback, then
logs INT_DIVIDE_BY_ZERO C0000094, block EIP007300d2, and exits with C000DE94.
The quiet native diagnostic reports module2/ordinal471 (USER lstrcmpi) as the
last API identity. That is not a new unimplemented ordinal or an instruction-
time register capture. Retained old generated-installer segment63 shows
block00d2 loads DS:6b8a, calculates a font height from TEXTMETRIC and divides
by CX at00ec. Its initializer writes GetDeviceCaps(LOGPIXELSY) to DS:6b8a.
The exact original denominator and DS producer remain UNKNOWN; no speculative
GetDeviceCaps patch is made. Static donor correspondence is distinguished
from a fresh original module dump.

The postfix controller detected thrown traps, but did not automatically stop
on this handled exception/process exit. It polled host status until cleanup
was requested; no post-failure guest diagnostic request or original relaunch
was issued. Both scopes close with native exit0/no leaks, every tracked and
supervisor PID absent, Chrome exit0/both EOFs, profile removal, guest retirement
and memory release. Baseline cleanup is forced; postfix guest exit is a
failure, not normal Quit. No external box: ID/state/expiry/stopReceipt all null.

Both launches use visible `/opt/google/chrome/chrome`, normal Auto threading,
default clocks/quality and512MB guests under weighted locks. Module/map are
independently HTTP-fetched and hash-checked before Chrome launches. RAM
admission is2.5GB, disk admission1.7GB and running disk floor1.55GB. The final
repair is deliberately not substituted for the actually admitted postfix.

All sixteen original members are recovered by run-local `stage.cjs` from
retained MOTORACE.rar SHA256
1bf14dcf7ceb162a18ba5944ddaeef084437fef844af59e6dcd9906021c9dc33.
Lengths/hashes match8424 and SETUP.PKG is unchanged. No direct payload, seeded
installation/shortcut/registry, guest patch or space/read-count change occurs.
Disposable staging is retired only after verification; the RAR and unique
inputs remain recoverable. Old missing8424 receipts remain missing.

Locked canonical builds and focused GDI/menu/NE controls pass; the final build
also includes already-published S3 loader changes from its recorded final Git
base. Original-postfix and final-module identities remain separate. The perf
entry is honest preparation: zero runnable recipes, no gameplay WASNAP/WARP,
no timing claim. Follow-up needs a newly authorized original scope for the
receiving-DS fix, then the genuine installer/shortcut/solo race/driving/lap/Quit
route, or a fresh concrete next blocker.

Final sealed module: `57efd5d24e71dd4c3aab1cb8c6a06683e2fb7b9be44300da3fe5cc042b1d29ee`,
built from Git `3f06a4ea6d6be9df453d347d816555d62b908e9b` plus the owned
adapter. `sealed-controls` passes all seven focused tests, including the144
public callback cases. `final-baseline` fails on the expected GDI330 marker.
