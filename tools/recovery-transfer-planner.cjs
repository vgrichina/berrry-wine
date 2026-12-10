'use strict';
// Finite file-only flat transfer plans. Shared declarations use Closure's
// actual-identity cache and role contracts; there is no second graph walker.
const fs = require('node:fs');
const path = require('node:path');
const T = require('./recovery-metadata.cjs');
const check = (v, m) => { if (!v) throw Error('transfer planner: ' + m); };

class TransferPlanner extends T.Closure {
  constructor({files, cacheDirectory, ...options}) {
    check(Array.isArray(files) && files.length, 'complete input map required');
    // Prove the flat logical mapping BEFORE reading bodies or making any
    // objects. A duplicate path, even with equal bytes, is an ambiguous input.
    const resolve = T.originResolver(files, x => { throw Error('unmapped input ' + x.path); });
    for (const f of files) {
      const git = /^git:([a-f0-9]{40}):([\s\S]+)$/.exec(f.origin);
      check(git ? path.posix.normalize(git[2]) === git[2] &&
        !path.posix.isAbsolute(git[2]) && !git[2].split('/').includes('..') :
        path.isAbsolute(f.origin) && path.normalize(f.origin) === f.origin,
      'exact normalized origin');
    }
    check(typeof cacheDirectory === 'string', 'private bounded disk JSON cache required');
    super({...options, retainJson: true, resolve, jsonCacheDirectory: cacheDirectory,
      jsonOrigins: files.filter(f => f.path.endsWith('.json')).map(f => f.origin)});
    this.inputs = files.map(f => ({path: f.path, bytes: f.bytes, sha256: f.sha256, origin: f.origin}));
  }
  validateInputs() {
    for (const f of this.inputs) {
      check(this.resolve(f) === f.origin, 'conflicting expected origin ' + f.path);
      this.add(f, false);
    }
  }
  plan() {
    this.assertUnchanged();
    check(this.inputs.every(f => this.files.has(f.path)), 'all flat inputs validated');
    const files = [...this.files.values()].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
    check(files.length === this.inputs.length, 'exact input/output coverage');
    return {schemaVersion: 1, kind: 'verified-file-only-transfer-plan', files,
      logicalBytes: files.reduce((s, f) => s + f.bytes, 0), stats: {...this.stats},
      limits: {...this.limits}, fileOnly: true, objectsCreated: 0,
      dependencyExclusions: [], outputMapping: 'path,bytes,sha256,origin preserved exactly'};
  }
}

// Independent flat proof: neither invokes traversal nor executes an input.
// Recovery stays at the permanent origin/Git object; no redundant bundles.
function verifyPlan(plan, options = {}) {
  check(plan?.schemaVersion === 1 && plan.kind === 'verified-file-only-transfer-plan' &&
    plan.fileOnly === true && plan.objectsCreated === 0 &&
    Array.isArray(plan.dependencyExclusions) && plan.dependencyExclusions.length === 0,
  'plan schema');
  const c = new T.Closure({...options, retainJson: false, resolve: T.originResolver(plan.files)});
  for (const f of plan.files) c.add(f, false);
  c.assertUnchanged();
  check(c.files.size === plan.files.length &&
    plan.files.reduce((s, f) => s + f.bytes, 0) === plan.logicalBytes, 'complete output mapping');
  return {pass: true, files: c.files.size, logicalBytes: plan.logicalBytes, stats: c.stats};
}

module.exports = {TransferPlanner, verifyPlan};
if (require.main === module) {
  const [command, file, gitRoot] = process.argv.slice(2);
  check(command === 'verify' && file && gitRoot, 'usage: verify PLAN.json GIT_ROOT');
  console.log(JSON.stringify(verifyPlan(JSON.parse(fs.readFileSync(file)), {gitRoot}), null, 2));
}
