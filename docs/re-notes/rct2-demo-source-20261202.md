# RCT2 original demo source investigation — prerequisite unresolved

2026-12-02; Tier C request `T-b8d60e2f-3084-4385-99af-9815be03d658`.
Run: `scratch/runs/20261202-rct2-demo-source/` (ignored, <=80,000 bytes).
This is private Windows 98 emulator compatibility preparation. No payload
download, extraction, installation, build, game, box or deployment occurred.
**No lawful, publisher-verified original demo package was established by this
investigation.** A concrete mirror candidate exists; acquisition, numeric demo
version, license verification and first triage remain outstanding. Tier C is
not complete and RCT2 is not registered or ready.

## Existing corpus and distinction from RCT1

Read `CLAUDE.md`, `docs/agent-workflow.md`, the relevant evidence section of
`ops/README.md`, the RE index, Dashboard requests in `TODOS.md`,
`test/binaries/SOURCES.md`, root `sources.md`, candidate manifest, app registry,
and the existing [RCT1 note](rollercoaster-tycoon.md). Released Tier C notes,
including [NOLF](nolf-demo-source-20261202.md),
[Tropico](tropico-demo-source-20261202.md) and
[SimCity 3000](simcity3000-demo-source-20261202.md), were consulted before
remote research. No existing RCT2 source note was identified.

The recursive filename inventory of 13,082 local files found no identifiable
RCT/RCT2/RollerCoaster fixture. No RCT2 entry was found in the four explicit
registry/source files above. This is a partial-box inventory, not proof about
differently named archives or a laptop copy. `SOURCES.md` and `lib/apps.js`
describe **RCT1** (`rct`, `English/RCT.exe`); its source entry and historical
gameplay/production work cannot establish RCT2 identity or readiness. No RCT1
preparation was repeated, no game input was modified and no manifest changed.

## Publisher facts and the missing demo link

[Chris Sawyer's current product information](https://www.chrissawyergames.com/info.htm)
identifies RollerCoaster Tycoon II for Win98/ME/2000/XP and Infogrames as its
publisher, linking `www.rollercoastertycoon2.com`. His
[downloads page](https://www.chrissawyergames.com/download.htm) offers other
content; it did not provide the selected RCT2 demo.

The [archived Infogrames product page, 2002-12-10](https://web.archive.org/web/20021210060106id_/http://www.us.infogrames.com:80/games/rollercoaster_tycoon_2_pc_strategy/)
confirms Windows 98/Me/2000/XP, Pentium II 300 MHz, 64 MB RAM, 120 MB free disk
and DirectX 8.1. These are **product requirements, not measured demo install
requirements or emulator memory settings**. Its demo navigation is generic.
The [official demo catalog, 2002-12-01](https://web.archive.org/web/20021201170609id_/http://us.infogrames.com:80/demos/)
has a RollerCoaster Tycoon link, not an identified RCT2 demo. The
[official RCT2 home capture, 2002-11-28](https://web.archive.org/web/20021128013303id_/http://rollercoastertycoon2.com:80/)
also did not supply the selected demo link in the inspected HTML.

The surviving `rct2.rctspace.com` site credits the Infogrames web team but has
modern GOG links: it is a community-hosted historical mirror, not a current
publisher origin. Its guessed `downloads.asp` path returned 404. The Your.Org
mirror of `ftp.atari.com/demos/rctycoon/` lists `rct-edl.exe` (RCT1), not the
selected RCT2 package. Neither observation establishes that no official RCT2
demo ever existed. One wildcard Wayback CDX request returned non-JSON HTML;
no usable CDX rows or archive payload digest were obtained from it.

**Unresolved provenance:** no inspected publisher page links the precise
`RCT2_Demo.exe` mirror object, and no publisher checksum or demo EULA was
obtained. Demo labels and age do not establish private-use or redistribution
terms. No public game-asset hosting permission is claimed.

## Exact mirror metadata, not computed identity

[Internet Archive item metadata](https://archive.org/metadata/RollerCoasterTycoon2Demos)
describes a user-uploaded collection of demos/trials from Infogrames and
Trymedia. Its `source: original` field is an archive field, not a publisher
authentication. The selected candidate is the smaller original-game demo,
not the separate TT, Wacky Worlds or Triple Thrill Pack trial objects.

| Field | Observation and limit |
| --- | --- |
| Selected package filename | `RCT2_Demo.exe`; archive metadata calls it Windows Executable. Actual container/installer format uninspected. |
| Recovery candidate | `https://archive.org/download/RollerCoasterTycoon2Demos/RCT2_Demo.exe` |
| Exact size | **71,907,561 bytes**, archive-published size and final HEAD `Content-Length`. |
| Published MD5 | `2d07a92c72ed5077a933ec9bf395f4d2` — archive metadata, not computed here. |
| Published SHA-1 | `7c2392335d054dead4cf0a1ff7aa5ce336192d78` — archive metadata, not computed here. |
| Published CRC32 | `861fb9a6` — archive metadata, not computed here. |
| SHA-256 | **UNKNOWN / uncomputed**; no publisher SHA-256 established. |
| Version / language | Original-game demo candidate; numeric demo build/version and language **UNKNOWN**. No assumed v1.0 or retail version. |
| Timestamp | HEAD `Last-Modified: Mon, 20 Jul 2015 06:06:11 GMT` is archive storage metadata, not the demo release date. |
| Installed files | Executable basename/path/size/digest/version, PE imports, complete data tree, working directory and registry requirements **UNKNOWN**. |

The HEAD followed a 302 to
`https://dn721306.ca.archive.org/0/items/RollerCoasterTycoon2Demos/RCT2_Demo.exe`
and received HTTP 200, the size above, `application/x-msdos-program` and
`Accept-Ranges: bytes`. Curl then exited **63** because the configured size
guard rejected the advertised payload length even for HEAD. This is a useful
header receipt, not a successful transfer or integrity check. No payload GET
or payload range was issued. GameFront returned HTTP 403 (Access Restricted);
it was not bypassed and supplied no README or license evidence.

## Existing gameplay leads and manifest limits

[GAME Watch's 2002-11-27 demo report](https://game.watch.impress.co.jp/docs/20021127/demo1127.htm)
describes three stages: **Crazy Castle**, **Six Flags Belgium**, and
**Build Your Own Six Flags Park**. It recommends Crazy Castle as the simpler
starting stage. These are period editorial observations, not this worker's
gameplay evidence. Its historical download link points to
`http://rctinc.tycoonplanet.com/demo/RCT2Demo.zip` through a redirector. That
fan-site ZIP was not requested; its members, size, hashes and equivalence to
the archive EXE are unknown. Do not equate the two filename/format variants.

After identity and license verification, a first ordinary gameplay target is
the new-game scenario chooser → Crazy Castle → dismiss any objective dialog →
one visible construction action with a resulting cash/object change and
continued simulation. Coordinates, exact controls, enabled stages and timing
must be established in the actual original demo. Do not reuse RCT1's Forest
Frontiers coordinates, DAT/SC4 manifest, compatibility patches or performance
claims. There is no verified RCT2 installed manifest or executable entry point
to register from this scout; `RCT2_Demo.exe` identifies a distribution object,
not the installed game engine. Do not substitute OpenRCT2 or harvest a modern
trial's assets and describe that as an original Windows demo run.

## Reproducible conditional recovery and next target

1. Recheck local/laptop inventory before fetching anything. Resolve the missing
   publisher-to-package provenance and applicable demo download/use license
   first, using a publisher demo announcement, original readme/EULA or a
   demonstrably original distribution record. Do not treat archive metadata
   alone as legal clearance. If that cannot be established, leave RCT2 pending.
2. Metadata can be reproduced without a payload with bounded requests:

   ```sh
   curl -L --max-time 20 --max-filesize 12000 \
     https://archive.org/metadata/RollerCoasterTycoon2Demos
   curl -I -L --max-time 20 \
     https://archive.org/download/RollerCoasterTycoon2Demos/RCT2_Demo.exe
   ```

   Keep redirect/header receipts and distinguish HTTP results from curl exit
   status. The HEAD command has no body transfer. Recheck URLs at recovery time.
3. Only in a later authorized acquisition scope with provenance resolved,
   reserve the 71,907,561-byte package plus unknown expanded/install workspace
   and bounded evidence **above** the 1,500,000,000-byte free-disk floor. Fetch
   that exact candidate with finite timeout and a byte cap; preserve it
   unchanged. Compute MD5, SHA-1 and SHA-256 in JavaScript/standard hash tools.
   Compare the first two and size to the published values above, recording
   published and computed fields separately. A mismatch stops identity
   acceptance; matching them still does not authenticate publisher origin.
4. List the container before extraction, identify its actual installer format
   and inspect the bundled license/readme/version. Record whether it is the
   original demo and its restrictions. Determine supported extraction or guest
   installation from those actual files; no guessed installer flags here.
   Preserve companion assets and installer registry state. Inventory/hash each
   installed file separately and identify the original PE entry, dependencies
   and working directory before proposing a full manifest or `SOURCES.md` row.
5. Then read CLI/build guidance, build current main under the required lock,
   and perform one supervised, bounded emulator startup/menu/gameplay triage
   under slot rules. Any later binary inspection serves only emulator API/x86
   compatibility. If reference behavior is needed, request a real Windows VM;
   never use Wine as ground truth. Report the actual blocker and process close.

Since a lawful publisher-verified RCT2 source remains unresolved, the next
**different target** is NOLF **Mega Mix Demo v1.002**, following the already
released [official-page/recovery recipe](nolf-demo-source-20261202.md), rather
than another RCT1 production pass or an RCT2 trial substitution. This is a
next-task recommendation, not an acquisition performed here; disk admission
and package/license checks in that recipe still apply.

## Validation and closeout

Run-local JavaScript checks compare the archive row with the HEAD fields,
check explicit unknowns and conditional recovery wording, and bound total
evidence. The owned documentation patch and relevant registry diff preserve
the inspected source state with exact Git IDs. `git diff --check` checks the
note; no code change requires a build. No game assets/modules were copied.
Observed free disk remained above the floor at the recorded samples; this
does not attest continuous shared-box free space. `result.json` is written
last. Candidate ID is null (unregistered scout); no gameplay result is attached
to RCT1. Box ID/state/expiry/create/delete/stop receipt are all null. No public
deployment, workers or rejected-action retries occurred.
