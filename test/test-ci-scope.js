'use strict';
// CI may only skip the full tiers when every changed path is documentation.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { isDocsPath, isDocsOnly, selectDocsTests } = require('../tools/ci-scope');

const DOCS = ['docs/re-notes/gta2.md', 'docs/a/run.json', 'docs/a/shot.png', 'docs/stats/perf-chart.svg', 'TODOS.md', 'ops/README.md', 'apps/calc.md'];
const CODE = ['src/main.watx', 'docs/tool.js', 'docs/page.html', 'tools/watx-src/CHANGELOG.md', 'test/binaries/SOURCES.md',
  'lib/apps.js', 'index.html', 'package.json', '.github/workflows/ci.yml', 'third_party/x/README.md'];
for (const file of DOCS) assert(isDocsPath(file), `${file} is docs`);
for (const file of CODE) {
  assert(!isDocsPath(file), `${file} is not docs`);
  assert(!isDocsOnly([...DOCS, file]), `one ${file} makes the push a code push`);
}
assert(isDocsOnly(DOCS));
assert(!isDocsOnly([]), 'an empty diff runs everything');

const scope = path.join(__dirname, '..', 'tools', 'ci-scope.js');
const unknown = execFileSync(process.execPath, [scope, '0'.repeat(40), 'HEAD'],
  { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: '' } });
assert.match(unknown, /^docs_only=false$/m, 'an unknown base runs everything');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-scope-'));
try {
  for (const dir of ['tools', 'test']) fs.mkdirSync(path.join(root, dir));
  const put = (file, text) => fs.writeFileSync(path.join(root, file), text);
  put('tools/notes.js', "read('docs/x.md')");
  put('test/reads.js', "read(join(ROOT, 'docs', 'a'))");
  put('test/via-tool.js', "require('../tools/notes')");
  put('test/comment.js', "// see 'docs/x.md'\nrun()");
  put('test/plain.js', 'run()');
  const all = ['reads', 'via-tool', 'comment', 'plain'].map(name => `test/${name}.js`);
  assert.deepStrictEqual(selectDocsTests(all, root), ['test/reads.js', 'test/via-tool.js']);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
console.log('PASS ci scope');
