# SimCity for Windows 3.x: original SCW v1.0 compatibility

## Owner1054 priority override and original media (2026-12-26)

Owner1054 explicitly requests finding this game on archive.org and making it playable. This supersedes the earlier Owner1052 catalog-only/P4 scope for this game. All original binary inspection and guest input here serve Windows emulator compatibility; no Wine reference run is used.

The source is [SimCity for Windows 3.0](https://archive.org/details/scwin30), archive member paths under `SCWIN30.ZIP/WIN16APP/SIMCITYW/` plus vendor `WINDOWS/RMTOOLS.DLL`. ROOT fetched **individual members**, never the full ZIP or another bundle. All 43 nonmusic members were independently checked against the completed intake receipt (size and SHA-256). `SCW.EXE` is 222784 bytes, SHA-256 `02eef7a455028ba15909da11679985a022e6ed6cca57cb97586ce47bff4d47a0`; `RMTOOLS.DLL` is 134464 bytes, SHA-256 `4c75ef5a2effec2d929ef7bfe77505b1a02c401c8bca42494dddd38a48c47cf8`. Both are original NE images. No bundled Windows system binaries are needed.

`SCWMUSIC.TSF` is excluded from retrieval, recovery, registration and execution. Preserve the original `SCW.INI` setting `Music=No`; the launch profile also sets that key. The original INI has `SoundEffects=No`. Audio availability/quality is not yet demonstrated.

Recover with `node tools/fetch-simcity-win3x.js`; verify existing originals without network access with `node tools/fetch-simcity-win3x.js --verify`. The tracked corpus row pins each individual URL, destination, size, SHA-1 and SHA-256. Recovery refuses archive URLs, music members, wrong sizes/hashes and changed existing files. Originals live under `test/binaries/candidates/simcity-classic-win3x/installed/`. Local app ID: `simcity_win3x`, with the actual local picker entry, vendor DLL, nested data paths and city/INI persistence registered. This is not a public deployment.

### Proven loader blocker and correction

Read-only production `inspectNeDll` fails on the unmodified `RMTOOLS.DLL` with `Invalid NE name`. The first nonresident name-table record is an ordinal-zero module description containing tabs/newlines. It is not an import/export identifier. `lib/ne-image.js` now admits this first description while preserving table bounds, ordinal validation, and strict validation of resident/export/dependency names. The same original DLL then passes inspection: 284 entries and 453 import relocation records, dependencies KERNEL/GDI/USER/SOUND. Synthetic `test/test-ne-image-description.js` covers multiline/OEM descriptions, preserved exports and malformed bounds/names. It and recovery/registration controls are discovered in the normal unit tier.

SCW has 47 segments, 233 unique import targets and 72 resource records. RMTOOLS has 29 segments, 175 unique import targets and 39 resources. SCW imports RMTOOLS/KERNEL/GDI/USER; RMTOOLS additionally imports SOUND. A static text match of ordinal dispatch is only an investigation aid: it is not proof that an imported API executes, is missing or is correctly implemented. Runtime and any further fixes must use actual evidence.

### Current evidence and remaining work

ROOT intake/source/recovery evidence: `scratch/runs/owner1054-simcity-archive-playable-20261226/`. Worker verification, original structure, controls and subsequent execution evidence: `scratch/runs/P1-simcity-win3x-playable-owner1054-20261226/`. Initial inspection and ignored patch preparation respected the active AoEI source freeze. Tracked work began only after actual prior closure and ROOT's 03:24:52 current release. The first original run followed ROOT's distinct 03:34:02 current handoff, all seven leases, published ef16f8e10 sources, the clean published `bbcd84bf` module, all 43 verified media members, and an actual realTTY durable nonce before Boot.

Fresh visible city, ordinary roads/zones/buildings, advancing simulation, original input, save/reload and normal Quit/actual finish remain unproved. No performance claim, native fixture campaign or box has been created.

### First original execution: USER.119 GetMessagePos

The original RMTOOLS DLL loaded normally, SCW created its main window class, and batch zero trapped at USER.119 `GetMessagePos` (return SCW segment 29:0x81). No startup screenshot or gameplay was reached. Actual native and leased-child joins exited 1, signal null, leaked false; the TTY transport closed after owned EOF. The corrected offline closure audit verifies eleven runtime/helper/TTY PIDs absent, all seven leases simultaneously free, 195 published source reads and 22 published-lock/SRI dependency reads, plus unchanged foreign WIP. An earlier board release announcement ran after an auditor error and was explicitly corrected; actual release followed the successful retained audit.

The narrow USER.119 bridge reuses the existing Win32 last-retrieved-message position and returns its packed screen coordinates in Win16 DX:AX. It does not sample the current cursor. [Windows 3.0 SDK GetMessagePos](https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#getmessagepos) documents this distinction. `test/test-win16-message-pos.js` uses authored NE public imports, actual PostMessage/GetMessage/PeekMessage retrieval, signed boundary coordinates, cursor movement, and Pascal stack/register/selector/MSG guards. The old published module reproduces the missing ordinal; the corrected source passes 70 calls and 15 retrievals. This is bridge evidence, not playability proof.

## Earlier Owner1052 catalog intake (superseded scope)

Owner Telegram1052 on 2026-12-26 requests the game in [this Arikalabs post](https://x.com/arikalabs/status/2136599742025175169). Matching text from two metadata services identifies the original Windows 3.x SimCity, commonly called SimCity Classic. This entry is separate from the existing SimCity 2000 demos. The exact original release remains unverified.

The corpus candidate is `simcity-classic-win3x`, local-only and manual-media pending. A search of the current local binary library found SimCity 2000 assets but no matching Classic installation or SCW executable. No executable name, binary format, version, source archive or asset hash is asserted without the original files. The catalog entry therefore has no packages or executable paths and creates no selectable app or CLI launch route.

Place an authorized original Windows 3.x installation under `test/binaries/candidates/simcity-classic-win3x/`. Before registration, identify the actual executable header and release, pin all original files and dependencies, and preserve a recovery recipe. A DOS demo, later Win32 edition or source port would be a different target.

The linked story concerns application compatibility. [Joel Spolsky's May 2000 account](https://www.joelonsoftware.com/2000/05/24/strategy-letter-ii-chicken-and-egg-problems/) attributes a freed-memory read in the Windows 3.x game to its developer and describes Windows 95 retaining that memory longer. This historical account is intake context, not an observed emulator failure or a specification for an allocator change. No special allocator mode or guest patch is justified by this intake.

Once the original media is available and the priority queue permits a game run, test ordinary startup, new-city building and simulation, original input/audio where supplied, save/load and normal Quit using the repository resource and retirement safeguards. This owner-requested catalog addition does not pre-empt P1 or authorize unrelated Win16 edge-case work. No game, emulator, browser, asset download or performance test ran for this intake.

Evidence and the delivered Telegram status receipt are retained under `scratch/runs/owner1052-corpus-intake-20261226/`.
