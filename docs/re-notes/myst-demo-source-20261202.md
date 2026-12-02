# Myst for Windows demo source investigation — 2026-12-02

T-b8 closes **UNKNOWN: an original publisher-linked Windows demo recovery
source was not established**. One currently reachable ScummVM ZIP is a lead,
not an authenticated original distribution. No payload was downloaded, inspected,
extracted, installed, registered or run. No substitute edition was selected.

Evidence: `scratch/runs/20261202-myst-demo-source/` (metadata only, under
80,000 bytes). This is source research for Windows 98 emulator compatibility,
not a runtime or performance result. No build, emulator, game or Boat box ran.

## Local starting point

Read `CLAUDE.md`, `docs/agent-workflow.md`, `docs/re-notes/README.md` and
`test/binaries/SOURCES.md`. Case-insensitive searches found no Myst-specific
note, app in `lib/apps.js`, candidate in `test/candidate-corpus/manifest.json`,
or entry in `test/binaries/SOURCES.md`. This is a registry/ledger observation,
not a recursive claim that every local disk lacks Myst media. No registry,
source ledger, tool or emulator file was changed.

## Evidence chain and its missing links

1. The current [ScummVM demo listing](https://www.scummvm.org/demos/) labels
   two separate entries “Myst (Windows Demo)” and “Myst (Windows CD Demo)”,
   both with target `mohawk:myst`. Selected returned index lines are retained
   in `scummvm-listing-web.json`.
2. The [Mohawk directory index](https://downloads.scummvm.org/frs/demos/mohawk/)
   lists `myst-win-demo-en.zip` (35M; 2011-11-14 12:52) and the separate
   `myst-win-cd-demo-en.zip` (88M; 2021-09-09 03:30). The complete small index
   response is in `mohawk-index.json`. Only the first ZIP was selected for
   HEAD metadata. The other entry is recorded solely to avoid conflating them.
3. HEAD of [the selected ZIP](https://downloads.scummvm.org/frs/demos/mohawk/myst-win-demo-en.zip)
   at 2026-12-02T19:23:09.841Z returned HTTP 200, `application/zip`, length
   **37,036,626 bytes**, `Accept-Ranges: bytes`, Last-Modified
   `Mon, 14 Nov 2011 12:52:37 GMT`, and ETag `"2352252-4b1b158622f40"`.
   `package-head.json` preserves the headers. Zero payload bytes were read.
   HEAD establishes reported reachability/size, not a successful full recovery.
4. Bounded pre-2000 CDX queries for `www.cyan.com/*myst*` and
   `www.broderbund.com/*myst*`, restricted to successful HTML captures and 18
   distinct URLs each, both returned **HTTP 503**, an Internet Archive
   temporarily-offline page. The exact queries/responses are retained as
   `cyan-cdx.json` and `broderbund-cdx.json`; neither produced historical
   captures. Domain-limited web searches likewise did not establish the
   requested period invitation or exact original package link. This is a
   bounded unsuccessful search, not proof no invitation existed.

The ZIP filename is consistent with the modern Windows-demo listing, but an
exact historical publisher filename, download URL, release/version/date and
chain to the current ZIP remain **unknown**. A modern host's descriptive name
does not establish that it preserved an original installer, executable or
complete distribution rather than a data-only repack for ScummVM. The ZIP
contents, inclusion of a Windows executable, completeness and compatibility
with Wine Assembly are all unexamined.

## Editions and rights boundaries

The target is the original, period Myst **Windows demo**, not a full retail CD
or installed retail tree, the Macintosh release or its preview discs,
realMyst, Myst: Masterpiece Edition, realMyst: Masterpiece Edition, or the
2020/2021 remake. No retail copy was requested or acquired. The existence of
other games called Myst and other platform demos supplies no missing Windows
provenance. No later demo was substituted.

Public hosting and demo labels do not establish license terms. The period
publisher/developer public-demo invitation, authorization for this particular
package's distribution, bundled license, present redistribution permission,
and exact original-version facts remain unknown. No public deployment or
legal clearance is claimed.

## Published versus computed digests

No package MD5, SHA-1 or SHA-256 was published in the retained directory/HEAD
responses. No package digest was computed, since the payload was not fetched.
The ETag is an HTTP validator, not a cryptographic digest or publisher
authentication. The directory's rounded 35M is not an exact size. Its date
and Last-Modified are hosting metadata, not a period demo release date.

Local SHA-256 values in the evidence inventory authenticate retained metadata
files only. They are explicitly not hashes of a Myst package or executable.

## Exact recovery handoff

1. Reopen the ScummVM demo page and the Mohawk directory index above. Preserve
   which of the two Windows entries is selected; do not silently switch to
   the CD-demo ZIP or another edition.
2. Recheck the selected URL with a bounded HEAD only, for example:
   `curl --head --max-time 20 --max-redirs 0 https://downloads.scummvm.org/frs/demos/mohawk/myst-win-demo-en.zip`.
   Compare the status, exact length, Last-Modified and ETag to the retained
   receipt. A change requires a new metadata identity, not acceptance by name.
3. Before any claim of original recovery, obtain a period Cyan/Brøderbund
   Windows-demo invitation with its exact linked distribution, then establish
   how those bytes relate to this modern ZIP. The saved CDX query URLs are
   reproducible research inputs; their current 503 responses supply no link.
   A period readme/license or verifiable publisher-supplied manifest is needed
   to resolve the missing version/rights/package facts.
4. Payload acquisition and extraction require a later authorized task. That
   task must record the wrapper byte count and computed cryptographic digest,
   distinguish them from any publisher or mirror digest, inspect the original
   Windows executable and distribution/license files, and preserve a recovery
   recipe. No payload-fetch/extraction command was executed in this task.

Focused checks validate the two directory names, HTTP metadata, ETag size
consistency, the two 503 results, registry/ledger absence and evidence bounds.
They cannot validate the original-package chain, rights, Windows executable
or runtime behavior. This single target closes with those unknowns; there is
no registration or promotion to a recovered original demo.
