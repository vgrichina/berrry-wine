# Foreground focus fixture VM repair (2026-12-04)

Run: `20261204-refill-foreground-fixture-repair`.

The maintained `test/test-directinput-foreground-focus.js` failed before module
compilation or instantiation with `ReferenceError: require is not defined`.
The original report is in the `20261204-refill-directinput-focus-acquire` run's
`result.json` and `regressions-2.log`; this task reproduced the same failure.
Current `host.js` loads `./lib/browser-native-input` through CommonJS when
evaluated outside a browser. Its memory utility dependency also uses CommonJS.

Supply the VM context with
`require('node:module').createRequire(require.resolve('../host.js'))`, matching
the maintained `test/test-keyboard-focus-held-state.js` pattern and the
host-rooted loaders in the worker focus tests. Relative dependencies resolve
from the evaluated host file rather than from the test directory. This is a
single added context property: no host source rewriting, substitute module,
exception suppression, changed assertions, or production code edits.

The actual full foreground fixture passes, including foreground denial,
event-time acquisition loss, immediate and buffered keyboard state, process
queue ownership, unpolled away/back loss, reacquisition, default cooperative
level, visibility changes, process retirement, and reused HWND isolation.
Its separate `--unpolled-only` mode also passes using the retained compiled
fixture module. The actual cooperative lifecycle and focus/acquire tests pass
1,770 and 1,526 checks respectively, including local and RPC routes; the
maintained device enumeration test passes as well.

The mandatory `flock /tmp/wine-build.lock bash tools/build.sh` passes in
`build-final.log`. Earlier attempts are retained honestly: one completed
compilation but exceeded the source-read budget; another stopped at the active
Win16 dialog callback review gate. Their owners were notified. The final build
passes both gates without any gate or budget edits by this task.

This covers emulated Windows focus/input for guest games and never captures
real user input. Production host, DirectInput, browser input, and keyboard
files were read only. The shared tree contains other workers' runtime changes;
these test results describe that tree, not independent publication of those
changes. Logs, supervised process receipts, exact relevant diffs, module
identities, build outcomes, and publication details are retained in the run.
