'use strict';
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const a = require('node:assert/strict');
const assets = require('../tools/cli-runtime-assets.cjs');
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-cli-assets-'));
try {
  fs.mkdirSync(path.join(fixture, 'fonts/subset'), {recursive: true});
  fs.writeFileSync(path.join(fixture, 'fonts/substitutions.json'), JSON.stringify({faces: [
    {win98: 'Fixture', styles: {regular: 'original/fixture.ttf'}, win98Files: {regular: 'arial.ttf'}},
  ]}));
  for (const file of assets.assetPaths(fixture)) {
    if (file !== 'fonts/substitutions.json') fs.writeFileSync(path.join(fixture, file), 'font:' + file);
  }
  const inv = assets.inventory(fixture);
  a.equal(assets.verify(fixture, inv).pass, true);
  a.throws(() => assets.verify(fixture, inv.filter(x => x.file !== 'fonts/System.fon')), /asset set/);
  for (const row of inv.filter(x => x.file !== 'fonts/substitutions.json')) {
    const file = path.join(fixture, row.file), bytes = fs.readFileSync(file);
    fs.unlinkSync(file);
    a.throws(() => assets.verify(fixture, inv), /ENOENT/);
    fs.writeFileSync(file, bytes);
  }
  fs.appendFileSync(path.join(fixture, 'fonts/subset/fixture.ttf'), 'drift');
  a.throws(() => assets.verify(fixture, inv), /asset drift/);
  console.log('PASS loader-derived assets: complete package, omitted manifest entry, every missing font, changed bytes');
} finally {
  fs.rmSync(fixture, {recursive: true, force: true});
}
