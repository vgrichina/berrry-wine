'use strict';
// The CLI's two child-process launch routes (test/run.js: CreateProcess's
// in-page child and the spawned child), extracted from the actual source so a
// named-event test executes the production environment and fork expressions.
//
// Each route builds its environment with
//   const env = processDesktop.environment(ThreadManager.namedEventEnvironment());
// and then forks `__filename` with that env. Snapshot process trees (`tree`)
// are off here, so the fork takes the plain `args`. ProcessDesktop's own
// endpoint is not under test: its `environment()` is replaced by one that
// passes the named-event environment through unchanged (minus a stale claim,
// as the real one does).
const assert = require('node:assert/strict');

const ENV_STATEMENT = 'const env = processDesktop.environment(ThreadManager.namedEventEnvironment());';
const FORK_STATEMENT = /(?:const )?child = fork\(__filename, tree \? [\s\S]*?\benv \}\);/g;

// The pre-snapshot-tree form (`fork(__filename, args, { ... env: ... })` in
// one statement), which the --baseline historical controls still read.
const LEGACY_FORK = /    const child = fork\(__filename, args, .*?\);/g;

function cliForkLaunchers(cli) {
  if (!cli.includes(ENV_STATEMENT)) {
    const legacy = [...cli.matchAll(LEGACY_FORK)].map(m => m[0]);
    assert.equal(legacy.length, 2, 'both legacy CLI launch routes');
    return legacy.map(statement => (fork, filename, args, ThreadManager) =>
      new Function('fork', '__filename', 'args', 'ThreadManager', `${statement}\nreturn child;`)(
        fork, filename, args, ThreadManager));
  }
  const envCount = cli.split(ENV_STATEMENT).length - 1;
  const forks = [...cli.matchAll(FORK_STATEMENT)].map(m => m[0]);
  assert.equal(envCount, 2, 'both CLI launch routes build env from namedEventEnvironment()');
  assert.equal(forks.length, 2, 'both CLI launch routes fork with that env');
  const processDesktop = {
    environment(base) {
      const env = { ...base };
      delete env.WINE_PROCESS_DESKTOP_CLAIM;
      return env;
    },
  };
  return forks.map(statement => (fork, filename, args, ThreadManager) =>
    new Function('fork', '__filename', 'args', 'ThreadManager', 'processDesktop',
      'tree', 'tmp', 'resume', 'inMemory', 'snap',
      `${ENV_STATEMENT}\n${statement.startsWith('const ') ? '' : 'let child;\n'}${statement}\nreturn child;`)(
      fork, filename, args, ThreadManager, processDesktop,
      null, null, null, false, { active: false }));
}

module.exports = { cliForkLaunchers };
