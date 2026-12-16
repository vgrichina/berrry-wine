#!/usr/bin/env node
// Per-edition compat fields (testedOn / notTested / facts / version / source):
// the generator rejects unknown keys and wrong types, and names null facts as
// not tested yet, never as a guess.
'use strict';
const assert = require('assert');
const { validateCompat, validateCompatEdition, compatTableMd, gameCollections } = require('../tools/gen-site-pages.js');

const ok = {
  edition: 'Demo', appIds: ['x'], status: 'playable', statusDate: '2026-11-16',
  works: 'Plays.', issues: null, notTested: 'Sound.', version: '1.0', source: 'shareware',
  testedOn: { build: 'abc1234', browser: 'Chrome 157', device: 'iPhone', os: 'iOS 17', date: '2026-11-16', evidence: 'scratch/runs/x' },
  facts: { installs: null, audio: true, saves: null, multiplayer: 'untested', touchPlayable: null, phoneFps: 12.5 },
};
validateCompatEdition(ok, 't[0]');
validateCompatEdition({ ...ok, testedOn: [ok.testedOn, { device: 'desktop Chrome' }] }, 't[0]');
validateCompatEdition({ edition: 'Bare', status: 'playable', statusDate: '' }, 't[0]');
validateCompatEdition({ ...ok, screenshot: 'screenshots/apps/pinball.png' }, 't[0]');

const bad = {
  'unknown top-level key': { ...ok, fps: 30 },
  'unknown facts key': { ...ok, facts: { ...ok.facts, x: true } },
  'unknown testedOn key': { ...ok, testedOn: { ...ok.testedOn, gpu: 'M1' } },
  'audio as string': { ...ok, facts: { ...ok.facts, audio: 'yes' } },
  'negative phoneFps': { ...ok, facts: { ...ok.facts, phoneFps: -1 } },
  'bad multiplayer enum': { ...ok, facts: { ...ok.facts, multiplayer: 'maybe' } },
  'bad testedOn date': { ...ok, testedOn: { ...ok.testedOn, date: '16/11/2026' } },
  'bad statusDate': { ...ok, statusDate: 'Nov 2026' },
  'empty testedOn array': { ...ok, testedOn: [] },
  'notTested as array': { ...ok, notTested: ['sound'] },
  'missing edition': { status: 'playable' },
  'missing screenshot': { ...ok, screenshot: 'screenshots/compat/does-not-exist.png' },
  'screenshot outside deploy directories': { ...ok, screenshot: 'screenshots/apps/../readme/sol.png' },
  'screenshot edition without a picture': { ...ok, screenshotEdition: 'Early demo' },
};
for (const [name, e] of Object.entries(bad)) {
  assert.throws(() => validateCompatEdition(e, 't[0]'), /site-compat\.json: t\[0\]/, `should reject: ${name}`);
}
assert.throws(() => validateCompat({ titles: [{ slug: 't', editions: [bad['unknown facts key']] }] }), /t\.editions\[0\]/);
assert.throws(() => validateCompat({ titles: [{ slug: 't', editions: [
  { ...ok, screenshot: 'screenshots/apps/pinball.png' }, { ...ok },
] }] }), /screenshotEdition.*identify/);

const table = e => compatTableMd({ slug: 't', title: 'T', editions: [e] }).join('\n');
const none = { installs: null, audio: null, saves: null, multiplayer: null, touchPlayable: null, phoneFps: null };
const md = table({ ...ok, facts: { ...none, audio: true, multiplayer: 'untested' } });
assert.match(md, /on iPhone, Chrome 157/, 'Tested cell names the device');
assert.match(md, /Sound: yes/);
assert.match(md, /Not tested yet: installs, saves, multiplayer, touch controls, phone speed</, 'null facts are named once');
assert.doesNotMatch(table({ ...ok, playId: 'x' }), /Not tested yet:[^<]*installs/, 'a hosted edition has no installer');
assert.doesNotMatch(table({ edition: 'Bare', status: 'playable', statusDate: '', facts: none }), /ed-facts/, 'an edition with nothing recorded has no facts block');
assert.match(table({ ...ok, edition: 'Shareware 1.0' }), /<dt>Shareware 1\.0<\/dt>/, 'version and source are not repeated');
assert.doesNotMatch(md, /scratch\/runs/, 'evidence path is stored, not printed');

const real = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../tools/site-compat.json'), 'utf8'));
validateCompat(real);
const collections = gameCollections(real.titles);
function memberships(slug) {
  return real.titles.find(t => t.slug === slug).collections.map(link => link.href);
}
const packPage = '/compat/windows-entertainment-pack.html';
assert.strictEqual(collections.find(c => c.href === packPage).sections.length, 4);
assert(memberships('tuts-tomb').includes(packPage + '#pack-2'));
assert(memberships('freecell').includes(packPage + '#pack-2'));
assert(memberships('freecell').includes('/compat/windows-games.html#games'));
assert(memberships('hexen-ii').includes('/compat/quake-engine.html#quake'));
assert(memberships('hexen-ii').includes('/compat/games-by-developer.html#raven-software'));
assert(memberships('quake-ii').includes('/compat/games-by-developer.html#id-software'));
for (const slug of ['jezzball', 'rattler-race', 'skifree', 'taipei', 'tuts-tomb']) {
  const game = real.titles.find(t => t.slug === slug);
  assert(!game.bundled && !game.editions.some(e => e.edition === 'bundled'), slug);
}
console.log(`PASS site-compat fields: ${Object.keys(bad).length} rejections, ${real.titles.length} titles validate`);
