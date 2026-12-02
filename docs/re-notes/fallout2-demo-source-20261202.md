# Fallout 2 Windows playable demo: source investigation

2026-12-02; T-b8. **Closed UNSUPPORTED as an original public playable-demo
candidate.** Preserved publisher-authored FAQ content explicitly denies a
demo. No legal original public playable package is established. This is
stronger evidence than an empty search, but is not proof that no internal,
press, exhibition or later regional build ever existed.

This investigation supports Wine Assembly's Windows 98 emulator compatibility
engineering. It performed only small HTML index/range and archive-index
lookups: no game payload, extraction, executable inspection, build, game,
registration, source edit, box or deployment. Only this note is committed.
Evidence: `scratch/runs/20261202-fallout2-demo-source/`, <=80,000 bytes,
with `result.json` published last.

## Local context

Read `CLAUDE.md`, `docs/agent-workflow.md`, the re-notes index, local
`test/binaries/SOURCES.md`, `fallout-demo.md` and
`fallout-clean-gameplay-20261202.md`, plus `lib/apps.js` and the candidate
manifest's Fallout entries. The source catalog has no Fallout match. The
manifest identifies `fallout-demo` as a **1997** demo, linked to Archive's
`FalloutDemo/falldemo.zip`; the registered app is `fallout_demo`, with
`Falldemo.exe` and `Falldemo.dat`. These concern Fallout 1.

The existing note reports the original README's Interactive Demo 1.0,
22 April 1997, Win95/DirectX 3 requirements and restricted preview terms.
Those are prior local findings, not new payload verification. Its recorded
SHA-1 is a historical manifest pin, not a computed Fallout 2 package hash.
No Fallout 2 registration or package was identified in these files. Local
absence and a candidate wish list cannot establish historical availability.
The result uses `candidateId: null` and is a source note, not a dashboard
runtime record attached to the unrelated Fallout 1 candidate.

## Publisher-era content, preserved on a later mirror

The [preserved Fallout 2 FAQ](https://vault.duckandcover.cx/official/fallout2/faq2.shtml)
asks “Is there a demo?” and answers “No, sorry. There is not, nor will there
be one.” It explains that preparing a demo would significantly delay
shipment. The page labels its FAQ update **2-24-99**.

The retained `faq-prefix.html` is exactly HTTP 206 bytes 0–12287 of a
33,976-byte current mirror object. It contains the complete question/answer,
the update label, an Interplay Fallout 2 PICS attribution dated 1998-07-31,
links to Interplay/Black Isle, and saved-page references to
`nma-fallout.com/fallout2/official_site/`. These support attribution to
publisher-origin content; they are not an authenticated 1999 HTTP capture.

**Provenance limit:** this is a later preservation copy, not a live publisher
server or independently verified publisher-hosted period snapshot. Its HTML
names MSHTML 6 as generator, and its MacPlay answer reflects a later revision
despite the FAQ's 1999 label. Do not equate that label, the PICS date, current
HTTP Date, or mirror fetch time with a proven capture date. Independent
indexed copies repeat the demo denial, but may descend from the same saved
site and are not independent publisher witnesses.

A Wayback availability lookup for the exact
`www.interplay.com/fallout2/faq2.shtml` returned empty snapshots; the exact
CDX query returned `[]`. Broader FAQ CDX queries returned an Internet Archive
temporarily-offline HTML page (one hit its 3,000-byte response cap).
An initial unretained mirror probe hit its 18,000-byte cap; the retained
range probes below succeeded within their requested bounds. No failed probe
was an automatic-review rejection. These retrieval limits neither disprove
a historical capture nor prove no demo existed. Details are in
`lookup-observations.json`.

## Distinguishing misleading demo leads

| Lead | Evidence and classification |
| --- | --- |
| Fallout 1 interactive demo | Existing 1997 package/README and registered `fallout_demo` above; not Fallout 2. |
| Fallout 2 “Demo Movie” | The [preserved publisher files index](https://vault.duckandcover.cx/official/fallout2/files.shtml) explicitly places `fo2.avi` under the movie section, advertised 24 MB, with `fo2_p1.avi` and `fo2_p2.avi` parts. Its historical link is `http://ftp.interplay.com/pub/movies/fo2.avi`. This is audiovisual preview material, not a playable EXE. Only index HTML was read; movie endpoints were not contacted. |
| Retail and patches | The same publisher index directs patches to the Fallout 2 support page. The preserved site home advertises a Fallout/Fallout 2 retail bundle. A retail game, patch, theme, screenshot or movie is not a public playable demo; none was acquired. |
| Modern recreation | [Jonasz O.'s own Fallout 2 Remake 3D page](https://jonasz-o.itch.io/fallout2remake3d) identifies the author, Early Access/pre-alpha, modern 3D/first-person tags and current development logs. A recreation's demo does not establish a 1998 Black Isle Windows demo. No download link was followed. |
| Press/internal preview claims | Search surfaced a modern lost-media video describing a leaked press demo. This is a lead only: no publisher-era public invitation, package identity or distribution permission was established. Internal/press playability would not itself establish a public demo. No leak or preview payload was sought. |

`files-prefix.html` is exactly HTTP 206 bytes 0–16383 of a 24,858-byte
current index object and includes the movie label and original link.
`http-observations.json` records current response metadata and **computed
HTML-prefix** SHA-256 values. These authenticate retained evidence bytes
only; they are not game-package digests, original-page hashes or publisher
checksums.

## Package, rights and recovery disposition

| Required fact | Result |
| --- | --- |
| Publisher-authorized public playable Fallout 2 Windows package | **Not established; preserved publisher FAQ explicitly says no demo.** |
| Exact original package filename, URL, size, language, numeric version | **UNKNOWN / no qualified candidate.** |
| Current playable-package HEAD metadata | **Not obtained**, because no qualified original package URL was established. |
| Publisher-published package hashes | **UNKNOWN.** |
| Mirror-published package hashes | **None accepted for Fallout 2.** |
| Computed package/EXE hashes, installed paths and PE version | **Uncomputed / uninspected.** |
| Bundled license, acquisition and redistribution rights | **UNKNOWN; no public distribution authorized by this investigation.** |

There is no executable recovery recipe to run. To reopen this candidate,
first obtain a dated publisher-origin invitation or authenticated period
publisher capture identifying a **public playable Fallout 2 Windows package**
and its exact link, or publisher confirmation explaining a later release.
Then establish current package metadata and rights without conflating movie,
retail, press, patch or fan media. No guessed filename, retail substitution,
fan remake or leaked preview is a recovery plan.

The current evidence can be recovered from the two exact mirror URLs with
the recorded Range headers, subject to future mirror changes; retained prefix
hashes identify this investigation's bytes. This note is recoverable from Git,
and its owned new-file patch is retained in the run folder.

Focused checks verify the complete FAQ denial and update label, attribution
markers, movie label/link, successful exact ranges, retained-prefix hashes,
local Fallout 1 identity, explicit unknown package/rights fields, doc-only
scope, own-file whitespace, evidence containment and the 80,000-byte cap.
No build is appropriate for this document-only task. No runtime, performance
or game compatibility result is claimed. Box ID/state/expiry/create/delete
times/stop receipt are all **null**. Shared disk was initially below the
1,500,000,000-byte floor; writes waited for recovery, with no foreign cleanup.
