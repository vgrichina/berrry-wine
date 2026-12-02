# Original Heroes of Might and Magic IV Windows demo: source recovery

2026-12-02, T-b8, ONE target. **Closed UNKNOWN.** The inspected period
publisher pages identify original Heroes IV, but do not establish a public
Windows demo invitation or an exact demo package. No present object can be
accepted as that original demo on this evidence. This does **not** prove that
a public demo never existed.

This is source research for Wine Assembly's Windows 98 emulator compatibility
engineering. No game payload, extraction, executable inspection, build, game,
registration, tool change, box or public deployment occurred. Only this note
is committed. Evidence: `scratch/runs/20261202-heroes4-demo-source/`,
at most 80,000 bytes, with `result.json` written last.

## Local context

Read `CLAUDE.md`, `docs/agent-workflow.md`, the re-notes index, local
`test/binaries/SOURCES.md`, the app registry `lib/apps.js` and candidate
manifest. No original IV entry was found in the index, registry or candidate
manifest; the source catalog has no Heroes IV match. Existing Heroes II and
III notes/registry entries concern different games. The opening local-payload
section of `heroes3-demo.md` was read to confirm the distinction. No IV
candidate ID, launch path or installed executable is invented. These searches
do not establish the absence of unindexed local or laptop media.

## Period publisher evidence: invitation and package UNKNOWN

The [3DO original IV landing capture, 2002-12-05](https://web.archive.org/web/20021205214911id_/http://www.3do.com/mightandmagic/heroes4/)
links to `intro.html`. The
[introduction capture actually served at 2002-12-07 09:55:39 UTC](https://web.archive.org/web/20021207095539id_/http://www.3do.com/mightandmagic/heroes4/intro.html)
identifies Heroes of Might and Magic IV and links to `downloads.html`.
The actual capture date differs from the requested replay date. The retained
complete 11,511-byte HTML and response metadata are in `primary.jsonl`.
Retail product features on this page are not a demo inventory or version.

The downloads route served an actual
[2002-12-12 21:52:20 UTC capture](https://web.archive.org/web/20021212215220id_/http://www.3do.com/mightandmagic/heroes4/downloads.html).
Its complete 10,224-byte HTML contains wallpaper links and an updates link
to `http://www.3do.com/support/pc_support.shtml?PAGE=pc/patches.html`.
No demo invitation or game-package href appears. The separately inspected
[2003-04-12 08:20:15 UTC capture](https://web.archive.org/web/20030412082015id_/http://www.3do.com/mightandmagic/heroes4/downloads.html)
has the same downloads content; its complete HTML and metadata are retained
in `later.jsonl`. A heading saying Downloads is not a demo invitation,
and an update for an installed game is not a standalone demo.

A bounded publisher-path CDX query returned HTTP 503; no rejection or
access-policy bypass occurred. Availability queries for guessed
`www.3do.com/downloads/pc.html`, `www.3do.com/downloads/` and
`www.3do.com/games/pc/heroes4/` returned no closest capture. These are
limited lookup outcomes, not proof that no page or package existed.
`probe-summary.json` records the landing/December downloads observations
and earlier probes that were inspected before evidence writes were possible.

## Current metadata: no authenticated package selected

The bounded [Internet Archive title/demo index query](https://archive.org/advancedsearch.php?q=title%3A%28Heroes%29+AND+title%3A%28IV%29+AND+%28demo+OR+trial%29&output=json&rows=8&fl%5B%5D=identifier&fl%5B%5D=title)
returned three unrelated titles, including Warlords IV: Heroes of Etheria.
A separate title query for Heroes of Might and Magic IV returned 20 hits,
of which only the first 10 were inspected: expansions, Mac media, guides and
other IV listings. Neither index establishes an original Windows public
demo package. The second raw response is in `primary-extra.jsonl`;
the first query/response summary is in `probe-summary.json`. Search results
are neither exhaustive nor publisher authentication. No retail item was
opened for acquisition or used as a substitute.

One [2011 Hungarian listing](https://letoltes.1tb.hu/heroes-4-letoeltes/)
labels Heroes 4 a demo, but its rendered article exposes no game-package
link. A bounded 12,000-byte HTML prefix reached only the preamble; the
article was inspected through the web text view. The label provides no
period 3DO invitation, filename, byte length, digest or original EXE
identity. No package HEAD was attempted against a guessed filename.
Search leads and their limitations are retained in `search-leads.json`.

| Required identity field | Result |
|---|---|
| Period publisher public Windows demo invitation | UNKNOWN |
| Exact publisher-linked demo filename / URL | UNKNOWN |
| Current recovery package URL / filename / byte length | UNKNOWN |
| Publisher-published package hashes | UNKNOWN |
| Mirror-published package hashes | UNKNOWN; no authenticated object selected |
| Computed game-package MD5 / SHA-1 / SHA-256 | Uncomputed; no payload obtained |
| Demo version / build / language | UNKNOWN |
| Original installed EXE name / size / hash / version | UNKNOWN |
| Bundled license / redistribution permission | UNKNOWN |

SHA-256 values in the evidence inventory identify retained metadata and
notes only. They are **not** computed game-package hashes. Archive upload
dates, page dates, HTTP ETags and product marketing versions cannot fill
the unknown fields.

The target is the original IV Windows demo, if an authorized public package
can be established. Heroes II/III demos, Heroes V and later sequels
(including Olden Era), Gathering Storm/Winds of War expansions, Complete or
retail editions, Mac ports, press-only previews, fan mods, wrappers and
repacks cannot substitute. In particular, a modern mod download marked Demo
does not authenticate a 2002 publisher demo.

## Exact follow-up and acceptance boundary

There is no supported payload recovery command to provide. Do not guess
`h4demo.exe` or copy a retail EXE into a purported demo fixture.

1. Reproduce the two exact publisher HTML captures without game payloads:

   ```sh
   curl -L --max-time 20 --range 0-15999 --max-filesize 16000 \
     'https://web.archive.org/web/20021207095539id_/http://www.3do.com/mightandmagic/heroes4/intro.html'
   curl -L --max-time 20 --range 0-15999 --max-filesize 16000 \
     'https://web.archive.org/web/20030412082015id_/http://www.3do.com/mightandmagic/heroes4/downloads.html'
   ```

   Verify actual capture timestamps, complete content lengths and exact hrefs.
   A server ignoring Range may fail the size limit. These commands recover
   metadata only.
2. Locate a period publisher invitation explicitly offering an original IV
   **Windows public demo**, with an exact package href or an authenticated
   catalog bridge. Check any owner-held original demo disc/laptop source
   records for that bridge. A press preview or forum request is insufficient.
   This task stops with that evidence missing.
3. Only after that bridge exists, inspect small current index metadata and a
   body-free HEAD of the exact object. Record filename, length, published
   digests and provenance separately. Do not infer identity from title or
   approximate size.
4. Any future payload acquisition/extraction requires separate authorization
   and adequate disk headroom. Compute its actual size and hashes separately
   from published values, then inspect original license/readme, installer and
   EXE identities before registration or execution. A matching mirror digest
   alone does not establish a publisher-to-mirror identity chain.

## Focused checks and closure

Run-local JavaScript checks cover complete retained HTML, actual capture
dates, original IV title, navigation/download hrefs, wallpaper/update content,
absence of demo/package links in the inspected downloads page, index result
counts and exclusions, explicit identity unknowns, artifact SHA-256 readback
and containment, doc-only Git scope, whitespace and the 80,000-byte cap.
No build/runtime checks apply to this documentation-only result.

Shared disk free space began below 1,500,000,000 bytes; the board was alerted
and evidence writes deferred until headroom was available. No foreign files
were cleaned. Git base, the empty relevant tracked diff and owned new-file
patch are retained. The explicit-path commit is followed immediately by
strict pull/push; publication receipts are retained before `result.json`.
No automatic-review rejection occurred. Box ID/state/expiry/create/delete
times and stop receipt are all null. Release ownership and stop.
