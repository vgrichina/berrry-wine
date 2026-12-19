# Populous local manifest recovery — 2026-12-19

The missing local browser manifest reported by worker 9216 is restored. That worker correctly observed ENOENT and launched no game. The existing original executable alone did not establish the companion-file mount set.

The retained original source archive, `test/binaries/candidates/populous-the-beginning-demo/sources/POPULOUS.EXE`, has the registered 19,193,856-byte size and SHA-1 `abf9dcba52eac145ae5a893565ec0061c88b6210`. Its complete ZIP member stream was decoded in RAM. Each of the 385 extracted files was compared byte for byte with its original archive member, totaling 38,504,127 bytes. No download, installation, original media write or game execution was needed.

The unchanged `writeBrowserManifest` definition from canonical `tools/fetch-candidate-corpus.js` generated the missing `.wine-assembly-browser.json` using the canonical candidate's `browser.fileRoot` and `browser.exe`. The definition was loaded without running the fetcher's main function or post-extraction steps. It produced 384 entries: the executable is mounted separately by the registered app. Every URL, VFS path, actual file length and original file SHA-256 was checked. The current canonical CLI `getAssetFiles` resolver now succeeds with all 384 entries instead of ENOENT.

Evidence and the recovery script are in `scratch/runs/coordinator-populous-manifest-recovery-20261219T0833Z/`: `media.json`, `recovery.json`, `resolver.json`, `recover.cjs`, and final `result.json`. The script requires the target manifest to be absent, verifies the pinned archive and every local member, and regenerates only the manifest. Retain the source archive and these recipes; no temporary archive extraction tree is needed.

This repairs local fixture metadata, not an emulator behavior or a game configuration. Registry values, original assets, audio, clock, renderer, quality and installed-manifest size guards were unchanged. Worker 9224 starts a fresh ordinary first-unit gameplay attempt with this resolved prerequisite. Tutorial acceptance, unit control, normal Quit, snapshot verification, WARP and FPS are not established by this recovery.
