'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { createManifest, PINS, DEFAULT_ROOT } = require('../tools/gen-gta3-manifest');
const apps = require('../lib/apps');
const { normalizeLazyFiles, mergeLocalManifestFiles } = require('../lib/app-files');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gta3-manifest-'));
try {
  const paths = ['gta3.exe', 'Mss32.dll', 'mss/reverb3.flt', 'audio/head.wav',
    'audio/CLASS.WAV', 'audio/sfx.raw', 'models/gta3.img', 'models/gta3.dir',
    'data/gta3.dat', 'data/maps/generic.IDE', 'text/american.gxt', 'txd/loadsc.txd',
    'movies/intro.mpg', 'new/deep/original.dat', 'README.txt'];
  for (const name of [...paths, '.candidate-source.json']) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), name);
  }
  // Sparse synthetic data exercises the real eager/lazy policy, without media.
  fs.truncateSync(path.join(dir, 'models/gta3.img'), 170891264);
  const pins = Object.fromEntries(['gta3.exe', 'Mss32.dll'].map(name => [name, {
    size: Buffer.byteLength(name), sha256: crypto.createHash('sha256').update(name).digest('hex'),
  }]));
  const manifest = createManifest(dir, pins);
  assert.deepEqual(manifest.files.map(row => row.url).sort(), paths.filter(p => p !== 'gta3.exe').sort(),
    'all original files, including unanticipated nested paths, are retained');
  const rows = new Map(manifest.files.map(row => [row.url, row]));
  for (const row of manifest.files) {
    assert.equal(row.size, fs.statSync(path.join(dir, row.url)).size);
    const installed = 'c:\\' + row.url.replaceAll('/', '\\');
    if (/^audio\/[^/]+$/i.test(row.url))
      assert.deepEqual(row.vfsPaths, [installed, 'D:\\AUDIO\\' + path.basename(row.url).toUpperCase()]);
    else assert.equal(row.vfsPath, installed);
  }
  const app = apps.APPS.gta3;
  assert.equal(app.exe, DEFAULT_ROOT + '/gta3.exe');
  assert.deepEqual(app.dlls, [DEFAULT_ROOT + '/Mss32.dll']);
  assert.equal(app.localFileManifest, DEFAULT_ROOT + '/.wine-assembly-browser.json');
  assert.equal(PINS['gta3.exe'].size, 2383872);
  assert.equal(PINS['gta3.exe'].sha256, '3b33e8248ca1d1ff0ea8e8d89f953e4b369ffc45968c51bf3489d42bfccc8f48');
  assert.equal(app.requiredFiles, true);
  assert.equal(app.d3d9WithoutGpu, 'software');
  assert(apps.LOCAL_CANDIDATE_APPS.some(row => row[0] === 'gta3'));
  assert(!apps.DESKTOP_APPS.some(row => row[0] === 'gta3'), 'no public desktop registration');
  const browser = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../lib/apps.js'), 'utf8'), browser);
  assert.equal(browser.window.wineApps.APPS.gta3.exe, app.exe);
  assert.match(fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'), /<option value="gta3">/);
  const merged = mergeLocalManifestFiles(app.files, manifest.files);
  const policy = normalizeLazyFiles(app, merged);
  const modes = new Map(policy.files.map(row => [row.url, row]));
  assert(!modes.get('Mss32.dll').httpRange, 'Miles PE loads eagerly');
  assert(!modes.get('mss/reverb3.flt').httpRange, 'Miles plugin loads eagerly');
  for (const name of ['models/gta3.img', 'audio/head.wav', 'audio/sfx.raw', 'text/american.gxt'])
    assert.equal(modes.get(name).httpRange, true, name + ' streams');
  assert.deepEqual(modes.get('audio/head.wav').vfsPaths, rows.get('audio/head.wav').vfsPaths,
    'lazy policy preserves installed and CD aliases');
  const steps = apps.resolveSkipIntro(app).input;
  assert.deepEqual(steps, [
    { dinput: 1, delay: 0, action: 'keydown:13' },
    { dinput: 3, delay: 0, action: 'keyup:13' },
    { dinput: 5, delay: 0, action: 'keydown:13' },
    { dinput: 7, delay: 0, action: 'keyup:13' },
  ], 'two balanced guest Enter presses on DirectInput reads: the logo states present nothing');
  // Execute the runner's actual DirectInput-read scheduler with the real
  // registry plan. Uneven batch distances show no fixed boot batch emits a key.
  const runner = fs.readFileSync(path.join(__dirname, 'run.js'), 'utf8');
  const start = runner.indexOf('  const skipIntroByPresent = [];');
  const end = runner.indexOf('  // --auto-mouse=', start);
  assert(start >= 0 && end > start, 'runner skip-intro scheduling boundary');
  const scheduledInput = [];
  const scheduler = { SKIP_INTRO_INPUT: true, SKIP_INTRO: { input: steps }, scheduledInput,
    parseInputEntries: specs => specs.map(spec => {
      const colon = spec.indexOf(':');
      return { batch: Number(spec.slice(0, colon)), action: spec.slice(colon + 1) };
    }), console: { log() {} } };
  vm.runInNewContext(runner.slice(start, end) + '\nglobalThis.dinput = skipIntroOnDinput;', scheduler);
  assert.equal(scheduledInput.length, 0, 'boot batches alone cannot send Enter');
  // (batch, reads so far): no read yet, then the count as each batch starts.
  for (const [batch, reads] of [[500, 0], [701, 1], [705, 2], [912, 3], [1705, 6], [8001, 9], [9000, 40]])
    scheduler.dinput(batch, reads);
  assert.deepEqual(scheduledInput, [
    { batch: 701, action: 'keydown:13' }, { batch: 912, action: 'keyup:13' },
    { batch: 1705, action: 'keydown:13' }, { batch: 8001, action: 'keyup:13' },
  ], 'actual runner fires once per trigger with balanced release, then stops');
  assert.throws(() => createManifest(dir), /identity mismatch/, 'retail/unknown EXE refused');
  fs.unlinkSync(path.join(dir, 'audio/head.wav'));
  assert.throws(() => createManifest(dir, pins), /incomplete.*audio\/head.wav/);
  fs.writeFileSync(path.join(dir, 'audio/head.wav'), 'head');
  fs.writeFileSync(path.join(dir, 'audio/HEAD.wav'), 'duplicate');
  // Only a case-sensitive filesystem can hold both names. On a folding one
  // (macOS APFS/HFS+ default, Windows) the second write lands on the first
  // file, so there is one file and one guest path, which is what must come out.
  const audioNames = fs.readdirSync(path.join(dir, 'audio'));
  if (audioNames.includes('head.wav') && audioNames.includes('HEAD.wav')) {
    assert.throws(() => createManifest(dir, pins), /duplicate guest path/);
  } else {
    const heads = createManifest(dir, pins).files.filter(row => /^audio\/head\.wav$/i.test(row.url));
    assert.equal(heads.length, 1, 'case-folding filesystem: one HEAD.WAV file, one manifest row');
  }
  console.log('PASS GTA III complete local manifest, CD aliases, lazy policy, software selection and balanced DirectInput-read input contract');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
