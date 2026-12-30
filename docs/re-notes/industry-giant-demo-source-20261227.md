# Industry Giant original Windows demo: source scout, 2026-12-27

Outcome: a period Windows demo is located in an indexed original magazine disc,
with exact outer and inner installer identities. **Recovery is blocked at the
demo-specific licence and selective nonmusic payload inventory.** This is a
metadata investigation, not an acquired, installed, registered or playable app.
No game archive, executable, music, recording or media was downloaded; no browser,
game, emulator, lease or remote box was started. SimCity remains the first future
eligible game startup.

## Scope and duplicate check

Read `CLAUDE.md`, current `TODOS.md` PRIORITIES and `docs/agent-workflow.md`.
Case-insensitive searches for `industry.?giant|industrie.?gigant` found no prior
entry in `lib/apps.js`, `docs/`, or `TODOS.md`; also checked the candidate CLI,
candidate fetch helper and re-notes index. Base at initial read:
`69fc5798c8ca8f01f23121cdab7552cfaec7cc07`. Only this report and ignored evidence
under `scratch/runs/P4-industry-giant-demo-source-20261227/` are owned. No registry,
shared index, priority, source or test change.

## Identity and provenance

The candidate is **Industry Giant / Der IndustrieGigant**, the original JoWooD
game, represented by a March 1998 Windows demo installer. It must not be confused
with the later Gold compilation or Industry Giant II. The exact demo revision,
language, expiry and playable limits are unknown.

Primary-content evidence, with mirrors identified:

- The [original JoWooD German manual, mirrored by Mogelpower](https://www.mogelpower.de/manuals/Der_Industrie_Gigant_Handbuch.pdf),
  copyright page and printed pp. 8–9, identifies JoWooD Productions Software GmbH,
  copyright 1997, Windows 95 installation using `SETUP.EXE`, and DirectX 3.0-era
  instructions. It describes 640×480, 800×600 and 1024×768 display modes and
  recommends 256 colours. Its installation choices and CD audio discussion concern
  the retail product, not proof of this demo's contents or requirements. Its
  reservation of rights supplies no demo redistribution permission.
- [PC Gamer August 1998 original disc README, rendered by DiscMaster](https://discmaster.textfiles.com/view/24040/1998-08_Disc_4.2.iso/pcg-read.txt)
  identifies the issue in its heading. It describes the disc as a demo collection,
  permits bypassing its front end for manual installation, and directs readers to
  the magazine's demo requirement boxes. Its general DirectX advice is not an
  Industry Giant-specific requirement.
- The [same disc's `igdemo` directory](https://discmaster.textfiles.com/browse/24040/1998-08_Disc_4.2.iso/igdemo)
  contains `igdemo.exe`; the [nested directory](https://discmaster.textfiles.com/browse/24040/1998-08_Disc_4.2.iso/igdemo/igdemo.exe)
  exposes `IGDSETUP.EXE`, DirectX setup DLLs and `DIRECTX/`. This is evidence from
  a period publisher disc's indexed structure, not a byte-authenticated publisher
  download. DiscMaster is the preservation host, not the game's rights holder.

Corroboration, not replacement for original demo documentation:

- [MBnet/Apaja's retained catalogue entry](https://www.apajalista.net/id?id=36674)
  records a playable demo from Imagic on 8 April 1998, distributed as
  `IGDEMO.ARJ`, `IGDEMO.A01`, `.A02`, `.A03`, `.A04`. The catalogue associates it
  with Windows 95, Pentium 90, 16 MB RAM and DirectX 5. All five current download
  size/source/hash fields are absent. The site explicitly warns that substitute
  files can differ. This is a historical lead, not an available five-part source
  or proof of equivalence to the PC Gamer installer.
- [Softpedia's current document page](https://games.softpedia.com/get/Games-Demo/Industry-Giant.shtml)
  labels `igdemo.exe`, 18.8 MB, JoWood, as a demo; lists Windows 95/98/XP, P90,
  16 MB, SVGA, 2× CD-ROM, soundcard and mouse. The page was updated in 2009, so its
  XP statement is not original 1998 evidence. No download button was followed.
- [iMagic's own May 2025 corporate deck](https://corporate-ient.com/wp-content/uploads/2025/05/iMagicGames_May_19_2025-6.pdf),
  slide headed “iMagic Games 35+ Legacy Games”, includes Industry Giant among its
  legacy catalogue. This corroborates the Interactive Magic association; it does
  not establish the exact 1998 demo licence or the present chain of title.

**Requirements still to verify from demo documentation:** the exact minimum CPU,
RAM, disk footprint, DirectX version, graphics requirements, supported Windows
editions and executable bitness. The original manual verifies Windows 95 for the
game family. Third-party P90/16 MB/DirectX 5 claims remain provisional. Neither
modern storefront requirements nor the retail manual's install footprint should
be substituted for the demo's.

## Current availability and exposed members

On 2026-12-27 the following HTML/JSON metadata returned successfully through
ordinary HTTP document requests. No binary availability was tested.

| Indexed object | Exposed identity |
| --- | --- |
| [PC Gamer August 1998](https://discmaster.textfiles.com/browse/24040) | Disc image `1998-08_Disc_4.2.iso`; original disc README independently dates the issue |
| [`igdemo/igdemo.exe` JSON](https://discmaster.textfiles.com/view/24040/1998-08_Disc_4.2.iso/igdemo/igdemo.exe?json) | 19,745,258 bytes; timestamp 1998-03-16; ZIP/WinZip self-extractor; outer PE32 Windows GUI/i386 identification |
| [`IGDSETUP.EXE` JSON](https://discmaster.textfiles.com/view/24040/1998-08_Disc_4.2.iso/igdemo/igdemo.exe/IGDSETUP.EXE?json) | 13,578,840 bytes; timestamp 1998-03-13; NE-style header metadata, expected version 3.10; only one indexed child |
| [Inner setup children](https://discmaster.textfiles.com/browse/24040/1998-08_Disc_4.2.iso/igdemo/igdemo.exe/IGDSETUP.EXE) | Only `IGDSETUP.ico`; no installed game payload or licence text |
| [LEVEL May 1998 demo directory](https://discmaster.textfiles.com/browse/36609/Level_1998-05_cd.bin/Demos/Industry%20Giant) | Separate period-disc alternative: `IGDSETUP.EXE` and five DirectX setup DLLs; equivalence not tested |

Outer PC Gamer installer DiscMaster-supplied BLAKE3:
`0c13040cffdcd68b39b72d3894f05f80ce022a948dcc73de5f09f08652e43289`.
Inner setup DiscMaster-supplied BLAKE3:
`cbcc0bc09722b7bccbccac0ed2f2c002b01525c1be204a2697bc87ac2d0b8576`.
These are **not JoWooD signatures or locally verified content hashes**. Original executable SHA-256
values are unknown. Dates are archive metadata, not authenticated release dates.

The outer installer has six named executable members: `DSETUP.DLL`,
`DSETUP6E.DLL`, `DSETUP6J.DLL`, `DSETUPE.DLL`, `DSETUPJ.DLL`, `IGDSETUP.EXE`,
plus `DIRECTX/`. The setup header suggests a legacy Windows installer inside the
Win32 self-extractor; this does not establish the installed game's bitness.
No exact installed game EXE, data archive, configuration, music filenames or
nonmusic allowlist was exposed. DiscMaster's generic format candidates must not
be treated as detections: the outer page's supported ZIP/PE identifications are
distinct from its low-confidence extension-only guesses.

## Licence disposition

The [original PC Gamer disc `license.txt`](https://discmaster.textfiles.com/view/24040/1998-08_Disc_4.2.iso/license.txt)
names Imagine Publishing and its third-party suppliers. It describes a limited,
nonexclusive, nontransferable licence for one dedicated computer, subject to
supplier agreements; conflicting supplier terms prevail. It restricts copying,
distribution, network transfer and modification, with an archival-copy exception
tied to applicable law. This is a transcription of the document's stated terms,
not legal advice or a determination of enforceability.

No separate Industry Giant demo agreement was exposed. Neither a demo label nor
an archive download link establishes freeware, public-domain status, permission
to publish the demo in a browser, or permission to redistribute modified/extracted
payloads. No licence was accepted. **Public redistribution and the intended
extraction route remain unverified.** The JoWooD page found for private-use demos
of Industry Giant II is a different product and cannot fill this gap.

## Smallest recovery route and exact stopping point

This recipe is for a later explicitly authorized acquisition task, not a command
executed here. It deliberately stops where current evidence stops.

1. Reopen the PC Gamer disc README, licence and the two `?json` URLs above as
   text documents. Record retrieval time and hashes of those documents. Check the
   two installer sizes and BLAKE3 metadata against the values above. These checks
   reproduce the indexed identity without acquiring a CD image or demo archive.
2. Obtain the demo-specific original readme/licence and installed-file listing
   from an authorized existing copy, its owner, or a publisher-supplied document
   source. Resolve permitted acquisition/use and any redistribution separately.
   No usable such document source was located in this scout. An exact payload
   list must identify music by content/role, not extension alone.
3. If those prerequisites permit recovery, prefer selective recovery of documented
   nonmusic members from an authorized copy. Avoid the whole disc, CD audio,
   magazine front end, bundled demos and DirectX redistributables. The index
   exposes a single 13,578,840-byte inner installer instead of the 19,745,258-byte
   outer SFX; it is the smallest exposed setup-bearing object, **not a verified
   nonmusic package**. Do not fetch it under a nonmusic-only instruction until its
   embedded contents are established. No smaller complete installed payload is
   currently exposed.
4. An authorized local outer SFX could be *listed* with `7z l -slt igdemo.exe`;
   its ZIP wrapper is documented above. After member and rights review, extracting
   a specifically approved member can avoid running the self-extractor. No claim
   is made that 7-Zip can unpack the inner legacy installer, or that its packed
   payload excludes music. Do not use blanket extraction, disable-music settings
   or muted execution as substitutes for excluding protected music acquisition.
5. Recover only the approved nonmusic allowlist, preserving exact names and
   relative paths; record local sizes and SHA-256. Read its installation
   instructions and options before any installation. The inner installer's CLI,
   output directory, installed EXE and no-music option are unknown; there is no
   verified unattended/minimal install command to give. If execution is required,
   it belongs to a separate authorized emulator compatibility task after the
   source/licence prerequisites, not this scout. No Wine reference run.

**Concrete blocker:** period demo source and packaging are identifiable, but the
online listing ends at an opaque 13.6 MB installer. No demo licence or installed
nonmusic member map was found. Consequently no complete legitimate selective
nonmusic acquisition/install route is yet established. The useful next input is
the original demo documentation plus an authorized nonmusic payload inventory,
not a retail replacement, guessed filenames or an unchanged runtime attempt.

## Evidence and validation

Ignored evidence run: `P4-industry-giant-demo-source-20261227`. Retained files are
small HTML directory/document pages, metadata JSON, decoded original disc text,
source observations, recovery patch and Git publication receipts. `result.json`
is written last. A broad DiscMaster content search timed out after 25 seconds
with zero bytes; no missing result is treated as evidence. Web-tool access to
DiscMaster search failed, while ordinary document HTTP requests succeeded; no
interactive browser fallback was used.

Validation is document review, JSON parsing, cited member/size/hash consistency,
owned-path diff/whitespace checks and strict serialized Git publication. No
compiler or runtime test is appropriate for this documentation-only change.
Runtime/playability acceptance is false. Box ID/state/expiry/stop receipt are all
null because no box was created.

## WineHQ edition screen,30 December2026

Wine23261 concerns Industry Giant2 and was historically fixed following5.0-rc6, so it cannot establish a failure in the original target. [Batch source analysis](winehq-edition-batch-20261230.md) retains the distinctions and current unknowns. No payload or runtime was acquired; current exact-demo rating remains unknown and this source-only intake stays closed.
