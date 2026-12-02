# Original MechCommander demo source investigation (2026-12-02)

T-b8 outcome: **a legal original demo recovery source is NOT established**.
Stop this target here. One currently addressable archive candidate is recorded
below; it is not qualified for acquisition, registration or redistribution.
This is source research for Windows 98 emulator compatibility, with no game run.

Evidence: `scratch/runs/20261202-mechcommander-demo-source/` (metadata only,
under 80,000 bytes; `result.json` written last). No payload was downloaded,
extracted, installed, executed or hashed. No game, build, Boat box or workers.

## Local checks first

Read `CLAUDE.md`, `docs/agent-workflow.md`, the re-notes index and
`test/binaries/SOURCES.md` before remote research. Case-insensitive searches of
`lib/apps.js`, `test/candidate-corpus/manifest.json` and the source catalog found
no MechCommander entry. An ignored-file-inclusive filename search under
`test/binaries/` found no `mechcommander`/`mcdemo` path. These are filename and
registry checks, not a content identification of every local file.
`docs/re-notes/diablo2-demo.md:560` has an old MechCommander rendering comparison,
but no package provenance; it does not prove a recoverable original demo here.
Exact check outputs and their exit statuses are in `local-checks.json`.

## Period publisher/developer chain: incomplete

The [FASA MechCommander home page, captured 1998-12-12](https://web.archive.org/web/19981212030855/http://www.mechcommander.com:80/)
identifies FASA Interactive, links its corporate site and has a 1998 copyright
footer. The raw HTML was retained as `official-home.json`; it contains no demo
package link. The availability API selected that capture for a 1998-06-01
request; the request date is not a capture date.

Following the site's exact `news/index.html`, `info/index.html` and
`support/index.html` links resolved to captures on 1999-01-29, 1999-01-28 and
1999-04-18 respectively. Only the first 10,000, 6,000 and 7,000 decoded bytes
were retained/read. These partial responses do not establish absence of a demo
link elsewhere in those pages. The news prefix includes a multiplayer add-on
link, not an original demo link. A second availability query for the news page
near 1998-05-15 also selected the January 1999 capture.

The broad demo CDX request timed out; the narrower demo URL index returned
HTTP 503. The directory-form support URL returned 404; this does not contradict
the working `support/index.html` capture. Receipts retain URLs, actual final
URLs, statuses, relevant headers, body prefixes and truncation flags.

Search also surfaced an indexed period demo readme under
[CyberStratege CD 09 / demos/mech/readme.doc](https://discmaster.textfiles.com/file/454/CyberStratege_CD_09.iso/demos/mech/readme.doc/readme.pdf).
The search excerpt attributes the demo to FASA Interactive/MicroProse and
anticipates a summer full release. The document could not be opened through the
web reader, so this is a lead only, not a retained primary document or an exact
link between a publisher invitation and either current archive package.

**Missing:** an inspected period publisher/developer invitation whose exact
download href identifies the original demo package, and evidence connecting
that package to the currently hosted bytes. A filename or a mirror description
alone cannot supply that chain.

## Current recoverable metadata candidate

[Internet Archive item MCDEMO](https://archive.org/details/MCDEMO),
[metadata API](https://archive.org/metadata/MCDEMO), exact file
[`MCDEMO.zip`](https://archive.org/download/MCDEMO/MCDEMO.zip).
The item labels this *MechCommander Demo*, year/date 1998, creator FASA Studio,
publisher MicroProse Software; it was uploaded in 2014 by a third party.
Those are archive catalog assertions, not a verified publisher distribution.
The metadata's `source: original` means an Archive input-file classification;
it does not authenticate an untouched 1998 publisher package.

| Field | Observed value | Provenance |
|---|---|---|
| Package filename | `MCDEMO.zip` | Archive metadata |
| Size | 110,187,888 bytes | Metadata `size`; independently matched by current HEAD `Content-Length` |
| MD5 | `e79a2deecd2f9ed6dcf9430e28bc9406` | Published Archive metadata only |
| SHA-1 | `6419fb7d7d953959a52a46c244db9329e14af5df` | Published Archive metadata only |
| CRC32 | `23328676` | Published Archive metadata only |
| SHA-256 | unknown | No payload acquired or computed digest |
| Numeric demo version / installed EXE identity | unknown | No extraction or inspection |

The 2026-12-02 HEAD followed redirects to
`https://dn710703.ca.archive.org/0/items/MCDEMO/MCDEMO.zip`, returned HTTP 200,
`application/zip`, `Accept-Ranges: bytes`, and the size above. The stable Archive
URL should be used for future checks; the storage host can change. A successful
HEAD demonstrates metadata availability, not complete transfer integrity.
`ia-metadata.json` and `ia-head.json` contain the receipts. No digest above is a
computed package digest or a period publisher digest.

The [Sarna demo directory](https://www.sarna.net/files/programs/games/mechcommander/demo/)
also lists `mcdemo.rar` with a rounded 103.72 MB size and demo description
(`sarna.json`). No payload HEAD or hash was obtained for it. It is a different
wrapper filename, with no demonstrated equivalence to `MCDEMO.zip` or a period
publisher package. Do not equate the wrappers or substitute it as established.

## Recovery procedure and unresolved rights

1. Reproduce the metadata check with `curl -fsS --max-time 20
   https://archive.org/metadata/MCDEMO` and inspect only the exact
   `files[].name == "MCDEMO.zip"` record. Reproduce availability with
   `curl -fsSI -L --max-time 20
   https://archive.org/download/MCDEMO/MCDEMO.zip`. These requests acquire no
   game payload. Recheck size and published digests against the table.
2. Before any payload recovery, obtain the missing publisher invitation and
   exact package linkage, plus applicable demo license/terms. The current item
   metadata contains no license grant. This investigation establishes neither
   permission for today's third-party hosting nor redistribution/public
   deployment rights. Public availability is not such permission.
3. If those facts are established in a separately authorized acquisition task,
   the exact candidate recovery address is the stable `MCDEMO.zip` URL above.
   Retain it unmodified, measure actual bytes, compute its own digests and
   compare with the published Archive MD5/SHA-1 before examining the bundled
   terms and installed identity. No extraction/install/member recipe is known
   from this metadata-only work; do not invent one.

The target is the original *MechCommander* demo. Gold/Desperate Measures,
MechCommander 2 (including its distinct `MC2Trial` archive search result), full
retail copies, community ports/recompilations and replacement downloads do not
resolve this target. No license or source release for another edition applies
here by inference. No version, runtime compatibility, gameplay, performance or
qualification claim is made. The precise terminal unknown is the authorized
original-demo-to-current-package chain and its applicable rights.
