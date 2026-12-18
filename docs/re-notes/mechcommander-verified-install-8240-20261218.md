# Original MechCommander: verified source names and normal installation (2026-12-18)

The original installer now completes with the 17 proved source names restored
in its private input manifest. Mission gameplay, owned-mech movement/fire and
normal game Quit remain unearned. Performance preparation remains UNREADY.

This is Win98 emulator compatibility work. Guest tracing/input establishes
correct emulated Windows behavior. No emulator filesystem alias, guest patch,
clock/CPU override, alternate archive assets or public deployment was used.

Evidence: `scratch/runs/mechcommander-verified-install-8240-20261218/`.
The [filename proof](mechcommander-filename-recovery-20261218.md) establishes
only 17 selected byte-identical assets. The committed
[recovery map](../perf/recipes/mechcommander_demo/original-8200/verified-source-names.json)
contains their exact ZIP selectors, canonical destinations, sizes and SHA-256.
All other names remain unchanged; all 91 original ZIP URLs and sizes remain
unchanged. Generic Win98 filesystem and 8.3 handling are unchanged.

## Source and build

Retain `scratch/runs/mechcommander-8200-20261218/MCDEMO.zip`: 110187888 bytes,
SHA-256 `14004331be21c44a0a1d586bd0d30c708fb8280b8d0b07eea72f486f6217a519`.
Recovery URL and edition limitations are in the [original note](mechcommander-original-8200-20261218.md).
All 91 members / 121191664 bytes passed path validation, decompression CRC and
SHA checks again. Each mapped member matches the proof's exact size and SHA.
The manifest contract checks exactly 17 destination changes, unchanged URLs
and payload sizes, and 91 distinct case-insensitive destinations. No full RAR
was downloaded and no expanded source copy was made.

Pulled main, then pinned canonical source reads to
`df87afd937e75dd0442854b4ebecb11beeb5c6ef`, excluding foreign shared WIP.
All 162 WAT/WATX inputs and two source JSON files recorded by the predecessor's passing locked build match
that canonical commit exactly. Reused its 2875021-byte fixed module, SHA-256
`70d2fa5f9a76b0abcabf99a8371e3a57601509eb16ec470fd302613bd53b1442`.
The [modal correction](mechcommander-browser-8216-20261218.md) is already in
main; it was not reimplemented.

## Installation evidence

Fresh scope1 passed normal AUTORUN Install, Welcome, license, default dependency
checks, Full Install, default destination and ordinary README No. Copying
passed the previously missing rightarms.pak and reached later TORSOS90.PAK.
The unchanged 1550000000-byte disk guard then closed this scope: native exit 1,
no leaks, browser profile removed. Installation was incomplete in scope1;
its endpoints were never reused.

Fresh scope2 used the same original members with HTTP no-store and 1 MiB
Chrome disk/media cache limits, preventing redundant browser disk asset copies.
Chrome 151, enabled Threads and ordinary Auto slicing remained unchanged.
The full normal route reached Installation Complete, the original restart
dialog (default restart later), and the final Information message. Trusted
Enter acknowledged that message; original setup called ExitProcess(0).
Before that acknowledgement the installed prefix contained 76 files /
119984062 bytes, with exact per-file hashes retained. Setup also created its
real Start Menu .lnk. No installed asset was host-extracted or fabricated.

The guest attempted its bundled `directx\\directx\\mcdxsetup.exe` command;
this path is absent from the retained ZIP. The original installer continued
to its restart/complete dialogs. Its checks and return handling were preserved;
no dependency success was injected and no alternate RAR DirectX files added.

Scope2's browser harness treated successful natural exit as the end of the
browser session. A same-scope follow-up client attempted the installed icon,
but the browser closed before that operation completed (TargetCloseError).
This is a retained harness race, not a game/emulator failure. Native supervision
reported exit 0/noLeaks and the profile was removed. It does not establish a
game launch or game Quit. A fresh scope must retain the ordinary shell after
successful setup exit to launch the real installed session icon.

## Reproduction

`recover-fixture.cjs` in the evidence directory reconstructs metadata only from
the retained ZIP and committed map. Run from the repository root with a fresh
output directory. It verifies ZIP identity, every member CRC and mapped SHA,
then produces the exact app.json and fixture-verification.json. This result was
compared byte-for-byte to the actual browser manifest. It never writes assets.
The HTTP view selects entries by unchanged `/__mc/<ZIP member>` URLs and mounts
them at the manifest's canonical C:\\MCSOURCE destinations. Start original
AUTORUN at that path/CWD and finish the normal installer; do not launch the
source executable as a replacement for installation.

Fresh scopes use native-supervise.cjs, two weighted slots, >=2.5 GiB RAM
admission and the ordinary 1.55 GB disk guard. Read the current board/fair queue
before admission. Preserve the ZIP and use fresh controls; all closed scopes
stay closed. No external box was created: box ID/state/expiry/stop receipt null.

## Installed launch and first compatibility blocker

Fresh scope3 repeated the complete normal installation and retained the ordinary
shell after setup's successful exit. Two trusted clicks on the **actual created
session shortcut** launched
`C:\Program Files\FasaInteractive\MechCmdrDemo\MechCmdr.exe` with its
installed VFS and working directory. No source-executable launch replaced it.
The original guest immediately displayed **Fatal Exception: Could not load
imagehlp.dll**. The passive filesystem trace establishes
`GetFileAttributes(".\\IMAGEHLP.DLL") -> 0x80`; this installed file is present
and its SHA equals the ZIP member. No mission screen was reached.

The message conflates module and export failure. Original x86 initialization
at 00749d50 calls LoadLibraryA(".\\IMAGEHLP.DLL"), then first requests
GetProcAddress(handle, "SymInitialize"). Either NULL result returns false;
0074a0b0 tests that boolean and displays the observed error. The canonical
loader gives imagehlp a builtin-only identity instead of executing the mounted
PE. There is no SymInitialize in its API table, so its builtin GetProcAddress
returns NULL. A run-dependent probe extends the existing production-source
builtin-DLL fixture using the **actual unchanged 106256-byte IMAGEHLP.DLL**:
file visible, synthetic module handle 274723, no native-load yield, and
SymInitialize lookup NULL. Existing loader-policy/native/missing-path controls
also pass. This fixture calls extracted production WAT and actual VFS imports;
it does **not** execute original game x86, and its module handle is not an
observed original-runtime value. The causal explanation combines the original
runtime error/attributes, original instruction/string evidence and this loader
probe; no stale runtime was inspected. Original DLL export-table inspection
independently confirms SymInitialize, SymCleanup and StackWalk exist in the PE.

This is the first remaining IMAGEHLP compatibility blocker, not a remaining
unproved filename. A proper symbol-handler implementation or correctly tested
native IMAGEHLP execution path is still required. No fabricated export or
success stub was introduced. No production emulator code changed in this task.
The 17 actual installed canonical payload hashes all equal the retained ZIP;
73 installed files are source-exact. DEISL1.ISU, PREFS.CFG and SYSTEM.CFG are
original setup's generated/modified outputs; selected small configuration and
shortcut bytes are retained, without persisting an expanded asset tree.

Scope3 was closed immediately after retaining the guest fatal screen: native
exit 0/noLeaks, browser profile removed, all four hosts released memory and
retired guest workers. The stopped game host required **forced guest-worker
retirement**; the three installer/launcher hosts did not. This cleanup is not
normal game Quit. The scope3 minimum sampled disk free is 1561571328 bytes.
A prior board line incorrectly said no force for all four; the actual stop.json
and correction control that claim. All three native scopes' tracked PIDs are
checked absent. No failed/closed endpoint was reused. No WASNAP or WARP was
created; preparation validation reports 0 measurement recipes / 1 preparation.
