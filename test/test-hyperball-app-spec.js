'use strict';

// Independent pins from the complete genuine guest export, not from APPS.
// install.log is generated installation metadata; the other 83 are File Copy outputs.
// No media, filesystem or run-artifact dependency.
const assert = require('assert');
const crypto = require('crypto');
const { APPS, DESKTOP_APPS } = require('../lib/apps');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const id = 'hyperball_original_shareware';
const root = 'binaries/shareware/hyperball-original-shareware/';
const guest = 'C:\\xtreme\\hypersw';
// Exact exported host-relative name, length, SHA-256; ASCII name order.
const CATALOG = [
  ["abs64_48.bmp",308278,"a0c948042f83c498e893355313100078a262941d6ad2e911532540f2733ce14c"],
  ["abs64_58.bmp",308278,"829ce90a241c22916f3dc68cc2b7f94382ed88005aabea48e3479d3acaa7fb70"],
  ["abs64_68.bmp",308278,"ff9975c56c069a5e952e7663da5136d53aec62a2a3e9632d3bfb08614c247397"],
  ["backs/back12.pcx",330793,"1c7cc604185ba47324203600129c62f8d8a33c1a019610222d9b6adc5d0c7554"],
  ["backs/back15_2.pcx",250765,"c6211878c834480634fe6254bb1490008c78d376c3a215fa8c7ed7c636c70f09"],
  ["backs/back17.pcx",285332,"a2300b9b1884617f918e93c3ab29e40c2bb92ffc79839fff1ecdd03450d57bde"],
  ["backs/back21.pcx",169655,"0040d1fb867e04bc5cccf9906ebd1429d66a638b5f898edebd83cf7d905090fa"],
  ["backs/back26.pcx",219197,"1f58f68a8a473151fa07894094b3526865cf17832063cf582cafa2b02ce8c731"],
  ["backs/bball.pcx",136442,"841298901f38ee17800234e6fc62c0d0299bb2005892d5f90d6a617e8c3ea8e7"],
  ["backs/glass3.pcx",226085,"59694cfa597a65234e4a698fc0d6e9abab9e12645c2d46fc204dc026d83a12d7"],
  ["backs/hell2.pcx",322327,"50cc1efd5645b85b09280e823e32b2e7251fdb00618420fe8ec476cf48bc05a9"],
  ["backs/note82.pcx",223894,"c0aab5642422f60c72fe882227d8bcffceddc1fc769eb21fdf771bea0daf666b"],
  ["backs/notepur.pcx",138565,"bd36e3622b3f524509e755acf330582e8e32bfefd5857f3d82db10e07b1706fe"],
  ["blkbrk.trg",2884,"3bb312f17f11d4c84ed0406fcd5e6c651034ee19a29839ac4d87f978a5a4b7e9"],
  ["comp3r8.bmp",308278,"90e9987c9c612e856b1dc0acb6210b505e19542d57e6710e2b1895e0b063a703"],
  ["gamepal.pcx",917,"8021c453b71660b587b121a679eac610155b1002694a293bbb913e1030d69d8c"],
  ["get38.bmp",308278,"343a66b279ed1df96bff3cb73faddbe12546f5617658a904edf1b85c3c883991"],
  ["gfonts.adg",170206,"a02ae5de8daf87c6254f6785d6abf907ec963434d44d6ddffa1d66bf0ca51552"],
  ["hbgame.adg",2657851,"46c094f3a6640fb10dd50e7080fec6d2df4dd1369f093a4ae493c984f7869ef8"],
  ["hbmenu.adg",238162,"0476b90982db25170751f8f9ee5c7757259427aaeafa65c9d3b4f37285b55368"],
  ["help18.bmp",308278,"1c989e28e90cb8d56ac00a7fd84b73b28819f9face33452f992eafda56731048"],
  ["help28.bmp",308278,"6ad0f7f95f8eadfacd6d957083baa3c005a0f419fe9a8a3b2c535019fbc27f90"],
  ["hyper.exe",529920,"c0c21e77a3ecb22566512f9c6997fa376380641860c49a7f20aae7c071b9c9cd"],
  ["hyper.ico",766,"1cbf47611034a0ef2e1b3b89f98b06209e751075621fcb98c4092fd66ab21e59"],
  ["install.log",4168,"74a886bf36d4dae382727f8a82079f09eec618e4001323f1013693bc1396fee0"],
  ["levels/1.lvl",992,"4f038ac37aa88a24b9fd791b267d739f4b85444fc51742291633811dfb4fca21"],
  ["levels/10.lvl",992,"ac71bc380076bc0fedb1bb397b8dba726b9605e2d79e858926db643b705f26b3"],
  ["levels/2.lvl",992,"a68c3be2977c4167baab3171df22aa1e96ab579071cdc032b2dfba2f7de5e279"],
  ["levels/3.lvl",992,"8208b7ed2a15c2cf8d891498ef62bd735c76a5f143f46aa24ce50de392e27e4b"],
  ["levels/4.lvl",992,"d13cfbd31125384507de42b115d623bef5383157e6c948ca7965beef0d032f21"],
  ["levels/5.lvl",992,"8f1e46c8272ed7b2cfee6466bf6ea53a27c3242fae73485bd1c793bb781a4071"],
  ["levels/6.lvl",992,"36b592cceb4eb3ff39036d374642688d3340b8376f15c3722e0f619f20964dfc"],
  ["levels/7.lvl",992,"663e0cd1e2675f1c2eef93c57f97fd43a58cd1980a83db45f576633a741a44bc"],
  ["levels/8.lvl",992,"c7a32262c129b2163921a0b13518e54a5c4ba87444ee6e1603b5fd3b6c2e1d6c"],
  ["levels/9.lvl",992,"1c1dbaa6315d6af34ad5cd1560ce99131e7d526d8dd72ca4d835676ba9db6153"],
  ["mainmenu.bmp",308278,"d1f987fc099cafb0791e75d0836779cdf04c5f72c1c5fcfd01f1d6d900f08f25"],
  ["midi/beat2.mid",5578,"96ae4b15a66d097ddecf93b37bf969b8707e21cc530f002447796651a440c581"],
  ["midi/cwings.mid",31256,"14ed983b60621c2529fe1fa9275562acb97ea0f84214434dacf15da28bd7e8f9"],
  ["midi/dand27.mid",13822,"9675fc98d9bd502018e707633623ab7906aab81116cc89f24523c72d6ac5879e"],
  ["midi/eidolon.mid",18473,"e75bb75952a1e3e104d850545e658c83b9372a1c6d827951f3f723caf2af6748"],
  ["midi/overp2.mid",14186,"3eda477f47956f15422e61718574d445b50e25d24766e63d5f2c84238fbcaf53"],
  ["order.txt",1493,"f5dcc5c96a23ce49240e808a368117d41866d914071062104560b3c4ea13bed6"],
  ["order28.bmp",308278,"e91e37adf9d424d09fa9cb964da0d2169f2f48f1a93b2cac97c4dd1fa3d12016"],
  ["readme.txt",9581,"5e7f19f36f38c85f82edd88a0d1c2680b2447c996ddc13deb297cac5f22b7636"],
  ["wavs/21_1.wav",1187,"56b39f6f6404999df069648bd190ed34a24edcc466e3b07df3a35cc96c197a2d"],
  ["wavs/23_5.wav",2794,"622b7bf3a089152dcd4b4d754b4402f024f549133583b07ca3605f2f42ed38eb"],
  ["wavs/33_1.wav",2450,"04cb8f97d49dc79f900cfcbc42dff0e6587c4a772617ee6d4add1b39a491deca"],
  ["wavs/64_3.wav",8837,"d13cc08704c19c2e4a706ab9043012347686d7c05c5f36b6f5271c9c2b2eeb75"],
  ["wavs/65_2f.wav",10815,"670370c592f9b721cde66ad5d3dfc3568d469ccf7ef81b129f649541e058dddf"],
  ["wavs/absc3.wav",86740,"3cc4c2d58e318110af060e1df00412f0c31cec653cb3d3206a108d66c2afb148"],
  ["wavs/click.wav",154,"934ae390aea0d3f5f269bf0b61da97e004a2ad9499223aec9a976d23369c5a32"],
  ["wavs/crcome.wav",4845,"3c4f5f41b6c2150e5e31fefe229b748cd80a1067c4590292bcc3452cb78429ea"],
  ["wavs/crleave.wav",4845,"2383ae18696b8623747918cfd9e0d5b8ea20736b376d3c0caf3848b7a884143f"],
  ["wavs/entrance.wav",61196,"c39f260ee695acf1f68602417b6607abf8082a0e4f0588065e2024c27b1225e5"],
  ["wavs/fexpl3a.wav",6378,"1b204ef52cfd6f5fb9ecccfc57b341bb1bce85e05a46aadd540d1efaf9652658"],
  ["wavs/flash.wav",3339,"13ed94a9b60e444a6aadbdc5c978fbae85a147213fd06166e07b19749e56a513"],
  ["wavs/fsw2.wav",1098,"a8559e2081d60a3c01597f117463e5587f4d1e7426fb84eebc1c10f8b7a15801"],
  ["wavs/future_s.wav",2206,"52fd82e02cc1eb1f9e6680b1b9e05af9e14c2cd250a0792a7089ec2e6d912d30"],
  ["wavs/go!!.wav",7548,"8bd88815ab28b97649ded3e77246ec6bbeba2eae9bbb2c2b0a3b4bc371466d2c"],
  ["wavs/going_do.wav",8560,"9d05c11fa3f8bb16a1494080ebe1c497b3e0b999ef97a163a1fc6015ab0f8118"],
  ["wavs/hiscore.wav",39061,"8fbc52ac2ab6210d2bb869f101c024f5afc15b2ce6b5a2563e59e8fd2a01631f"],
  ["wavs/impendin.wav",3612,"79abd51dbcfb4d6c9201bca2666fe05672806938493f62fce16fd61fd830a6ec"],
  ["wavs/metalwor.wav",3031,"5c74db2def15db5c323334010cdbdbbd10005a7e2ce9761b2ba3a67572523c52"],
  ["wavs/pass.wav",8599,"7872ad04f82c499d6de008e9e0f5caa61040106973c94044402db2950cd2a74e"],
  ["wavs/pass2.wav",8599,"145ac4904dbe07c795de9cdce04115dd54f44fa9ab6b7f7547c79dc20abcc200"],
  ["wavs/ping_pon.wav",1316,"3f8526504cbc7fde9420ddba537820129e849250c6c3c0cd675d808ccb8586bb"],
  ["wavs/pop2.wav",1675,"2a9320cbb94f079fadbbdaf047b3182a06c0a31b74991e1766fd1a4fe849056b"],
  ["wavs/ready.wav",7906,"14cce358ed15fa0f4e271261c7849924a922f4e564153938c559004fc319320c"],
  ["wavs/ricochet.wav",2848,"2eb862dd0c9f8cd43beb82784a5765427802a632448735b469ece1701a8e404a"],
  ["wavs/shutdown.wav",18692,"88ebad979ee3da1c5de3e915c053ea2de30c6f7cf523ef58772757bd6ed68c64"],
  ["wavs/sleek_up.wav",4561,"e24a64f13a40037f6a1aede442b0d80cc03cef4dc4e27360875d654863991eb5"],
  ["wavs/soft_met.wav",3140,"6e06df37369726a7bfc7d53e97b39415c4de4634a3595aee9fdfb07c52b6ad32"],
  ["wavs/spiralin.wav",6787,"cba325ffc24845d01a6514bd64a1efe9ff2495124ee4d11941c35c2bcccec4b5"],
  ["wavs/squish.wav",3232,"5fdf8fe338d3254a44ed0f546846b3a6c11c4b7931a569aa6b02fc4a11ded2dc"],
  ["wavs/static.wav",5617,"6b32ffc899686f490dab1670a2ca0a5cf973d7d370aec4123f64619fcded98d6"],
  ["wavs/teleport.wav",26080,"0f1db640c01106a5da0be62054635ce407a6c4f48bd95a34ddb0a46cfa1dfad8"],
  ["wavs/twingy.wav",3906,"0906b92c5b691c5e54c200aff6b19981dd80665ff0fe6764c0c3917a5af6104a"],
  ["wavs/undrfall.wav",6214,"ae2d567b9c0d77249aec402f11977041e4279a8194dbb81e789d16e33d7581c1"],
  ["wavs/wood_dro.wav",5097,"7a9615d3bcdece276cceb42132dea5392501113b464984ec8ff4f400aa89e112"],
  ["wavs/xtreme.wav",35104,"5ec4ad46fab3a1fa89cf48b73cb02ada1da283d5a34a38b5260838a1e37ba4fa"],
  ["wavs/yay.wav",12894,"0f08d9981941bb3e5f388648c3541627f3cd6b49589a5f13a289b55c33676f79"],
  ["wavs/yea8.wav",16851,"2517d0b1a7ffcce42393ed3474317471cabcacc348e200c7e4f10f4580085be2"],
  ["xtreme games website.url",79,"63dbcd38e278bc20ce602d4f099627ab03d0e8999af78aaf295e93837e188943"],
  ["xtreme8.bmp",308278,"a43595888394b5991172bf4ee06887fb0239653a11a10a4025a465c6210d8757"],
];
const CATALOG_SHA = '4a634800738f27b316e9a0e91994f850335bee60e14e858fc704b7cad796d08a';
const CLOSURE_SHA = '31fa4d73e3e5f09918316e2466a19a7a13ec70661f0be6d738a97affc4111f9f';
function verifyCatalog(rows) {
  assert(Array.isArray(rows), 'catalog array');
  const seen = new Set();
  for (const row of rows) {
    assert(Array.isArray(row) && row.length === 3, 'exact catalog row');
    const [name, length, hash] = row;
    assert(typeof name === 'string' && /^[a-z0-9_!. -]+(?:\/[a-z0-9_!. -]+)*$/.test(name) &&
      name.split('/').every(p => p !== '.' && p !== '..' && !/[. ]$/.test(p)),
    'safe exact exported file path');
    assert(!seen.has(name.toUpperCase()), 'no casefold collision');
    seen.add(name.toUpperCase());
    assert(Number.isSafeInteger(length) && length > 0, 'safe exported length');
    assert(/^[a-f0-9]{64}$/.test(hash), 'file hash');
  }
  assert.strictEqual(rows.length, 84, 'complete 84-file export');
  assert.strictEqual(rows.reduce((sum, r) => sum + r[1], 0), 9532911, 'complete export byte total');
  assert.strictEqual(sha(JSON.stringify(rows)), CATALOG_SHA, 'independent export catalog digest');
  assert.strictEqual(sha(JSON.stringify(rows.map(r => r.slice(0, 2)))), CLOSURE_SHA,
    'independent required name/size closure');
  assert.deepStrictEqual(rows.find(r => r[0] === 'hyper.exe'), [
    'hyper.exe', 529920, 'c0c21e77a3ecb22566512f9c6997fa376380641860c49a7f20aae7c071b9c9cd',
  ], 'genuine installed executable');
  assert.deepStrictEqual(rows.find(r => r[0] === 'install.log'), [
    'install.log', 4168, '74a886bf36d4dae382727f8a82079f09eec618e4001323f1013693bc1396fee0',
  ], 'exact retained generated installation metadata');
  assert.strictEqual(rows.filter(r => /^levels\/(?:[1-9]|10)\.lvl$/.test(r[0])).length, 10,
    'ten shareware levels');
}
function verify(app) {
  assert(app, 'installed shareware registered');
  assert.strictEqual(app.name, 'HyperBall (Abscissa / Xtreme Games original shareware, installed)',
    'shareware identity');
  assert.strictEqual(app.localOnly, true, 'local only');
  assert.strictEqual(app.requiredFiles, true, 'full export required');
  assert.strictEqual(app.exe, root + 'hyper.exe', 'exact original installed host launch');
  assert.strictEqual(app.exeGuestPath, guest + '\\hyper.exe', 'exact guest launch');
  assert.strictEqual(app.workingDirectory, guest, 'original installed working directory');
  const expected = CATALOG.filter(r => r[0] !== 'hyper.exe').map(([name, size]) => ({
    url: root + name, vfsPath: guest + '\\' + name.replace(/\//g, '\\'), size,
  }));
  assert.deepStrictEqual(app.files, expected, 'all 83 companions, exact case/size/order/guest maps');
  assert.deepStrictEqual(Object.keys(app).sort(), [
    'name', 'localOnly', 'requiredFiles', 'exe', 'exeGuestPath', 'workingDirectory', 'files',
  ].sort(), 'no extras, fake DLLs, settings, patches or runtime controls');
}
function verifyRegistration(apps, desktop) {
  verify(apps[id]);
  assert.strictEqual(Object.values(apps).filter(a =>
    (a.exe || '').startsWith(root) ||
    (a.exeGuestPath || '').toLowerCase() === (guest + '\\hyper.exe').toLowerCase()).length,
  1, 'one original installed registration');
  assert(!desktop.some(([key]) => key === id), 'no desktop publication');
}
// RAM-only bytes validator for future complete-tree recovery. Caller supplies files.
function verifyExport(entries) {
  assert(Array.isArray(entries), 'export entries array');
  const rows = entries.map(([name, bytes]) => {
    assert(Buffer.isBuffer(bytes), 'export file bytes');
    return [name, bytes.length, sha(bytes)];
  }).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  verifyCatalog(rows);
  return rows;
}
function run() {
  verifyCatalog(CATALOG);
  verifyRegistration(APPS, DESKTOP_APPS);
  let faults = 0;
  const clone = x => JSON.parse(JSON.stringify(x));
  const appFault = (change, message) => {
    const app = clone(APPS[id]); change(app);
    assert.throws(() => verify(app), message); faults++;
  };
  // Each required companion is independently removed, including generated log/documents.
  for (let i = 0; i < 83; i++) appFault(a => a.files.splice(i, 1), /all 83 companions/);
  for (const [change, message] of [
    [a => a.name = 'HyperBall full registered', /shareware identity/],
    [a => a.localOnly = false, /local only/],
    [a => a.requiredFiles = false, /full export required/],
    [a => a.exe = root + 'Hyper.exe', /host launch/],
    [a => a.exe = root + 'hypersw.exe', /host launch/],
    [a => a.exeGuestPath = 'C:\\hyper.exe', /guest launch/],
    [a => a.workingDirectory = 'C:\\', /working directory/],
    [a => a.files = a.files.filter(f => !f.url.slice(root.length).includes('/')), /all 83 companions/],
    [a => a.files[0].url = a.files[0].url.toUpperCase(), /all 83 companions/],
    [a => a.files[0].size++, /all 83 companions/],
    [a => a.files[0].vfsPath = 'C:\\wrong.bmp', /all 83 companions/],
    [a => a.files[0].optional = true, /all 83 companions/],
    [a => a.files.reverse(), /all 83 companions/],
    [a => a.files.push(clone(a.files[0])), /all 83 companions/],
    [a => a.files.push({url: root + 'hyper.cfg', size: 12}), /all 83 companions/],
    [a => a.files.push({url: root + 'levels/', size: 0}), /all 83 companions/],
  ]) appFault(change, message);
  for (const key of ['dlls', 'startupRegistry', 'launchPrefs', 'args', 'osVersion',
    'directx', 'threads', 'touchControls', 'persistFiles', 'desktop', 'lazyFiles'])
    appFault(a => a[key] = {}, /no extras/);
  for (const [change, message] of [
    [r => r.pop(), /84-file/],
    [r => r.push(clone(r[0])), /casefold collision/],
    [r => r[0][0] = '../escape.bmp', /safe exact/],
    [r => r[0][0] = 'backs\\back12.pcx', /safe exact/],
    [r => r[0][0] = '/absolute.bmp', /safe exact/],
    [r => r[0][0] = 'Abs64_48.bmp', /safe exact/],
    [r => r[0][0] = 'backs/', /safe exact/],
    [r => r[0][1] = -1, /safe exported length/],
    [r => r[0][1]++, /byte total/],
    [r => {r[0][1]++; r[1][1]--;}, /catalog digest/],
    [r => r[0][2] = '0'.repeat(64), /catalog digest/],
    [r => r[0][2] = 'invalid', /file hash/],
    [r => r[0].push('archive member'), /exact catalog row/],
    [r => r.reverse(), /catalog digest/],
  ]) {
    const rows = clone(CATALOG); change(rows);
    assert.throws(() => verifyCatalog(rows), message); faults++;
  }
  assert.throws(() => verifyRegistration({...APPS, duplicate: APPS[id]}, DESKTOP_APPS),
    /one original/); faults++;
  assert.throws(() => verifyRegistration(APPS, [...DESKTOP_APPS, [id, 'HyperBall', '']]),
    /no desktop/); faults++;
  assert.throws(() => verifyExport(CATALOG.map(([name]) => [name, Buffer.alloc(1)])),
    /byte total/); faults++;
  assert.throws(() => verifyExport(CATALOG.map(([name, size]) => [name, Buffer.alloc(size)])),
    /catalog digest/); faults++;
  assert.throws(() => verifyExport([['hyper.exe', 'not bytes']]), /export file bytes/); faults++;
  console.log('PASS HyperBall installed shareware: independent 84 files / 9532911 bytes, exact launch/maps/closure; ' +
    faults + ' intended fault controls');
}
if (require.main === module) run();
module.exports = { CATALOG, CATALOG_SHA, CLOSURE_SHA, verifyCatalog, verify, verifyRegistration, verifyExport, run };
