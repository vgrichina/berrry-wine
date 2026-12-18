# Original MechCommander demo preparation

**UNREADY for gameplay/performance. Normal installation now completes.**
The normal browser launches original AUTORUN/SETUP, passes license and default
dependency screens, copies the installed workspace, accepts restart later and
exits setup 0 after its final completion message. The 17 recovered destinations
in [verified-source-names.json](verified-source-names.json) are proved original
names with independently byte-identical ZIP payloads. All 17 installed outputs
were hashed and equal those original ZIP members. There is no filesystem alias
rule or alternate RAR asset import. The real installed session shortcut launches MECHCMDR.EXE, which stops at
its original IMAGEHLP fatal dialog: builtin-only imagehlp has no SymInitialize
export. Mission, owned-mech movement/fire, normal
game Quit, gameplay WASNAP and WARP remain unearned. No runnable benchmark or
CPU/FPS claim.

See the [current original-install investigation](../../../../re-notes/mechcommander-verified-install-8240-20261218.md),
[filename proof](../../../../re-notes/mechcommander-filename-recovery-20261218.md),
[modal input correction](../../../../re-notes/mechcommander-browser-8216-20261218.md)
and [earlier CLI result](../../../../re-notes/mechcommander-original-8200-20261218.md).
The earlier CLI bootstrap deadline is not a normal-browser capacity result.
Preparation entry:
`scratch/perf-suite/mechcommander-original-8200/mechcommander_demo/recipe.json`.

Retain unchanged `scratch/runs/mechcommander-8200-20261218/MCDEMO.zip`:
110187888 bytes, SHA-256
`14004331be21c44a0a1d586bd0d30c708fb8280b8d0b07eea72f486f6217a519`.
Recovery URL: `https://archive.org/download/MCDEMO/MCDEMO.zip`.
This third-party wrapper includes INFO.TXT; publisher byte authenticity and
public redistribution permission are not established. The proof covers only
the 17 named assets, not complete-RAR/executable/version equivalence. Do not
add extra alternate-archive files, guess further names or bypass installation.

The runtime-only app manifest mounts all 91 original ZIP providers under
C:\MCSOURCE. Every URL remains `/__mc/<exact ZIP member>`; only the 17 verified
canonical VFS destinations change. Recover the fixture from Git metadata and
the retained ZIP with this metadata-only recipe (run from repository root;
substitute a fresh task-owned output directory):

```js
const fs = require('fs'), crypto = require('crypto');
const zip = require('./lib/zip-mount');
const table = require('./docs/perf/recipes/mechcommander_demo/original-8200/verified-source-names.json');
const bytes = fs.readFileSync('scratch/runs/mechcommander-8200-20261218/MCDEMO.zip');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
if (sha(bytes) !== table.zipSHA256) throw Error('ZIP identity');
const source = zip.toSource(bytes), entries = zip.readCatalogSync(source);
zip.mountPlan(entries, {root: 'C:\\MCSOURCE', unwrap: false});
const names = new Map(table.entries.map(e => [e.zipName, e]));
if (names.size !== 17) throw Error('name census');
const files = entries.filter(e => !e.isDirectory).map(e => {
  const data = zip.extractSync(source, e), verified = names.get(e.name);
  if (verified && (data.length !== verified.bytes || sha(data) !== verified.sha256))
    throw Error('member identity: ' + e.name);
  return {url: '/__mc/' + e.name,
    vfsPath: 'C:\\MCSOURCE\\' + (verified?.canonicalName || e.name).replaceAll('/', '\\'),
    size: data.length};
});
if (files.length !== 91 || new Set(files.map(e => e.vfsPath.toLowerCase())).size !== 91)
  throw Error('destination census');
fs.mkdirSync('YOUR_FRESH_SCOPE', {recursive: true});
const app = {exe: '/__mc/AUTORUN.EXE', exeGuestPath: 'C:\\MCSOURCE\\AUTORUN.EXE',
  workingDirectory: 'C:\\MCSOURCE', files, requiredFiles: true};
// Save app metadata only; the HTTP ZIP view serves exact original members lazily.
fs.writeFileSync('YOUR_FRESH_SCOPE/app.json', JSON.stringify(app, null, 2) + '\n');
```

The fresh browser harnesses and recovery checker are under
`scratch/runs/mechcommander-verified-install-8240-20261218/`.
Use canonical Git source reads excluding foreign WIP, a verified module,
fresh directories/endpoints, finite native supervision, two weighted slots
for installer parent/child, >=2.5 GiB available RAM and the ordinary
1550000000-byte disk guard. HTTP no-store and a 1 MiB browser disk cache limit
avoid redundant disk copies. Do not edit DESKTOP_APPS or public assets.

The actual installed-prefix census before final setup acknowledgement was
76 files / 119984062 bytes: 73 exact source files and three original installer
generated/modified files (DEISL1.ISU, PREFS.CFG, SYSTEM.CFG). Preserve the real
installed session and launch its created .lnk through the ordinary UI. The
first successful-install harness closed on setup's natural exit before game
launch. A fresh scope kept the shell alive and launched the actual installed
icon, reaching the original IMAGEHLP fatal dialog. The production-source
loader probe confirms the missing builtin SymInitialize export while the
unchanged original DLL exports it. Native cleanup required forced retirement
for the stopped game worker; it is not normal game Quit.

Earn actual mission input and normal game Quit before saving/verifying a
gameplay snapshot or capturing fixed WARP work. Final CPU comparisons require
a quiet benchmark box. None was created: box ID/state/expiry/stop receipt null.
