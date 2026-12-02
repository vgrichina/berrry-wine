# Browser dependency recovery — 2026-12-02

Restored declared Puppeteer **25.7.0** and its exact locked dependency closure
for maintained browser gameplay tooling. This is environment recovery only;
no browser server, browser session, emulator or game was started.

Run evidence: `scratch/runs/20261202-browser-dependency-recovery/`.
`baseline.json` records the initial Git revision and relevant file hashes;
`dependency-sizes.json`, `projection.json`, npm logs and guard records retain
the installation evidence. No source changes were necessary.

## Resolution command and browser

From `/home/user/wine-assembly`, use the existing compatible Node explicitly:

```sh
CHROME=/usr/bin/google-chrome /home/user/.nvm/versions/node/v24.18.1/bin/node tools/web-input-probe.js <authorized probe arguments>
```

This command is a future gameplay recipe, **not an execution in this task**.
The probe defaults to a macOS browser path unless `CHROME` is supplied.
The existing Linux browser resolves to `/opt/google/chrome/google-chrome` and
reports `Google Chrome 151.0.7922.108 stable`. The default shell's Node
20.20.2 is below Puppeteer's `>=22.12.0` requirement. Existing Node 24.18.1
successfully loads Puppeteer via `createRequire` anchored at
`tools/web-input-probe.js`; version, `launch` and `connect` checks pass.
No global Node symlink or shell configuration was changed.

## Exact recovery recipe

1. Inspect `node_modules`, npm cache, browser executables and free `/home`
   bytes. Initially only `pngjs` existed, and no Puppeteer cache/browser
   download existed in the inspected user cache. Preserve all existing files.
2. Derive a task-local package manifest and lock from the repository lock:
   start at `node_modules/puppeteer`, resolve each dependency using Node's
   nearest ancestor `node_modules` rules, and retain every selected package's
   exact version, resolved tarball and integrity. Include nested
   `cliui/node_modules/string-width` and `wrap-ansi/node_modules/string-width`
   7.2.0 plus root `emoji-regex` 10.6.0. The final closure is 27 entries,
   within 25 new root package directories. Root `string-width` is 8.2.2.
   The retained `env/package.json` and `env/package-lock.json` are the exact
   generated inputs and are not the repository manifests.
3. Before installing, obtain registry `dist.unpackedSize` and file counts;
   obtain compressed sizes with one-byte HTTP range responses. The corrected
   closure totals 24,250,338 unpacked bytes, 3,399,699 compressed bytes and
   2,250 files. Projection including block slack and 9 MB overhead:
   **45,866,037 bytes**. Refuse above 60,000,000 newly retained bytes or if
   projected free `/home` would fall below 1,560,000,000 bytes.
4. Run `node scratch/runs/20261202-browser-dependency-recovery/install.cjs`.
   This invokes the existing Node 24 npm CLI with these exact arguments
   (absolute task run paths are used by the script):

   ```sh
   PUPPETEER_SKIP_DOWNLOAD=true /home/user/.nvm/versions/node/v24.18.1/bin/node /home/user/.nvm/versions/node/v24.18.1/lib/node_modules/npm/bin/npm-cli.js ci --prefix="$RUN/env" --cache="$RUN/cache" --ignore-scripts --omit=optional --legacy-peer-deps --no-audit --no-fund --bin-links=false
   ```

   Here `RUN` is the absolute run directory above; `TMPDIR` is `$RUN/tmp`.
   The script bounds npm to 120 seconds. Independent processes check free
   space at 1.56 GB and the absolute 1.5 GB floor every 250 ms; the first also
   checks retained run bytes against the 60 MB cap. Neither guard fired.
   Installation completed with exit 0, adding 27 packages. Install scripts
   were disabled, so Chromium was not downloaded.
5. Verify all 27 installed versions against the source lock, refuse if any
   target already exists, then rename each of the 25 root package directories
   from the task prefix into repository `node_modules`. Nested packages move
   with their parent. Do not copy or replace existing `pngjs`, create CLI bin
   links, or copy npm's hidden lock into repository `node_modules`.
6. With Node 24, call `createRequire` for the maintained probe and load
   `puppeteer`, checking version 25.7.0 and callable `launch`/`connect`.
   Check `CHROME` exists and run only its `--version`. Confirm recorded hashes
   of repository package/lock, probe and pre-existing `pngjs/package.json`.

The first task-local lock construction omitted nested dependencies. npm ci
rejected that input before installing packages; `initial-*` evidence preserves
the failure. The corrected closure above passed. This was an ordinary npm
lock validation error, not an automatic review rejection. No broad repository
npm install, cache deletion, pre-existing dependency removal or foreign WIP
change occurred. Task-local npm cache remains within the retention cap and
contains no unique source input requiring a separate archive.

## Remaining gates

Dependency resolution and loading pass; Chrome executable/version checks pass.
Browser launch compatibility, browser gameplay movement/combat, audio and all
game readiness gates remain **unverified**. No closed endpoint was contacted.
No screenshots, media, capsules, snapshots, WARP, performance measurements or
test boxes were created. Box ID/state/expiry/create/delete/stop receipt are
all null. No code change means no code build was required for this docs-only
publication. The active browser worker received the resolution on messageboard.
