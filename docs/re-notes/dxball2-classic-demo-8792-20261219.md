# DX-Ball 2 classic demo, bounded8792 — 2026-12-19

**Stopped at disk admission, with zero original runs.** The publisher package
is authenticated and closed, but genuine installation, first-board play,
paddle/ball/brick/score consequences and normal Quit remain **UNTESTED**.
No emulator compatibility defect or unavailable-fixture claim is established.

Evidence: `scratch/runs/dxball2-classic-demo-8792-20261219/`.
This is **DX-Ball 2**, distinct from registered `dxball` (DX-Ball 1.09).
The current app registry, candidate manifest and notes index contain no
DX-Ball 2 registration. No unrelated candidate receives this evidence.

## Original package and edition

The publisher's complete self-installing package is retained once as
`DX-Ball 2 Demo Install.exe` in the evidence directory:

- Source: <https://www.longbowgames.com/downloads/DX-Ball%202%20Demo%20Install.exe>.
- HTTP 200; exactly **4,883,464 bytes**, matching Content-Length.
- SHA-256: `7e82439598619f6da940e7d4adcc77cb412b98945635f54eb50d8504af365b42`.
- NSIS-3 / LZMA self-installer. The package's README identifies classic
  **version 1.34, January 2017**, including its changed fullscreen handling.
  This is a later classic maintenance release, not the untouched May 1999
  version 1.2 binary or the 20th Anniversary edition.
- The README's 1.33 history explicitly documents installing SHFolder.dll on
  Win9x so the game works again. The package contains ShFolder.Exe. That is
  documentary Win9x support evidence, not an actual Windows 98 execution test
  or proof that every subsequent component remains compatible.
- The licence identifies the free **24-level** version. Six shipped demo
  board files are present: JimDemo, PhilippeDemo, SeumasDemo, Wendy3Demo,
  Wendy4Demo and Wendy5Demo. Their proprietary formats were not examined.

The [developer's December 2018 reply](https://steamcommunity.com/app/922400/discussions/0/1743353798878691216/)
explicitly links this exact URL as the original non-anniversary demo.
The [publisher's May 1999 announcement](https://longbowgames.com/dx-ball-2-version-1-2/)
separately establishes the historical 1.2 release; it does not identify this
download as version 1.2. HTTP Last-Modified (2020) alone supplies neither
edition nor Win9x compatibility proof.

`archive-test.txt` records a successful 7-Zip 23.01 integrity test.
`member-manifest.json` records all **85** extracted members, exact paths,
sizes and SHA-256 values. Traversal, case collisions, symlinks, ordinary
member sizes and complete extracted-file closure were checked. The generated
uninstaller has no declared member size; its extracted size/hash are recorded
separately rather than claimed as an ordinary size match. This is an NSIS
integrity/closure check, not a claim of per-file ZIP CRCs or a digital signature.

The bounded local acquisition charged **5,141,428 bytes** across the original package and two
primary-source HTML bodies, below the cumulative **16 MiB** cap. The first
script completed the installer transfer, then incorrectly compared the
automatically decompressed Steam HTML length with compressed Content-Length.
The complete HTML and original error are retained; the corrected ledger
records that diagnostic error. The installer was downloaded once; the HTML
diagnostic error did not trigger a retry. The two primary pages were also
consulted through the web reference tool.

All inspection files were private, newly extracted files. Three verbatim
documents (README, licence, ordering) remain in `documents/`. The remaining
inspection extraction was removed only after verifying every member hash
and the retained package hash; `inspection-recovery.json` specifies recovery
into a new empty directory. Extracted game files were never mounted or used
as a substitute for genuine installation.

## Licence and investigation boundary

The licence permits free use and redistribution of the **original complete
self-installing archive**; it prohibits separate component distribution and
reverse engineering, disassembly or decompilation of code or data. No guest
disassembly, code/data-format analysis, guest dumps, patches, configuration
seeds, registry/save seeds or demo/access bypass was performed. Any runtime
investigation uses ordinary UI and emulator host/API observations solely for
Windows 98 emulator compatibility. No real-system target, Wine reference,
Steam/Anniversary package, retail pack, mod, patch, replacement wrapper or
public deployment is involved.

## Runtime preparation

Main was pulled first. The pinned source view is published main
`b747a132e0b75e03042c94b16cd78ea3ef4c512e`. Under `/tmp/wine-build.lock`, Node
**24.18.1** checked all **162** compiler inputs against the retained Fury8744
module/map/facts; all match. Module SHA-256 is
`8883cfb548ad88237cf922efd322a1516fd2f2a7b19ddeb56d313b10ceed967f`.
The coherent files remain read-only in that run, with exact paths and hashes
in `module.json`; no duplicate module or source-tree snapshot was made.
The originating full canonical build passed. No emulator code changed here.

`app.json` is a local installer-only manifest at
`C:\Downloads\DX-Ball 2 Demo Install.exe`, working directory `C:\Downloads`.
It mounts no extracted payload and supplies no settings. The prepared
browser driver uses the published Git source view, ordinary local selector,
fresh disk-backed profile, explicit `/opt/google/chrome/chrome`, balanced
inputs and the existing native supervisor with a **1.75 GB** runtime guard.

The one admission queue starts **01:08:06.371 UTC** and expires exactly
**01:18:06.371 UTC**, with no extension. Admission requires at least
**1,950,000,000 bytes** free and **2,621,440 KiB** MemAvailable. Below 2.2 GB,
it acquires all three existing emulator locks ascending/nonblocking; a partial
acquisition releases the whole acquired set. No foreign cleanup or peer abort
is authorized.

The queue expired at **01:18:06.942 UTC**, after **120** samples. Every sample
failed disk admission: maximum **1,890,029,568 bytes**, minimum
**1,781,579,776 bytes**. RAM remained eligible (minimum **3,590,376 KiB**).
Consequently **zero installers, games, Chrome processes or emulator locks**
started/acquired. The native supervisor exited **75**, without tracked leaks,
signals or a disk-guard trigger. Its denser guard sampling observed a minimum
**1,780,928,512 bytes**, preserving both the 1.75 GB guard and 1.5 GB owner floor.
`closure-audit.json` and the terminal native receipt record the exact scope.

Recovery request: authorize a fresh bounded genuine-installer run when at least
**1,950,000,000 bytes** free, **2,621,440 KiB** MemAvailable and the required
existing emulator locks are available. Reuse this exact retained package;
check a coherent canonical source/module/map/facts set against current main
again. No additional download or extracted-payload launch is needed. This task
does not extend its queue, clean foreign files or open a successor runtime.

## Performance and recovery

Performance is **UNREADY**: no eligible gameplay window, snapshot, WARP replay,
quiet-box CPU measurement or FPS claim exists. No perf-suite entry is fabricated
for this unregistered fixture. The retained complete package, its SHA-256,
member manifest, original documentation and recovery command provide the
fixture recovery recipe. No external box was created; box ID, state, expiry
and stop receipt are all null.
