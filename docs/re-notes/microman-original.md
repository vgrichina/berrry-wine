# The Adventures of MicroMan — Adventure 1: Crazy Computers, original v1.0

Brian L. Goble, copyright 1993. This is the original unregistered Windows
3.1 shareware, a Win16 NE executable targeting Windows 3.10, not a DOS game.
The original About resource identifies v1.0. No original runtime has been
executed by tasks 10376, 10384 or this registry task 10536. A prepared entry
does not establish startup, rendering, gameplay, input or natural Quit.
Inspection serves Wine Assembly emulator compatibility only.

## Source, terms and exact inventory

Recovery URL: <https://archive.org/download/micro1_201911/micro1.zip>.
The 255617-byte archive has SHA-256
`8bb75b62f44599b63f8d1510af6cb840dbefd7f7cd633e30eec6e4f5dbd24a24`.
Its nine members total 826231 bytes. Modern archive chain of custody is
**UNKNOWN**: this identifies the recovered bytes, not an authenticated
1993 publisher-to-mirror chain. Do not equate catalogue freeware/earlier-demo
descriptions with the terms in these files or with another MicroMan edition.

Original README.TXT (2819 bytes), MICRO1.TXT (11002) and REGISTER.TXT (1820)
identify the unregistered shareware and require registration after the
evaluation period. The text omits the unit after 30; the original dialog
explicitly says days. Registration was historically US $25. Redistribution
requires all files unchanged; the author requests distributor notification.
This is neither freeware nor a source-code grant. The discussion of WAP
availability asks interested developers to contact the author; its code
examples and README reference to source availability grant no source rights.
No registration bypass or executable patch is part of this preparation.

| Original name (exact case) | Bytes | CRC32 | SHA-256 |
|---|---:|---|---|
| MICRO1.EXE | 388096 | 145e6cf7 | 4755e34c693a01c56621f3db259c54605148e08a58c6275fdf28f0520ee0584a |
| MICRO1.IMG | 252124 | 100dfa1a | 402169d5762673e1c481383a86dd5def862f7b8e1eb1ac8e6ccba9dce6531753 |
| MICRO1.PG1 | 15826 | f623a63f | 05a56493b871fe7fc56851c288d9e30379b23828e29b1ea48cc555515e25d6a8 |
| MICRO1.PG2 | 53100 | 08e154d1 | cfc9ca3ef4d087e69b11f5d9f3f5bacaaedee9c0b2a4a0a85c8bcd185504f386 |
| MICRO1.RMP | 69126 | cd381605 | a72932afa070b2ae888d9e3a7c8be84e7dccb085849a5b8843cc0228abaf71b1 |
| MICRO1.TXT | 11002 | 24a636fb | 4975f3f87338066b5999e1ec876909665e83f022b43713fd4df9a621e8ec0828 |
| MICRO1.WAV | 32318 | 3148eefd | f701211c9356770a35819e013273535973a023418e7b53c6be2230a6182a169b |
| README.TXT | 2819 | 0dba2dc0 | 7a88717de19d9c6614f19e78763a54ff8a48a43c4d3858cfac1712bdcceaa0bc |
| REGISTER.TXT | 1820 | 2afb5914 | 43ab0fbf0ade0a198565e0b5b6a3a00d69dc7f588516148afe0c4288def04eee |

Tasks 10376 and 10384 verified all nine CRCs and member hashes in RAM. Task
10536 reacquired the exact URL on 2026-12-20 at 09:31 UTC (HTTP 200, redirect
to `https://dn710601.ca.archive.org/0/items/micro1_201911/micro1.zip`). Using
maintained `lib/zip-mount.js`, it verified archive length/SHA, every member's
length/CRC/SHA, exact registry closure and byte equality of all three original
text files with 10376. No archive or member was written to disk. Exact pins,
verification output and original text remain in those task session outputs.

Other inspected mirrors are not interchangeable recovery inputs: the
classicdosgames.com ZIP is 295363 bytes, SHA-256
`633e7a10e362ba72ab63467d0c772fe249f3685174686f95da167c6a124e4f4f`;
its method-6 members were not inflated/compared byte-for-byte. The
295654-byte Andrew Turnbull ZIP adds FILE_ID.DIZ and shares their compressed
payload hashes. Matching CRCs alone do not prove member identity.

## Authoritative installation and recovery

Both README and MICRO1.TXT explicitly instruct copying **all files** from
the decompressed archive into any directory, then running the full pathname
of MICRO1.EXE through Program Manager's File > Run, or double-clicking it
in File Manager. There is no setup executable in this distribution. WAP.OBJ
is described as linked into the application; do not invent a WAP.DLL.
README says settings are saved in MICRO1.INI; that file is not an archive
member and must not be supplied as a guessed prerequisite or configuration.

Only after material disk headroom exists, download the pinned ZIP to an
owned temporary path, compare its exact length and SHA-256 above, and run
the following from the repository root. This verifies every member before
creating the fresh install directory. It refuses to overwrite a directory.
The ZIP itself may be removed after successful verification; the URL and
archive/member pins above are the recovery recipe.

```sh
curl --fail --location --max-time 60 \
  https://archive.org/download/micro1_201911/micro1.zip \
  --output /tmp/microman-original-10536.zip
node - /tmp/microman-original-10536.zip <<'JS'
const fs = require('fs'), assert = require('assert'), crypto = require('crypto');
const zip = require('./lib/zip-mount');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const archive = fs.readFileSync(process.argv[2]);
assert.strictEqual(archive.length, 255617);
assert.strictEqual(sha(archive),
  '8bb75b62f44599b63f8d1510af6cb840dbefd7f7cd633e30eec6e4f5dbd24a24');
const text = fs.readFileSync('docs/re-notes/microman-original.md', 'utf8');
const pins = [...text.matchAll(/^\| ([A-Z0-9.]+) \| (\d+) \| ([a-f0-9]{8}) \| ([a-f0-9]{64}) \|$/gm)];
assert.strictEqual(pins.length, 9);
const source = zip.toSource(archive), entries = zip.readCatalogSync(source);
assert.deepStrictEqual(entries.map(e => e.name).sort(), pins.map(p => p[1]).sort());
const files = pins.map(([, name, size, crc, digest]) => {
  const data = Buffer.from(zip.extractSync(source, entries.find(e => e.name === name)));
  assert.strictEqual(data.length, Number(size));
  assert.strictEqual(zip.crc32(data).toString(16).padStart(8, '0'), crc);
  assert.strictEqual(sha(data), digest);
  return { name, data };
});
const dest = 'test/binaries/shareware/microman-original-10';
assert(!fs.existsSync(dest), 'fresh destination required; preserve existing media');
const disk = fs.statfsSync('test/binaries', { bigint: true });
const needed = 1500000000n + 826231n + 1048576n;
assert(disk.bavail * disk.bsize > needed, 'insufficient disk headroom');
fs.mkdirSync(dest, { recursive: true });
for (const { name, data } of files) fs.writeFileSync(dest + '/' + name, data, { flag: 'wx' });
console.log('Recovered exact nine original members; no runtime qualification');
JS
```

Do not run the download below the floor: reserve headroom for the archive
and bounded output beforehand. The script's one extraction check does not
reserve capacity against other writers. The recovery command was not run
to disk in task 10536. For an existing installation, verify all nine pins
without overwriting it.

The registry ID is `microman_original_shareware` in `lib/apps.js`, local only.
Host directory: `binaries/shareware/microman-original-10/` (the repository's
`binaries` symlink resolves into `test/binaries`). Guest EXE:
`C:\MICRO1\MICRO1.EXE`; working directory and all eight companions:
`C:\MICRO1`. These explicit mappings keep both hosts consistent. All
companions are required and the maintained NE loading policy keeps them
resident. No desktop publication, runtime overrides or configuration seeds
are added.

## Dependencies and runtime boundary

Released sourcework 10384 inspected the original NE headers, imports and
resources only: three segments, 37 resources, 111 ordinal-import relocations
covering 90 distinct imported symbols. Static module references are KERNEL,
USER, GDI and MMSYSTEM (maintained module IDs 1, 2, 3 and 7). It found no
named-import relocation, static companion DLL or OSFIXUP requirement. These
are emulated Windows system APIs, not four missing files to download. The
author requires Windows 3.1; no fake OS version is selected. Unknown dynamic
dependencies and actual startup reachability remain **UNKNOWN** until an
original run. The nine-file manifest proves distribution closure only.

At 10384, GDI.374 GetSystemPaletteUse and KERNEL.1 FatalExit had no production
dispatch case. GDI.374 is now implemented in uncommitted shared WIP with its
public ABI proof; this registry task adopts no runtime source. FatalExit's
real Windows VM oracle remains pending. Neither static import proves that
MicroMan actually calls it on startup. Preserve those existing proofs and
pending oracle; do not repeat the request or invent a return stub.

Once media, a built module and supervised-run headroom are available, the
ordinary **unexecuted** CLI preparation is:

```sh
node test/run.js --app=microman_original_shareware --vfs-include='*' \
  --control-stdin --frozen --trace-win16 --trace-input --max-seconds=60
```

A future original run still needs `tools/native-supervise.cjs`, a finite
cleanup deadline and an emulator slot. No listening endpoint is needed.
Observe actual startup dialogs before acting. Original menu resources say
Game > New (505, Ctrl+N, character accelerator 0x0e), despite the text's File
> New wording. Game > Exit is 510 (Ctrl+X, 0x18). Source controls are arrows,
Space (hold longer for a higher jump), Insert to fire, NumLock off and F1
quick reference. These are instructions, not tested input/rendering claims.
No movement, jump, enemy consequence or natural Quit has been observed.

## Task 10536 validation and publication

The task explicitly adopted the entire released Rome five-file group before
editing `lib/apps.js`. Rome's original DOS promotional-slideshow descriptors,
33-file closure, truthful local label and prior review are unchanged. Only
the new MicroMan descriptor changes the apps producer; its separately dated
review anchors the existing Rome output. No peer reviews or census rules are
changed. `test/test-microman-app-spec.js` is self-contained and reads no media
or run artifacts. It checks identity, exact names/sizes/guest paths, required
companions, one registration, eager policy and no guessed runtime options.

Node 24.22.1 focused checks pass: the new spec; existing DOS desktop spec
(32 entries); app-file policy; callback census (497 unchanged boundaries),
its mutation regression and anchored review-chain regression; protected
closure contract; test-tier completeness (3847 files, new spec in unit);
no-Python/scratch-dependency gates, syntax and scoped whitespace. Reversing
only the MicroMan addition gives the exact released Rome apps producer hash
`400a98506c64557d0dfe156440f120bc5208a463057661ddd84062297432dbf0`.
The documented recovery script parses and its nine-row table matches the
registry inventory. Six RAM mutations (missing companion, host case, guest
directory, length, optional files and guessed DLL) are caught at their
intended assertions after an unchanged positive control. Omitting only the
new review reproduces the apps producer diagnostic; a stale predecessor is
refused. An initial diagnostic mutation harness used a separate JS realm,
causing prototype mismatch before the intended assertions; those results
receive no credit. The corrected same-realm harness passes its positive
control and all six intended negatives. No tracked assertion was weakened.

Known disk state is below the 1.5 GB floor. No capacity poll, cleanup, full
build, original runtime, media extraction, commit, pull or push was attempted.
All changes remain **uncommitted WIP** against
`aec78a900e4a098c8d1aff74d17742e124d7c2e9`. Required Node 24
`WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash tools/build.sh`
and publication are **UNRUN**. Before any code commit, run that build and
focused checks on current main, commit only explicit owned paths, then
immediately strict-SSH pull (`--no-rebase --no-edit`) and push if safe.

The conditional run directory
`scratch/runs/microman-original-registry-10536-20261220/` and its result.json
are not allocated below the floor. Session tool output is the evidence for
RAM verification and exact owned patches. All unrelated WIP, originals,
holds, donors, recovery material and pending Windows oracles are preserved.
No workers, boxes, Wine or deployment were used. Box ID/state/expiry/stop
receipt are null.

Telegram's send API accepted completion message 6897; owner read status is
unknown. Ownership is released at task stop.
