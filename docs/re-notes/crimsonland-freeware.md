# Crimsonland: original 2002 Windows freeware intake

Owner Telegram1050, 2026-12-22. This is compatibility intake for the original
Windows games, separate from the later `crimsonland` / `reflexive-crimsonland`
entry described in [crimsonland.md](crimsonland.md). That entry and the shared
registry/corpus/deployment files were not edited by this task. Its media files
were absent on this box (empty directories remain), rather than changed or
replaced. No modern port,
rebuilt executable, Python, original-binary modification or guest execution
was used.

**Result:** all three historical Windows packages are available and verified
locally. Package provenance is corroborated by the preservation project's
archive and binary pins; a chain to an unchanged **publisher distribution
package** remains unproved. Keep every package and extracted asset local-only.
Native/gameplay/audio/input/Quit compatibility and registration remain untested.

## Sources and their limits

- [Owner's linked post](https://x.com/banteg/status/2135231430707884074)
  was confirmed by the public `publish.twitter.com/oembed` response, retained
  in the evidence. It identifies the three early freeware versions; playing
  the rebuilt browser versions is not emulator evidence.
- The preservation project's primary build index is
  [decomp/builds.json at 807a1347e75cb13d5a6b861b86f1fe02a8bc05cd](https://github.com/banteg/crimson/blob/807a1347e75cb13d5a6b861b86f1fe02a8bc05cd/decomp/builds.json).
  Its exact bytes have SHA-256
  `0103671b11d7034f1321cbb6ccc5c4254f1e23f7d5ac98a8b6f7874fcfbf229c`.
  Its three archive pins and six EXE/Grim image pins all match this intake.
- Its [historical-site manifest](https://github.com/banteg/crimson/blob/807a1347e75cb13d5a6b861b86f1fe02a8bc05cd/analysis/historical/koti-mbnet-crimsonland/manifest.json)
  identifies ordinary original-Windows-package downloads at
  `https://paq.crimson.banteg.xyz/freeware/crimsonland_vVERSION.zip`.
  All three URLs returned HTTP 200 and the exact sizes/hashes below. These
  downloads were hashed as streams; duplicate archives were not retained.
  This is a preservation mirror, not a publisher-operated original source.
- The [Phoenix post, dated 2012-04-16](https://phoenix.ee/old-crimsonland-1-02-1-3-0-1-4-0/)
  links the same three filenames under `/download/cl/`. Downloads from the
  HTTPS **apex** host match the preservation mirror byte for byte. The linked
  `www.phoenix.ee` HTTPS spelling fails certificate hostname verification;
  use `phoenix.ee`, keeping normal TLS verification enabled.
- A directly retrieved [2002-06-15 capture of the author's site](https://web.archive.org/web/20020615144308id_/http://koti.mbnet.fi/temper/crimsonland/)
  credits temper / 10tons and links version 1.2.2 packages. It corroborates
  the historical site and engine, but does not authenticate these three ZIPs.
  Bounded Wayback CDX queries for successful `application/zip` captures under
  the author and `crimsonland.10tons.org` hosts returned empty arrays. These
  limited queries do not establish that no original package survives.

The ZIP roots and some saved-state timestamps date to 2012; 1.0.2's EXE ZIP
timestamp dates to 2008 while its internal PE timestamp dates to 2002. Thus the
archives must not be described as certified pristine publisher ZIPs. Nothing
in this intake rewrote their bytes. The exact upstream hashes establish which
preserved game images were obtained, not an authenticated publisher chain.

## Exact packages and inventory

| Version | ZIP filename | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| 1.0.2 | `crimsonland_v1.0.2.zip` | 2,308,947 | `e9c1fc02e00c3b070f173ca54df98f6e549aa407204478b0c949cc21b40689e0` |
| 1.3.0 | `crimsonland_v1.3.0.zip` | 9,852,180 | `82153fe1c023945161c8bafb961856f992e469269e5023031f7cc9467a04c426` |
| 1.4.0 | `crimsonland_v1.4.0.zip` | 7,860,441 | `fc8f786a0553b9807d2a4d247e4932280cc57ffd18dfea6c859b542fed38acfb` |

All members are beneath `crimsonland_vVERSION/`. ZIP counts include directory
entries; ordinary-file counts exclude them. Full per-member names, sizes,
SHA-256, PE timestamps and import inventories are in the run's `inventory.json`.

| Version | ZIP entries / files | Expanded bytes | Included data |
| --- | ---: | ---: | --- |
| 1.0.2 | 27 / 25 | 3,567,977 | `crimson.exe`, `grim.dll`, `fmod.dll`, `crimson.paq`, `career.top`, 20 WAVs; no readme |
| 1.3.0 | 42 / 39 | 11,535,087 | EXE/Grim/FMOD, two PAQs, seven levels, config, readme, 22 WAVs and three MP3s |
| 1.4.0 | 14 / 12 | 9,165,587 | EXE/Grim/`SFX.dll`, two PAQs, three MP3s, readme, autoexec, config and console log |

| Version / image | Bytes | SHA-256 |
| --- | ---: | --- |
| 1.0.2 `crimson.exe` | 143,360 | `7f7ccf19ef028570c73c4478562a23d57c54c91e7335e88c373d092e9faa07fe` |
| 1.0.2 `grim.dll` | 540,672 | `e068f330ea4e9f1a060d99a9c8f53d77f4b89e7dd187d6858cdc6c6d1fbb4e10` |
| 1.3.0 `crimson.exe` | 200,704 | `5c56641e7205631f4ea87394d8cbfd87bfc88f8211d199d439eae0a5ca6ad4d8` |
| 1.3.0 `grim.dll` | 552,960 | `4ce04684bf7f989e5c3d0b4dbd72507ce4e1ee9a384ae1c9bdcb06b405e7c241` |
| 1.4.0 `crimson.exe` | 229,376 | `0e4d5f62b34c7c62d5b7bb1f6a774d54e91c68a0c898d53cabead1f5f151eb8b` |
| 1.4.0 `grim.dll` | 544,768 | `5a98d52ad7c814986c06978e8ed8bc25ad263cb0b4a6d3487af503373a46b6fb` |

The EXEs contain `v 1.0.2`, `v1.3.0` and `v1.4.0` respectively. Their PE
link timestamps are 2002-05-06, 2002-07-11 and 2002-09-15 UTC. The latter two
readmes identify 1.3.0 / 11.07.2002 and 1.4.0 / 16.09.2002. Treat link timestamps
as binary metadata, not proof of publication dates. Notably, 1.3.0's Grim
timestamp reads 2001-07-09; retain that fact rather than correcting the binary.

All nine EXE/DLL images are i386 PE32. Each Grim imports D3D8 and DirectInput8.
The first two releases bundle FMOD; 1.4.0 bundles `SFX.dll`, which imports
DirectSound/WinMM. A later registration must preserve complete per-version
trees and DLL identity, not reuse the later Reflexive release's DLL/assets.
These are static dependencies, not demonstrated runtime API requirements.

## Bundled terms and public-asset decision

The 1.3.0 readme section 7 and 1.4.0 section 5 each identify the game as freeware,
permit distribution conditional on preserving the original package form
available at `http://crimsonland.10tons.org`, and disclaim damage liability.
Both credit temper / 10tons entertainment, 2002. This is a concrete conditional
distribution permission, not an unconditional grant for loose web assets.

The mirror ZIP wrappers and saved state prevent assuming that their package
form satisfies that condition. Version 1.0.2 contains no separate readme,
license or disclaimer member; the later versions' terms are not automatically
applied to it. No separate asset redistribution grant was found in these
packages. The modern project's statement about permission for Classic assets
does not grant this emulator permission to republish these Windows packages
or extracted early-release assets.

**All assets remain excluded from public intake.** They are under the new,
ignored `test/binaries/candidates/crimsonland-freeware/` path, have no app or
candidate-manifest registration and no deployment allowlist entry. A read-only
call to the existing `desktopAssetPaths()` returned zero paths for this intake;
deployment was not invoked. That check uses the preserved peer WIP deployment
source, whose hash is recorded; it is not a claim that peer WIP was published.
Before any future public integration, establish the applicable permission and
review the deployment closure again. Local extraction does not establish a
right to publish extracted assets.

Missing source for a public-package decision: a verifiable original publisher
archive for each version, including 1.0.2's applicable release terms, or an
explicit rights-holder clarification covering the intended distribution.
There is **no missing-download blocker for local compatibility investigation**.

## Reproducible ordinary intake

Use a fresh task-owned directory under `scratch/runs/` for the downloads.
Run the following there; use the repository's absolute path for extraction.
The three `paq.crimson.banteg.xyz/freeware/` URLs are interchangeable sources
for these exact ZIPs, as verified above.

```sh
curl --fail --location --max-time 90 --max-filesize 12000000 --output crimsonland_v1.0.2.zip https://phoenix.ee/download/cl/crimsonland_v1.0.2.zip
curl --fail --location --max-time 90 --max-filesize 12000000 --output crimsonland_v1.3.0.zip https://phoenix.ee/download/cl/crimsonland_v1.3.0.zip
curl --fail --location --max-time 90 --max-filesize 12000000 --output crimsonland_v1.4.0.zip https://phoenix.ee/download/cl/crimsonland_v1.4.0.zip
sha256sum --check <<'SHA'
e9c1fc02e00c3b070f173ca54df98f6e549aa407204478b0c949cc21b40689e0  crimsonland_v1.0.2.zip
82153fe1c023945161c8bafb961856f992e469269e5023031f7cc9467a04c426  crimsonland_v1.3.0.zip
fc8f786a0553b9807d2a4d247e4932280cc57ffd18dfea6c859b542fed38acfb  crimsonland_v1.4.0.zip
SHA
```

Proceed only after all three hashes pass and sizes match the table. These
specific verified archives contain no traversal or absolute member paths.
Check archive CRCs, then extract to an absent, task-owned destination; do not
overwrite an existing fixture. For example, for a new checkout:

```sh
unzip -t crimsonland_v1.0.2.zip
unzip -t crimsonland_v1.3.0.zip
unzip -t crimsonland_v1.4.0.zip
test ! -e /home/user/wine-assembly/test/binaries/candidates/crimsonland-freeware
```

After the absence check succeeds, create that directory and extract all three
ZIPs with `unzip -n ZIP -d /home/user/wine-assembly/test/binaries/candidates/crimsonland-freeware`.
The distinct root names keep the versions separate. Retain the original ZIPs;
do not reconstruct or relabel them as publisher packages. Inspect the bundled
readmes in their original trees. No installer, registration step or binary
conversion is required for extraction.

This task already performed that intake: 76 files, 24,268,651 expanded bytes.
For recovery, rerun the download/hash/CRC recipe, then compare installed file
sizes and SHA-256 against the retained `inventory.json`. The run-specific
`intake.cjs` records the performed extraction, PE inventory, upstream pin and
mirror checks; its exclusive writes deliberately refuse existing files.
It is evidence tooling rather than a new tracked preparation API or test.

## Validation and continuation boundary

Evidence: `scratch/runs/OWNER1050-crimsonland-freeware-20261222/`.
All three archive size/SHA/CRC checks, all 76 installed-file hash comparisons,
six upstream image pins, three primary-mirror stream comparisons and five
path-rejection controls passed. Shared dirty-file fingerprints were retained:
31 stayed unchanged; the coordinator independently published a Rome-note
append in `626edec72`, which was recorded without overwriting it. The later
release's media files were absent at intake. No fixture, save or
config was edited after extraction; mirror-supplied state remains visible.

This is documentation and ignored media/evidence only. No tracked code or
standalone regression test was added, and no existing code WIP was adopted.
Full build and native/game runs were not started: measured free home space
was below this task's 8,589,934,592-byte admission guard. No cleanup or guard
change was attempted. Later work needs admitted disk headroom, dedicated local
registration/preparation checks and a fresh original-game compatibility run;
none of this note establishes playability, sound, input, Quit or performance.
No workers or boxes were created; box ID/state/expiry/stop receipt are null.
