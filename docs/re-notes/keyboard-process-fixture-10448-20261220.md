# Keyboard process retirement fixture, 2026-12-20

RETIRE-10448, base `aec78a900e4a098c8d1aff74d17742e124d7c2e9`.
Only `test/test-keyboard-process-retirement.js` and this note are owned.
The subject is synthetic emulated Windows process/keyboard ownership, with no
real-user capture, external OS hooks, game run, security research or Wine oracle.

The unchanged test failed before input assertions under both Node 20.20.2 and
the required Node 24.18.1. The Node 24 error was:

```text
evalmachine.<anonymous>:57
      self._processDirectory.set(pid, rec.object);
                             ^

TypeError: Cannot read properties of undefined (reading 'set')
    at h.process_spawn (evalmachine.<anonymous>:57:30)
    at Object.<anonymous> (/home/user/wine-assembly/test/test-keyboard-process-retirement.js:80:17)
    at Module._compile (node:internal/modules/cjs/loader:1871:14)
    at Object..js (node:internal/modules/cjs/loader:2002:10)
    at Module.load (node:internal/modules/cjs/loader:1594:32)
    at Module._load (node:internal/modules/cjs/loader:1396:12)
    at wrapModuleLoad (node:internal/modules/cjs/loader:255:19)
    at Module.executeUserEntryPoint [as runMain] (node:internal/modules/run_main:154:5)
    at node:internal/main/run_main_module:33:47
```

Cause: the test extracted only `h.process_spawn` and supplied an ad hoc parent
with memory, a constant readString and spawnProcesses. The current constructor
owns the process directory and registers its own process object. Spawn publishes
the child's durable object into that directory, then registers its E5 primary
thread in the real ThreadManager alias table. The old parent supplied neither
service. Adding an empty map alone would leave the next dependency missing.

The repair uses the existing real processHost helper for the parent and invokes
its complete getImports().host.process_spawn. A NUL-terminated command is stored
in guest memory and translated for the production readString. The modeled shell
still uses browser-shell's actual WineAssembly construction expression; child
imports and windows still exist before the real beforeRun attaches the child.
The modeled shell global is scoped to spawn and removed in finally. Production
constructor, imports, service dependencies and Stop are unchanged.

Added controls prove the pending directory identity, real primary-thread alias,
constructor identity before imports, shared tree directory with separate guest
memories, live handle query/wait, Stop signaling and primary-thread completion,
retention by an open hProcess, and eager directory removal/invalid handle after
final close. The parent is stopped through its production method too. Every
original assertion remains, including queue array identity, only-own-key purge,
foreign/replacement input, real cooperative auxiliary, retained retired main
and detached imports, HWND reuse and legacy CLI routing. `--compat` selects the
existing canonical compat module; no test-only native exports were added.

Node 24.18.1 verification:

- Full retirement suite and --retirement-only PASS on canonical normal and
  compat modules, including a final rerun after the last test edit.
- FOCUS held-state suite PASS normal and --compat, using explicitly labeled
  current-source RAM harness candidates: all six groups, exact down/repeat/up,
  physical held state, capture, public PeekMessageA MSG/stack guards, foreign
  first poll, real auxiliary and Stop/relaunch.
- Actual Worker public keyboard removal and GetKeyState queue-sync tests PASS
  on both canonical modules; public Peek/GetMessage removal, scalar/snapshot
  state, modifiers, thread isolation and ABI checks remain active.
- Keyboard-message lParam/actual Worker Pause RPC, RPC publication pending/
  foreign-capture/failure, local input polling, process input owner, real host
  process ownership, passive Worker focus, focus seed/transitions and reentrant
  page-dialog ownership PASS.
- Tree process directory, OpenProcess process table, terminal Stop, host Worker
  lifecycle, independent lifecycle and all 15 Stop-fanout cases PASS.
- Three RAM-only host mutations are caught: discarding the published child
  object, leaving retired own keys, and purging a sibling's pending key. The
  first constructor-mutation attempt returned status null with no stderr.
  Its signal/error were not retained, so its termination cause is UNKNOWN;
  that subprocess scope ended and is not counted as a catch. New identity
  assertions compare strict boolean identity to bound large-object diagnostics;
  the fresh constructor mutation fails at the intended assertion.
- Syntax, unit discovery/tier check (3833 files; existing test remains unit),
  no-Python, no tracked scratch dependencies and owned whitespace checks PASS.

Canonical normal SHA256:
`9e3e34454ff9cf405d79c2689737980b502113f671125a99b3172c1ec83ffb11`.
Canonical compat:
`bf5cd15fde2df157604c45c54c708733feec5a73c7d5c107d856cc3b93aedf69`.
FOCUS normal RAM harness:
`4a6f3290fef78cfe495c1aa1abc88f65d115d3f495e23fe2a66b65df11aeea31`.
FOCUS compat RAM harness:
`22e614c04c7bfb705913c5f0902b364eac6da474b6f95fafc70a6ef45099423a`.
The latter include existing unadopted source WIP and helper exports; they are
not canonical builds or publication evidence. The relevant host, import,
ThreadManager, browser-shell and renderer files have no working-tree diff.
Exact own Git/new-note patches and relevant unadopted dependency diffs/hashes
are retained in the task session, without source snapshots or module copies.

Initial free space was 1452048384 bytes, below the 1500000000-byte hard floor.
Only authorized RAM tests and tiny text edits were performed. No capacity poll,
cleanup, reservation change, full build, game, commit or pull/push was attempted.
The conditional run `scratch/runs/keyboard-process-fixture-10448-20261220/`
and result.json remain absent, not fabricated. These two files remain
uncommitted WIP; applicable publication checks and strict SSH pull/push require
safe headroom. No full-build success is claimed.

MSGFILTER3, ordinaltest2, FOCUS2, CAPS11, 09e11, Rome5, nativecleanup2,
offlineHLP3, nativeHelp3, accelerator fixtures and all other foreign WIP,
originals, holds, donors, recovery maps and UT proofs remain unadopted and
preserved. No workers, boxes, source view, persistent module copy, media,
deployment or broad retirement/controller/custody framework was created.
Box ID/state/expiry/stop receipt: null/null/null/null.
Telegram sendMessage API accepted message 6870; owner read status is unknown.
