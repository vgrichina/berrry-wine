#!/usr/bin/env node
'use strict';

// Bounded recovery: recorded ZIPs only, no installers, subprocesses or webpage
// discovery. SHA-1-only historical records remain labelled SHA-1-only; the
// computed SHA-256 receipt is never promoted into a recorded provenance pin.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const http = require('node:http');
const https = require('node:https');
const { validateLocalManifestSync } = require('../lib/app-files');
const ROOT = path.resolve(__dirname, '..');
const LIMIT = 256 * 1024 * 1024;
// Preparation IDs are deliberately separate from APPS: they cannot launch a
// guest or certify an installed payload. No original media is fetched here.
const PREPARATIONS = Object.freeze({ civilization_3_demo_preparation: 'civilization-3-demo' });
const ARCANUM = {
  base: 'test/binaries/candidates/arcanum-demo',
  candidateSHA256: '600c1bfca487e50bbfbb3b752471533e0170fac61e3d2d2ef76b5ef9ce8844c7',
  mappingSHA256: 'aea71377af17a4cc5dc675ddace9601c57e4f50c6cb253738bc250f4fae91fe4',
  executableSHA256: '7a08deec1e919ffcf2293df4ca218876e3ea84a93554ae49ddc764423057bad9',
};
// These JSON receipts are DATA only: never invoke their closed controllers.
const BG2 = {
  base: 'test/binaries/candidates/baldurs-gate2-demo',
  sourceRecord: 'docs/bg2-recovery-20261015.json',
  sourceRecordSHA256: '7ff252c436cd90e099fcb4992d6d90cd15cd2926990b00437881cb42d5ddeebb',
  installedRecord: 'test/candidate-corpus/baldurs-gate2-demo-files.json',
  installedRecordSHA256: '77bca597f9d20def4e1786291a160abeefbe803b4b517dd453c8cdfccf632546',
  candidateSHA256: '11f0df65538871b33ca238e431016ebbedd2a5269332e0bb6fa53659146c51cf',
  mappingSHA256: '53062d81df2e8921ffb94fd7d6c16953289b1bb442d95c1a07d469b13736d9f0',
};
const RECIPES = Object.freeze({
  cave_story: { candidate: 'cave-story', fileRoot: 'doukutsu' },
  elasto_mania: { candidate: 'elasto-mania', fileRoot: 'Elma' },
  // The original README installs by unzipping. This registration names its
  // payloads directly rather than consuming a generated browser inventory.
  fallout_demo: { candidate: 'fallout-demo', fileRoot: 'falldemo', inlineFiles: true },
  return_fire_demo: { candidate: 'return-fire-demo', fileRoot: 'RFIRE' },
});
// Collection provenance identifies the original installer, not a direct
// downloadable package or the installed tree. Wise extraction is unsupported.
const DISCIPLES2 = {
  base: 'test/binaries/candidates/disciples2-demo',
  candidateSHA256: '263c351d2cedeb9bad0666dfe6ab8ecb96d8b62845f9d0ead5a5c872c6aa630f',
  mappingSHA256: 'd026f15b958133130b2f3ab8919bf875cd69bf410a0f8570c952993b0dde8368',
  source: { size: 143913296, sha256: 'e37753c2319380a933fb105b28639d5cacb2ed429731f5ae53706f047c8d03b0' },
  executable: { sha256: 'adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8' },
  heapDLL: { size: 112672, sha256: 'ad8bc0ccd5cde0bd22ea6a4c0b45756b28c0e5bc972f314e2714f06af64732cb' },
};
// IS6 source and historical installed anchors are different identities. No
// complete installed pinset survives here; this is a read-only recovery plan.
const MDK2 = {
  base: 'test/binaries/candidates/mdk2-demo',
  sourcePage: 'https://archive.org/details/Mdk2Demo',
  package: { url: 'https://archive.org/download/Mdk2Demo/MDK2Demo.exe', size: 86442069,
    sha1: '981cd1f0774c6dae690cdf97bf08d975a43f8e81', sha256: null },
  candidateSHA256: 'a8ee75296f64a81780d3278e9b2cbcc3b2c34cbfd7de070dd5e32e9744e44bd5',
  mappingSHA256: 'c341b3fbf63354018fe3893d9f55aed3777aaecefd7b0f34f53258ed9376181b',
  executable: { size: 761856, sha256: 'b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1' },
  inventory: { sha256: 'a0c90df1480e9e81c5734dca97a8e8b308c3709e87964433fe1f4df5875c6316' },
  config: { size: 88, sha256: '87261f003683d21f366e28e3c37c89d85804e69daaa2348b17da15bfe8e902ba' },
};
// Manual recovery record, deliberately NOT a fetch/extraction recipe. Package
// SHA-1 is from Archive's original-file metadata, not a computed SHA-256 pin.
const CLAW = {
  destination: 'test/binaries/candidates/captain-claw-demo',
  sourcePage: 'https://archive.org/details/CaptainClaw',
  package: {
    url: 'https://archive.org/download/CaptainClaw/claw_demo.exe',
    metadata: 'https://archive.org/metadata/CaptainClaw',
    source: 'original', format: 'Windows Executable',
    size: 11275313, sha1: '140c8526420de9b7f4d60f8d000f27dd7258964f',
  },
  payloads: [
    { name: 'clawdemo.exe', size: 1227776, sha256: '16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376' },
    { name: 'clawdemo.rez', size: 16414408, sha256: '7e9da15bfbeca783f638e2162d2f1184046d6ef0d9c2546f811f3c65089af97c' },
    { name: 'mss32.dll', size: 159232, sha256: 'cc7e8d381b21049175ff25f2f628347718df7c8070661dfb31ec4c71fc47ab85' },
  ],
};
// Original installer pins are independent of the installed executable pin.
// The remaining installed files have no complete authentic pinset: manual only.
const LF2 = {
  destination: 'test/binaries/candidates/little-fighter-2-installer',
  sourcePage: 'https://archive.org/details/lf2_v19',
  package: {
    url: 'https://archive.org/download/lf2_v19/lf2_v19.exe',
    size: 12669116, sha1: '708c6be6dc4a195c1011fde480157862c60fbdee',
    sha256: '1e4e93510fc47ac636c918cdde97c645e02bcac611ec9d3181f4ecaf9733b819',
    format: 'original-win32-installer',
  },
  executableSHA256: '41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251',
};
// ZIP contains setup media, not the registered installed game. Historical
// installed anchors do not constitute a complete installed payload pinset.
const WORMS2 = {
  destination: 'test/binaries/candidates/worms-2-demo',
  sourcePage: 'http://www.classicdosgames.com/game/Worms_2.html',
  package: {
    url: 'http://www.classicdosgames.com/files/games/team17/Worms2Demo10Oct.zip',
    size: 7299379, sha1: '30d3c4858cc99c412a21085e1740bd7ca9123a8a',
    sha256: 'c65d36cef69437f066a3d50d8ff26d43d228a0595d7bcc106d541375e1d3cfd8',
  },
  setupSHA256: '795c2f00a669bdbcea105402c5341a1efecdb7d4e64d0a4d8d9ab3d509649e12',
  // Seal the exact registered EXE and 148 companion URL/VFS mappings, not bytes.
  mappingSHA256: '1c11e7f58f37b25d091175b01d4e4944abc0ff4478d61033138d589bd46a7933',
  anchors: {
    'worms2.dat': 'cfb393c9ae72764dd4ff85b3e679671d28017d59d5c4b852d64bee7597447caa',
    'data/land.dat': 'd9efd28af0605566cd67f3f74b857870eb2e4fc18333fe519f6503f90d9eaeb2',
    'data/gfx/gfx.dir': 'ac79437346dfbb00e3e22998e0dbeb356c233798bbc6cc73d27ab3ddb63bff7a',
    'data/level/medieval/level.dir': '02f0f1b03d3ad1d1bf279ff9decbcbdd204031452cd75351ca44b6609c396b22',
  },
};
// Only the outer distribution has a recorded hash. Extracted setup files and
// installed game files are separate, unpinned payloads, even when present.
const HEROES3 = {
  destination: 'test/binaries/candidates/heroes-3-demo-installer',
  sourcePage: 'https://archive.org/details/HeroesOfMightAndMagicIiiTheRestorationOfErathia',
  package: {
    url: 'https://archive.org/download/HeroesOfMightAndMagicIiiTheRestorationOfErathia/h3demo.exe',
    sha1: '8d44f794a3fe80bea524f90b38fed3325ca3d1cb',
    size: null, sha256: null, format: 'original-installshield-wrapper',
  },
  gameRoot: 'installed-extracted/Program_Files/',
  gameFiles: [
    'BINKW32.DLL', 'MP3DEC.ASI', 'MSS32.DLL', 'SMACKW32.DLL',
    'Data/H3BITMAP.LOD', 'Data/H3SPRITE.LOD', 'Data/HEROES3.SND', 'Data/VIDEO.VID', 'Maps/H3demo.h3m',
    ...['StrongHold.mp3', 'Surrender Battle.mp3', 'WATER.MP3', 'Win Scenario.mp3',
      'Retreat Battle.mp3', 'UltimateLose.mp3', 'LoseCombat.mp3', 'Defend Castle.mp3',
      'Win Battle.mp3', 'LoseCastle.mp3', 'MAINMENU.MP3', 'DIRT.MP3', 'COMBAT01.MP3',
      'AITHEME0.MP3'].map(name => 'MP3/' + name),
  ],
  diskFiles: ['_INST32I.EX_', 'Setup.exe', 'lang.dat', 'DATA.TAG', '_sys1.hdr',
    'setup.ins', '_user1.hdr', 'SETUP.INI', 'setup.lid', 'data1.cab', '_Setup.dll',
    '_sys1.cab', '_ISDel.exe', '_user1.cab', 'data1.hdr', 'layout.bin', 'os.dat'],
};
// Original source SHA-1 and historical local observations are separate records.
// Seal the historical record itself; do not promote today's surviving bytes to
// provenance or quietly accept an edited pinset. This is manual recovery only.
const DIABLO2 = {
  destination: 'test/binaries/candidates/diablo-2-demo-installer',
  sourcePage: 'https://archive.org/details/DiabloIiDemo',
  url: 'https://archive.org/download/DiabloIiDemo/DiabloIIDemo.exe',
  sha1: 'f7aa7f76b9f4c7584d4980cb32a7de97394a3f05',
  record: 'docs/re-notes/diablo2-fixtures-20261019.json',
  recordSHA256: 'd477deb786be87aa1c051d78778ed37c6c8c2ed8c9fae6aa168fac5eb9bbbd4a',
  dlls: ['d2cmp.dll', 'd2lang.dll', 'd2net.dll', 'd2sound.dll', 'd2win.dll',
    'd2gfx.dll', 'd2ddraw.dll', 'binkw32.dll', 'smackw32.dll', 'ijl11.dll', 'storm.dll', 'fog.dll'],
  files: ['d2.lng', 'd2direct3d.dll', 'd2gdi.dll', 'd2glide.dll', 'd2char.mpq',
    'd2data.mpq', 'd2music.mpq', 'd2sfx.mpq', 'd2speech.mpq', 'patch_d2.mpq', 'd2readme.htm', 'license.txt'],
};

// Manual original-chain recovery only. The 71 registered inputs are not the
// historical 73 installer payloads; there is no complete authentic payload pinset.
const GTA2 = {
  destination: 'test/binaries/candidates/gta2-demo',
  sourcePage: 'https://archive.org/details/gta2-1999',
  package: {
    url: 'https://archive.org/download/gta2-1999/Files/Demo/gta2demo.exe',
    size: 12972175, sha1: '0566061b695ce975f78ef56da22fd527034ff918',
    sha256: 'f8fc0a9653932f008a03e56ea892fb31dbeb98d228cc4df61b910bcb35d08d21',
  },
  anchors: [
    { name: 'gta2.exe', size: 2893824, sha256: '97ad743b6ec9ea1be95282053c3127084acd764a7f37a3e57e2268af52d02ae3' },
    { name: 'mss32.dll', size: 331776, sha256: '0974b244354a5d13e0711db15430c05f7949dc279b63897146f304d1401153fc' },
  ],
  companions: `
    3dfx.dll D3DPoly.dll DMAGlide.dll Dmavideo.dll Polygon.dll d3ddll.dll
    data/Audio/FSTYLE.RAW data/Audio/FSTYLE.SDT data/Audio/bil.lst
    data/Audio/bil.raw data/Audio/bil.sdt data/Audio/dmaudio.dma
    data/Audio/fstyle.lst data/Keyboard/ENG_KB.cfg data/Keyboard/FRE_KB.cfg
    data/Keyboard/GER_KB.cfg data/Keyboard/ITA_KB.cfg
    data/Keyboard/POR_KB.cfg data/Keyboard/SPA_KB.cfg data/bob_e.gxt
    data/e.gxt data/frontend/1.tga data/frontend/1_Options.tga
    data/frontend/1_Play.tga data/frontend/1_Quit.tga data/frontend/2.tga
    data/frontend/2_Bonus1.tga data/frontend/2_Bonus2.tga
    data/frontend/2_Bonus3.tga data/frontend/2_League.tga
    data/frontend/2_Level1.tga data/frontend/2_Level2.tga
    data/frontend/2_Level3.tga data/frontend/2_Name.tga
    data/frontend/2_Restart.tga data/frontend/3.tga
    data/frontend/3_Tables.tga data/frontend/Credits.tga
    data/frontend/DemoInfo.tga data/frontend/GameComplete.tga
    data/frontend/LevelComplete.tga data/frontend/MPLose.tga
    data/frontend/Mask.tga data/frontend/Mask2.tga data/frontend/Mask3.tga
    data/frontend/PlayerDead.tga data/fstyle.sty data/nyc.gci
    data/test1.seq data/wil.sty data/wildemo.SCR data/wildemo.gmp
    data/wildemo/wil_le1.SCR data/wildemo/wil_le2.SCR
    data/wildemo/wil_ye1.SCR data/wildemo/wil_ye2.SCR
    data/wildemo/wil_ze1.SCR data/wildemo/wil_ze2.SCR gta2_manager.exe
    player/hiscores.hsc player/plyslot0.dat player/plyslot1.dat
    player/plyslot2.dat player/plyslot3.dat player/plyslot4.dat
    player/plyslot5.dat player/plyslot6.dat player/plyslot7.dat readme.txt
  `.trim().split(/\s+/).map(n => n.replace('gta2_manager.exe', 'gta2 manager.exe')),
};

function fail(message) { throw new Error(message); }
function safeRelative(value) {
  if (typeof value !== 'string' || !value || value.includes('\\') ||
      /[\x00-\x1f:]/.test(value) || value.startsWith('/') ||
      value.split('/').some(p => !p || p === '.' || p === '..' || /[. ]$/.test(p) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p))) {
    fail(`unsafe relative path: ${JSON.stringify(value)}`);
  }
  return value;
}
function stat(file) { return fs.lstatSync(file, { throwIfNoEntry: false }); }
function inside(root, relative) { return path.join(root, safeRelative(relative)); }
function noLinks(root, relative) {
  let current = path.resolve(root);
  if (stat(current)?.isSymbolicLink()) fail(`symlink root: ${current}`);
  for (const part of safeRelative(relative).split('/')) {
    current = path.join(current, part);
    if (stat(current)?.isSymbolicLink()) fail(`symlink path: ${current}`);
  }
  return current;
}
function digest(bytes, algorithm) { return crypto.createHash(algorithm).update(bytes).digest('hex'); }
function physical(relative) {
  // The documented binaries alias may be absent after a Boat restore. Resolve
  // that known alias lexically, without creating it or following arbitrary links.
  return relative.startsWith('binaries/') ? `test/${relative}` : relative;
}
function localFile(root, relative, size) {
  const file = noLinks(root, physical(relative));
  const info = stat(file);
  return !!info?.isFile() && (size === undefined ? info.size > 0 : size === info.size);
}
function loadInputs(root = ROOT) {
  // apps.js is the inspected, pure-JS registry; no host, compiler or guest imports.
  const { APPS } = require(path.join(root, 'lib/apps.js'));
  return {
    root, apps: APPS,
    manifest: JSON.parse(fs.readFileSync(path.join(root, 'test/candidate-corpus/manifest.json'), 'utf8')),
    sources: fs.readFileSync(path.join(root, 'test/binaries/SOURCES.md'), 'utf8'),
    originalSources: fs.readFileSync(path.join(root, 'sources.md'), 'utf8'),
    returnFireInventory: JSON.parse(fs.readFileSync(path.join(root, 'test/candidate-corpus/return-fire-demo-files.json'), 'utf8')),
    lf2Notes: fs.readFileSync(path.join(root, 'docs/re-notes/little-fighter-2.md'), 'utf8'),
    heroes3Notes: fs.readFileSync(path.join(root, 'docs/re-notes/heroes3-demo.md'), 'utf8'),
    diablo2Record: fs.readFileSync(path.join(root, DIABLO2.record), 'utf8'),
    diablo2Notes: fs.readFileSync(path.join(root, 'docs/re-notes/diablo2-demo.md'), 'utf8'),
    gta2Notes: fs.readFileSync(path.join(root, 'docs/re-notes/gta2-demo.md'), 'utf8'),
    worms2Notes: fs.readFileSync(path.join(root, 'docs/re-notes/worms2-demo.md'), 'utf8'),
    mdk2Notes: fs.readFileSync(path.join(root, 'docs/re-notes/mdk2-demo.md'), 'utf8'),
    disciples2Notes: fs.readFileSync(path.join(root, 'docs/re-notes/disciples2-demo.md'), 'utf8'),
    bg2SourceRecord: fs.readFileSync(path.join(root, BG2.sourceRecord), 'utf8'),
    bg2InstalledRecord: fs.readFileSync(path.join(root, BG2.installedRecord), 'utf8'),
    bg2Notes: fs.readFileSync(path.join(root, 'docs/re-notes/baldurs-gate2-demo.md'), 'utf8'),
    arcanumNotes: fs.readFileSync(path.join(root, 'docs/re-notes/arcanum-demo.md'), 'utf8'),
    arcanumIdentityNotes: fs.readFileSync(path.join(root, 'docs/re-notes/arcanum-current-gameplay-20261202.md'), 'utf8'),
  };
}
function pinnedLocal(root, relative, pin, algorithm) {
  const filename = noLinks(root, relative), info = stat(filename);
  if (!info) return 'absent';
  if (!info.isFile() || info.nlink !== 1 || (pin.size != null && info.size !== pin.size)) return 'invalid';
  const size = pin.size ?? info.size; // Hash-only records do not invent size pins.
  const hash = crypto.createHash(algorithm), buffer = Buffer.alloc(65536);
  let fd;
  try { fd = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK); }
  catch (error) {
    if (['ENOENT', 'ELOOP', 'ENOTDIR'].includes(error.code)) return 'invalid';
    throw error;
  }
  try {
    const unchanged = current => current?.isFile() && current.nlink === 1 && current.dev === info.dev && current.ino === info.ino &&
      current.size === info.size && current.mtimeMs === info.mtimeMs && current.ctimeMs === info.ctimeMs;
    // A concurrent sync may replace a file or ancestor between lstat and open.
    // Never read that replacement or certify a file changed while hashing.
    if (!unchanged(fs.fstatSync(fd))) return 'invalid';
    let total = 0, count;
    while ((count = fs.readSync(fd, buffer, 0, Math.min(buffer.length, size + 1 - total), null))) {
      total += count; hash.update(buffer.subarray(0, count));
      if (total > size) return 'invalid';
    }
    return total === size && hash.digest('hex') === pin[algorithm] &&
      unchanged(fs.fstatSync(fd)) && unchanged(stat(noLinks(root, relative))) ? 'verified' : 'invalid';
  } finally { fs.closeSync(fd); }
}
function clawPlan(inputs, candidate, result) {
  const { root, apps, sources, originalSources = '' } = inputs;
  const app = apps.captain_claw_demo, destination = CLAW.destination;
  const target = name => `${destination}/installed/${name}`;
  const file = (app.files || []).find(f => f.url === target('clawdemo.rez'));
  // Keep the manual-only registration and authentic original installation
  // anchors authoritative. Never silently accept a replacement/repack mapping.
  if (candidate?.id !== 'captain-claw-demo' || candidate.sourcePage !== CLAW.sourcePage ||
      candidate.packages?.length !== 0 || !candidate.localOnly ||
      candidate.browser?.exe !== 'installed/clawdemo.exe' ||
      candidate.browser?.fileRoot !== 'installed' ||
      candidate.executables?.length !== 1 || candidate.executables[0] !== 'installed/clawdemo.exe' ||
      candidate.cli?.dlls?.length !== 1 || candidate.cli.dlls[0] !== 'installed/mss32.dll' ||
      (candidate.fixture || candidate.id) !== 'captain-claw-demo' ||
      inputs.manifest.assetRoot !== 'test/binaries/candidates' ||
      app.exe !== target('clawdemo.exe') || app.dlls?.length !== 1 || app.dlls[0] !== target('mss32.dll') ||
      app.localFileManifest || app.files?.length !== 1 ||
      file?.size !== CLAW.payloads[1].size ||
      !sources.includes('test/candidate-corpus/manifest.json') ||
      !originalSources.includes(CLAW.sourcePage) || !originalSources.includes('11,275,313') ||
      !CLAW.payloads.every(p => originalSources.includes(p.sha256) && originalSources.includes(p.name))) {
    result.status = 'missing-provenance';
    result.local.complete = false;
    result.reason = 'Claw manual recovery requires its original source/install pins and exact registered EXE, REZ and native DLL destinations; no acquisition or extraction authorized.';
    return result;
  }
  const payloads = CLAW.payloads.map(p => ({ ...p, destination: target(p.name), localState: pinnedLocal(root, target(p.name), p, 'sha256') }));
  const packagePath = `${destination}/claw_demo.exe`;
  result.recovery = {
    kind: 'manual-installed-payload-sync', automaticExtraction: false,
    historicalAcquisition: 'original-package-and-installer-produced-payload-recorded',
    originalArchive: { record: CLAW.package.metadata, source: CLAW.package.source,
      meaning: 'Original distribution package; not a pin for the installed payloads and not a supported extraction recipe.' },
    records: ['sources.md (2026-08-23 Captain Claw demo gameplay)', 'docs/re-notes/captain-claw-demo.md', 'test/candidate-corpus/manifest.json'],
    package: { ...CLAW.package, recordedSHA256: null, destination: packagePath, localState: pinnedLocal(root, packagePath, CLAW.package, 'sha1') },
    payloads,
    steps: [
      'Sync the three unchanged original installed payloads from a retained installation to the exact destinations listed; preserve existing partial sync files and verify every size and SHA-256 before use.',
      'If only claw_demo.exe survives, retain it and verify its recorded size/SHA-1. InstallShield self-extraction -> Win16 bootstrap -> 32-bit setup engine -> C:\\GAMES\\CLAWDEMO is required; this tool cannot extract that format and never runs installers.',
      'If neither installed payloads nor package survives locally, recover the recorded original package from the listed URL or a retained copy; package acquisition alone does not restore gameplay. Arrange original installed-file sync separately.',
      'Recheck with node tools/fetch-fixture.js captain_claw_demo --plan after sync. No repack, substitute DLL, guest patch or host-extracted replacement is an accepted recovery.',
    ],
  };
  result.local = { complete: payloads.every(p => p.localState === 'verified'), verification: 'recorded-size-and-sha256-all-three-payloads', missingManifest: false,
    missing: payloads.filter(p => p.localState === 'absent').map(p => p.destination), invalid: payloads.filter(p => p.localState === 'invalid').map(p => p.destination) };
  result.status = result.local.complete ? 'local-complete' : stat(noLinks(root, `${destination}/installed`)) ? 'local-partial-sync' : 'unsupported';
  result.reason = result.local.complete ? 'All original installed payload pins verified; no recovery needed.' :
    'Original acquisition is recorded, not never-acquired. Installed files are absent or invalid; preserve partial sync. Package acquisition and unsupported InstallShield extraction are separate prerequisites; sync original installed payloads using recovery.steps.';
  return result;
}
function lf2Plan(inputs, candidate, result) {
  const { root, apps, sources, originalSources = '', lf2Notes = '' } = inputs;
  const game = apps.little_fighter_2, installer = apps.little_fighter_2_installer;
  const destination = LF2.destination, installed = destination + '/installed';
  const packagePath = destination + '/lf2_v19.exe', exe = installed + '/lf2.exe';
  const pkg = candidate?.packages?.[0];
  if (candidate?.id !== 'little-fighter-2-installer' || candidate.kind !== 'installer' ||
      candidate.version !== '1.9' || candidate.sourcePage !== LF2.sourcePage ||
      (candidate.fixture || candidate.id) !== 'little-fighter-2-installer' ||
      candidate.executables?.length !== 1 || candidate.executables[0] !== 'lf2_v19.exe' ||
      candidate.packages?.length !== 1 || pkg.url !== LF2.package.url || pkg.sha1 !== LF2.package.sha1 ||
      pkg.type !== 'file' || pkg.destination !== 'lf2_v19.exe' ||
      Object.keys(pkg).some(k => !['url', 'sha1', 'type', 'destination'].includes(k)) ||
      candidate.browser || candidate.postExtract?.length || candidate.files?.length ||
      Object.keys(candidate.cli || {}).some(k => !['maxBatches', 'batchSize'].includes(k)) ||
      inputs.manifest.assetRoot !== 'test/binaries/candidates' ||
      game?.exe !== exe || game.files?.length !== 0 || game.dlls?.length ||
      game.localFileManifest !== installed + '/.wine-assembly-browser.json' || !game.requiredFiles ||
      installer?.exe !== packagePath || installer.files?.length || installer.dlls?.length || installer.localFileManifest ||
      !sources.includes('test/candidate-corpus/manifest.json') ||
      !originalSources.includes(LF2.sourcePage) || !originalSources.includes('12,669,116') ||
      !originalSources.includes(LF2.package.sha1) ||
      !lf2Notes.includes(LF2.package.sha256) || !lf2Notes.includes(LF2.executableSHA256)) {
    result.status = 'missing-provenance'; result.local.complete = false;
    result.reason = 'LF2 recovery requires the exact recorded original installer, installed executable pin and registered dependencies; no replacement, acquisition or extraction authorized.';
    return result;
  }
  const packageStates = Object.fromEntries(['sha1', 'sha256'].map(a => [a, pinnedLocal(root, packagePath, LF2.package, a)]));
  const packageState = Object.values(packageStates).every(s => s === 'verified') ? 'verified' : packageStates.sha1 === 'absent' ? 'absent' : 'invalid';
  const executable = { destination: exe, size: null, sha256: LF2.executableSHA256,
    localState: pinnedLocal(root, exe, { sha256: LF2.executableSHA256 }, 'sha256') };
  result.recovery = {
    kind: 'manual-original-installation', automaticExtraction: false,
    historicalAcquisition: 'original-installer-and-installed-game-recorded',
    availability: packageState === 'absent' ? 'missing-after-loss' : packageState === 'invalid' ? 'invalid-local-original' : 'verified-local-original-installer',
    extraction: 'unsupported-original-win32-installer',
    records: ['test/candidate-corpus/manifest.json', 'sources.md (Little Fighter 2 v1.9 freeware)', 'docs/re-notes/little-fighter-2.md'],
    package: { ...LF2.package, destination: packagePath, localState: packageState, verifiedAlgorithms: packageState === 'verified' ? ['sha1', 'sha256'] : [] },
    installed: { executable, completePayloadPins: false, gameplayReady: false,
      availability: stat(noLinks(root, installed)) ? 'partial-or-unverified-local' : 'missing-after-loss',
      verification: 'Only installed lf2.exe has an independent recorded SHA-256; local manifest entries and review inventory hashes do not prove all installer output.' },
    steps: [
      'Preserve partial installed/ sync. Recover only the recorded original lf2_v19.exe from a retained copy or the recorded URL, then verify its size, SHA-1 and SHA-256. Missing-after-loss is not never-acquired.',
      'Original installation is required; this tool neither downloads nor executes/extracts this Win32 installer. The documented wizard is Welcome -> Directory (default) -> Confirmation -> End; stop at the successfully installed End page and export its VFS.',
      'Follow docs/re-notes/little-fighter-2.md and test/test-little-fighter-2-candidate.js for manual preparation: validate original installed lf2.exe SHA-256, readme and background, preserve the complete installed tree and generate installed/.wine-assembly-browser.json. The maintained preparation replaces data/data.txt with its reduced compatibility index; it is not the stock roster.',
      'Sync the retained original installation and its manifest to the registered installed/ paths. Recheck with node tools/fetch-fixture.js little_fighter_2 --plan; installer presence or a verified executable alone cannot verify all installed payloads or restored gameplay. No repack, replacement or substitute DLL is accepted.',
    ],
  };
  if (result.appId === 'little_fighter_2_installer') {
    result.local = { complete: packageState === 'verified', verification: 'recorded-installer-size-sha1-and-sha256-only',
      missingManifest: false, missing: packageState === 'absent' ? [packagePath] : [], invalid: packageState === 'invalid' ? [packagePath] : [] };
    result.status = result.local.complete ? 'local-complete' : packageState === 'absent' ? 'unsupported' : 'local-partial-sync';
  } else {
    result.local.complete = false;
    result.local.verification = 'incomplete-installed-payload-pinset';
    result.local.invalid = executable.localState === 'invalid' ? [exe] : [];
    result.status = stat(noLinks(root, installed)) ? 'local-partial-sync' : 'unsupported';
  }
  result.reason = 'Original acquisition is recorded. Installer verification is separate from installed payload verification; extraction is unsupported and the full installed payload pinset is unavailable. Restored gameplay is unverified; use recovery.steps.';
  return result;
}
function heroes3Plan(inputs, candidate, result) {
  const { root, apps, sources, heroes3Notes = '' } = inputs;
  const base = HEROES3.destination, gameRoot = base + '/' + HEROES3.gameRoot;
  const game = apps.heroes3_demo, setup = apps.heroes3_demo_installer;
  const engine = ['_ins5576._mp', 'zdatai51.dll', '_wutl951.dll'].map(n => base + '/installer-engine/' + n);
  const gameFiles = HEROES3.gameFiles.map(n => gameRoot + n);
  const setupFiles = HEROES3.diskFiles.map(n => base + '/installer-files/Disk1/' + n).concat(engine.slice(1));
  const urls = items => (items || []).map(f => typeof f === 'string' ? f : f.url);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const pkg = candidate?.packages?.[0];
  if (candidate?.id !== 'heroes-3-demo-installer' || candidate.kind !== 'installer' ||
      candidate.version !== '1999 Restoration of Erathia demo' || candidate.sourcePage !== HEROES3.sourcePage ||
      (candidate.fixture || candidate.id) !== 'heroes-3-demo-installer' ||
      !same(candidate.executables, ['h3demo.exe']) || candidate.packages?.length !== 1 ||
      pkg.url !== HEROES3.package.url || pkg.sha1 !== HEROES3.package.sha1 ||
      pkg.type !== 'file' || pkg.destination !== 'h3demo.exe' ||
      Object.keys(pkg).some(k => !['url', 'sha1', 'type', 'destination'].includes(k)) ||
      candidate.browser || candidate.postExtract?.length || candidate.files?.length ||
      Object.keys(candidate.cli || {}).some(k => !['maxBatches', 'batchSize'].includes(k)) ||
      inputs.manifest.assetRoot !== 'test/binaries/candidates' ||
      game?.exe !== gameRoot + 'h3demo.exe' || !same(urls(game.files), gameFiles) ||
      !same(game.dlls, ['BINKW32.DLL', 'MSS32.DLL', 'SMACKW32.DLL'].map(n => gameRoot + n)) ||
      game.localFileManifest || !game.requiredFiles || setup?.exe !== engine[0] ||
      !same(urls(setup.files), setupFiles) || !same(setup.dlls, engine.slice(1)) ||
      setup.localFileManifest || !setup.requiredFiles ||
      !sources.includes('test/candidate-corpus/manifest.json') ||
      !heroes3Notes.includes('outer InstallShield wrapper') ||
      !heroes3Notes.includes('copies the complete game payload')) {
    result.status = 'missing-provenance'; result.local.complete = false;
    result.reason = 'Heroes III manual recovery requires the recorded original wrapper, installation history and exact registered game/setup dependencies; no acquisition or extraction authorized.';
    return result;
  }
  const packagePath = base + '/h3demo.exe';
  const packageState = pinnedLocal(root, packagePath, HEROES3.package, 'sha1');
  const inventory = paths => paths.map(destination => ({ destination, size: null, sha256: null,
    localState: localFile(root, destination) ? 'present-unverified' : 'absent-or-empty' }));
  const installed = inventory([game.exe, ...gameFiles]);
  const extractedSetup = inventory([engine[0], ...setupFiles]);
  const selected = result.appId === 'heroes3_demo' ? installed : extractedSetup;
  result.recovery = {
    kind: 'manual-original-installation', automaticExtraction: false,
    historicalAcquisition: 'original-wrapper-and-extracted-setup-and-installed-game-recorded',
    availability: packageState === 'absent' ? 'missing-after-loss' : packageState === 'invalid' ? 'invalid-local-original' : 'verified-local-original-wrapper-sha1-only',
    extraction: 'unsupported-installshield-wrapper-and-cabinets',
    records: ['test/candidate-corpus/manifest.json', 'test/binaries/SOURCES.md (candidate manifest authority)',
      'docs/re-notes/heroes3-demo.md (Local payload and completed installer)', 'lib/apps.js (registered destinations)'],
    package: { ...HEROES3.package, destination: packagePath, localState: packageState,
      verifiedAlgorithms: packageState === 'verified' ? ['sha1'] : [] },
    installed: { completePayloadPins: false, gameplayReady: false, files: installed,
      availability: stat(noLinks(root, base + '/installed-extracted')) ? 'partial-or-unverified-local' : 'missing-after-loss' },
    extractedSetup: { completePayloadPins: false, installerReady: false, files: extractedSetup,
      availability: stat(noLinks(root, base + '/installer-engine')) || stat(noLinks(root, base + '/installer-files')) ? 'partial-or-unverified-local' : 'missing-after-loss' },
    steps: [
      'Preserve every existing partial laptop sync. Recover only the recorded original outer h3demo.exe from a retained copy or the listed URL to package.destination; verify its recorded SHA-1. No recorded package size or SHA-256 pin is available; current inventory hashes are observations, not distribution provenance.',
      'Sync the unchanged retained game tree to installed.files destinations, including h3demo.exe, all four middleware files, Data, Maps and fourteen MP3s. The outer h3demo.exe is the installer, not the installed game executable of the same name.',
      'For the separate installer app, sync installer-engine/_ins5576._mp and both native DLLs plus every installer-files/Disk1 file listed in extractedSetup.files. A verified outer wrapper alone cannot restore this app.',
      'If only the original wrapper survives, manual InstallShield preparation is required: outer wrapper -> Disk1 Setup.exe -> installer-engine/_ins5576._mp; the documented wizard accepts Welcome, License, System Requirements and default C:\\Program Files\\3DO\\Heroes III Demo, then copies the game and reaches the final shortcut/readme page. See docs/re-notes/heroes3-demo.md. This tool neither downloads nor extracts nor executes installers; its ZIP reader does not support this chain.',
      'Recheck node tools/fetch-fixture.js heroes3_demo --plan (or heroes3_demo_installer). The complete installed and setup SHA-256 pinsets are unavailable, so presence cannot verify recovery or gameplay. Missing-after-loss is not never-acquired. Do not substitute repacks, DLLs or modified guest files.',
    ],
  };
  result.local = { complete: false, verification: 'incomplete-installed-and-setup-payload-pinsets', missingManifest: false,
    missing: selected.filter(p => p.localState === 'absent-or-empty').map(p => p.destination), invalid: [] };
  result.status = stat(noLinks(root, base)) ? 'local-partial-sync' : 'unsupported';
  result.reason = 'Original acquisition and installation are recorded; missing-after-loss is distinct from never-acquired. Only the outer wrapper has a recorded SHA-1. Setup and installed payloads lack complete SHA-256 provenance, and InstallShield extraction is unsupported. Use recovery.steps; presence alone never verifies readiness.';
  return result;
}
function diablo2Plan(inputs, candidate, result) {
  const { root, apps, sources, diablo2Record = '', diablo2Notes = '' } = inputs;
  const base = DIABLO2.destination, installed = base + '/installed-extracted';
  const game = apps.diablo2_demo, setup = apps.diablo2_demo_installer;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const pkg = candidate?.packages?.[0];
  // Exact dependency sets include dynamically loaded renderers as files and
  // every preloaded native DLL. Optional on-disk metadata is not a dependency.
  const record = digest(diablo2Record, 'sha256') === DIABLO2.recordSHA256 ? JSON.parse(diablo2Record) : null;
  if (candidate?.id !== 'diablo-2-demo-installer' || candidate.kind !== 'installer' ||
      candidate.version !== '2000 Barbarian demo' || candidate.sourcePage !== DIABLO2.sourcePage ||
      (candidate.fixture || candidate.id) !== 'diablo-2-demo-installer' ||
      !same(candidate.executables, ['DiabloIIDemo.exe']) || candidate.packages?.length !== 1 ||
      pkg.url !== DIABLO2.url || pkg.sha1 !== DIABLO2.sha1 || pkg.type !== 'file' ||
      pkg.destination !== 'DiabloIIDemo.exe' ||
      Object.keys(pkg).some(k => !['url', 'sha1', 'type', 'destination'].includes(k)) ||
      candidate.browser || candidate.postExtract?.length || candidate.files?.length ||
      Object.keys(candidate.cli || {}).some(k => !['maxBatches', 'batchSize'].includes(k)) ||
      inputs.manifest.assetRoot !== 'test/binaries/candidates' ||
      game?.exe !== installed + '/diablo ii.exe' || !game.requiredFiles || game.localFileManifest ||
      !same(game.dlls, DIABLO2.dlls.map(n => installed + '/' + n)) ||
      !same(game.files, DIABLO2.files.map(n => ({ url: installed + '/' + n,
        size: record?.files.find(p => p.path === 'installed-extracted/' + n)?.bytes }))) ||
      setup?.exe !== base + '/DiabloIIDemo.exe' || setup.dlls?.length || setup.files?.length || setup.localFileManifest ||
      !sources.includes('test/candidate-corpus/manifest.json') ||
      !diablo2Notes.includes('89352716523e474514553e2092a1ae9349c5c7ff9e79c7861dd65fe19be88b61') ||
      !diablo2Notes.includes('installer-produced payload') ||
      !record) {
    result.status = 'missing-provenance'; result.local.complete = false;
    result.reason = 'Diablo II manual recovery requires its unchanged historical identity record, original source and exact registered EXE/MPQ/native DLL dependencies.';
    return result;
  }
  const packagePin = record.files.find(p => p.path === 'DiabloIIDemo.exe');
  const packagePath = base + '/DiabloIIDemo.exe';
  const pin = { size: packagePin.bytes, sha256: packagePin.sha256, sha1: DIABLO2.sha1 };
  const states = ['sha1', 'sha256'].map(a => pinnedLocal(root, packagePath, pin, a));
  const packageState = states.every(s => s === 'verified') ? 'verified' : states.every(s => s === 'absent') ? 'absent' : 'invalid';
  const files = record.files.filter(p => p.path.startsWith('installed-extracted/')).map(p => ({
    destination: base + '/' + p.path, size: p.bytes, sha256: p.sha256,
    localState: pinnedLocal(root, base + '/' + p.path, { size: p.bytes, sha256: p.sha256 }, 'sha256'),
  }));
  const complete = files.every(p => p.localState === 'verified');
  result.recovery = {
    kind: 'manual-original-installation', automaticExtraction: false,
    extraction: 'unsupported-original-launcher-installshield-chain',
    historicalAcquisition: 'original-package-and-installer-produced-payload-recorded',
    availability: packageState === 'absent' ? 'missing-after-loss' : packageState === 'invalid' ? 'invalid-local-original' : 'verified-local-original-package',
    records: ['test/candidate-corpus/manifest.json', DIABLO2.record, 'docs/re-notes/diablo2-demo.md', 'lib/apps.js'],
    package: { destination: packagePath, url: DIABLO2.url, size: pin.size, sha1: pin.sha1, sha256: pin.sha256,
      sourceRecordPin: 'candidate-package-sha1', sha256Provenance: 'historical-local-observation', localState: packageState },
    installed: { files, completePayloadPins: true, identitiesVerified: complete, gameplayReady: false,
      pinProvenance: 'historical-local-observations-20261019-not-publisher-authentication',
      recordSHA256: DIABLO2.recordSHA256, sourceCommit: record.sourceCommit,
      availability: complete ? 'verified-historical-identities' : stat(noLinks(root, installed)) ? 'partial-or-invalid-local' : 'missing-after-loss' },
    optionalMetadataRequired: false,
    steps: [
      'Preserve every partial laptop sync. Prefer syncing the unchanged retained original installed files to all 25 exact installed.files destinations, including every EXE, MPQ and native DLL. Verify every historical size/SHA-256; do not omit preloaded DLLs or alternate renderers. No local metadata manifest is registered or required.',
      'If installed files are unavailable, recover the original DiabloIIDemo.exe from a retained copy or the listed URL to package.destination. Verify source-recorded SHA-1 plus historical size/SHA-256 separately. These local October observations are not publisher signatures or newly established source pins; package verification alone cannot verify installed payloads.',
      'Manual original installation: follow test/test-diablo2-demo-installer.js and docs/re-notes/diablo2-demo.md. In Wine Assembly open Diablo II Shareware Setup, choose Install, follow the real InstallShield controls with the default path, and allow the 127 MiB copy. The recorded outer window remained on Adding shortcuts to the start menu..; export the VFS and verify the complete installed payload rather than treating that window as proof of completion. This tool never downloads, executes or extracts this launcher/InstallShield chain; supported ZIP extraction is unavailable.',
      'Sync only the unchanged original installed payload into installed-extracted/ at the listed destinations, preserving existing sync files. Recheck node tools/fetch-fixture.js diablo2_demo --plan; use diablo2_demo_installer --plan for the separate package identity. A missing recovery installer does not invalidate a fully matching installed set. Missing-after-loss is not never-acquired. Restored gameplay requires a separate ordinary emulator run and remains unverified here; no repack, replacement DLL or guest patch is accepted.',
    ],
  };
  const selected = result.appId === 'diablo2_demo_installer'
    ? [{ destination: packagePath, localState: packageState }] : files;
  result.local = { complete: selected.every(p => p.localState === 'verified'),
    verification: result.appId === 'diablo2_demo_installer' ? 'source-sha1-and-historical-package-size-sha256' : 'all-25-historical-installed-size-sha256-identities',
    missingManifest: false, missing: selected.filter(p => p.localState === 'absent').map(p => p.destination),
    invalid: selected.filter(p => p.localState === 'invalid').map(p => p.destination) };
  result.status = result.local.complete ? 'local-complete' : stat(noLinks(root, base)) ? 'local-partial-sync' : 'unsupported';
  result.reason = 'Original acquisition is recorded. Source package SHA-1, historical installed identities and current bytes are distinct; manual recovery only, no supported ZIP extraction. Matching identities do not establish restored gameplay.';
  return result;
}
function gta2Plan(inputs, candidate, result) {
  const { root, apps, sources, originalSources = '', gta2Notes = '' } = inputs;
  const app = apps.gta2_demo, base = GTA2.destination;
  const installed = base + '/installed/Program_Executable_Files';
  const target = name => installed + '/' + name;
  const expectedFiles = GTA2.companions.map(name => ({ url: target(name), vfsPath: 'c:\\' + name.replaceAll('/', '\\') }));
  const pkg = candidate?.packages?.[0];
  if (candidate?.id !== 'gta2-demo' || candidate.sourcePage !== GTA2.sourcePage ||
      !candidate.localOnly || candidate.kind !== 'installer' ||
      (candidate.fixture || candidate.id) !== 'gta2-demo' || candidate.postExtract?.length ||
      JSON.stringify(candidate.executables) !== JSON.stringify(['gta2demo.exe']) ||
      candidate.packages?.length !== 1 || pkg.url !== GTA2.package.url ||
      pkg.sha1 !== GTA2.package.sha1 || pkg.type !== 'file' || pkg.destination !== 'gta2demo.exe' || pkg.into ||
      inputs.manifest.assetRoot !== 'test/binaries/candidates' ||
      app.exe !== target('gta2.exe') || JSON.stringify(app.dlls) !== JSON.stringify([target('mss32.dll')]) ||
      app.files?.length !== expectedFiles.length || expectedFiles.some((expected, index) => {
        const actual = app.files[index];
        return !actual || actual.url !== expected.url || actual.vfsPath !== expected.vfsPath ||
          Object.keys(actual).some(key => !['url', 'vfsPath', 'size'].includes(key));
      }) || !app.requiredFiles ||
      app.localFileManifest || app.startupRegistry?.length ||
      !sources.includes('test/candidate-corpus/manifest.json') ||
      !originalSources.includes(GTA2.package.url) || !originalSources.includes(GTA2.package.sha256) ||
      !gta2Notes.includes(GTA2.package.sha256) || !GTA2.anchors.every(p => gta2Notes.includes(p.sha256)) ||
      !gta2Notes.includes('73 payload files') || !gta2Notes.includes('It does not use Unshield.')) {
    result.local.complete = false;
    result.status = 'missing-provenance';
    result.reason = 'GTA2 manual recovery requires the recorded original installer, installed anchors and exact registered 71-file mapping; no acquisition or extraction authorized.';
    return result;
  }
  const packagePath = base + '/gta2demo.exe';
  const packageSHA1 = pinnedLocal(root, packagePath, GTA2.package, 'sha1');
  const packageSHA256 = pinnedLocal(root, packagePath, GTA2.package, 'sha256');
  const anchors = GTA2.anchors.map(p => ({ ...p, destination: target(p.name),
    localState: pinnedLocal(root, target(p.name), p, 'sha256') }));
  const files = [...GTA2.anchors.map(p => target(p.name)), ...GTA2.companions.map(target)].map(destination => {
    const info = stat(noLinks(root, destination));
    const registeredSize = app.files.find(f => f.url === destination)?.size;
    return { destination, registeredSize: registeredSize ?? null,
      localState: !info ? 'absent' : info.isFile() && info.size > 0 &&
        (registeredSize === undefined || info.size === registeredSize) ? 'present-unverified' : 'invalid' };
  });
  for (const anchor of anchors) files.find(f => f.destination === anchor.destination).localState = anchor.localState;
  const missing = files.filter(f => f.localState === 'absent').map(f => f.destination);
  const invalid = files.filter(f => f.localState === 'invalid').map(f => f.destination);
  result.local = { complete: false, verification: 'two-installed-anchors-only-no-complete-payload-pinset',
    registeredClosurePresent: missing.length === 0 && invalid.length === 0,
    missingManifest: false, missing, invalid };
  result.recovery = {
    kind: 'manual-original-installer-chain', automaticExtraction: false,
    historicalAcquisition: 'original-package-and-authentic-installer-acceptance-recorded',
    records: ['sources.md', 'test/candidate-corpus/manifest.json', 'docs/re-notes/gta2-demo.md', 'test/test-gta2-demo-installer.js'],
    package: { ...GTA2.package, destination: packagePath, sha1State: packageSHA1, sha256State: packageSHA256 },
    installed: { root: installed, registeredFileCount: files.length, documentedPayloadCount: 73,
      documentedInstalledCountIncludingUninstaller: 74, completePayloadPins: false,
      installerAcceptanceVerified: false, gameplayReady: false, anchors, files },
    steps: [
      'Preserve every existing original and partial sync. Recheck with node tools/fetch-fixture.js gta2_demo --plan; missing and invalid list exact registered destinations. This tool is read-only for GTA2, including without --plan; it never downloads, executes, extracts or merges.',
      'If registered paths are missing, sync only unchanged retained original installed files to the exact listed destinations, including mss32.dll and all 69 companion paths. Preserve existing files; resolve any differing bytes separately. No local metadata manifest or startup registry seed is registered.',
      'The registered closure is 71 files, distinct from the documented 73 authentic payloads plus uninst.isu. Two passing anchors and companion presence cannot verify full installed provenance or installer acceptance. Diagnostic Unshield output, file counts and newly computed hashes are not installer acceptance.',
      'If authentic installation must be recovered, first verify the original gta2demo.exe size, SHA-1 and SHA-256 separately. Use the retained original, not a new package identity. A missing installer does not itself mean registered gameplay inputs are missing; missing-after-20261201 is not an emulator regression.',
      'Manual acceptance procedure: test/test-gta2-demo-installer.js runs original PackageForTheWeb -> emitted Disk1/Setup.exe /SMS -> emitted _INS5576._MP with the generated command line and real wizard clicks. Require both final GTA2 completion texts, 74 output files including uninst.isu, and installed EXE/Miles anchors. Preserve stage outputs and acceptance logs; no Unshield substitute. This planner does not run that procedure.',
      'After separately authorized authentic installation, map the accepted C:\\Program Files\\GTA2 DEMO payload into the registered Program_Executable_Files layout only in a fresh staging directory; verify paths and anchors before any non-overwriting sync. The acceptance test does not publish to test/binaries. Preserve source/acceptance records, and do not invent the two historical unregistered payload identities.',
      'If all registered inputs are present, no missing-fixture fetch is indicated. Follow docs/re-notes/gta2-demo.md for a separately authorized ordinary build and bounded gameplay run; current gameplay and perf-suite qualification remain unverified here. For full provenance recovery, supply the retained authentic 73-file inventory/acceptance output or rerun the documented original chain under separate runtime authorization.',
    ],
  };
  result.status = stat(noLinks(root, installed)) ? 'local-partial-sync' : 'unsupported';
  result.reason = result.local.registeredClosurePresent ?
    'All 71 registered inputs are present and both installed anchors match; full 73-payload provenance and current installer/gameplay acceptance remain unverified. No fetch indicated.' :
    'Original acquisition is recorded; preserve incomplete originals and sync exact missing/invalid registered paths. Full installed payload pins and current installer/gameplay acceptance remain unverified; manual original-chain recovery only.';
  return result;
}
function worms2Plan(inputs, candidate, result) {
  const { root, apps, sources, worms2Notes = '' } = inputs;
  const app = apps.worms2_demo, base = WORMS2.destination;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (candidate?.id !== 'worms-2-demo' || candidate.sourcePage !== WORMS2.sourcePage ||
      (candidate.fixture || candidate.id) !== 'worms-2-demo' ||
      !same(candidate.executables, ['installer-10oct/SETUP.EXE']) ||
      !same(candidate.packages, [{ url: WORMS2.package.url, sha1: WORMS2.package.sha1, type: 'archive', into: 'installer-10oct' }]) ||
      candidate.postExtract?.length || candidate.browser || candidate.localOnly ||
      inputs.manifest.assetRoot !== 'test/binaries/candidates' ||
      digest(JSON.stringify({ exe: app.exe, files: app.files }), 'sha256') !== WORMS2.mappingSHA256 ||
      !app.requiredFiles || app.dlls?.length || app.localFileManifest || app.startupRegistry?.length ||
      !sources.includes('test/candidate-corpus/manifest.json') ||
      ![WORMS2.sourcePage, WORMS2.package.url, WORMS2.package.sha1, WORMS2.package.sha256,
        '7,299,379', WORMS2.setupSHA256, ...Object.values(WORMS2.anchors)].every(pin => worms2Notes.includes(pin))) {
    result.status = 'missing-provenance'; result.local.complete = false;
    result.reason = 'Worms 2 recovery requires its recorded original ZIP/setup/installed anchors and exact registered EXE and 148 companion mappings.';
    return result;
  }
  const packagePath = base + '/Worms2Demo10Oct.zip';
  const states = ['sha1', 'sha256'].map(a => pinnedLocal(root, packagePath, WORMS2.package, a));
  const packageState = states.every(s => s === 'verified') ? 'verified' : states.every(s => s === 'absent') ? 'absent' : 'invalid';
  const setupPath = base + '/installer-10oct/SETUP.EXE';
  const files = [app.exe, ...app.files.map(f => f.url)].map(destination => {
    const name = destination.slice((base + '/installed-10oct/').length);
    const sha256 = WORMS2.anchors[name] || null;
    return { destination, sha256, localState: sha256 ? pinnedLocal(root, destination, { sha256 }, 'sha256') :
      localFile(root, destination) ? 'present-unverified' : 'absent' };
  });
  result.recovery = {
    kind: 'manual-original-installation', automaticExtraction: false,
    historicalAcquisition: 'original-package-and-installer-produced-payload-recorded',
    availability: packageState === 'absent' ? 'missing-after-loss' : packageState === 'invalid' ? 'invalid-local-original' : 'verified-local-original-package',
    records: ['docs/re-notes/worms2-demo.md', 'sources.md (2026-08-22 Worms 2)', 'test/candidate-corpus/manifest.json', 'lib/apps.js'],
    package: { ...WORMS2.package, destination: packagePath, localState: packageState,
      format: 'zip-containing-original-installshield-media', pinProvenance: 'recorded-original-distribution-not-installed-game' },
    setup: { destination: setupPath, sha256: WORMS2.setupSHA256,
      localState: pinnedLocal(root, setupPath, { sha256: WORMS2.setupSHA256 }, 'sha256'),
      completePayloadPins: false, size: null },
    installed: { files, completePayloadPins: false, gameplayReady: false,
      pinProvenance: 'four-historical-installed-sha256-anchors-only',
      registeredClosurePresent: files.every(f => ['verified', 'present-unverified'].includes(f.localState)),
      historicalInstallationFileCount: 158, registeredInputCount: files.length },
    steps: [
      'Preserve every partial laptop sync. Prefer syncing the unchanged retained installed-10oct tree, including all registered destinations. Verify the four historical installed SHA-256 anchors separately; remaining payload hashes are unknown, and presence alone cannot verify recovery.',
      'If only source media survives, retain Worms2Demo10Oct.zip at package.destination and verify its recorded size, SHA-1 and SHA-256 BEFORE any manual extraction. The recorded HTTP URL is historical evidence, not an HTTPS availability claim. This tool performs no download, extraction or installer execution for Worms 2.',
      'The ZIP contains original setup media for installer-10oct/, not installed-10oct/. Reject unsafe archive paths and links before extracting; verify SETUP.EXE against setup.sha256. Its size and the complete setup-media pinset are unknown. A matching bootstrap alone is not a complete installation.',
      'Follow docs/re-notes/worms2-demo.md and test/test-worms2-candidate.js: original Win16 SETUP.EXE -> guest-emitted _INS####._MP plus native INI and zdatai50.dll -> Welcome, destination, program folder, copy and Finish. Retain the unchanged installed C:\\Team 17\\Worms 2 Demo tree. Do not host-extract cabinets or substitute DLLs or patch guest files.',
      'Recheck node tools/fetch-fixture.js worms2_demo --plan after sync. worms2.dat is the installed PE; worms2demo.exe is the promotional launcher. The historical 158-file installation and 149 registered inputs are distinct. Full installed provenance and current gameplay remain unverified. Missing-after-loss is not never-acquired.',
    ],
  };
  result.local = { complete: false, verification: 'incomplete-installed-payload-pinset', missingManifest: false,
    registeredClosurePresent: result.recovery.installed.registeredClosurePresent,
    missing: files.filter(f => f.localState === 'absent').map(f => f.destination),
    invalid: files.filter(f => f.localState === 'invalid').map(f => f.destination) };
  result.status = stat(noLinks(root, base)) ? 'local-partial-sync' : 'unsupported';
  result.reason = 'Original acquisition is recorded; ZIP extraction restores setup media only. Manual InstallShield installation and a complete installed pinset are required; package/setup identity never proves installed-game readiness.';
  return result;
}
function mdk2Plan(inputs) {
  const { root, apps, manifest, sources, mdk2Notes = '' } = inputs;
  const app = apps.mdk2_demo, candidate = manifest.candidates.find(c => c.id === 'mdk2-demo');
  const mapping = (({ exe, files, localFileManifest, exeGuestPath, workingDirectory, requiredFiles, dlls }) =>
    ({ exe, files, localFileManifest, exeGuestPath, workingDirectory, requiredFiles, dlls }))(app);
  const result = { appId: 'mdk2_demo', status: 'missing-provenance', recipe: null,
    local: { complete: false, verification: 'incomplete-installed-payload-pinset', missing: [] },
    provenance: { record: 'test/candidate-corpus/manifest.json', sourcesRecord: 'test/binaries/SOURCES.md', sourcePage: candidate?.sourcePage || null } };
  if (manifest.assetRoot !== 'test/binaries/candidates' ||
      digest(JSON.stringify(candidate) || '', 'sha256') !== MDK2.candidateSHA256 ||
      digest(JSON.stringify(mapping), 'sha256') !== MDK2.mappingSHA256 ||
      app.localManifestIntegrity || app.startupRegistry?.length ||
      !sources.includes('test/candidate-corpus/manifest.json') ||
      ![MDK2.package.sha1, '86,442,069', MDK2.executable.sha256, MDK2.inventory.sha256,
        MDK2.config.sha256, 'unshield', 'Minimum', 'english'].every(pin => mdk2Notes.includes(pin))) {
    result.reason = 'MDK2 recovery requires its exact original IS6 source chain, registered mapping and historical installed anchors.';
    return result;
  }
  const entry = (destination, pin, algorithm = 'sha256') => ({ destination, ...pin,
    localState: pinnedLocal(root, destination, pin, algorithm) });
  const source = entry(MDK2.base + '/sources/MDK2Demo.exe', MDK2.package, 'sha1');
  const executable = entry(app.exe, MDK2.executable);
  const inventory = entry(app.localFileManifest, MDK2.inventory);
  const config = entry(MDK2.base + '/installed/mdk2demo/save/config.lua', MDK2.config);
  // Never parse a changed or partial inventory, or infer payload hashes from
  // its historical digest. A synced inventory alone is not recovered media.
  const files = [];
  if (inventory.localState === 'verified') {
    const data = JSON.parse(fs.readFileSync(noLinks(root, inventory.destination), 'utf8'));
    if (data.schemaVersion !== 1 || !Array.isArray(data.files)) fail('invalid MDK2 inventory');
    for (const item of data.files) {
      const relative = safeRelative(typeof item === 'string' ? item : item.url);
      const destination = MDK2.base + '/' + relative;
      files.push({ destination, sha256: null,
        localState: localFile(root, destination, item.size) ? 'present-unverified' : 'absent-or-invalid' });
    }
  }
  result.recovery = { kind: 'manual-original-installation', automaticExtraction: false,
    historicalAcquisition: 'original-IS6-package-and-installed-anchors-recorded',
    availability: source.localState === 'absent' ? 'missing-after-loss' : source.localState === 'verified' ? 'verified-local-original-package' : 'invalid-local-original',
    records: ['docs/re-notes/mdk2-demo.md', 'test/candidate-corpus/manifest.json', 'lib/apps.js'],
    package: { ...source, format: 'original-installshield-6-self-extractor', pinProvenance: 'recorded-source-size-and-sha1-only' },
    installed: { executable, inventory, config, files, completePayloadPins: false, gameplayReady: false,
      historicalInstalledTreeFileCount: 28, pinProvenance: 'historical-executable-inventory-and-launcher-config-anchors-only' },
    steps: [
      'Preserve every partial or concurrent laptop sync. Prefer syncing the unchanged complete installed/mdk2demo tree AND .wine-assembly-browser.json; verify installed anchors separately from source media. Inventory hash and file presence are not a complete payload pinset.',
      'If only source media survives, retain the original MDK2Demo.exe at package.destination. Verify its recorded 86442069 bytes and SHA-1 BEFORE any manual extraction. Source SHA-256 is unknown. This tool performs no download, extraction, installer execution or configuration writes for MDK2.',
      'The documented manual chain is original IS6 self-extractor -> setup/data1.cab and data2.cab -> unshield groups Minimum + english -> installed/mdk2demo. Reject unsafe archive paths and links before extraction. tools/is5-extract.js refuses this IS6 cabinet version; a ZIP parser cannot recover this installation.',
      'MDK2.exe is the hardware launcher; the registered game is mdk2Main.exe. Preserve save/config.lua from the documented launcher capture, the english local.zip and all companion archives/music. The candidate preparation writes the 88-byte config and generates the browser inventory; these are prepared state, not untouched source media. Recheck --plan after sync. Current startup UNKNOWN and gameplay/performance remain unqualified.',
    ] };
  const anchors = [executable, inventory, config];
  result.local.missingManifest = inventory.localState === 'absent';
  result.local.missing = anchors.filter(e => e.localState === 'absent').map(e => e.destination);
  result.local.invalid = anchors.filter(e => e.localState === 'invalid').map(e => e.destination);
  result.status = stat(noLinks(root, MDK2.base)) ? 'local-partial-sync' : 'unsupported';
  result.reason = 'Original acquisition is recorded; IS6/manual preparation required. Source, installed anchors and prepared inventory/config are distinct; complete installed payload hashes are unknown.';
  return result;
}
function disciples2Plan(inputs) {
  const { root, apps, manifest, sources, disciples2Notes = '' } = inputs;
  const app = apps.disciples2_demo, candidate = manifest.candidates.find(c => c.id === 'disciples2-demo');
  const mapping = (({ exe, files, localFileManifest, exeGuestPath, workingDirectory, requiredFiles, dlls }) =>
    ({ exe, files, localFileManifest, exeGuestPath, workingDirectory, requiredFiles, dlls }))(app);
  const result = { appId: 'disciples2_demo', status: 'missing-provenance', recipe: null,
    local: { complete: false, verification: 'incomplete-installed-payload-pinset', missing: [] },
    provenance: { record: 'test/candidate-corpus/manifest.json', sourcesRecord: 'test/binaries/SOURCES.md', sourcePage: candidate?.sourcePage || null } };
  if (manifest.assetRoot !== 'test/binaries/candidates' ||
      digest(JSON.stringify(candidate) || '', 'sha256') !== DISCIPLES2.candidateSHA256 ||
      digest(JSON.stringify(mapping), 'sha256') !== DISCIPLES2.mappingSHA256 ||
      app.localManifestIntegrity || app.startupRegistry?.length ||
      !['https://archive.org/details/win-98-games-a-d.-7z', 'Win98_Games-A-D.7z',
        '7,169,873,753', 'c53417bcc617790d9671ec385c49ee6f018846c9',
        '7610b389f075be9f4ea8b521157e87d2'].every(pin => sources.includes(pin)) ||
      ![DISCIPLES2.source.sha256, '143,913,296', DISCIPLES2.executable.sha256,
        DISCIPLES2.heapDLL.sha256, 'WiseMain', '128 files174933888B'].every(pin => disciples2Notes.includes(pin))) {
    result.reason = 'Disciples II recovery requires its recorded collection, original Wise installer identity, exact registered mapping and installed anchors.';
    return result;
  }
  const entry = (destination, pin) => ({ destination, ...pin,
    localState: pinnedLocal(root, destination, pin, 'sha256') });
  const source = entry('test/binaries/win98-games-a-d/Discipless2_demo-D3D.exe', DISCIPLES2.source);
  const files = [entry(app.exe, DISCIPLES2.executable), ...app.dlls.map(destination =>
    destination.endsWith('/shw32.dll') ? entry(destination, DISCIPLES2.heapDLL) :
      { destination, sha256: null, localState: localFile(root, destination) ? 'present-unverified' : 'absent-or-invalid' })];
  // There is no retained inventory digest here. Never parse an arbitrary sync
  // inventory or promote its contents/presence into authentic payload pins.
  const inventory = { destination: app.localFileManifest, sha256: null,
    localState: localFile(root, app.localFileManifest) ? 'present-unverified' : 'absent-or-invalid' };
  result.recovery = { kind: 'manual-original-installation', automaticExtraction: false,
    historicalAcquisition: 'collection-original-Wise-installer-and-installed-anchors-recorded',
    availability: source.localState === 'absent' ? 'missing-after-loss' : source.localState === 'verified' ? 'verified-local-original-installer' : 'invalid-local-original',
    records: ['docs/re-notes/disciples2-demo.md', 'test/candidate-corpus/manifest.json', 'test/binaries/SOURCES.md', 'lib/apps.js'],
    package: { ...source, url: null, sha1: null, sourcePage: candidate.sourcePage,
      format: 'original-wise-installer', pinProvenance: 'historical-original-installer-size-and-sha256',
      collectionArchive: { filename: 'Win98_Games-A-D.7z', url: null, size: 7169873753,
        sha1: 'c53417bcc617790d9671ec385c49ee6f018846c9', md5: '7610b389f075be9f4ea8b521157e87d2',
        sha256: null, localState: 'not-assessed', format: '7z',
        pinProvenance: 'test/binaries/SOURCES.md-original-archive-metadata' } },
    installed: { files, inventory, completePayloadPins: false, gameplayReady: false,
      historicalInstalledTreeFileCount: 128, historicalInstalledTreeBytes: 174933888 },
    steps: [
      'Preserve every partial or concurrent laptop sync. Prefer syncing the unchanged complete 128-file installed tree plus .wine-assembly-browser.json into the registered destinations. Verify the original installer separately from installed EXE/SHW32 anchors; the complete per-file pinset and inventory digest are unavailable here.',
      'Recover Discipless2_demo-D3D.exe from the documented Archive.org Win98 Games A-D collection or an authentic retained local original. The outer Win98_Games-A-D.7z has separate recorded size/SHA-1/MD5 pins; its SHA-256, direct member URL and exact internal archive path are unknown; do not guess them. Verify the outer archive before separate manual 7z extraction, and verify 143913296 bytes and installer SHA-256 BEFORE any manual extraction or installation of the Wise payload. This tool downloads, extracts and executes nothing for Disciples II.',
      'The original is a Wise installer (WiseMain/Wise0132.dll); exact engine version is unknown and 7-Zip 23.01 could not open it. ZIP/CAB/InstallShield extraction is not supported. Reject unsafe paths and links before any separate extraction. The documented ordinary wizard reaches Welcome, Destination Location, Program Manager Group, Start Installation and Installation Complete; export Program Files/Strategy First/Disciples II Demo into installed/.',
      'Keep the bundled shw32.dll, c4dll-r.dll, msvcrt.dll, mss32.dll and binkw32.dll at the exact registered paths. Never substitute the first Disciples demo. Recheck --plan after sync. Historical gameplay remains historical; current readiness, audio, logical FPS and postbattle Load fidelity are not established by matching these anchors. No historical helper, controller or endpoint is executed.',
    ] };
  result.local.missing = files.filter(e => ['absent', 'absent-or-invalid'].includes(e.localState)).map(e => e.destination);
  result.local.invalid = files.filter(e => e.localState === 'invalid').map(e => e.destination);
  result.local.missingManifest = inventory.localState === 'absent-or-invalid';
  result.status = stat(noLinks(root, DISCIPLES2.base)) ? 'local-partial-sync' : 'unsupported';
  result.reason = 'Original collection acquisition is recorded; Wise/manual recovery only. Source and installed anchors remain distinct; full installed payload pins and direct source URL are unknown.';
  return result;
}
function bg2Plan(inputs) {
  const { root, apps, manifest, sources, bg2SourceRecord = '', bg2InstalledRecord = '', bg2Notes = '' } = inputs;
  const app = apps.baldurs_gate2_demo, candidate = manifest.candidates.find(c => c.id === 'baldurs-gate2-demo');
  const result = { appId: 'baldurs_gate2_demo', status: 'missing-provenance', recipe: null,
    local: { complete: false, verification: 'historical-installed-identities-browser-metadata-unverified', missing: [] } };
  if (manifest.assetRoot !== 'test/binaries/candidates' ||
      digest(JSON.stringify(candidate) || '', 'sha256') !== BG2.candidateSHA256 ||
      digest(JSON.stringify(app), 'sha256') !== BG2.mappingSHA256 ||
      digest(bg2SourceRecord, 'sha256') !== BG2.sourceRecordSHA256 ||
      digest(bg2InstalledRecord, 'sha256') !== BG2.installedRecordSHA256 ||
      !sources.includes('test/candidate-corpus/manifest.json') ||
      !['645 expected', '850839386', 'case-insensitive', '75-byte',
        '944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b'].every(s => bg2Notes.includes(s))) {
    result.reason = 'BG2 requires unchanged historical source/installed records and exact registered mapping, including persistent saves; no acquisition or extraction authorized.';
    return result;
  }
  // Only authenticated data fields are consumed; controller text and old
  // sandbox/channel identifiers are never executed or contacted.
  const sourceRecord = JSON.parse(bg2SourceRecord), installedRecord = JSON.parse(bg2InstalledRecord);
  const parts = sourceRecord.acquisition.parts.map(p => {
    const destination = BG2.base + '/source/' + safeRelative(p.name);
    const states = ['sha1', 'sha256'].map(a => pinnedLocal(root, destination, p, a));
    return { name: p.name, destination, url: p.url, size: p.size, sha1: p.sha1, sha256: p.sha256,
      localState: states.every(s => s === 'verified') ? 'verified' : states.every(s => s === 'absent') ? 'absent' : 'invalid' };
  });
  const files = installedRecord.files.map(p => ({ destination: BG2.base + '/' + safeRelative(p.path),
    size: p.size, sha256: p.sha256, localState: pinnedLocal(root, BG2.base + '/' + p.path, p, 'sha256') }));
  // Browser metadata can be half-written during laptop sync. Do not parse it
  // or promote arbitrary manifest paths/hashes to original payload provenance.
  const inventoryStat = stat(noLinks(root, app.localFileManifest));
  const inventory = { destination: app.localFileManifest, size: null, sha256: null,
    localState: inventoryStat?.nlink === 1 && localFile(root, app.localFileManifest) ? 'present-unverified' : 'absent-or-invalid' };
  const identitiesVerified = files.every(f => f.localState === 'verified');
  result.recovery = { kind: 'manual-original-installation', automaticExtraction: false,
    historicalAcquisition: 'seven-original-Wise-parts-and-exact-installed-assembly-recorded',
    availability: parts.every(p => p.localState === 'absent') ? 'missing-after-loss' :
      parts.every(p => p.localState === 'verified') ? 'verified-local-original-split-installer' : 'partial-or-invalid-local-original',
    records: [BG2.sourceRecord, BG2.installedRecord, 'docs/re-notes/baldurs-gate2-demo.md', 'test/candidate-corpus/manifest.json', 'lib/apps.js'],
    collectionArchive: { ...sourceRecord.sourceArchive, sha256: null, localState: 'not-assessed', format: '7z' },
    installer: { format: 'split-Wise-wrapper-around-InstallShield', parts, totalBytes: 647670892,
      concatenationOrder: parts.map(p => p.name),
      pinProvenance: sourceRecord.acquisition.digestProvenance,
      concatenatedSHA256: null, innerSetupCompletePayloadPins: false,
      innerSetup: [
        { name: 'data1.hdr', sha256: '1b006399559c55ff08fa517e8b721bfba33825175be9e37562b3c53fd6029c6d', size: null },
        { name: 'setup.inx', sha256: '5acac56439c38e52d506916c9f3ccd7a94b69bb8742e65a700c4220a24172dfd', size: null },
      ] },
    installed: { files, inventory, completePayloadPins: true, identitiesVerified, gameplayReady: false,
      historicalInstalledTreeFileCount: 645, historicalInstalledTreeBytes: 850839386,
      pinProvenance: '20261015-retained-comparison-including-reconstructed-aliases-not-publisher-authentication',
      recordSHA256: BG2.installedRecordSHA256 },
    steps: [
      'Preserve every partial or concurrent laptop sync, original modules, characters and save/mpsave files. Prefer syncing the unchanged retained 645-file installed tree to installed.files destinations; verify all size/SHA-256 identities. Never overwrite an existing tree. Missing-after-loss is not never-acquired.',
      'If only source media survives, retain all seven original parts at installer.parts destinations. Verify size, SHA-1 and SHA-256 BEFORE any separate manual extraction. Concatenate EXE, W02, W03, W04, W05, W06, W07 in that order. The 7z collection archive is a different identity with its own size/SHA-1; its SHA-256 and the concatenated installer SHA-256 are UNKNOWN (null). Individual recorded member URLs do not require downloading the whole collection.',
      'This tool downloads, extracts, compiles and executes nothing for BG2. Reconstruct fresh helpers/channels for separately authorized recovery; closed historical controller scripts and sandbox endpoints are DATA only. In a fresh empty destination, the documented chain uses REWise c3d3b68903a90ec53ff7b0a4ae704adc6302814b -> outer/MAINDIR -> unshield 1.5.1-1 (binary SHA-256 b3068676d8c931bb98ed339f696a28def9077ea7433939f651448da47c18a35a) -> inner groups. Reject unsafe paths, symlinks and hardlinks before any extraction. The full inner setup pinset is UNKNOWN; metadata anchors alone cannot certify it.',
      'Follow the original group mapping: hd0_cab at root; hd0_cache/characters/data/music/override/scripts/sounds into the matching subdirectories, then case-insensitive Extra overlays, retaining the original CD2 resource tree. Reconstruct only the documented 75-byte CRLF baldur.ini aliases HD0/CD1-CD4, never gameplay settings. Compare all 645 files against the sealed installed record. Keep source parts separate from the installed BGMain.exe; neither the split EXE nor Extra alone is the complete game.',
      'Retain or separately regenerate .wine-assembly-browser.json with 644 support entries after full comparison. Its size/SHA-256 are UNKNOWN, and this plan deliberately ignores its mutable contents. Recheck --plan after sync. Even a verified installed comparison cannot qualify browser metadata, current gameplay, audio or CPU results. Recovery preparation links to perf-suite T-797f7d86; it creates no new measurement or qualification.',
    ] };
  result.local.missing = files.filter(f => f.localState === 'absent').map(f => f.destination);
  result.local.invalid = files.filter(f => f.localState === 'invalid').map(f => f.destination);
  result.local.missingManifest = inventory.localState === 'absent-or-invalid';
  result.status = stat(noLinks(root, BG2.base)) ? 'local-partial-sync' : 'unsupported';
  result.reason = 'Manual original split-Wise/InstallShield recovery only; all historical installed identities are checked separately from source parts and unpinned browser metadata. Current gameplay remains unverified.';
  return result;
}
function arcanumPlan(inputs) {
  const { root, manifest, apps, sources, arcanumNotes = '', arcanumIdentityNotes = '' } = inputs;
  const candidate = manifest.candidates.find(c => c.id === 'arcanum-demo');
  const app = apps.arcanum_demo;
  const { exe, files, localFileManifest, requiredFiles, dlls } = app;
  const result = { appId: 'arcanum_demo', status: 'missing-provenance', recipe: null,
    local: { complete: false, verification: 'incomplete-installed-payload-pinset', missing: [] },
    provenance: { record: 'test/candidate-corpus/manifest.json', sourcesRecord: 'test/binaries/SOURCES.md', sourcePage: candidate?.sourcePage || null } };
  if (manifest.assetRoot !== 'test/binaries/candidates' ||
      digest(JSON.stringify(candidate) || '', 'sha256') !== ARCANUM.candidateSHA256 ||
      digest(JSON.stringify({ exe, files, localFileManifest, requiredFiles, dlls }), 'sha256') !== ARCANUM.mappingSHA256 ||
      app.localManifestIntegrity || app.startupRegistry?.length ||
      !sources.includes('test/candidate-corpus/manifest.json') ||
      !['Sierra/Arcanum Preview/', 'Setup.msi', 'Setup1.cab', 'missing.dat', '328 bytes', '36-file tree'].every(p => arcanumNotes.includes(p)) ||
      !arcanumIdentityNotes.includes(ARCANUM.executableSHA256)) {
    result.reason = 'Arcanum recovery requires its recorded original RAR, exact installed mapping, historical MSI preparation notes and executable identity.';
    return result;
  }
  const unpinned = destination => {
    const info = stat(noLinks(root, destination));
    return { destination, size: null, sha256: null,
      localState: !info ? 'absent' : info.isFile() && info.nlink === 1 && info.size > 0 ? 'present-unverified' : 'invalid' };
  };
  const packagePath = ARCANUM.base + '/ArcanumDemo.rar', pkg = candidate.packages[0];
  const installedFiles = [{ destination: exe, size: null, sha256: ARCANUM.executableSHA256,
    localState: pinnedLocal(root, exe, { sha256: ARCANUM.executableSHA256 }, 'sha256') }, ...dlls.map(unpinned)];
  const inventory = unpinned(localFileManifest);
  result.recovery = { kind: 'manual-original-installation', automaticExtraction: false,
    historicalAcquisition: 'original-RAR-and-prepared-installed-tree-recorded',
    availability: 'recorded-original-not-never-acquired',
    records: ['test/candidate-corpus/manifest.json', 'docs/re-notes/arcanum-demo.md', 'docs/re-notes/arcanum-current-gameplay-20261202.md', 'lib/apps.js'],
    collectionArchive: null,
    package: { ...pkg, destination: packagePath, format: 'original-rar-distribution', sha256: null,
      localState: pinnedLocal(root, packagePath, pkg, 'sha1'), pinProvenance: 'recorded-original-size-and-sha1-only' },
    installer: { format: 'MSI-with-Setup1.cab', completePayloadPins: false,
      files: ['Setup.exe', 'Setup.msi', 'Setup1.cab'].map(name => unpinned(ARCANUM.base + '/' + name)) },
    installed: { files: installedFiles, inventory, completePayloadPins: false, gameplayReady: false,
      historicalPreparedTreeFileCount: 36, executablePinProvenance: 'historical-20261202-local-observation-not-publisher-authentication',
      preparationAsset: { destination: ARCANUM.base + '/installed/data/art/missing.dat', size: 328, sha256: null,
        origin: 'historical-addition-content-and-origin-UNKNOWN', localState: unpinned(ARCANUM.base + '/installed/data/art/missing.dat').localState } },
    steps: [
      'Preserve every partial or concurrent sync, original module and save. Prefer syncing the unchanged complete prepared 36-file installed tree plus .wine-assembly-browser.json. Only the EXE has a retained hash here; the complete per-file pinset and inventory digest are UNKNOWN. Presence never certifies readiness; this tool does not parse a partial inventory.',
      'If only source media survives, retain original ArcanumDemo.rar at package.destination and verify 260344675 bytes and recorded SHA-1 before separate manual recovery. RAR SHA-256 is UNKNOWN. No separate collection archive is recorded. A local ArcanumDemo.zip repack and __MACOSX forks are not original distribution identities. This tool downloads, extracts and executes nothing for Arcanum.',
      'Historical preparation used unar (p7zip failed), copied Sierra/Arcanum Preview/, overlaid msiextract Setup.msi output from Setup1.cab under SOURCEDIR/Sierra/Arcanum Preview/, removed data/proto/ and stray msiexec.exe, lowercased names and added data/art/missing.dat (328 bytes). Setup media sizes/hashes and that added file content/origin are UNKNOWN here: do not fabricate them or claim this chain is fully reproducible. Recover retained authentic prepared files separately. Reject unsafe paths, links and case collisions before any separate extraction; never apply removals to a partial live sync.',
      'Keep the registered native binkw32.dll and mss32.dll; no substitute DLLs or guest patches. Recheck node tools/fetch-fixture.js arcanum_demo --plan after sync. Historical qualifications, current heap/startup blockers and all OPEN/UNKNOWN/rejected scopes stand. Closed helpers and endpoints are DATA only; reconstruct fresh helpers/channels for future authorized runs. Link future original gameplay snapshot/WARP recovery to perf-suite T-797f7d86-2926-4c12-9343-2d1e89762b43; this recipe establishes no gameplay or CPU result.',
    ] };
  const observed = [...installedFiles, inventory];
  result.local.missing = observed.filter(f => f.localState === 'absent').map(f => f.destination);
  result.local.invalid = observed.filter(f => f.localState === 'invalid').map(f => f.destination);
  result.local.missingManifest = inventory.localState === 'absent';
  result.status = stat(noLinks(root, ARCANUM.base)) ? 'local-partial-sync' : 'unsupported';
  result.reason = 'Original acquisition is recorded; read-only RAR/MSI recovery only. Distribution, unpinned setup media and historically prepared installation are distinct; complete payload provenance remains UNKNOWN.';
  return result;
}
// The original ZIP and its unchanged payloads have independent maintained
// identities. Unlike presence-only recipes, certify every payload and the
// exact companion mappings, including the original zero-byte TESTDIR.TMP.
function returnFirePlan(inputs) {
  const { root, apps, manifest, sources, returnFireInventory: inventory } = inputs;
  const appId = 'return_fire_demo', app = apps[appId];
  const candidate = manifest.candidates.find(c => c.id === RECIPES[appId].candidate);
  const destination = 'test/binaries/candidates/return-fire-demo';
  const exe = 'RFIRE/DEMO.EXE', metadata = destination + '/.wine-assembly-browser.json';
  const result = { appId, status: 'missing-provenance', recipe: null, reason: null,
    local: { complete: false, verification: 'registered-inventory-size-and-sha256', missingManifest: true, missing: [], invalid: [] },
    provenance: { record: 'test/candidate-corpus/manifest.json', sourcesRecord: 'test/binaries/SOURCES.md',
      payloadRecord: 'test/candidate-corpus/return-fire-demo-files.json', sourcePage: candidate?.sourcePage || null } };
  const pkg = candidate?.packages?.[0];
  if (manifest.assetRoot !== 'test/binaries/candidates' || candidate?.fixture ||
      candidate?.sourcePage !== 'https://archive.org/details/Rfire' || !candidate.localOnly ||
      candidate.packages?.length !== 1 || pkg.url !== 'https://archive.org/download/Rfire/RFIRE.zip' ||
      pkg.type !== 'archive' || pkg.into !== '.' || pkg.destination || candidate.postExtract?.length ||
      !Number.isSafeInteger(pkg.size) || pkg.size <= 0 || pkg.size > LIMIT ||
      !/^[a-f0-9]{64}$/.test(pkg.sha256 || '') || !/^[a-f0-9]{40}$/.test(pkg.sha1 || '') ||
      candidate.browser?.fileRoot !== 'RFIRE' || candidate.browser?.exe !== exe ||
      JSON.stringify(candidate.executables) !== JSON.stringify([exe]) ||
      app.exe !== destination + '/' + exe || app.localFileManifest !== metadata ||
      app.files?.length !== 0 || app.dlls?.length || !app.requiredFiles ||
      !sources.includes('test/candidate-corpus/manifest.json') ||
      inventory?.schemaVersion !== 1 || inventory.sourceSha1 !== pkg.sha1 || !Array.isArray(inventory.files) || !inventory.files.length) {
    result.reason = 'Return Fire source package, payload inventory or registered mapping provenance mismatch.';
    return result;
  }
  const requiredFiles = [], names = new Set();
  for (const file of inventory.files) {
    const relative = 'RFIRE/' + safeRelative(file.path);
    if (names.has(relative.toLowerCase()) || !Number.isSafeInteger(file.size) || file.size < 0 ||
        !/^[a-f0-9]{64}$/.test(file.sha256 || '')) fail('invalid Return Fire payload inventory');
    names.add(relative.toLowerCase());
    requiredFiles.push({ path: relative, size: file.size, sha256: file.sha256 });
  }
  if (!requiredFiles.some(f => f.path === exe)) fail('Return Fire inventory missing executable');
  const expected = requiredFiles.filter(f => f.path !== exe).map(f => ({ url: f.path,
    vfsPath: 'c:\\' + f.path.slice('RFIRE/'.length).replaceAll('/', '\\'), size: f.size }));
  const local = result.local;
  for (const file of requiredFiles) {
    const relative = destination + '/' + file.path;
    const state = pinnedLocal(root, relative, file, 'sha256');
    if (state !== 'verified') local[state === 'absent' ? 'missing' : 'invalid'].push(relative);
  }
  const filename = noLinks(root, metadata), info = stat(filename);
  if (info?.isFile() && info.nlink === 1 && info.size <= 1024 * 1024) {
    try {
      const browser = JSON.parse(fs.readFileSync(filename, 'utf8'));
      // Order is immaterial; URL, VFS path, size and multiplicity are not.
      const rows = browser.files?.map(f => ({ url: f.url, vfsPath: f.vfsPath, size: f.size }));
      const sorted = rows => rows.sort((a, b) => a.url.localeCompare(b.url));
      local.missingManifest = browser.schemaVersion !== 1 || !rows ||
        browser.files.some(f => Object.keys(f).some(k => !['url', 'vfsPath', 'size'].includes(k))) ||
        JSON.stringify(sorted(rows)) !== JSON.stringify(sorted(expected));
    } catch { /* A partial sync inventory is preserved, never regenerated. */ }
  }
  local.complete = !local.missingManifest && !local.missing.length && !local.invalid.length;
  result.provenance.recordedSHA256 = pkg.sha256;
  result.provenance.packageHashes = { sha256: pkg.sha256, sha1: pkg.sha1 };
  if (local.complete) { result.status = 'local-complete'; return result; }
  result.recipe = { candidate: candidate.id, destination, fileRoot: 'RFIRE', exe, url: pkg.url,
    hashes: result.provenance.packageHashes, size: pkg.size, format: 'zip', requiredFiles,
    exactPayloads: true, generateManifest: true };
  result.status = stat(noLinks(root, destination)) ? 'local-partial-sync' : 'files-not-local-known-recipe';
  if (result.status === 'local-partial-sync') result.reason = 'Existing incomplete or invalid fixture preserved; never download or merge over laptop sync.';
  return result;
}

function preparationPlan(appId, inputs) {
  const candidate = inputs.manifest.candidates?.find(c => c.id === PREPARATIONS[appId]);
  const preparation = candidate?.preparation;
  const result = { appId, registeredApp: false, registeredPreparation: true,
    status: 'missing-provenance', recipe: null, reason: null,
    local: { complete: false, verification: 'original-installer-only-not-installed-payload',
      missingManifest: false, missing: [], invalid: [] },
    provenance: { record: 'test/candidate-corpus/manifest.json', sourcePage: candidate?.sourcePage || null } };
  const pkg = preparation?.package;
  if (preparation?.id !== appId || preparation.kind !== 'manual-original-installer' ||
      inputs.manifest.assetRoot !== 'test/binaries/candidates' || candidate.packages?.length !== 0 ||
      !inputs.sources.includes('test/candidate-corpus/manifest.json') ||
      !/^https:\/\//.test(candidate.sourcePage || '') || pkg?.url !== null ||
      pkg?.destination !== 'test/binaries/candidates/civilization-3-demo/Civ3-GameoftheYear.exe' ||
      !Number.isSafeInteger(pkg?.size) || pkg.size <= 0 ||
      !/^[a-f0-9]{40}$/.test(pkg?.sha1 || '') || !/^[a-f0-9]{64}$/.test(pkg?.sha256 || '') ||
      preparation.acquisition?.status !== 'previously-acquired' ||
      !Number.isFinite(Date.parse(preparation.acquisition?.recordedAt)) ||
      preparation.acquisition?.record !== 'docs/re-notes/civilization-3-demo.md') {
    result.reason = 'Missing or invalid recorded original-installer preparation metadata; no acquisition or installed route inferred.';
    return result;
  }
  const states = Object.fromEntries(['sha1', 'sha256'].map(a => [a, pinnedLocal(inputs.root, pkg.destination, pkg, a)]));
  const state = Object.values(states).every(s => s === 'verified') ? 'verified' :
    Object.values(states).every(s => s === 'absent') ? 'absent' : 'invalid';
  result.status = state === 'verified' ? 'preparation-package-verified' :
    state === 'absent' ? 'preparation-media-missing' : 'preparation-media-invalid';
  if (state === 'absent') result.local.missing.push(pkg.destination);
  if (state === 'invalid') result.local.invalid.push(pkg.destination);
  result.recovery = { kind: 'manual-original-installer', automaticExtraction: false,
    downloadCommand: ['node', 'tools/fetch-civ3-installer.cjs'],
    historicalAcquisition: 'complete-original-installer-recorded-in-volatile-storage; installed state unverified',
    acquisition: preparation.acquisition,
    availability: state === 'absent' ? 'missing-after-loss' : state === 'invalid' ? 'invalid-local-original' : 'verified-local-original-package',
    records: ['test/candidate-corpus/manifest.json#' + candidate.id, preparation.acquisition.record],
    package: { ...pkg, localState: state, verifiedAlgorithms: state === 'verified' ? ['sha1', 'sha256'] : [],
      pinProvenance: 'coordinator-measured original installer, 2026-11-27; not publisher signatures or installed payload pins' },
    installed: { completePayloadPins: false, gameplayReady: false, mapping: 'unverified',
      dependencyClosure: 'unknown', trialActivation: 'unknown', originalDecoderEquivalence: 'unknown' },
    steps: [
      'Preserve every partial concurrent sync. Recover the unchanged original Civ3-GameoftheYear.exe from a retained copy, or run node tools/fetch-civ3-installer.cjs to refresh the normal public download workflow and verify recorded size/SHA-1/SHA-256. The helper only fetches the installer; it never extracts, installs or runs it.',
      'Recheck node tools/fetch-fixture.js civilization_3_demo_preparation --plan. A verified installer is only preparation media: no installed app, guest acceptance or gameplay is established.',
      'Only after exact media verification and fresh native input/query/PNG gates, ordinary Wise setup may be investigated in a separately bounded original scope. Observe the actual wizard before using its normal controls; the absolute installed directory and setup controls have not been verified. Preserve trial components and normal trial behavior.',
      'Retain the installer separately from any resulting guest filesystem/registry and installed file inventory. Verify actual installed destinations, dependency closure and original decoder output before adding an installed APPS route. Host-reconstructed WAVs and raw archive CRC checks do not prove installer output. See docs/re-notes/civilization-3-demo.md.'
    ] };
  result.reason = 'Registered preparation only; original installer identity is separate from unverified installed mapping, dependencies and trial startup. No runnable app or gameplay promotion.';
  return result;
}

function plan(appId, inputs) {
  const { root, apps, manifest, sources } = inputs;
  if (Object.hasOwn(PREPARATIONS, appId)) return preparationPlan(appId, inputs);
  const app = apps[appId];
  if (!app) fail(`unknown registered appId: ${appId}`);
  if (appId === 'return_fire_demo') return returnFirePlan(inputs);
  if (appId === 'arcanum_demo') return arcanumPlan(inputs);
  if (appId === 'mdk2_demo') return mdk2Plan(inputs);
  if (appId === 'disciples2_demo') return disciples2Plan(inputs);
  if (appId === 'baldurs_gate2_demo') return bg2Plan(inputs);
  const exe = physical(safeRelative(app.exe));
  const required = [{ url: exe }];
  for (const item of app.files || []) required.push(typeof item === 'string' ? { url: item } : item);
  let manifestMissing = false;
  let verification = 'presence-and-recorded-sizes-only';
  if (app.localFileManifest) {
    const relative = physical(safeRelative(app.localFileManifest));
    const filename = noLinks(root, relative);
    if (!stat(filename)) manifestMissing = true;
    else {
      const local = JSON.parse(fs.readFileSync(filename, 'utf8'));
      if (local.schemaVersion !== 1 || !Array.isArray(local.files)) fail('invalid local file manifest');
      for (const item of local.files) {
        const url = typeof item === 'string' ? item : item.url;
        required.push({ ...(typeof item === 'object' ? item : {}), url: path.posix.dirname(relative) + '/' + safeRelative(url) });
      }
      if (app.localManifestIntegrity) {
        // Use the ordinary hosts' opt-in contract, including the inventory pin,
        // exact companion mappings and every payload identity. Keep path/link
        // checks on all reads, including the registry-nominated inventory.
        validateLocalManifestSync(app, local, {
          resolve: url => path.posix.dirname(relative) + '/' + safeRelative(url),
          read: url => fs.readFileSync(noLinks(root, physical(safeRelative(url)))),
          sha256: bytes => digest(bytes, 'sha256'),
        });
        verification = 'registered-inventory-size-and-sha256';
      }
    }
  }
  const missing = required.filter(item => !localFile(root, item.url, item.size) && !item.optional).map(item => item.url);
  const candidates = manifest.candidates || [];
  const spec = RECIPES[appId];
  const candidate = candidates.find(c => c.id === spec?.candidate) || candidates.find(c => {
    const prefix = `${manifest.assetRoot}/${c.fixture || c.id}/`;
    return exe.startsWith(prefix);
  });
  const result = {
    appId, status: 'unsupported', local: { complete: !manifestMissing && missing.length === 0, verification, missingManifest: manifestMissing, missing },
    provenance: { record: 'test/candidate-corpus/manifest.json', sourcesRecord: 'test/binaries/SOURCES.md', sourcePage: candidate?.sourcePage || null },
    reason: null, recipe: null,
  };
  if (appId === 'captain_claw_demo') return clawPlan(inputs, candidate, result);
  if (appId === 'gta2_demo') return gta2Plan(inputs, candidate, result);
  if (appId === 'worms2_demo') return worms2Plan(inputs, candidate, result);
  if (['diablo2_demo', 'diablo2_demo_installer'].includes(appId)) return diablo2Plan(inputs, candidate, result);
  if (['heroes3_demo', 'heroes3_demo_installer'].includes(appId)) return heroes3Plan(inputs, candidate, result);
  if (['little_fighter_2', 'little_fighter_2_installer'].includes(appId)) return lf2Plan(inputs, candidate, result);
  // Manual recovery planners above own their exact DLL registrations and pins.
  // For every other app, DLL seeds are required just as in the ordinary host.
  result.local.missing.push(...(app.dlls || []).filter(url => !localFile(root, url)));
  result.local.complete = !manifestMissing && result.local.missing.length === 0;
  if (result.local.complete) { result.status = 'local-complete'; return result; }
  if (!candidate) { result.status = 'missing-provenance'; result.reason = 'No candidate package mapping for registered paths; SOURCES.md may require a manual recipe.'; return result; }
  if (!candidate.sourcePage || !/^https:\/\//.test(candidate.sourcePage) || !sources.includes('test/candidate-corpus/manifest.json')) {
    result.status = 'missing-provenance'; result.reason = 'Missing authentic recorded sourcePage or SOURCES.md manifest authority.'; return result;
  }
  const packages = candidate.packages || [];
  const pins = packages.map(p => Object.fromEntries(['sha256', 'sha1'].filter(a => new RegExp(`^[a-f0-9]{${a === 'sha256' ? 64 : 40}}$`, 'i').test(p[a] || '')).map(a => [a, p[a].toLowerCase()])));
  if (!packages.length || pins.some(p => !Object.keys(p).length) || packages.some(p => !/^https:\/\//.test(p.url || ''))) {
    result.status = 'missing-provenance'; result.reason = 'Never acquired or missing recorded exact package URL/hash; sourcePage alone is not a download recipe.'; return result;
  }
  if (!spec || packages.length !== 1 || packages[0].type !== 'archive' || !/\.zip$/i.test(new URL(packages[0].url).pathname) ||
      candidate.postExtract?.length || packages[0].into || packages[0].destination) {
    result.reason = 'Recorded package exists, but no supported direct ZIP-to-registered-path recipe; installer/SFX and postExtract are never executed.'; return result;
  }
  const destination = `${safeRelative(manifest.assetRoot)}/${safeRelative(candidate.fixture || candidate.id)}`;
  if (!exe.startsWith(destination + '/') || (spec.inlineFiles ? app.localFileManifest != null :
      app.localFileManifest !== destination + '/.wine-assembly-browser.json')) fail('recipe does not match registered paths');
  const requiredFiles = (spec.inlineFiles ? [...required, ...(app.dlls || []).map(url => ({ url }))] : [])
    .filter(item => !item.optional).map(item => {
      const relative = physical(safeRelative(item.url));
      if (!relative.startsWith(destination + '/' + spec.fileRoot + '/')) fail('recipe dependency outside recorded fileRoot');
      return { path: relative.slice(destination.length + 1), size: item.size };
    });
  result.recipe = { candidate: candidate.id, destination, fileRoot: spec.fileRoot, exe: exe.slice(destination.length + 1), url: packages[0].url, hashes: pins[0], size: packages[0].size || null, format: 'zip', requiredFiles, generateManifest: !spec.inlineFiles };
  result.provenance.recordedSHA256 = pins[0].sha256 || null;
  result.status = 'files-not-local-known-recipe';
  if (stat(noLinks(root, destination))) {
    result.status = 'local-partial-sync';
    result.reason = 'Fixture directory already exists but is incomplete; preserve laptop sync and do not download or merge. Recheck after sync or recover manually.';
  }
  return result;
}

// Validate the full central directory and every local header before returning
// any bytes for publication. Only ordinary stored/deflated ZIP entries qualify.
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function unzip(bytes, limit = LIMIT) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 22 || bytes.length > limit) fail('ZIP size limit/invalid archive');
  let end = bytes.length - 22;
  while (end >= Math.max(0, bytes.length - 65557) && bytes.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < Math.max(0, bytes.length - 65557)) fail('ZIP end record missing (SFX/installer unsupported)');
  if (end + 22 + bytes.readUInt16LE(end + 20) !== bytes.length) fail('ZIP trailing data');
  const count = bytes.readUInt16LE(end + 10), start = bytes.readUInt32LE(end + 16);
  if (bytes.readUInt16LE(end + 4) || bytes.readUInt16LE(end + 6) || bytes.readUInt16LE(end + 8) !== count || count === 65535 || count > 10000 || start + bytes.readUInt32LE(end + 12) !== end) fail('ZIP multidisk/ZIP64/directory limits unsupported');
  const output = new Map(), names = new Set(), ranges = [];
  let cursor = start, total = 0;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || bytes.readUInt32LE(cursor) !== 0x02014b50) fail('invalid ZIP directory');
    const flags = bytes.readUInt16LE(cursor + 8), method = bytes.readUInt16LE(cursor + 10);
    const crc = bytes.readUInt32LE(cursor + 16), compressed = bytes.readUInt32LE(cursor + 20), size = bytes.readUInt32LE(cursor + 24);
    const len = bytes.readUInt16LE(cursor + 28), extra = bytes.readUInt16LE(cursor + 30), comment = bytes.readUInt16LE(cursor + 32);
    const attrs = bytes.readUInt32LE(cursor + 38), offset = bytes.readUInt32LE(cursor + 42);
    if (cursor + 46 + len + extra + comment > end || bytes.readUInt16LE(cursor + 34)) fail('invalid ZIP directory lengths/disk');
    const raw = bytes.subarray(cursor + 46, cursor + 46 + len);
    // Non-ASCII names without UTF-8 need a recorded encoding recipe, not a guess.
    if (!(flags & 0x800) && raw.some(b => b > 127)) fail('ZIP filename encoding unsupported');
    const name = new TextDecoder('utf-8', { fatal: true }).decode(raw);
    const directory = name.endsWith('/');
    const relative = safeRelative(directory ? name.slice(0, -1) : name);
    const key = relative.toLowerCase();
    if (names.has(key)) fail(`duplicate ZIP path: ${relative}`);
    names.add(key);
    const mode = (attrs >>> 16) & 0xf000;
    if (mode && mode !== (directory ? 0x4000 : 0x8000)) fail(`ZIP symlink/special file: ${relative}`);
    if (flags & ~(method === 8 ? 0x80e : 0x808) || ![0, 8].includes(method)) fail('ZIP encryption/flags/compression unsupported');
    if (offset + 30 > start || bytes.readUInt32LE(offset) !== 0x04034b50) fail('invalid ZIP local header');
    const localLen = bytes.readUInt16LE(offset + 26), localExtra = bytes.readUInt16LE(offset + 28);
    const dataStart = offset + 30 + localLen + localExtra, dataEnd = dataStart + compressed;
    if (dataEnd > start || bytes.readUInt16LE(offset + 6) !== flags || bytes.readUInt16LE(offset + 8) !== method || !bytes.subarray(offset + 30, offset + 30 + localLen).equals(raw)) fail('ZIP local/central mismatch');
    if (!(flags & 8) && (bytes.readUInt32LE(offset + 14) !== crc || bytes.readUInt32LE(offset + 18) !== compressed || bytes.readUInt32LE(offset + 22) !== size)) fail('ZIP local sizes/CRC mismatch');
    ranges.push([offset, dataEnd]);
    total += size;
    if (total > limit || size > limit || (directory && size)) fail('ZIP expansion limit');
    const packed = bytes.subarray(dataStart, dataEnd);
    const data = method === 0 ? packed : zlib.inflateRawSync(packed, { maxOutputLength: Math.max(1, size) });
    if (data.length !== size || crc32(data) !== crc) fail('ZIP size/CRC mismatch');
    if (!directory) output.set(relative, data);
    cursor += 46 + len + extra + comment;
  }
  if (cursor !== end || !output.size) fail('ZIP directory size/empty archive');
  ranges.sort((a, b) => a[0] - b[0]);
  if (ranges[0]?.[0] !== 0 || ranges.some((r, i) => i && r[0] < ranges[i - 1][1])) fail('ZIP overlapping entries or SFX prefix');
  const fileNames = new Set([...output.keys()].map(name => name.toLowerCase()));
  for (const name of fileNames) {
    const parts = name.split('/');
    while (parts.length > 1) { parts.pop(); if (fileNames.has(parts.join('/'))) fail('ZIP file/directory collision'); }
  }
  return output;
}

function download(url, { limit = LIMIT, timeoutMs = 30000 } = {}) {
  // One fixed deadline includes redirects/body; byte limits bound memory/disk.
  return new Promise((resolve, reject) => {
    let active;
    const timer = setTimeout(() => { active?.destroy(); reject(new Error('download deadline exceeded')); }, timeoutMs);
    const finish = (error, bytes) => { clearTimeout(timer); error ? reject(error) : resolve(bytes); };
    function get(address, left) {
      const target = new URL(address);
      if (!['https:', 'http:'].includes(target.protocol) || target.username || target.password) return finish(new Error('unsupported download URL'));
      active = (target.protocol === 'https:' ? https : http).get(target, response => {
        if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
          // The body is unused. Draining a peer that never sends EOF leaves
          // its socket alive after the download settles and clears its timer.
          response.destroy();
          if (!left || !response.headers.location) return finish(new Error('download redirect limit/location'));
          // Redirect parsing runs in an HTTP callback, outside the Promise
          // executor. Reject normally so the fetcher's finally releases its
          // stage and lock even when a server sends a malformed Location.
          let next;
          try { next = new URL(response.headers.location, target); }
          catch (error) { return finish(error); }
          if (target.protocol === 'https:' && next.protocol !== 'https:') return finish(new Error('HTTPS downgrade refused'));
          return get(next.href, left - 1);
        }
        if (response.statusCode !== 200) { response.destroy(); return finish(new Error(`HTTP ${response.statusCode}`)); }
        let length = 0;
        const chunks = [];
        response.on('data', chunk => {
          length += chunk.length;
          if (length > limit) { response.destroy(); return finish(new Error('download byte limit exceeded')); }
          chunks.push(chunk);
        });
        response.on('end', () => finish(null, Buffer.concat(chunks)));
        response.on('error', error => finish(error));
      });
      active.on('error', error => finish(error));
    }
    get(url, 5);
  });
}

async function fetchFixture(appId, inputs, options = {}) {
  const first = plan(appId, inputs);
  if (options.planOnly || first.status !== 'files-not-local-known-recipe') return first;
  const { root } = inputs, recipe = first.recipe;
  const destination = noLinks(root, recipe.destination);
  const parent = path.dirname(destination);
  // Parent must already exist; do not touch media ancestors during planning.
  if (!stat(parent)?.isDirectory()) fail(`missing fixture parent: ${parent}`);
  const lock = path.join(parent, `.${recipe.candidate}.fetch-lock`);
  try { fs.mkdirSync(lock); } catch (error) { if (error.code === 'EEXIST') return { ...first, status: 'fetch-in-progress', reason: `Existing lock ${lock}; no download. Inspect stale locks manually.` }; throw error; }
  let stage;
  try {
    const current = plan(appId, inputs);
    if (current.status !== 'files-not-local-known-recipe') return current;
    stage = fs.mkdtempSync(path.join(parent, `.${recipe.candidate}.fetch-`));
    const archive = await (options.transport || download)(recipe.url);
    if (!Buffer.isBuffer(archive) || archive.length > LIMIT) fail('download byte limit exceeded');
    if (recipe.size !== null && recipe.size !== archive.length) fail('recorded archive size mismatch');
    for (const [algorithm, expected] of Object.entries(recipe.hashes)) {
      if (digest(archive, algorithm) !== expected) fail(`recorded archive ${algorithm} mismatch; nothing extracted`);
    }
    const sha256 = digest(archive, 'sha256');
    const entries = unzip(archive);
    if (!entries.has(recipe.exe)) fail(`ZIP missing registered executable: ${recipe.exe}`);
    if (recipe.exactPayloads && entries.size !== recipe.requiredFiles.length) fail('ZIP payload inventory count mismatch');
    // Validate explicit registered payloads before publishing even one file.
    // Archive pins authenticate the distribution; payload pins, when provided,
    // come from the separate maintained original-file inventory.
    for (const item of recipe.requiredFiles) {
      const data = entries.get(item.path);
      if (!data || (item.size === undefined ? !data.length : data.length !== item.size)) fail(`ZIP missing/invalid registered payload: ${item.path}`);
      if (item.sha256 && digest(data, 'sha256') !== item.sha256) fail(`ZIP recorded payload sha256 mismatch: ${item.path}`);
    }
    const files = [];
    for (const [relative, data] of entries) {
      if (relative.startsWith('.') || !relative.startsWith(recipe.fileRoot + '/')) fail(`ZIP outside recorded fileRoot: ${relative}`);
      const filename = inside(stage, relative);
      fs.mkdirSync(path.dirname(filename), { recursive: true });
      fs.writeFileSync(filename, data, { flag: 'wx', mode: 0o600 });
      if (relative !== recipe.exe) files.push({ url: relative, vfsPath: 'c:\\' + relative.slice(recipe.fileRoot.length + 1).replaceAll('/', '\\'), size: data.length });
    }
    const metadata = recipe.generateManifest ? ['.wine-assembly-browser.json'] : [];
    if (metadata.length) fs.writeFileSync(path.join(stage, metadata[0]), JSON.stringify({ schemaVersion: 1, files }, null, 2) + '\n', { flag: 'wx' });
    // Recheck after network/validation. Never merge with a laptop sync directory.
    if (stat(noLinks(root, recipe.destination))) return { ...plan(appId, inputs), reason: 'Fixture appeared during download; discarded owned stage, preserved sync.' };
    // mkdir is no-replace. Publish with exclusive hard links; never rename over
    // a foreign file. If a sync starts mid-publication, conflicts fail closed.
    fs.mkdirSync(destination);
    for (const relative of [...entries.keys(), ...metadata]) {
      const target = noLinks(root, recipe.destination + '/' + relative);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      noLinks(root, recipe.destination + '/' + relative);
      fs.linkSync(inside(stage, relative), target);
      // The exact-payload planner rejects shared mutable hardlinks. Drop our
      // staging link before its post-publication identity check.
      if (recipe.exactPayloads) fs.unlinkSync(inside(stage, relative));
    }
    const final = plan(appId, inputs);
    return { ...final, status: final.local.complete ? 'fetched' : final.status, archive: { url: recipe.url, bytes: archive.length, sha256, verifiedRecordedHashes: recipe.hashes }, publishedFiles: entries.size };
  } finally {
    if (stage) fs.rmSync(stage, { recursive: true, force: true });
    fs.rmdirSync(lock);
  }
}

async function main(argv) {
  if (argv.length === 1 && ['--help', '-h'].includes(argv[0])) {
    console.log('civilization_3_demo_preparation: read-only registered preparation, NOT a registered app. Check recorded original installer size/SHA-1/SHA-256; missing-after-loss, corrupt and matching media remain separate from unverified installed payload. This planner never downloads, extracts or executes. Separate original-installer recovery: node tools/fetch-civ3-installer.cjs.');
    console.log('arcanum_demo: read-only original RAR/MSI recovery; original size/SHA-1, unpinned setup media and historical installed EXE identity are separate. Complete installed pins and preparation-asset provenance remain UNKNOWN. No downloads or extraction.');
    console.log('usage: node tools/fetch-fixture.js <appId> [--plan|--status]\nDefault: fetch supported recorded ZIP when absent. Existing partial fixture directories are preserved for sync.\nSupported direct ZIP recipes: cave_story, elasto_mania, fallout_demo, return_fire_demo (original ZIP plus every recorded payload SHA-256 and exact browser inventory). captain_claw_demo: manual original installed-payload sync only; package SHA-1 and installed SHA-256 pins are reported separately, never downloaded or extracted. little_fighter_2 / little_fighter_2_installer: manual original installation only; installer pins are separate from the incomplete installed payload pinset, gameplay remains unverified. heroes3_demo / heroes3_demo_installer: manual original InstallShield recovery; only the outer wrapper has a recorded SHA-1, full game/setup payload SHA-256 pins are unavailable, readiness stays unverified. diablo2_demo / diablo2_demo_installer: manual original installation only; source package SHA-1 and all 25 historical installed size/SHA-256 identities are checked separately, gameplay remains unverified. gta2_demo: read-only manual original installer-chain recovery; original package and two installed anchors checked separately from the 71 registered inputs; full 73-payload provenance, installer acceptance and gameplay remain unverified. See docs/re-notes/gta2-original-fixture-recovery-recipe-20261203.md. mdk2_demo: read-only manual IS6 recovery; original size/SHA-1 and historical executable/inventory/config anchors remain separate; no complete installed payload pinset, download, extraction or config writes. disciples2_demo: read-only manual Wise recovery; recorded collection and original installer size/SHA-256 are separate from installed EXE/SHW32 anchors; outer archive size/SHA-1/MD5 are separate; direct installer URL, outer SHA-256 and complete installed payload pins remain unknown. baldurs_gate2_demo: read-only manual seven-part Wise/InstallShield recovery; collection, installer parts and 645 historical installed identities are separate; browser metadata and concatenated SHA-256 remain UNKNOWN; no downloads or extraction. Other recorded packages report precise unsupported/missing provenance.');
    return;
  }
  if (!argv[0] || argv[0].startsWith('-') || argv.length > 2 || (argv[1] && !['--plan', '--status'].includes(argv[1]))) fail('usage: node tools/fetch-fixture.js <appId> [--plan|--status]');
  const result = await fetchFixture(argv[0], loadInputs(), { planOnly: argv.length === 2 });
  console.log(JSON.stringify(result, null, 2));
  if (!['local-complete', 'fetched', 'files-not-local-known-recipe'].includes(result.status)) process.exitCode = 2;
}
module.exports = { plan, loadInputs, fetchFixture, unzip, crc32, digest, download, RECIPES, PREPARATIONS };
if (require.main === module) main(process.argv.slice(2)).catch(error => { console.error(JSON.stringify({ status: 'error', reason: error.message })); process.exitCode = 1; });
