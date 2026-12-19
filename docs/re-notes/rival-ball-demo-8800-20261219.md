# Rival Ball publisher demo, bounded8800 — 2026-12-19

Evidence: `scratch/runs/rival-ball-demo-8800-20261219/`.
Rival Ball is a separate title from DX-Ball and DX-Ball 2. The initial
registry/candidate/note audit found no existing Rival Ball entry. No app or
candidate registration was added, and no unrelated candidate receives this run.

## Publisher package and edition

The publisher's [Rival Ball page](https://longbowgames.com/rival-ball/) links
the free demo at
<https://www.longbowgames.com/downloads/Rival%20Ball%20Demo%20Install.exe>.
Its [release announcement](https://longbowgames.com/announcing-rival-ball/)
is dated March 19, 2001. That announcement is historical context, not proof
that today's package contains the original 2001 binary.

The complete package is retained once in the evidence directory:

- Name: `Rival Ball Demo Install.exe`.
- HTTP 200; **6,144,240 bytes**, matching Content-Length.
- SHA-256: `451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf`.
- NSIS-3 / LZMA self-installer. README identifies **1.5.7, January 2017**.
  This is the publisher's maintained classic demo, not an untouched 2001
  release, Rival Ball Tournament, a modern port, or DX-Ball 2.
- README's 1.5.6 history (December 2007) states that SHFolder.dll is installed
  on Win9x so the game works again. `ShFolder.Exe` is present. This documents
  Win9x support intent; it does not prove that every component of 1.5.7 still
  runs on Windows 98. Version 1.5.7 changes fullscreen handling and removes
  obsolete online scoreboard code, among other listed changes.
- Companions include `Resources.gka`, `audiow32.dll`, `dirs.cfg`, eight shipped
  `.bdz` files and their `.img` assets, seven shipped music modules, documents,
  installer plugins and generated uninstaller. Archive filenames are recorded
  without interpreting the proprietary board/resource formats. No paid boards,
  external music, DX-Ball 2 state or boardsets were acquired or mounted.

`archive-test.txt` reports 7-Zip 23.01 integrity success.
`member-manifest.json` records all **41** extracted members, paths, byte counts
and SHA-256 values. Traversal, case collisions, symlinks, ordinary member sizes
and complete extracted-file closure were checked. The generated uninstaller
has no declared member size; its extracted size/hash are recorded separately.
This is NSIS integrity/closure evidence, not a ZIP CRC or signature claim.

The one acquisition charged **6,477,334 decoded body bytes**, including the
package and both primary HTML pages, below the cumulative **16 MiB** cap.
Compressed HTML wire lengths were not confused with decoded body lengths.
The installer was downloaded once. README and licence are retained verbatim
under `documents/`. The private inspection extraction was removed after hash
verification; it was never mounted or launched. `inspection-recovery.json`
gives the extraction recipe into a new empty directory.

## Licence and investigation boundary

The publisher offers this package as its free demo. Its generic licence
includes purchase/registration language and prohibits disassembly,
decompilation or reverse engineering of code, data and levels. It does not
supply a demo board-count entitlement; none is invented here. The full
self-installing package is preserved privately, with no separate component
publication.

Any runtime investigation is restricted to ordinary UI and emulator host/API
observations solely for Windows 98 emulator compatibility. No guest
disassembly, guest dumps, binary patches, access/demo/time bypass, registry,
INI, save, renderer, clock or quality seed was made. No Wine reference,
network lobby, account, multiplayer, paid content, substitute wrapper, public
deployment or real-system target is involved.

## Preparation and bounded runtime admission

Main was pulled first and was up to date. Published source was pinned at
`dec21f3007b14fbecac23d021aef4e8ac35c231c`. Under
`/tmp/wine-build.lock`, Node **24.18.1** checked all **162** compiler inputs
against the retained Fury8744 module/map/facts; all match. Module SHA-256:
`8883cfb548ad88237cf922efd322a1516fd2f2a7b19ddeb56d313b10ceed967f`.
The coherent files remain read-only in their original run; `module.json`
records paths and hashes. No duplicate module or source-tree snapshot was
made. This task changes no emulator code and makes no new full-build claim.

`app.json` is an installer-only local manifest at
`C:\Downloads\Rival Ball Demo Install.exe`, working directory `C:\Downloads`.
It mounts only the genuine installer and supplies no settings. The prepared
browser driver uses canonical Git source reads, a fresh disk-backed profile,
explicit `/opt/google/chrome/chrome`, balanced input, and existing
`tools/native-supervise.cjs` with a **1.75 GB** runtime disk guard.

The single admission queue starts **01:17:59.595 UTC** and expires exactly
**01:27:59.595 UTC**, without extension. Admission requires at least
**1,950,000,000 bytes** free on `/home` and **2,621,440 KiB** MemAvailable.
Below 2.2 GB it attempts all three existing emulator locks in ascending order,
nonblocking; partial failure releases the whole acquired set. No foreign
cleanup, peer abort, threshold waiver or alternate runtime is authorized.
The queue expired at **01:28:00.198 UTC**, after its fixed deadline. All **120**
samples were disk-ineligible: minimum **1,782,689,792**, maximum
**1,794,387,968 bytes**, both below 1.95 GB. Minimum available RAM was
**4,288,992 KiB**, above the RAM floor. No installer, original game or Chrome
process started and no emulator lock was acquired. The supervisor returned
**75**, with no tracked leaks; both its tracked child and supervisor PID were
confirmed absent. Its sampled disk minimum was **1,782,665,216 bytes**, above
the 1.75 GB guard; no guard or cleanup signal fired.

This is a **resource-admission blocker**, not a proven fixture or emulator
defect. Genuine installation, default shortcut/settings, actual Windows 98
compatibility, default offline board, owned paddle movement, ball return,
brick/score consequence and normal Quit are all **UNTESTED**. No API repair,
second original, reference VM request or support promotion was made.

Recovery request: a fresh bounded genuine-installer run after authorized disk
headroom reaches at least **1,950,000,000 bytes**, with RAM and the required
existing lock set also available. Reuse this exact complete package and
reverify the then-current canonical source/module/map/facts. Do not extend or
resume this expired queue, mount the inspection extraction as an installed
game, seed state, waive resource floors or clean foreign artifacts.

## Performance and recovery

Performance is **UNREADY**: no eligible gameplay window, snapshot, WARP replay,
quiet-box CPU measurement or FPS claim exists. No perf-suite record is
fabricated for this unregistered fixture. The complete package, exact hash,
member manifest, original documentation and recovery command provide the
fixture recovery recipe. No external box was created: box ID, state, expiry
and stop receipt are all null.
