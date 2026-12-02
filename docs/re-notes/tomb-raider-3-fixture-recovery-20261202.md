# Tomb Raider III original demo fixture verification — 2026-12-02

T-12552c6e / TierB3D, registered app `tomb_raider_3_demo`, nonpublic fixture only.
All ten registered original files were already local: **12,351,820 bytes**.
No downloads, fixture writes, guest execution, emulator tests or builds occurred.
All ten files compare byte-for-byte with a fresh static extraction of the original
locally retained installer. This establishes fixture readiness only; gameplay,
rendering, input and performance were not assessed.

## Provenance and exact source

Read the current AGENTS/CLAUDE, agent workflow, original game notes, candidate
provenance, SOURCES, production registry and fetch tool. Original record:
`test/binaries/candidates/tomb-raider-3-demo/provenance.json`, retrieved 2026-09-29.
Recorded source page: https://www.tombraiderchronicles.com/tr3/demo.html
Recorded download: https://dl.tombraiderchronicles.com/content/demos/tr3_demo_01.exe

The existing `test/binaries/candidates/tomb-raider-3-demo/tr3_demo_01.exe`
is **7,777,792 bytes**, SHA-256
`7287cb147a3f8e08f743bc2e465202d2ba5319f3cc9b88bf5d868330f28c2dcf`.
The retained original source record and archive agree. No current network
availability or independent publisher signature claim is made. Original proprietary
demo, retained in the ignored local corpus; no redistribution permission inferred.

Extraction uses existing `7z` on the WinZip SFX, followed by existing
`unshield -O` on `installer/data1.cab`. Neither installer nor game executes.
The extracted original EXE also matches the separately recorded 920,064-byte
full SHA-256 below. Companion hashes are newly measured receipts anchored to the
recorded full archive hash, not previously recorded independent companion pins.

## All registered bytes

Paths below are relative to
`test/binaries/candidates/tomb-raider-3-demo/extracted/Program_Executable_Files/`.
The nine companions preserve their production `c:\pix\...` and `c:\data\...`
mounts; no registry changes were needed.

| File | Bytes | SHA-256 |
|---|---:|---|
| `tomb3.exe` | 920064 | `8c7b25460f62c180ae675c2696ac66c8f97948a16458d0598ba72794ddcc7814` |
| `pix/Title.bmp` | 921656 | `fe4e06e701f39a13e9158d0b48881360494449df18e6d434d2ea91ef8567857a` |
| `pix/legal.bmp` | 921656 | `bc8ddefe6392df1e2d40d2f7d5fea138c244cf1f15bbe2f49f3e2706553eaf81` |
| `pix/release.bmp` | 921654 | `36e10d335d4614d23662002e5524387a4c429a4a61e3c2362e23fce0265e2f3a` |
| `pix/INDIA.BMP` | 921656 | `5dca8fcbc1c7bc1d7f76aba3d7c73fb5f68a72031e38fe609985317250ab6e4b` |
| `data/jungle.DEM` | 23388 | `d6195231a6ab2989ed0e34404b25e8839fff51f73fcf97a873cdf6e80dc70daf` |
| `data/JUNGLE.TR2` | 3369089 | `3cb7d0dee0109341212c059c28fb40c5195f2d360863eac38ffc41f542cae376` |
| `data/MAIN.SFX` | 3071506 | `c9e1ae9f5770b2e2569b7e119cc997dc7f2e2efec8e55e91527cf49761176e4e` |
| `data/TITLE.TR2` | 1278714 | `1601127572b008d58f8f23813abc6a2c5cb91959658ff7a91aac0278b266b0b0` |
| `data/tombPC.dat` | 2437 | `67638fada29060a1a50ecfb70d18fbefb82985b25c7b60c3c7b51dc418f8c4a8` |

## Rerunnable commands and tool gap

From the checkout root, the existing production command is:

```sh
node tools/fetch-fixture.js tomb_raider_3_demo --status
```

It returns `local-complete` here, but explicitly checks presence/recorded sizes
only, not these hashes. Its provenance field points to the candidate manifest;
this game's actual source sidecar is not consumed by that tool.

Exact task acquisition/verification command, retained as JavaScript evidence:

```sh
node scratch/runs/20261202-tomb-raider-3-fixture-recovery/recover.cjs
sha256sum -c scratch/runs/20261202-tomb-raider-3-fixture-recovery/registered.sha256
```

The command requires the local original installer; it validates full archive and
EXE pins before comparing all registered bytes. It extracts into a task-owned disk
stage and removes that duplicate stage afterward. Existing payload files must match
exactly and are never overwritten. Only the four explicitly owned possible missing
paths (EXE, Title/legal/release BMP) can be recovered with exclusive writes; broader
future recovery needs corresponding ownership and an expanded command. On this run
all ten were present and zero were written. Obtain ownership before any later recovery.

For an absent archive on another checkout, the original recorded acquisition recipe
is to download the exact URL above once, check its full size/SHA-256 before extraction,
then run `7z x -y -oinstaller tr3_demo_01.exe` and
`unshield -O -d extracted x installer/data1.cab` in an owned temporary directory.
Publish only missing registered files after exact validation; never execute the SFX.
No network acquisition was necessary or tested here.

Precise tool gap: `tools/fetch-fixture.js` only implements `cave_story` and
`elasto_mania` direct ZIP recipes. This registered TR3 path has no candidate manifest
package mapping; when absent it reports `missing-provenance` despite the retained
source sidecar. It also lacks static WinZip SFX + old-compression InstallShield
extraction and exact installed-file verification. No tool source was edited.
Smallest compile-free reproducer (no file removal or network):

```sh
node scratch/runs/20261202-tomb-raider-3-fixture-recovery/fetch-gap.cjs
```

It supplies a nonexistent local root to the pure planner and retains the actual
registry/manifest/SOURCES inputs. Expected: ten missing paths,
`missing-provenance`, `No candidate package mapping for registered paths`.

## Evidence and limits

Evidence: `scratch/runs/20261202-tomb-raider-3-fixture-recovery/`.
`initial-files.json` proves all ten existed before extraction; `rerun.json`,
`registered.sha256`, `sha-check.log` and `extraction.log` retain original-byte
comparison and static-tool receipts. `inputs.json` pins the inspected source files
and Git commit; `relevant-registry.diff` preserves foreign registry WIP read-only.
The owned Markdown patch and publication receipts accompany `result.json` written last.
No binary diff exists because no fixture bytes changed. Media were referenced by
path and full SHA, never copied into evidence or Git. Free /home stayed above 1.5 GB.

The early file-search listing omitted ignored extensions, causing an incorrect
intermediate claim of four missing files. Direct preflight and original timestamps
corrected it before any fixture write; `initial-files.json` is authoritative.

Frozen historically rejected GetCaps WIP was neither built, executed, removed,
recovered nor retried. Foreign WIP was preserved. No CPU benchmark, box, worker,
Wine, Python, /dev/shm or deployment. Box ID/state/expiry/stop receipt: all null.
