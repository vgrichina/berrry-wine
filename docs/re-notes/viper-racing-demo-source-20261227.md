# P4 Viper Racing: split demo archive recovery lead

2026-12-27. A preserved catalog identifies a candidate period demo set.
Exact package identity, licence and nonmusic asset mapping remain unresolved.
The follow-up below identifies an original demo readme from a separate disc
copy. No complete game executable or assets were acquired or run.

Apajalista's preserved MBnet listing describes **Viper Racing demo v2.2**,
attributes it to Monster Games / Sierra Racing and dates its five volumes
October 15, 1998. These are archive descriptions; the version and date have
not been verified from original bytes.
[Catalog listing](https://apajalista.net/Pelit?alakategoria1=PC-Arkisto&sivu=6).

| Volume | Catalog filename | Record ID |
| --- | --- | --- |
| 1/5 | `VIPERD22.ARJ` | 37745 |
| 2/5 | `VIPERD22.A01` | 37741 |
| 3/5 | `VIPERD22.A02` | 37742 |
| 4/5 | `VIPERD22.A03` | 37743 |
| 5/5 | `VIPERD22.A04` | 37744 |

The first-part record gives only a rounded historical size, with no
downloadable-file size, source, SHA-256 or BLAKE3 digest. The archive also
warns that some offered files come from other sources and may not match the
original version. The listing therefore does not prove that a complete,
authentic set is currently retrievable.
[First-part record and archive warning](https://apajalista.net/id?id=37745).

## Original demo readme and distinct archive copies

DiscMaster item 21659 exposes `Viper/README.TXT` beside an installer whose
`DATA1.CAB/GameRoot` contains `Viper Racing Demo.exe` and `UnViper.dll`.
The readme identifies **Demo 2.0**: Windows 95/98, DirectX 5+, Direct3D
hardware with 2 MB video RAM, Pentium 166 MHz, 32 MB RAM, 40 MB disk and a
mouse. The DirectX runtime is omitted from this demo.
[Original demo readme](https://discmaster.textfiles.com/file/21659/PC%20Games%20EXE%20(CD-ROM%20Sampler%20Disc)(December%201998).BIN/Viper/README.TXT).

That executable and a second copy under item 34327's
`VIPERRAC/VIPER22.EXE/DATA1.CAB/GameRoot` are each cataloged as 388,608 bytes,
but their archive-claimed digests differ. Neither is proved equivalent to the
earlier five-part catalog set labeled 2.2. These are metadata identities,
without locally verified whole-file hashes.
[First installed folder](https://discmaster.textfiles.com/browse/21659/PC%20Games%20EXE%20(CD-ROM%20Sampler%20Disc)(December%201998).BIN/Viper/DATA1.CAB/GameRoot).

A separate mirror lists a 12.26 MB Viper demo ZIP, but its linked URL returns
HTTP 404 to HEAD; no ZIP body was fetched. Its package identity is unverified.
[Mirror listing](https://sierrahelp.com/Misc/Demos.html).
Evidence: `P4-viper-original-demo-readme-20261227`.

## Entry executable import profile

Two strict HTTP 206 reads retrieved only the 1,024-byte PE header and
2,048-byte import section of item 21659's entry executable. Both ranges end
before its resource section at file offset 25,600; no resource bytes or full
executable were fetched. It is an i386 PE32 with 66 imports: 54 named APIs
from KERNEL32, USER32 and DDRAW, plus 12 WSOCK32 ordinals.

All 54 names occur in the published API table at `5f517a4a2`; all 12
ordinals have static loader mappings. This establishes lookup coverage only,
without proving handler behavior, calls reached or gameplay. Process-launch
imports and the small code section suggest a launcher; that role is not
proved from execution. The cabinet separately lists `GameData/race.bin`,
`debug.bin`, seven `.res` files and other data. Their contents and the
actual racing engine's API requirements remain unclassified. None was fetched.
[Installed data listing](https://discmaster.textfiles.com/browse/21659/PC%20Games%20EXE%20(CD-ROM%20Sampler%20Disc)(December%201998).BIN/Viper/DATA1.CAB/GameData).

Evidence: `P4-viper-demo-imports-20261227`. No game was launched and no
emulator source was changed.

## Next recovery step

Locate authorized supplied/local/connected original demo material matching
this set. Preserve every volume's exact filename, size and locally computed
hash; do not treat a partial set as a complete installer. Verify the internal
edition/version and matching original readme/licence before attributing the
catalog description to it. Establish actual demo scope, guest OS/API
dependencies, installed executable paths and redistribution/subset terms.

A complete nonmusic allowlist is required before asset acquisition. Unknown
or mixed containers remain blocked rather than downloaded to discover music.
Retail executables, community builds, mod packs and similarly named games do
not substitute for the original demo. No retail-engine import analysis is
adopted as evidence about this candidate.

Initial registry, note and local filename searches found no matching game
entry; differently named copies have not been ruled out. No original launch,
gameplay, sound, input, speed or normal Quit is proved.

This direct coordinator investigation used no worker startup, game/archive/
media download, browser game session, runtime lease, source/registry change,
compiler, FULL build, remote box or manual cleanup. Evidence:
`P4-viper-racing-root-source-20261227`.
