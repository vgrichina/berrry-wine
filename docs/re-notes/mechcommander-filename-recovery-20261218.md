# MechCommander demo filename recovery, 2026-12-18

Seventeen long filenames can be restored in the private source manifest without changing game payload bytes. The browser installer requested rightarms.pak, but the retained ZIP names that payload RIGHTA~1.PAK. An alternate [Sarna demo archive](https://www.sarna.net/files/info/programs/games/mechcommander/demo/mcdemo.rar) explicitly records the long names. Each of the 17 selected RAR members was independently decompressed and compared byte-for-byte with its corresponding ZIP member, including data CRC and SHA-256 checks. The 28,672,754 verified bytes already exist in the retained ZIP; another expanded media tree is unnecessary.

This supports original Windows 98 emulator compatibility and input recovery. Original archives, guest programs, filesystem code and live VFS state were not changed by this investigation. Integration into the installer source manifest and the normal original rerun belong to the active MechCommander task; game installation/mission progress is not claimed by this proof.

## Inputs and proof

Retain scratch/runs/mechcommander-8200-20261218/MCDEMO.zip while the local fixture uses it: 110,187,888 bytes, SHA-256 14004331be21c44a0a1d586bd0d30c708fb8280b8d0b07eea72f486f6217a519. Current acquisition recipe and actual installer evidence are in [8200](mechcommander-original-8200-20261218.md). The alternate URL is https://www.sarna.net/files/programs/games/mechcommander/demo/mcdemo.rar, observed size 103,719,731 bytes. The checks cover selected asset names and bytes; executable equivalence and complete-archive equivalence were not tested.

Raw ZIP inspection found identical central/local short names for RIGHTA~1/~2, empty comments/local extras and a 32-byte 0x000a central extra. No 0x7075 Unicode name or RIGHTARMS.PAK was present. The existing ZIP decoder therefore had no retained Unicode long-name field to recover. Evidence: scratch/runs/coordinator-mc-zip-names-20261218T1635Z/.

A bounded HTTP Range walk verified 256 RAR4 header CRCs and stopped at its own iteration bound among bundled DirectX drivers. Its catalog is partial. An earlier unsupervised attempt ended 143 with unknown cause before producing a catalog; that is retained as incomplete. The retained per-header checkpoint records provide the explicit long names and source member positions used below. No whole RAR was downloaded or assigned a whole-file hash. Header probes can include a few adjacent payload-prefix bytes; they are not zero-payload network requests.

For each selected non-solid, unsplit, unencrypted member, the verifier fetched exactly its compressed source range and constructed an explicitly derived single-member decode container: unchanged original main/file headers and compressed data, plus a generated standard END marker. The derived container is not the original whole archive. The pre-existing unar 1.10.1 decoded each member; output length/CRC passed and every output byte equaled the ZIP extraction. This goes beyond a filename or CRC-only correspondence. The final map phase retrieved 21,929,948 compressed member bytes.

Initial 7z extraction reported Unsupported Method; its failure was retained. A subsequent comparison used Buffer.equals on a Uint8Array and failed in the harness; the corrected Buffer conversion passed. Neither failed phase was counted as a payload match. Final native supervision exits 0/noLeaks; each decoder returned 0 and its PID was checked absent. Guards retained the normal 1.55 GB floor.

## Verified source-name map

Only the manifest's canonical VFS destination names should use this table. Archive member selection/URL and payload bytes remain the ZIP source on the left. Keep unverified paths unchanged and preserve generic filesystem 8.3 handling. This is a recovery map from observed names and verified bytes, with no global per-game alias rule.

| Retained ZIP member | Canonical member name observed in RAR | Bytes | SHA-256 of both decompressions |
| --- | --- | ---: | --- |
| `DATA/SOUND/MUSIC_~1.WAV` | `Data/sound/music_clan_blowup2.wav` | 431272 | `657b3e521d651ee7661567ff929a47ef7713e85279dcb72cb556fcdac12a4875` |
| `DATA/SOUND/MUSIC_~2.WAV` | `Data/sound/music_combatIIclan(loop).wav` | 970080 | `15eb29f904d1e8f6fda86aeba7559d3e08574a9cc3d23c704c37d9f4c393fe61` |
| `DATA/SOUND/MUSIC_~3.WAV` | `Data/sound/music_combat_II(loop).wav` | 969964 | `6cad2f1de8a8ec8f86f461431e441022bc0e24c322a7cc45c99bf60bebeca201` |
| `DATA/SOUND/MUSIC_~4.WAV` | `Data/sound/music_credits2.wav` | 4531884 | `a84c221ff818cebacacb340730536572ee851a5eee69a092bbcb0807bad95a2b` |
| `DATA/SOUND/MUSIC_~5.WAV` | `Data/sound/music_drumloop.wav` | 498114 | `3e942fa152cf95ef0510c666b1011de4a14d7e5edda11778b2f04c5b6ec58cb5` |
| `DATA/SOUND/MUSIC_~6.WAV` | `Data/sound/music_finslow2-1.WAV` | 2767642 | `5b1b997b8308a0b0cdf27b6363bfc19ae0c92d8ee78ee130693d8d81f48067fb` |
| `DATA/SOUND/MUSIC_~7.WAV` | `Data/sound/music_interface(loop).wav` | 1407796 | `5aefb77bc2f851dda74c9745507f16f5cd3f6c43769bf6071a91d035ab964725` |
| `DATA/SOUND/MUSIC_~8.WAV` | `Data/sound/music_is_blowup.wav` | 424400 | `d7cf106231182d2e157ce69b1ca6bd91683e1a2d21cfbc7392254d701be2ecff` |
| `DATA/SOUND/MUSIC_~9.WAV` | `Data/sound/music_is_defeat3.wav` | 2072620 | `95e7d1b67ef44c067dcf6ee6641152a24faadeaae397d36c8bd7a14f92698630` |
| `DATA/SOUND/MUSIC~10.WAV` | `Data/sound/music_is_victoria.wav` | 2584268 | `e2096489aa6ef08f9a49e4585f89ac3315fa12b8a1c2f86cf34c0dc62d56dbc5` |
| `DATA/SOUND/MUSIC~11.WAV` | `Data/sound/music_man_down2.WAV` | 515710 | `e9d23a54067fb318e7b190dbd0b4455c9fcc1ecc2eb99b0369648986c03e15d1` |
| `DATA/SOUND/MUSIC~12.WAV` | `Data/sound/music_orchcue2.WAV` | 743212 | `9ee3a65c429f7d483fe6bbab44affa33c533356bad4aa286ed84a1e3c57cc62d` |
| `DATA/SOUND/MUSIC~13.WAV` | `Data/sound/music_pageantry(loop).wav` | 880810 | `3d5a1ff6029d51be7f693a489fb67c28f301ebaa20a0e019872b8b3df8b9a66d` |
| `DATA/SOUND/SFX_AT~1.WAV` | `Data/sound/sfx_atmosFear.WAV` | 362834 | `8eddb0c12e20fef3c8774f094075913b901e077edb61a13d04390f3afcc4b179` |
| `DATA/SPRITES/LEFTAR~1.PAK` | `Data/Sprites/leftarms90.pak` | 3841239 | `0702cd96baac99a48b9db145a09292bb24bee1de146bd1b0ad94a4dad42fbcaf` |
| `DATA/SPRITES/RIGHTA~1.PAK` | `Data/Sprites/rightarms.pak` | 1584675 | `24ecfc87647cea576cfe3679f3dc12ad69ddc9d331d977c551dc31bff1014a0b` |
| `DATA/SPRITES/RIGHTA~2.PAK` | `Data/Sprites/rightarms90.pak` | 4086234 | `9bd3189e536c1f282ba20fff78ea53e74565a97479e3eb1d07b1b00e84a938ed` |

## Recovery and evidence

Machine-readable verified-map.json and verified-map.jsonl, exact source ranges/compressed hashes/file-header bytes, scripts, per-member decoder receipts and native closure are under scratch/runs/coordinator-mc-filename-recovery-20261218T1645Z/. Initial rightarms proof and preserved decoder failures are under coordinator-mc-rightarms-proof-20261218T1642Z; bounded raw RAR checkpoints are under coordinator-mc-rar-names-20261218T1640Z. These are ignored evidence, not Git artifacts. The single working derived container was replaced only after the previous decoder returned; recovery of each selected compressed stream uses its recorded URL/range/hash/header. Every verified decompressed payload remains available from the retained ZIP.

To reconstruct fixture metadata, verify the ZIP SHA above, locate each exact member on the left using lib/zip-mount, extract and check the table's byte length/SHA, then mount that provider at the corresponding right-hand canonical name under the original C:\MCSOURCE root. Preserve the normal AUTORUN/installer flow and all other source members. Actual completion still requires the owning worker's original installer/game rerun. This selected-asset comparison provides no evidence about the alternate RAR's extra DirectX files or executables.
