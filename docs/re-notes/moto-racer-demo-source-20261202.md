# Moto Racer original demo recovery source — 2026-12-02

T-b8 outcome: **the publisher's public demo invitation and exact historical
package link are established; a recoverable untouched original package is NOT
established**. Close this target with the package-linkage unknown below. No
substitution, acquisition, registration or runtime qualification follows.
This research prepares Windows 98 emulator compatibility work.

Evidence: `scratch/runs/20261202-moto-racer-demo-source/` (ignored, <=80,000
bytes; `result.json` last). Only bounded HTML/index/metadata GETs and body-free
HEADs were used. No payload download, extraction, retail copy, game, build,
box, registration, tool/source change, workers or deployment.

## Local context

Read `CLAUDE.md`, `docs/agent-workflow.md`, the evidence guidance in
`ops/README.md`, the RE index, `test/binaries/SOURCES.md`, root `sources.md`,
the registry and candidate manifest. Filename searches including ignored
files found no Moto Racer/motorace/mrdemo media path under `test/binaries/`;
registry, manifest and source-catalog text searches found no entry. This is
not a content identification of arbitrarily named files or off-box holdings.
Exact commands, statuses, branch/main SHA and free disk are in
`local-checks.json`.

`docs/glide-demo-candidates.md:105` already calls `MOTORACE.rar` an original
demo located at Internet Archive, while leaving its renderer unverified.
That wording supplies a candidate, not publisher/package authentication.
Its separate Moto Racer 2 entry cannot establish this game's identity.
Only this new note is changed; the existing note and catalogs are untouched.

## Period publisher invitation: established

The [EA PC product page, captured 1998-12-05 21:41:26 UTC](https://web.archive.org/web/19981205214126id_/http://www.ea.com:80/eastudios/moto/pc/)
links `demo.html`. Following it resolves to the [EA demo page, captured
1998-12-05 21:09:23 UTC](https://web.archive.org/web/19981205210923id_/http://www.ea.com/eastudios/moto/pc/demo.html).
Both complete small HTML bodies and actual capture dates are retained in
`ea-pc.json` and `ea-demo.json`; the requested replay timestamp is not assumed
to be the returned capture timestamp.

EA invites public download of a newer original-game demo, advertises 18.5 MB,
and links this exact historical object twice:

`ftp://ftp.ea.com/pub/ea/demos/moto_racer/motodemo.zip`

It names **Fun Fair** and **Sea of Sand**, distinguishes them from the prior
demo and retail courses, and advertises eight-player networking and Direct3D.
EA instructs users to unpack into a separate folder and launch `PlayDemo.exe`,
with DirectX 3 required. These are publisher instructions, not inspected
archive members, measured expansion sizes or demonstrated emulator behavior.
The product page's `mototrac.zip` is a separate add-on-track download, not
this demo package. The capture proves a period public invitation; an exact
numeric demo version, original release date and publisher checksum remain
**UNKNOWN**. No bundled license, redistribution or present hosting grant was
established; no open-source or retail entitlement is inferred.

A [preserved third-party news page](https://community.fortunecity.ws/roswell/quatermass/1/old_news.htm)
has a 15/05/97 Moto Racer demo paragraph, an 18 MB description and a link to
`http://kickass.com/demo/motorace.html`. `period-news.json` retains only that
paragraph from a capped prefix, with offset and truncation disclosed. A focused
check caught an initial selector choosing another paragraph with the same date;
the error receipt is retained and a fresh bounded fetch corrected the selection.
This is
secondary context about an earlier demo, not a publisher invitation or proof
that the later EA ZIP and current RAR are equivalent. Those historical links
were not followed. Broad bounded CDX queries for Delphine/EA timed out; receipts
are retained. The successful availability API selected the actual 1998 EA
capture for a 1997 request; it does not prove a 1997 capture.

## One current recovery candidate: original linkage unresolved

The existing local lead is [Internet Archive item MOTORACE](https://archive.org/details/MOTORACE),
with [metadata](https://archive.org/metadata/MOTORACE). Its catalog title is
Moto Racer Demo, creator Delphine Software, publisher Electronic Arts, year
1997. These are third-party archive assertions; its 2014 upload date is not
a version or original release date. The `source: original` field classifies
the uploaded Archive input and does not authenticate publisher packaging.

| Field | Observation |
|---|---|
| Present object | `https://archive.org/download/MOTORACE/MOTORACE.rar` |
| Wrapper | `MOTORACE.rar` — different from EA's `motodemo.zip` |
| Size | **20,090,906 bytes**, metadata and HEAD agree |
| Archive-published MD5 | `b6dc81c3845cc98171085e7e787deede` |
| Archive-published SHA-1 | `84d38bd53f996700989d02a16c8bc861d278f3ef` |
| Archive-published CRC32 | `e49e2e7d` |
| Archive-reported file count | 16; not independently listed or extracted |
| Publisher digest / computed package digest | **UNKNOWN / uncomputed** |
| Package SHA-256 / installed EXE identity | **UNKNOWN** |
| Exact demo version, tracks inside, modifications, bundled terms | **UNKNOWN** |

`ia-head.json` records HEAD HTTP 200 after redirect to
`https://dn721205.ca.archive.org/0/items/MOTORACE/MOTORACE.rar`, with
`Content-Length: 20090906`, `Content-Type: application/rar`, byte-range support,
and `Last-Modified: Sat, 28 Jun 2014 21:32:41 GMT`. This establishes current
header availability, not transfer integrity or original authenticity. The
ETag is not treated as a digest. The stable Archive URL is the recovery
candidate; the storage host can change.

A body-free HTTPS HEAD for the historical publisher path failed at fetch
(`ea-package-head.json`); the error does not establish a specific DNS/TLS cause
or the status of the old FTP service. No FTP connection or payload request was
made. Archive's bounded exact `motodemo.zip` text-index query returned zero
items (`ia-exact-search.json`); this is not an exhaustive member search or proof
that the original is lost. Search also surfaced Softpedia's [Moto Racer demo
listing](https://games.softpedia.com/get/Games-Demo/Moto-Racer.shtml), naming
`motodemo.zip` and 18.5 MB. No direct object or headers were verified there;
this remains a search lead, not another established recovery source.

**Terminal unknown:** whether the currently addressable RAR preserves the
publisher-linked ZIP or an unchanged original demo tree, and whether it is the
later Fun Fair/Sea of Sand demo rather than the earlier release or a repack.
There is no verified identity bridge, inspected license or exact version.
Do not treat matching game titles, approximate sizes or published mirror
hashes as resolving that unknown. Moto Racer 2/3/4, World Tour, modern editions,
fan installers/repackages, retail images, patches and add-on tracks are outside
this target and do not substitute for it.

## Exact recovery steps and acceptance boundary

1. Recheck local/laptop holdings and reproduce the period invitation and
   candidate metadata without game payloads:

   ```sh
   curl -L --max-time 20 --max-filesize 6000 \
     'https://web.archive.org/web/19981205210923id_/http://www.ea.com/eastudios/moto/pc/demo.html'
   curl -L --max-time 20 --max-filesize 10000 \
     https://archive.org/metadata/MOTORACE
   curl -I -L --max-time 20 \
     https://archive.org/download/MOTORACE/MOTORACE.rar
   ```

2. Before acquisition acceptance, obtain an authenticated original
   `motodemo.zip` or evidence connecting the RAR's bytes/tree to that exact
   publisher distribution. Establish applicable demo terms. This task stops
   with those facts unresolved; it does not authorize an acquisition or public
   hosting. The precise candidate recovery address is the stable RAR URL above.
3. If separately authorized later, reserve package, inspection workspace and
   evidence above the 1,500,000,000-byte free-disk floor, with finite transfer
   and size limits. Preserve the recovered package unchanged. Compute actual
   size, MD5, SHA-1 and SHA-256; keep computed values separate from the
   Archive-published values above. A match verifies that Archive object's
   identity, not publisher authenticity; a mismatch stops acceptance.
4. List before extracting and inspect original readme/license/version and
   track identity. Compare against EA's instructions; do not assume the RAR
   contains `PlayDemo.exe` merely because the publisher ZIP should. Retain the
   complete tree inventory and executable digests only in a later authorized
   preparation task. No installed paths, installer switches or manifest are
   invented here. Close the original-package chain before registration or run.

## Focused validation and closeout

Run-local JavaScript checks compare exact archive size and published digests,
HEAD method/body/status/length, both EA package hrefs, explicit original versus
later-demo distinctions, local no-match statuses, and finite request receipts.
They check evidence containment, SHA-256 readbacks and the <=80,000-byte cap.
Evidence-file SHA-256 values authenticate the retained metadata files only;
they are not game-package digests. The Git base, own new-file patch, empty
relevant tracked diff, focused check output and strict publication receipt are
retained. `git diff --check` is required. Documentation only: no build or runtime
test is appropriate. No candidate ID is invented for this unregistered source
scout (`candidateId: null`, source-only result; no dashboard game capture).
Box ID/state/expiry/create/delete/stop receipt are all null. No automatic review
rejection or rejected-action retry occurred. Release ownership and stop.
