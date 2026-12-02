# Original Age of Mythology Windows demo source (2026-12-02)

T-b8, ONE target: **the 2002 publisher demo invitation and exact package URL
are established; the identity of today's recoverable mirror package as those
original bytes remains UNKNOWN.** Close this target without substitution or
acquisition. This is source research for Windows 98 emulator compatibility.

Evidence: `scratch/runs/20261202-age-of-mythology-demo-source/`, metadata only,
under 80,000 bytes, `result.json` written last. No payload download, extraction,
installation, execution or package digest computation occurred. No build,
registration, source/tool change, game run, Boat box, worker or deployment.

## Local records

Read `CLAUDE.md`, `docs/agent-workflow.md`, the re-notes index and local
`test/binaries/SOURCES.md`; checked registry `lib/apps.js` and candidate
manifest. No Age of Mythology/AOMTrial/AOMDemo entry was found. An ignored-file
inclusive filename search under `test/binaries/` also found no matching target
path (including `mtrial`). These checks do not identify arbitrary renamed
files. Age of Wonders II and Myth: The Fallen Lords are separate games, not
this target. The related Age of Wonders II note describes its own beta demo
and supplies no Age of Mythology provenance. Exact local checks and input
hashes are retained in `local-checks.json`; shared files were not edited.

## Period Microsoft/Ensemble invitation and original link

The [Microsoft Age of Mythology downloads page captured 2002-12-09 11:36:07 UTC](https://web.archive.org/web/20021209113607id_/http://www.microsoft.com/games/ageofmythology/egypt_downloads.asp)
identifies Microsoft and Ensemble Studios in its title. Its trial section
offers Zeus, progression through the third age, two random maps and five
scenarios, separately from buying the retail game. The **DOWNLOAD NOW** href is
exactly:

```text
http://download.microsoft.com/download/ageofmythology/Trial/1.0/W982KMeXP/EN-US/AOMTrial.exe
```

The page labels the download **345 MB**; this is a rounded period label, not
an exact measured byte count. `1.0`, `W982KMeXP` and `EN-US` are URL components,
not independently inspected executable version/platform/language resources.
The availability request asked for 2002-11-01 but selected the December 9
capture; do not report the request date as the capture or release date.
`publisher-page.json` retains the first 12,000 decoded response bytes, including
the entire trial paragraph and href. The rest of the page was not read.

An HTTPS HEAD to that original download path now returns **404**. A small CDX
query for successful captures of that exact package URL returned `[]`; it
supplied no archived payload digest. This limited query does not prove that no
capture or original copy exists elsewhere. Receipts: `availability.json`,
`publisher-page.json`, `original-head.json`, `original-cdx.json`.

The [Legacy Update preservation of Download Center entry 31176](https://legacyupdate.net/download-center/download/31176/age-of-mythology-trial-version)
also describes the base-game trial, English, catalog version 1.0, with a
2012-08-27 publication label and filename `AOMTrial.exe`. Those are later
catalog fields, not proof of an original 2002 executable version. Its retained
14,000-byte prefix reports the Microsoft download deleted; it does not supply
a verified bridge to current mirror bytes. A separately surfaced GUID-path
Microsoft URL also returned 404 (`official-head.json`).

## Current recoverable package metadata

The [Internet Archive item AgeOfMythologyDemo](https://archive.org/details/AgeOfMythologyDemo)
and its [metadata API](https://archive.org/metadata/AgeOfMythologyDemo) name a
2002 demo, Ensemble Studios and Microsoft, uploaded in 2012. These are mirror
catalog assertions. The exact executable record is **`mtrial.exe`**, not the
publisher's `AOMTrial.exe`; Archive's `source: original` is an ingestion field,
not publisher authentication.

| Field | Value | Evidence/provenance |
| --- | --- | --- |
| Stable recovery URL | `https://archive.org/download/AgeOfMythologyDemo/mtrial.exe` | Exact Archive file record |
| Size | 353,572,182 bytes | Published metadata; current HEAD independently matches |
| MD5 | `c475268b774c0fd469802e915b3c3803` | Mirror-published only |
| SHA-1 | `975818c1cd870b733e91207caad6c074bf346594` | Mirror-published only |
| CRC32 | `c4573d2c` | Mirror-published only |
| Computed package MD5/SHA-1/SHA-256 | unknown / unknown / unknown | No payload acquired |
| Period publisher package digests | unknown | No authenticated original digest obtained |
| Actual demo version, installed EXE path/size/hash | unknown | No extraction or executable inspection |
| Applicable bundled license/redistribution terms | unknown | No terms inspected |

The HEAD followed redirects to
`https://dn721503.ca.archive.org/0/items/AgeOfMythologyDemo/mtrial.exe`, HTTP
200, `Content-Type: application/x-msdos-program`, `Accept-Ranges: bytes`.
Use the stable URL for recovery, not this changeable storage hostname.
`ia-metadata.json` and `mirror-head.json` retain the receipts. HEAD establishes
present metadata availability, not a successful complete transfer or integrity.

Two indexed ModDB listings illustrate the ambiguity: [2016 trial listing](https://www.moddb.com/games/age-of-mythology/downloads/age-of-mythology-trial-version)
publishes `AOMTrial.exe`, 353,572,182 bytes and MD5 matching Archive, whereas
the [2003 demo listing](https://www.moddb.com/downloads/age-of-mythology-demo)
publishes `aomtrial.exe`, 353,578,952 bytes and MD5
`5b71fe9be30415e15400e84b5c3c1b33`. These are search-index observations recorded
in `search-leads.json`, not direct package observations. The latter is 6,770
bytes larger. No equivalence, patch history or reason for the difference was
established. Neither filename nor matching mirror metadata authenticates the
2002 publisher bytes; no alternate package was acquired or substituted.

## Exact recovery steps and terminal unknown

1. Reproduce the bounded metadata checks (no game payload):

   ```sh
   curl -fsS --max-filesize 11000 --max-time 20 'https://archive.org/metadata/AgeOfMythologyDemo'
   curl -fsSI -L --max-time 20 'https://archive.org/download/AgeOfMythologyDemo/mtrial.exe'
   ```

   Inspect only `files[].name == "mtrial.exe"`; require the size and published
   MD5/SHA-1 above, and matching HEAD size. The retained request helper bounded
   decoded metadata and evidence storage for this investigation. These commands are future recovery
   instructions, not a second acquisition performed here.
2. Resolve the missing bridge: obtain authoritative original-package metadata
   or a demonstrably preserved original distribution linking the period href
   to `mtrial.exe` bytes. Resolve the conflicting package metadata and inspect
   applicable demo terms. The publisher's public trial invitation is proved;
   permission for today's third-party hosting or public redistribution is not.
3. Only in a separately authorized payload task after that resolution, recover
   the exact stable `mtrial.exe` URL unmodified. Measure actual bytes and
   compute MD5/SHA-1/SHA-256, compare the first two with the mirror-published
   values, then retain the bundled terms and establish actual executable
   identity. No extraction/install/member recipe is established by this task;
   do not invent one. An evidence-file SHA-256 is never a package SHA-256.

Scope is the original 2002 Windows base-game public demo. Retail/full game,
Gold, The Titans expansion/demo, Extended Edition and Retold are distinct
products/packages and cannot close this target. No retail copy or those other
editions was requested or inspected. The precise terminal unknown is whether
the currently addressable `mtrial.exe` is the original publisher-linked
package, together with its actual executable identity/version and applicable
license. No compatibility, gameplay or performance conclusion follows.

Focused checks validate the retained period invitation/href, selected mirror
record and published digests, HEAD size/status, empty CDX result, explicit
unknowns, edition exclusions, evidence containment and the 80,000-byte ceiling.
This documentation-only change requires no build or runtime test.
