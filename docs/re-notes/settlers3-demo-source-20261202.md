# Settlers III original public demo recovery source

2026-12-02 — Tier C `T-b8d60e2f-3084-4385-99af-9815be03d658`.
Evidence: `scratch/runs/20261202-settlers3-demo-source/` (ignored, <=80,000 bytes).
This investigation supports Windows 98 emulator compatibility preparation.
It establishes **one publisher-advertised original public demo distribution and
one present recovery candidate**, with the identity limits below. No package
was downloaded, extracted, installed, registered or run. No gameplay or corpus
readiness is claimed; the broader Tier C request remains incomplete.

## Local checks first

Read `CLAUDE.md`, `docs/agent-workflow.md`, the capture/evidence section of
`ops/README.md`, Dashboard requests in `TODOS.md`, the RE index,
`test/binaries/SOURCES.md`, root `sources.md`, `lib/apps.js`, and
`test/candidate-corpus/manifest.json`. Consulted the released RCT2 source note
for the distinction between mirror identity and publisher provenance.

A recursive filename inventory of `test/binaries/` found no identifiable
Settlers III/Siedler III demo package or fixture. Registry, candidate manifest,
and source checks found no Settlers III entry. The root source note describes
**Settlers II DOS demos**, which cannot establish Settlers III identity.
This box has partial media; differently named files and off-box copies remain
unknown. No existing Settlers III game-specific RE note was identified. Only
this note is changed; registry/source/manifest files and game inputs are untouched.

## Publisher distribution and legal provenance

The [archived official English demo page, 1999-04-23](https://web.archive.org/web/19990423193621id_/http://www.settlers3.com:80/download/demo.htm)
advertises **The Settlers III — Multi Player Demo** and directly invites
people who have not purchased the game to download it. It labels its own
download site Blue Byte and links:

`ftp://208.247.156.31/demos/s3MultiDemoEng.exe`

This is evidence of an intentionally public publisher demo, rather than a
retail copy or an unreleased prototype. The historical IP URL is a provenance
record only: do not contact that address today or assume its current ownership.
The page also names period mirrors (Adrenaline Vault, CNET Gamecenter,
Games Domain and ZDNet). Those payload links were not followed.

The official page advertises **29 MB**, **120 MB installation workspace** and
**80 MB installed size**, plus Pentium 100, 32 MB RAM, a 2 MB DirectX-compatible
graphics card, DirectX 5.0 and Windows 95/98 or NT 4.0 SP3. These are historical
advertisements, not measured package expansion or emulator requirements.
The [CDX index](https://web.archive.org/cdx/search/cdx?url=www.settlers3.com/download/demo.htm&output=json&filter=statuscode:200&filter=mimetype:text/html&collapse=digest&limit=2&fl=timestamp,original,digest)
locates that exact capture. Its digest `7YLAYMBWLV4CWHCIITT6MZE6IJBM6AVS`
identifies archived **HTML**, not the demo executable.

[Settlers Centrum's surviving demo page](https://www.settlers.cz/s3/demoverze)
links the English filename at the historical publisher path:
`ftp://ftp.bluebyte.com/demos/eng/settlers3/s3multidemoeng.exe`, advertising
28.3 MB. This is corroborating community metadata, not a publisher checksum.
Its Amazons link is a different product and is excluded.

The [preserved German Blue Byte demo page](https://s3de.siedler3.net/download/demo.htm)
also advertises public demo distribution, tutorial and a Roman mission alongside
multiplayer. It links a **different German package**, so neither its size nor
its contents are asserted as verified facts about the English mirror. The
site is a community preservation of publisher HTML, with rewritten links.

**License boundary:** the official English invitation establishes authorized
public demo distribution. No bundled EULA/readme or explicit redistribution
grant was inspected; exact usage restrictions remain **UNKNOWN**. No permission
to publicly host assets, no open-source license and no retail entitlement is
inferred. The present mirror is a recovery candidate for that advertised demo;
byte-for-byte publisher authenticity remains unproven without a publisher
checksum or an independently authenticated original. Resolve those limits
before accepting an acquired fixture or publishing any assets.

## One present recovery candidate

[Internet Archive metadata](https://archive.org/metadata/S3multidemoeng)
calls this item The Settlers III Demo and attributes it to Blue Byte Studio,
with year 1998. Those are uploader/archive fields, not publisher attestations.
The item was uploaded in 2013; that date is not a demo release/version date.

| Field | Exact observation |
| --- | --- |
| Present URL | `https://archive.org/download/S3multidemoeng/s3multidemoeng.exe` |
| Archive member | `s3multidemoeng.exe` (case sensitive at this mirror) |
| Historical publisher basename | `s3MultiDemoEng.exe` (case differs; equivalence is a candidate linkage, not a computed comparison) |
| Advertised package | Original-game English multiplayer demo; numeric version **UNKNOWN** |
| Size | **29,703,680 bytes** — archive metadata and final HEAD Content-Length agree |
| Archive-published MD5 | `f763532db0ee17c2917f637b94b6f3d5` |
| Archive-published SHA-1 | `c17c27aebd8e6c13fd1510534143e1372b40284e` |
| Archive-published CRC32 | `06f3da48` |
| Publisher package digest | **UNKNOWN**; none established |
| Computed package MD5/SHA-1/SHA-256 | **UNKNOWN / uncomputed**; no payload obtained |
| Installed executable/tree/version/license | **UNKNOWN / uninspected** |

A body-free HEAD followed a 302 to
`https://ia600709.us.archive.org/20/items/S3multidemoeng/s3multidemoeng.exe`
and returned HTTP 200, `Content-Length: 29703680`,
`Content-Type: application/x-msdos-program`, `Accept-Ranges: bytes`, and
`Last-Modified: Sat, 07 Dec 2013 19:20:07 GMT`. These are current mirror header
observations, not a successful acquisition or integrity verification. The ETag
is not treated as a cryptographic digest. An earlier HEAD mistakenly capitalized
the member `S3multidemoeng.exe` and returned 404; retain that receipt so the
case correction is reproducible. No payload GET or range request was made.

Other bounded observations: the current `www.siedler3.de/gindex.htm` DNS lookup
timed out; the official 1998 index capture and preservation mirror loaded.
A guessed German demo capture and a World of Settlers page hit curl's metadata
size cap (exit 63); no payload was involved and no usable body from those two
requests is claimed. No access rejection or automatic review rejection occurred.

## Concrete recovery recipe — future acquisition only

1. Recheck local/laptop holdings first. Reproduce the official English page
   and mirror metadata using finite metadata requests; preserve the distinction
   between historical publisher URL and present third-party object:

   ```sh
   curl -L --max-time 20 --max-filesize 11000 \
     'https://web.archive.org/web/19990423193621id_/http://www.settlers3.com:80/download/demo.htm'
   curl -L --max-time 20 --max-filesize 12000 \
     https://archive.org/metadata/S3multidemoeng
   curl -I -L --max-time 20 \
     https://archive.org/download/S3multidemoeng/s3multidemoeng.exe
   ```

2. In a separately authorized acquisition task, reserve the exact package plus
   installation/listing workspace and evidence **above** the 1,500,000,000-byte
   free-disk floor. The publisher's 120 MB is only a historical lower planning
   input; measure actual workspace rather than treating it as a guaranteed cap.
   Retrieve only the exact lowercase member URL above with a finite timeout and
   byte cap. Preserve the package unchanged; do not substitute a retail image,
   expansion demo, remake, prototype, or modern installer.
3. Compute size, MD5, SHA-1 and SHA-256 using Node.js crypto or standard hash
   tools. Record **computed package identity separately** from the three
   archive-published digests above. Require size and published digests to match;
   a mismatch stops identity acceptance. A match confirms this archive object's
   identity, not publisher authentication. No package SHA-256 is available now.
4. List before extracting, identify the actual container format, and inspect
   original license/readme/version material. Confirm the English public demo
   and applicable usage restrictions; seek authenticated original/publisher
   evidence if needed to close the remaining authenticity gap. No guessed
   installer switches or fabricated installed filename are provided here.
5. Only after those checks, a later task can inventory and hash the full
   installed tree and original executable, record working directory and
   installation/registry requirements, and propose a corpus source entry.
   This metadata task supplies no manifest, acquisition, runtime or gameplay
   evidence and does not authorize public asset hosting.

## Validation and closeout

Run-local JavaScript checks validate exact archive fields against the HEAD,
publisher filename/invitation, source URLs, explicit unknowns and evidence size.
The owned new-file patch and relevant tracked-file diff record exact Git state;
no source-tree snapshot or media/module copy is retained. Documentation-only:
focused metadata checks and `git diff --check`; no build/runtime/performance.
`result.json` is written last. No candidate ID is invented for an unregistered
scout. Box ID/state/expiry/create/delete/stop receipt are all null. No workers,
public deployment, registration or rejected-action retries occurred.
