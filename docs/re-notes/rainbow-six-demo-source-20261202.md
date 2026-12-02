# Original Rainbow Six (1998) Windows demo: source recovery

2026-12-02, T-b8, ONE target. **Closed UNKNOWN:** Red Storm's period public
demo invitation and exact package links are established. Current metadata and
body-free HEAD establish an addressable demo-labelled ZIP, but its identity as
the unchanged publisher-linked package is unresolved. No substitution or
compatibility claim is made.

This is source research for Wine Assembly's Windows 98 game compatibility
engineering. No payload download, extraction, executable inspection, build,
game, registration, tool/source edit, retail acquisition or box was performed.
Evidence: `scratch/runs/20261202-rainbow-six-demo-source/` (<=80,000 bytes,
`result.json` last). Only this document is committed.

## Local context

Read `CLAUDE.md`, `docs/agent-workflow.md`, the re-notes index and local
`test/binaries/SOURCES.md` before web investigation. Case-insensitive searches
for Rainbow/Rogue Spear in the index, source catalog, `lib/apps.js` and
`test/candidate-corpus/manifest.json` found no match; no existing Rainbow Six
note filename was found. `local-checks.json` records paths, hashes and results.
This does not prove that no unindexed media exists locally or on the laptop.
No registry ID or candidate association is invented (`candidateId: null`).

## Period invitation and exact package linkage: established

The [Red Storm Rainbow Six news page captured 1998-12-02 20:59:25 UTC](https://web.archive.org/web/19981202205925id_/http://www.redstorm.com/rainbow_six/news.html)
contains a **Demo Download Sites!** section. The bounded 10,000-byte HTML prefix
in `redstorm-rainbow-news.json` includes the entire download section. This is
an actual 1998 capture, not the requested replay date (1998-12-01), a modern
mirror description or a later sequel page. It explicitly links:

| Publisher-listed route | Exact historical href |
|---|---|
| Gigex, advertised 34 MB | `http://209.133.27.57/0029700002/rsix.exe` |
| PC Gamer | `http://media.pcgamer.com/media/demos/rsixdemo.zip` |
| Adrenaline Vault | `ftp://ftp.avault.com/win95/rsixdemo.zip` |
| Stomped | `ftp://ftp.stomped.com/pub/rainbow6/rsixdemo.zip` |
| CDROM.com | `ftp://ftp.cdrom.com/pub/3dfiles/games/rsixdemo.zip` |

These are publisher-endorsed public demo routes. The page separately links
patches and fan sites; those are not demo package identities. It supplies no
checksum, exact numeric demo version, installed executable identity or bundled
license. A public invitation is not a general redistribution/hosting grant.
The EXE and ZIP routes are both listed, but byte/tree equivalence between them
is not proved. The historical IP was not contacted.

The [Red Storm general news capture of 1999-02-18](https://web.archive.org/web/19990218084602id_/http://www.redstorm.com/new/)
also preserves an August 17 demo announcement linked to the same `rsix.exe`.
Its capture is **1999**, although the retained page's entries and original
Last-Modified header concern 1998; do not call it an August 1998 capture or
use that entry alone to establish the exact initial release date. See
`redstorm-news.json`. The December 1998 capture above is the period proof.

Bounded navigation probes are retained with actual final URLs/statuses. June
home/product captures predate the invitation; a December product capture has
navigation; a media-page prefix concerns other media. These establish no
additional demo rights or package identities. Broad Red Storm CDX timed out;
a guessed `demo.html` availability lookup returned no capture; `new/index.html`
returned HTTP 404. None proves the original package is lost. Irrelevant page
preambles and challenge bodies were reduced to disclosed short prefixes;
selected metadata headers are retained rather than unrelated security headers.

## One current recovery candidate: original identity unresolved

[Internet Archive item TomClancysRainbowSixDemo](https://archive.org/details/TomClancysRainbowSixDemo)
and its [metadata](https://archive.org/metadata/TomClancysRainbowSixDemo) label
the item a Rainbow Six demo, year 1998, creator/publisher Red Storm, subject
Windows games. These are archive catalog assertions. Its 2012 upload date is
not the demo's release/version, and `source: original` classifies the uploaded
Archive input rather than authenticating publisher distribution.

| Field | Observation |
|---|---|
| Stable current candidate URL | `https://archive.org/download/TomClancysRainbowSixDemo/RainboxSixDemo.zip` |
| Exact filename (including spelling) | `RainboxSixDemo.zip` |
| Size | **34,403,486 bytes**, metadata and HEAD agree |
| Archive-published MD5 | `0b9a968f37ce2b9bfebcae25444aadba` |
| Archive-published SHA-1 | `a82c11327cb7da20ece98a4b54b0762204c2eb00` |
| Archive-published CRC32 | `fe46ab44` |
| Archive-reported file count | 14; not independently listed or extracted |
| Publisher digest / computed package digests | **UNKNOWN / uncomputed** |
| Package SHA-256, installed EXE name/hash/version | **UNKNOWN** |
| Bundled license, modifications, exact language/build identity | **UNKNOWN** |

`ia-metadata.json` retains the complete small metadata body. `ia-head.json`
records HEAD HTTP 200, zero body bytes, `Content-Length: 34403486`,
`Content-Type: application/zip`, byte-range support, and Last-Modified
`Tue, 14 Feb 2012 22:37:14 GMT`, after redirect to
`https://dn720709.ca.archive.org/0/items/TomClancysRainbowSixDemo/RainboxSixDemo.zip`.
Use the stable Archive address; its storage hostname can change. HEAD proves
header availability, not download integrity. ETag is not a package digest.

The [ModDB demo listing](https://www.moddb.com/games/tom-clancys-rainbow-six/downloads/rainbow-six-demo)
surfaced in web search with `rsixdemo.zip`, 34,402,982 bytes and mirror-published
MD5 `1d25dfdd0f81ac3443ab526221e10ea5`, uploaded July 9, 2012. These search
fields are recorded separately in `search-leads.json`; direct GET returned
HTTP 403 and no object/HEAD was verified. The name matches Red Storm's ZIP
links, but it does not authenticate bytes. The Archive object is **504 bytes
larger** with a different published MD5; do not silently equate the objects.
The PCGamingWiki listing surfaced a FilePlanet attribution, but direct GET
also returned HTTP 403; neither link was followed to a payload. Hidden Palace
surfaced a dated demo listing; the capped HTML preamble was insufficient to
establish package facts and is not used to assign a build date.

A body-free HEAD of the exact old PC Gamer HTTP href failed at fetch
(`period-pcgamer-head.json`), without an HTTP status or diagnosed cause.
No FTP connection or current request to the old numeric IP was made. A bounded
Archive software index found the exact demo item alongside sequels; only this
original-game item was selected. A broader capped index is not exhaustive.

**Terminal unknown:** whether `RainboxSixDemo.zip` preserves the unchanged
publisher-linked `rsixdemo.zip` or `rsix.exe`, or a later wrapper/repack.
Applicable terms, precise demo version and executable identity remain unknown.
Original Rainbow Six (1998) is the target; Rogue Spear (1999), Black Thorn,
Raven Shield/Rainbow Six 3, Lockdown, Vegas, Siege and other later games,
retail/Gold editions, patches, console/Mac ports, fan installers and repacks
cannot substitute. Matching title, approximate size and mirror hashes do not
close the publisher-to-current-object identity gap.

## Exact recovery steps and focused acceptance checks

1. Reproduce the period HTML and present metadata/headers only:

   ```sh
   curl -L --max-time 20 --range 0-9999 --max-filesize 10000 \
     'https://web.archive.org/web/19981202205925id_/http://www.redstorm.com/rainbow_six/news.html'
   curl -L --max-time 20 --max-filesize 10000 \
     https://archive.org/metadata/TomClancysRainbowSixDemo
   curl -I -L --max-time 20 \
     https://archive.org/download/TomClancysRainbowSixDemo/RainboxSixDemo.zip
   ```

   The first command bounds HTML, never a game payload; a server ignoring
   Range may fail the size limit. Verify actual capture timestamp, the demo
   section and exact hrefs, not just HTTP success. Metadata filename, size,
   published hashes and HEAD length must agree with the table or be reported
   as changed. These commands do not compute a game-package checksum.
2. Obtain an authenticated original distribution or evidence bridging the
   present ZIP to those exact publisher-listed bytes/tree, and establish
   applicable demo terms. Check local/laptop holdings first. This task closes
   without that evidence; acquisition, extraction and registration were not
   performed. The exact present candidate recovery address is above.
3. If separately authorized later, reserve bounded package/workspace/evidence
   space above the 1,500,000,000-byte free-disk floor, preserve the package
   unchanged, and compute actual size, MD5, SHA-1 and SHA-256. Compare the first
   three against the Archive-published values, keeping computed values in
   separate fields. A match proves that Archive object's identity, not the
   original publisher chain. A mismatch stops acceptance.
4. List before extracting, then inspect original readme/license/version and
   installer/EXE identities. Preserve an inventory and executable digests in a
   later authorized preparation task. Do not invent a launch executable,
   installer switches, installation paths, demo mission inventory or renderer
   from retail instructions or a later sequel. Resolve provenance and terms
   before registration/run or any public hosting decision.

Run-local JavaScript checks validate the 1998 capture, complete download
section in the retained prefix, all five exact publisher hrefs, announcement
link/date distinction, Archive filename and published digests, HEAD's method,
status/zero body/length, and the 504-byte cross-mirror discrepancy. They also
check explicit unknowns, local no-match evidence, artifact containment/hash
readbacks, doc-only Git scope, `git diff --check` and the <=80,000-byte cap.
Evidence-file SHA-256 values identify metadata artifacts only. Git base,
empty relevant tracked diff and the owned new-file patch are retained; strict
pull/push is recorded after the explicit-path documentation commit.
No build/runtime checks apply. No automatic review rejection/retry occurred.
Box ID, state, expiry, creation/deletion times and stop receipt are all null.
Release ownership and stop after publication and final evidence.
