# P4 Dweep: original readme and shareware recovery lead

2026-12-27. Dweep is a period candidate without a matching local game entry.
Its developer confirms releasing Dweep in 1999 and reports that Dweep Gold
had not been updated since 2002. That history does not identify a particular
shareware installer or make original Dweep and Gold interchangeable.
[Developer's account](https://stevepavlina.com/blog/2006/03/creativity-for-smart-people/).

A readable reproduction of Dexterity Software's original Dweep readme lists:

- Windows 95/98/2000/NT 4.0 or later; DirectX 5.0 or later.
- Pentium 90 MHz, 16 MB RAM and 3 MB disk space.
- A DirectX-compatible 16-bit display at 640×480, sound card and mouse.
- Installation through `SETUP.EXE`; no installed executable path is given.

These are readme requirements, not inspected binary imports or measured
emulator requirements. The readme describes music but provides no asset map.
Its marketing mentions 30 levels and 20 additional registration levels;
the precise shareware level count/version remains unbound.
[Original readme reproduction](https://oldgamesdownload.com/readme/dweep-windows-readme-english/).

The reproduced agreement permits shareware redistribution with original,
unaltered files and notices. No permission for a selective nonmusic subset
was established from that text. Do not equate shareware with the registered
full game or assume that a missing soundtrack is an authorized distribution.
The historical `www.dexterity.com/vendor.htm` reference is a lead, not a
verified current transfer location. [Same readme, vendor and licence sections](https://oldgamesdownload.com/readme/dweep-windows-readme-english/).

## Archived 1.05 inventory and import triage

DiscMaster item 29937 exposes an installed folder under
`ibm3218/EVLDWEEP.ZIP/dweep_setup.exe/{app}`. Its extracted `Dweep.exe`
is cataloged as 491,520 bytes with BLAKE3
`6f6857436c734118afd5067e472333b9f8193d779221c8cfdbe62ffa89451047`.
That is the archive's whole-file digest, not a locally verified full-file hash.
The extracted version resource identifies **1.05**.
[Archive folder](https://discmaster.textfiles.com/browse/29937/ibm3210-3219/ibm3218.tar/ibm3218/EVLDWEEP.ZIP/dweep_setup.exe/%7Bapp%7D).

Four strictly bounded HTTP 206 reads retrieved 16,384 bytes of PE headers and
import metadata. All import pages lie in `.rdata`, outside `.rsrc`; no full
executable or embedded audio resource was fetched. The i386 PE32 imports
263 functions from 11 libraries, including DirectDraw, DirectSound and WinMM.
Against published `51f808a78`, 259 of its 261 named imports occur in the API
table. `GrayStringA` and `DocumentPropertiesA` are absent. The two ordinal
imports map statically to `DirectSoundCreate` and `InitCommonControls`.
This establishes names and static mappings, not handler correctness or
whether the two missing imports are reached during gameplay.
[Program metadata](https://discmaster.textfiles.com/browse/29937/ibm3210-3219/ibm3218.tar/ibm3218/EVLDWEEP.ZIP/dweep_setup.exe/%7Bapp%7D/Dweep.exe).

The folder includes `.dwm` files, opaque `Dweep.DWP`, `Bonus.DWP` and
`Dweep.DAT`, and an original `Readme.htm`. Metadata identifies `Stage1.dwm`
as type-1 MIDI music. The executable also contains WAVE resources whose role
is unclassified. Those music, opaque data and audio resources were not
retrieved; a complete nonmusic allowlist is still missing. Follow-up evidence:
`P4-dweep-original-file-inventory-20261227`.

## Next recovery step

Locate authorized supplied/local/connected original shareware material, then
bind its edition, original readme/licence, installer member, exact size and
locally computed hash. Establish the installed executable/dependencies and a
complete nonmusic allowlist before any asset acquisition. Unknown or mixed
containers remain blocked rather than downloaded to discover music. Clarify
the required distribution terms before preparing a selective corpus manifest.

Initial registry, note and local filename searches found no match;
differently named copies have not been ruled out. Exact package identity,
current availability, asset classification and subset terms remain open.
No original launch, gameplay, audio, input, speed or normal Quit is proved.

The initial source investigation used no worker startup, game/archive/
media download, browser game session, runtime lease, source/registry change,
compiler, FULL build, remote box or manual cleanup. Evidence:
`P4-dweep-root-source-20261227`.
The inventory follow-up added only document/metadata requests and the bounded
PE-header/import reads described above; no game was launched.

## Matching archive readme and opaque data

The co-located `Readme.htm` is now inspected directly. Its requirements match
the earlier reproduction, and its shareware terms likewise require original,
unaltered files and notices. Association with the archived 1.05 executable is
established by location; the readme itself has no numeric version marker.
It supplies no DWP asset map or permission for a selective nonmusic subset.
[Matching readme](https://discmaster.textfiles.com/file/29937/ibm3210-3219/ibm3218.tar/ibm3218/EVLDWEEP.ZIP/dweep_setup.exe/%7Bapp%7D/Readme.htm).

Archive metadata reports `Dweep.DWP` as 15,178 bytes, `Bonus.DWP` as 2,490
bytes and `Dweep.DAT` as 2,144,034 bytes. All three remain classified as
unknown data. Their metadata and archive-claimed digests are retained in
`P4-dweep-matching-readme-20261227`; their contents were not fetched.
The remaining recovery blockers are asset classification, locally verified
complete package identity and the applicable subset distribution terms.
