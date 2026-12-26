# SimCity for Windows 3.x: owner-requested corpus intake

Owner Telegram1052 on 2026-12-26 requests the game in [this Arikalabs post](https://x.com/arikalabs/status/2136599742025175169). Matching text from two metadata services identifies the original Windows 3.x SimCity, commonly called SimCity Classic. This entry is separate from the existing SimCity 2000 demos. The exact original release remains unverified.

The corpus candidate is `simcity-classic-win3x`, local-only and manual-media pending. A search of the current local binary library found SimCity 2000 assets but no matching Classic installation or SCW executable. No executable name, binary format, version, source archive or asset hash is asserted without the original files. The catalog entry therefore has no packages or executable paths and creates no selectable app or CLI launch route.

Place an authorized original Windows 3.x installation under `test/binaries/candidates/simcity-classic-win3x/`. Before registration, identify the actual executable header and release, pin all original files and dependencies, and preserve a recovery recipe. A DOS demo, later Win32 edition or source port would be a different target.

The linked story concerns application compatibility. [Joel Spolsky's May 2000 account](https://www.joelonsoftware.com/2000/05/24/strategy-letter-ii-chicken-and-egg-problems/) attributes a freed-memory read in the Windows 3.x game to its developer and describes Windows 95 retaining that memory longer. This historical account is intake context, not an observed emulator failure or a specification for an allocator change. No special allocator mode or guest patch is justified by this intake.

Once the original media is available and the priority queue permits a game run, test ordinary startup, new-city building and simulation, original input/audio where supplied, save/load and normal Quit using the repository resource and retirement safeguards. This owner-requested catalog addition does not pre-empt P1 or authorize unrelated Win16 edge-case work. No game, emulator, browser, asset download or performance test ran for this intake.

Evidence and the delivered Telegram status receipt are retained under `scratch/runs/owner1052-corpus-intake-20261226/`.
