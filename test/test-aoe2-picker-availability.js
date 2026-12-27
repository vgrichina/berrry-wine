'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { APPS, DESKTOP_APPS, LOCAL_CANDIDATE_APPS, DEBUG_ONLY_APPS } = require('../lib/apps');
const { buildCatalog, searchCatalog } = require('../lib/debug-app-picker');
const { launchBrowserApp } = require('../tools/browser-launch-ui.cjs');

const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
const initializer = html.slice(html.indexOf('    function initAppSelector()'),
  html.indexOf('\n    function initDesktop()'));
assert(initializer.includes('initAppSelector();'), 'execute the real selector initializer');
const localPolicy = html.match(/const LOCAL_DESKTOP = ([\s\S]*?);\n/)[1];
const selectorHTML = html.slice(html.indexOf('<select id="app-select">'),
  html.indexOf('</select>', html.indexOf('<select id="app-select">')));

function picker(url) {
  const select = { tagName: 'SELECT', disabled: false, hidden: false, children: [] };
  let parent = select;
  function node(tagName, fields, container) {
    const result = { tagName, disabled: false, hidden: false, children: [], ...fields,
      parentElement: container,
      remove() { container.children.splice(container.children.indexOf(this), 1); },
      querySelector(selector) { return selector === 'option' ? this.children[0] : null; },
    };
    return result;
  }
  for (const match of selectorHTML.matchAll(/<optgroup label="([^"]+)">|<\/optgroup>|<option value="([^"]+)">([^<]*)<\/option>/g)) {
    if (match[1]) {
      parent = node('OPTGROUP', { label: match[1] }, select);
      select.children.push(parent);
    } else if (match[2]) parent.children.push(node('OPTION', { value: match[2], textContent: match[3] }, parent));
    else parent = select;
  }
  Object.defineProperty(select, 'options', { get: () => select.children.flatMap(n =>
    n.tagName === 'OPTION' ? [n] : n.children) });
  select.querySelectorAll = selector => selector === 'option' ? [...select.options] :
    select.children.filter(n => n.tagName === 'OPTGROUP');
  select.appendChild = option => { option.parentElement = select; select.children.push(option); };
  const document = { readyState: 'complete',
    documentElement: { classList: { contains: () => false } },
    body: { classList: { contains: () => false } },
    getElementById: id => id === 'app-select' ? select : null,
    createElement: tag => node(tag.toUpperCase(), {}, select),
  };
  const location = new URL(url);
  const context = vm.createContext({ document, location, URLSearchParams,
    DEFAULT_APPS: DESKTOP_APPS, LOCAL_CANDIDATE_APPS, DEBUG_ONLY_APPS,
    DEBUG_MODE: location.searchParams.has('debug'),
    window: { wineApps: { APPS }, wineShell: { runningApps: [], launchInFlight: false } },
  });
  const before = select.options.filter(o => o.value === 'aoe2').length;
  vm.runInContext(`const LOCAL_DESKTOP = ${localPolicy};\n${initializer}`, context);
  return { select, context, before };
}

// Run the maintained launcher's actual pre-input predicate, then stop at its
// first hit-test. No browser, guest, fake successful launch or input is needed.
async function guard(model, allowed) {
  let evaluations = 0, choice = null;
  const boundary = new Error('test: reached first visible-control hit-test');
  const page = {
    waitForFunction: async fn => assert(vm.runInContext(`(${fn.toString()})()`, model.context)),
    evaluate: async (fn, arg) => {
      if (++evaluations > 1) throw boundary;
      model.context.testId = arg;
      choice = vm.runInContext(`(${fn.toString()})(testId)`, model.context);
      return choice;
    },
  };
  await assert.rejects(launchBrowserApp(page, 'aoe2'), error => allowed ? error === boundary :
    /aoe2: app has no available choice/.test(error.message));
  assert.equal(evaluations, allowed ? 2 : 1);
  if (allowed) assert.equal(choice.mode, 'debug-toolbar');
}

async function main() {
  assert(APPS.aoe2, 'registered demo exists');
  assert.deepEqual(Object.entries(APPS).filter(([, app]) => app.exe === APPS.aoe2.exe)
    .map(([id]) => id), ['aoe2'], 'caller uses the sole registered executable ID');
  for (const url of [
    'http://127.0.0.1:33697/index.html?debug&candidates',
    'http://localhost/index.html?debug&candidates',
  ]) {
    const model = picker(url);
    assert.equal(model.before, 1, 'handwritten option exists before catalog filtering');
    assert.equal(model.select.options.filter(o => o.value === 'aoe2').length, 1,
      'local candidates must retain exactly one AoE II choice');
    const results = searchCatalog(buildCatalog(model.select), 'aoe2');
    assert.equal(results.length, 1);
    assert.equal(results[0].label, 'Age of Empires II (demo)');
    await guard(model, true);
  }
  for (const url of [
    'http://127.0.0.1/index.html?debug',
    'http://127.0.0.1/index.html?debug&candidates&prod',
    'https://example.com/index.html?debug&candidates',
  ]) {
    const model = picker(url);
    assert.equal(model.select.options.filter(o => o.value === 'aoe2').length, 0,
      'AoE II stays outside public/prod catalogs');
    await guard(model, false);
  }
  for (const change of [
    m => { m.select.disabled = true; },
    m => { m.select.options.find(o => o.value === 'aoe2').disabled = true; },
    m => { m.select.options.find(o => o.value === 'aoe2').hidden = true; },
    m => { m.select.options.find(o => o.value === 'aoe2').parentElement.disabled = true; },
    m => { m.select.options.find(o => o.value === 'aoe2').parentElement.hidden = true; },
    m => { const o = m.select.options.find(o => o.value === 'aoe2'); o.parentElement.children.push(o); },
  ]) {
    const model = picker('http://127.0.0.1/index.html?debug&candidates');
    change(model);
    await guard(model, false);
  }
  assert.equal(DESKTOP_APPS.concat(DEBUG_ONLY_APPS).filter(([id]) => id === 'aoe2').length, 0);
  assert.equal(LOCAL_CANDIDATE_APPS.filter(([id]) => id === 'aoe2').length, 1);
  console.log('PASS AoE II actual selector/search/launcher pre-input boundary: local choice, public/prod exclusion, disabled/hidden/duplicate refusal');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
