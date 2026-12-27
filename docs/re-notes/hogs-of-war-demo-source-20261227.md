# Hogs of War: Windows demo source blocker (2026-12-27)

Outcome: **SOURCE / PLATFORM / LICENCE BLOCKED**. No authentic 1995–2002 Windows playable demo was verified from an original demo document, publisher download page, or publisher-disc inventory. This is a bounded unsuccessful source scout, not a finding that a Windows demo never existed. Do not register or acquire the retail game as a substitute.

No matching Hogs of War entry existed in `lib/apps.js` or Markdown notes under `docs/` when this task began. Only this report is published. Evidence is in ignored `scratch/runs/P4-hogs-of-war-demo-source-20261227/`; `result.json` is written last. No archive, executable, music, recording, image, or other media was downloaded; no browser, game, emulator, installer, licence acceptance or runtime lease was used. No runtime or playability claim.

## Identity and provenance

The current [publisher's Steam product listing](https://store.steampowered.com/app/389900/Hogs_of_War/) identifies developers Infogrames Entertainment SA and Gremlin Interactive, publisher Alternative Software Ltd., and a November 3, 2000 release date. It sells the full game. This establishes a Windows product within the corpus period, but establishes neither a period Windows demo nor demo redistribution permission. The current [GOG product page](https://www.gog.com/en/game/hogs_of_war) is also a full-game sale, not a demo source. Store dates need not identify the release date of any particular original build.

The [Centre for Computing History's physical-disc record](https://www.computinghistory.org.uk/det/62697/Official-UK-Playstation-Magazine-Disc-60/) lists Hogs of War among the playable contents of Official UK PlayStation Magazine disc 60, July 2000, Future Publishing, product code **SCED-02634**, platform **Sony PlayStation 1**. This is a concrete period publisher-disc lead, but the wrong platform for this Windows emulator corpus. The separate [Demo Pals dedicated-disc catalogue](https://crimson-ceremony.net/demopals/dedicated/index.php) names **SLED-03054 / 0007983**, singleplayer and multiplayer demos; this collector catalogue is a secondary lead, not Windows provenance. Neither is a PC installer.

The period publisher-domain archive has useful documentary locators. The [Wayback CDX metadata query](https://web.archive.org/cdx/search/cdx?url=hogsofwar-thegame.com/*&output=json&filter=statuscode:200&filter=mimetype:text/html&collapse=urlkey&filter=timestamp:200[012].*&limit=30) returned 24 HTML URL records, including:

| Original document | Indexed capture | Inspection outcome |
| --- | --- | --- |
| `http://www.hogsofwar-thegame.com:80/downloads.htm` | [2000-08-16 04:00:07](https://web.archive.org/web/20000816040007id_/http://www.hogsofwar-thegame.com:80/downloads.htm) | Replay returned HTTP 429; original contents unknown |
| `http://www.hogsofwar-thegame.com:80/downloads_submenu.htm` | [2002-01-18 01:25:02](https://web.archive.org/web/20020118012502id_/http://www.hogsofwar-thegame.com:80/downloads_submenu.htm) | Replay returned HTTP 429; original contents unknown |
| `http://www.hogsofwar-thegame.com:80/news_us.htm` | [2000-11-20 09:45:00](https://web.archive.org/web/20001120094500id_/http://www.hogsofwar-thegame.com:80/news_us.htm) | Replay returned HTTP 429; original contents unknown |

CDX's historical status 200 describes its archived index record, not today's replay response. A filename such as `downloads.htm` does not prove that it offered a Windows demo. These records are the best concrete original-publisher document recovery leads found here; no payload link was inferred or followed. The index is bounded to HTML, 2000–2002 and 30 records, not an exhaustive domain or publisher-FTP search.

## Exposed PC archive names and misleading leads

These are **remote metadata claims**, not downloaded bytes, authenticated original demo documentation, or an acquisition allowlist:

| Document/metadata source | Exposed names and classification | Consequence |
| --- | --- | --- |
| [PC JOKER 1/01 CD 2 metadata](https://archive.org/metadata/pc_joker_0101_cd2) | `JOKER0101B.iso`, 722,284,544 bytes; Frontschweine is under **Patches**, not Demos | A PC cover-disc search hit does not establish a playable Windows demo. No inner Frontschweine member name was exposed in the inspected metadata. |
| [Patch & Go Ausgabe 01/02 2001 metadata](https://archive.org/metadata/patch-go-010201) | `Patch&Go 010201.bin`, 813,951,936 bytes; `.cue`, 81 bytes; contents place **Frontschweine 1.1** in `[T:P]`, separately from `[T:PD]` demos | Patch-only lead; no demo identity, prerequisite licence, or inner patch member established. |
| [Windows/Europe retail scans metadata](https://archive.org/metadata/hogs-of-war_202204) | Creator is catalogued as Infogrames, date 2000; assets include `Hogs of War - Case - Insert.jxl`, disc scans and `Hogs of War - Manual - Leaf … .jxl` | Scans metadata, not a Windows demo distribution. No scans fetched; no manual contents inferred. |
| [Apaja period file catalogue](https://apajalista.net/Pelit?alakategoria1=PC-Arkisto&alakategoria2=Pelidemot+98&sivu=1) | `HOGSEC98.ZIP`, catalogued October 22, 1998, approximately 3.3 MB; described as an ECTS98 show package containing press release and screenshots | A press/media package in a demos category is not proof of executable demo content. Package not fetched; member list and byte size unknown. |

The archive descriptions are supplied by later uploaders; original disc menu/readme bytes were not inspected. The classifications above record what those descriptions actually say, without treating them as proof of publisher authorization. Internet Archive title search returned 24 items for `title:("Hogs of War")`; the broader `"Hogs of War" AND (demo OR demos)` returned four, all PlayStation-related descriptions. Negative search results are not proof of absence.

## Exclude later distributions and unrelated implementations

The [current Hogs site Games page](https://www.hogsofwar.org/games) explicitly labels its English Hogs of War and German Frontschweine offerings as restored **Flash Games** from old websites. Those links do not establish the Windows 3D game's demo; no linked Drive files were opened. The same site's [Workshop](https://www.hogsofwar.org/workshop) describes community mods, including PSX emulator content and a PC mod requiring Steam/GOG. These are not original publisher demo packages.

The [Lardcore developers' July 2024 Q&A](https://www.hogsofwar.org/post/hogs-of-war-lardcore-dev-q-a) describes a new engine/support layer and the old PS1 codebase. Lardcore is a later remaster project, outside this assignment's period and original-Windows-demo requirement. No later remake, community ISO, extracted retail upload, patch, or modern store installation is an acceptable replacement.

## Requirements, licence and selective recovery

Original **Windows demo** language, version/date, minimum CPU/RAM, Windows version, graphics/DirectX requirements, disk footprint, executable name, installation mechanism, archive size/hash, installed file mapping, music containers and redistribution conditions all remain **UNKNOWN**. Steam's current full-game listing advertises XP/Vista/7, 1.8 GHz, 512 MB RAM, DirectX 9 and 1 GB disk; these are later retail listing requirements and must not be assigned to an unverified period demo. A demo, press package, freely reachable URL or DRM-free retail listing is not evidence of a licence to redistribute extracted assets. No relevant demo licence or permission for an altered/nonmusic subset was found.

The smallest legitimate selective nonmusic acquisition/install route is therefore **not yet established**; the authorized payload acquired in this task is zero bytes. There is no verified archive/member pair on which to base an extraction command. Omitting CD audio, deleting files named `music`, disabling playback or selecting only a data track would not prove that opaque assets contain no music.

To unblock recovery, use this concrete document-first sequence in a separately authorized task:

1. Recover the exact original publisher HTML captures above when replay access is available, or obtain the original Windows demo readme/licence and disc menu/file inventory from a legitimate period publisher demo disc. Retain the document URL, capture/issue/date, publisher/platform/demo labels and exact archive path. Inspect HTML/text only first. A PS1 demo catalogue entry, PC retail manual, patch or press-release package does not satisfy this step.
2. Require the original documentation to identify the Windows **playable demo**, its publisher and edition, and its actual distribution/use terms. Record any limitations and distinguish private installation from redistribution. If the documents do not establish those facts, retain this blocker rather than guessing an installer filename or accepting a licence.
3. Before any future payload request, obtain an exposed archive member listing plus original installer/media mapping. Identify a documented nonmusic allowlist, including every opaque container and installer component; determine whether the host offers those members independently. Record member names, uncompressed sizes and supplied hashes as remote claims until locally verified. Do not fetch a whole ISO/self-extractor merely to remove music afterwards. If the installer necessarily bundles unclassified music, selective acquisition remains blocked pending a legitimate separately exposed nonmusic route.
4. Only after those source/licence/music gates and separate acquisition authorization can a future worker write the exact member-selective retrieval and installation recipe. Preserve original bytes and documentation; do not reconstruct a demo from retail files, introduce community patches, or infer missing components. Runtime admission remains a separate future action, with SimCity still first eligible startup.

## Validation and scope

Metadata/document checks cover publisher product identity, the museum's explicit PS1 classification, the two PC-disc patch classifications, CDX exact document paths, evidence JSON parsing and owned report patch recovery. The metadata API calls succeeded even where the web tool could not open Archive detail pages. The original publisher replay requests returned 429; no workaround or further replay retry was attempted after the bounded requests. A fetched page was never executed, and its embedded assets were not requested.

Admission rechecked current PRIORITIES and the board: higher ready work absent, held/protected/laptop scopes preserved; registered fresh metadata slot confirmed. Initial disk 6,153,555,968 bytes exceeded the unchanged 6,000,000,000-byte floor but was below the 6,268,435,456-byte game-startup reserve; MemAvailable 4,355,014,656 bytes; watchdog 94040 and guardian 2813654 observed live. No compiler/FULL or code tests were needed for this report-only change. No registry, source, tests, shared index or TODOS edits; no workers or remote boxes. Box ID/state/expiry/stop receipt: **null**.
