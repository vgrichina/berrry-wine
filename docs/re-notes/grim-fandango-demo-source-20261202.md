# Grim Fandango original demo source investigation

2026-12-02 — Goal T-b8. Evidence:
`scratch/runs/20261202-grim-fandango-demo-source/` (ignored, <=80,000 bytes).
Purpose: preparation for compatibility engineering on the Windows 98 emulator.
Only metadata was requested; no package download, extraction, installation,
registration, game, build or box was performed.

**Result: publisher public-demo invitation and exact historical package label
established; a legal, authenticated original recovery object is NOT established.**
Stop this target here. The present mirror ZIP is a candidate, not an accepted
original package. No substitute target, corpus entry or qualification is proposed.

## Local checks and prior notes

Read `CLAUDE.md`, `docs/agent-workflow.md`, the capture workflow in
`ops/README.md`, the RE index, `test/binaries/SOURCES.md`, and the released
Settlers III and Dungeon Keeper II source notes before external searching.
The compatibility gap list names Grim Fandango; it supplies no package identity.
No pre-existing Grim Fandango-specific RE note was found.

Before searching, filename checks under `test/binaries/` and likely root and
candidate game paths, plus searches of `lib/apps.js`, found no identifiable
Grim Fandango fixture or app. Source and candidate-manifest searches also found
no entry. The later retained `local-checks.json` repeats these checks, including
`sources.md` and `test/candidate-corpus/manifest.json`. Crimsonland's `grim.dll`
and Dredmor's `grimy` assets are unrelated. This is a partial-media box:
differently named files and off-box holdings remain unknown.

## Publisher invitation and exact historical linkage

The [official LucasArts files page, archived 1998-12-02](https://web.archive.org/web/19981202072712id_/http://www.lucasarts.com:80/products/grim/grim_files.htm)
advertises a playable demo and links `grim_demo.htm`. The
[official demo page, archived 1998-12-06](https://web.archive.org/web/19981206073734id_/http://lucasarts.com:80/products/grim/grim_demo.htm)
names **GFFULLDEMO.EXE**, labels it the full demo, and links this exact period
Download.com listing:

`http://www.download.com/PC/Result/TitleDetail/0,4,0-37823-g,1000.html?bt.lucas..g37823.cat17`

The publisher page advertises 56 MB download and 74 MB installed. Those are
rounded period figures, not measured byte counts. It describes the full demo
as the base game plus music and sound, with movies excluded. Its separate
base, movie, music and sound downloads are not interchangeable with that object.
“Full demo” does not mean the retail game.

The [publisher's linked readme](https://web.archive.org/web/19981206073734id_/http://lucasarts.com:80/products/grim/readme.txt)
identifies the **Grim Fandango Web Demo, version 1.0**, describes separate web
and CD demo installations, and lists a launcher option to view the license.
That version belongs to the documented publisher web demo; it has not been
verified inside a present mirror package. The readme retains a 1998 LucasArts
copyright notice. No actual license text or redistribution grant was established.

These are period publisher invitations to obtain a public playable demo.
They do not establish current mirror authorization, a public asset-hosting
right, or an open-source/freeware license. The archived page links the listing,
not an authenticated current executable. No publisher package digest was found.
The CDX digests in `cdx-files.json` and `cdx-demo.json` identify archived HTML,
not executable bytes. Historic URLs are provenance, not current download advice.

## Present recovery candidate — identity remains unresolved

[Internet Archive item metadata](https://archive.org/metadata/GrimFandangoDemo)
attributes the item to LucasArts and dates it 1998. Those are archive/uploader
fields, not publisher authentication. It was added in February 2012.
The one-file ZIP member is:

| Field | Observation |
| --- | --- |
| Current candidate URL | `https://archive.org/download/GrimFandangoDemo/GrimFandangoDemo.zip` |
| Archive member | `GrimFandangoDemo.zip` |
| Size | **56,955,092 bytes**, metadata and HEAD Content-Length agree |
| Archive-published MD5 | `a47954de13578cebbcb4e151f4d0fd2d` |
| Archive-published SHA-1 | `63ee2e378b4b1d8e770e12eae1ffdc6557c08458` |
| Archive-published CRC32 | `a9beb408` |
| Archive-reported file count | 1; filename/content unverified |
| Computed package MD5/SHA-1/SHA-256 | **UNKNOWN / uncomputed** |
| Publisher executable size/digest | **UNKNOWN** |
| Inner package, installed executable, tree and license | **UNKNOWN / uninspected** |

A body-free HEAD followed a 302 to
`https://dn710701.ca.archive.org/0/items/GrimFandangoDemo/GrimFandangoDemo.zip`
and returned HTTP 200, `Content-Type: application/zip`, the size above,
`Accept-Ranges: bytes`, and `Last-Modified: Tue, 14 Feb 2012 19:32:55 GMT`.
Curl exited 63 because the advertised object exceeds the 1,000-byte safety
cap, even for HEAD; the headers were retained and no body was requested.
This establishes a present metadata endpoint, not successful acquisition.
The ETag is not used as a digest.

Two capped server-generated ZIP-index requests stopped at 12,000 and 18,000
bytes of HTML navigation/CSS without revealing the inner member. Those useless
prefixes were removed; `request-limits.json` retains URLs, limits and outcomes.
A broad initial CDX query also exceeded its metadata cap and was abandoned.
Exact-page CDX requests succeeded. None was an automatic review rejection.

Other inspected archive metadata described a 40-file `Grim_demo.zip`, a
23-file English web-demo ZIP, separate language packages, and a German
`GRIM.EXE`. They do not authenticate the named publisher executable and were
not selected. Archive `source: original` means an uploader-supplied object,
not proof that LucasArts authored that wrapper. No retail image was requested.

**Precise missing link:** the candidate ZIP's inner filename and bytes have
not been established as the unchanged publisher-labelled `GFFULLDEMO.EXE`.
Neither its similarity in size nor the item title closes this gap. Applicable
license terms and present mirror redistribution authority also remain unknown.
Fan installers, engine replacements such as ScummVM/ResidualVM, ports and
remasters cannot substitute for the original Windows executable.

## Recovery steps for a separately authorized follow-up

1. Recheck local/laptop holdings and reproduce the publisher page and readme
   above with finite metadata requests. Preserve their exact package label,
   Download.com listing identity, and distinction between web and CD demos.
2. Recheck the candidate metadata with
   `curl -L --max-time 20 --max-filesize 12000 https://archive.org/metadata/GrimFandangoDemo`
   and its body-free headers with
   `curl -I -L --max-time 20 https://archive.org/download/GrimFandangoDemo/GrimFandangoDemo.zip`.
   Do not interpret these as permission or byte authentication.
3. Before acquiring anything, resolve the exact original-package linkage
   through an authenticated publisher/distributor record or original holding,
   and establish applicable demo terms. This task supplies no unconditional
   acquisition recommendation while those facts are missing.
4. If acquisition is separately authorized, reserve package and inspection
   workspace above the owner's 1.5 GB free-disk floor. Retrieve only the exact
   candidate URL with a finite timeout and byte cap; preserve it unchanged.
   Measure its bytes and compute MD5, SHA-1 and SHA-256. Require size, MD5 and
   SHA-1 to match the archive-published values above. Such a match identifies
   the mirror ZIP only, not the publisher executable.
5. List the container before extraction, establish its actual inner filename,
   then inspect original version/readme/license material and hash the unchanged
   executable separately from its ZIP wrapper. Stop acceptance on any mismatch
   or unresolved original identity. Do not invent installer switches, installed
   paths or registry requirements. Only a later authorized task can establish
   an installed manifest and emulator behavior.

Focused checks for this note compare its recorded size/digests to retained
JSON and HEAD headers and confirm the historical package label, exact listing,
readme version, explicit unknowns and evidence size. No runtime, performance,
readiness or gameplay claim is made. Box ID/state/expiry/create/delete/stop
receipt are all null; no box was created.
