# Win16 PROGMAN Host fixture repair, 10524 (2026-12-20)

Only `test/test-win16-dde-progman.js` and this note are owned. This exercises
authored guest Windows APIs and the emulator's process-local PROGMAN shell;
shortcut writes stay in VirtualFS. No real desktop writes or external game
transport were used. Production source, including NESTDDA-10520's adopted
09e group, remains unadopted and unchanged by this task.

## Reproduction and repair

The original test fails before WebAssembly instantiation:

```text
TypeError: Cannot set properties of undefined (setting 'kernelHandleInformation')
    at WineAssembly.getImports (evalmachine.<anonymous>:3119:43)
    at run (.../test/test-win16-dde-progman.js:44:17)
    at main (.../test/test-win16-dde-progman.js:55:30)
```

Detached imports retain the main service context; they do not establish it.
Following maintained fixture repairs 10448/10456/10464, the VM loads Host's
real CommonJS dependencies and timers, constructs its actual process object
and directory, and creates main imports with the fixture VFS before
instantiation. The loaded instance is published to Host; the guest PID matches
the constructor's process identity. Maintained ThreadManager supplies the
primary-thread record and real handle authority. Its auxiliary import factory
retains the actual executing instance and exports without spawning a thread.

Controls verify directory identity, main/_helpCtx identity, actual instance
and VFS, guest PID, primary alias identity, delegated mutable handle flags,
closed-handle rejection, and real Stop process/primary retirement in finally.
No missing production service is stubbed. All original assertion-bearing lines
remain verbatim. An exact string comparison also proves the whole NE image
builder, imported far calls, protocol payloads and guest callbacks unchanged.
The existing clock and room-open observation seams remain unchanged.

`--source` compiles the complete current source in RAM; `--compat` selects
non-tail-call compilation (or the existing compat artifact without --source).
The test prints the actual module SHA-256. No persistent module is written.

## Validation

Base HEAD: `aec78a900e4a098c8d1aff74d17742e124d7c2e9`; Node v20.20.2.
Final fixture commands, both PASS with all thirteen original cases:

```sh
node test/test-win16-dde-progman.js --source
node test/test-win16-dde-progman.js --source --compat
```

Normal full-source RAM module:
`f6238726f3feb0cf06107147d6ea9cc37d65565a5ba53523bd2eabce8aca37cf`.
Compat:
`2bd2c692cf8e8d2b5f91ba47431a4c251ddd3a0b3113193eb1c7cd0c4c954265`.
These include foreign shared-tree WIP, notably 10516's distinct MDI return
slot and 10520's nested LineDDA repair. The canonical artifacts retain the old
ff70 collision; no canonical behavioral GREEN or published-build claim is made.

Both source modes pass the unchanged 10516 public MDI/DDE regression: actual
NE connect/request/far callback/reply/public DdeGetData, disconnect and MDI
child/hook paths. Both also pass Win32 DDE PROGMAN (shell commands, results,
owned strings/data, conversation retirement), Win16 EXECUTE transport/callback
data/stack cleanup, repeated DDE data reclamation, eighteen malformed-frame
controls, and full-module callback invocation lifecycle (actual PE/NE loaders,
same-memory process and thread-slot retirement/reuse). Render neighbors use
their existing extra-export harnesses with tailCalls selected in RAM; the
lifecycle neighbor's artifact read is supplied the full-source RAM bytes.
Win16 LZEXPAND/DdeInitialize and process-filter callback ownership (nested
LIFO, stale return, capacity and retired root) also pass in both source modes.

Tree process directory, Host Worker lifecycle, independent Host lifecycle and
scoped loader-retirement result neighbors pass. Supplementary extracted
callback token and concurrency tests fail **during EMIT**, before runtime:
`region.declare-fixed $INPUT_IDLE_STATE ends at 0x003FD000, past the
0x00010000 bytes of initial memory (1 pages)`. They remain untouched and are
not counted as passing callback behavior. No production runtime gap was found
on the repaired PROGMAN route.

RAM-only fault controls: missing main context reproduces the exact original
TypeError; removed directory publication and missing primary record fail their
specific setup assertions. In both source modes, disabling PROGMAN selection
passes setup then fails the original `the demonstrated PROGMAN pair connects`
assertion; disabling actual shell execution fails the original execute-result
assertion at line 100 (actual 0, expected 1). No skip, exception suppression,
payload change or production guard weakening makes the test pass.

Syntax, owned whitespace, no-Python and tracked-test scratch-dependency checks
pass. Tier validation passes (3845 tests); the existing test remains e2e.
An initial evidence-check script parenthesis error and unsupported
`test-tiers --validate` option were ordinary tool errors, corrected before
recording the successful retention/tier checks. No automatic review rejection.

## Limits and handoff

The known below-1.5-GB restriction remained in force: RAM focused tests and
tiny text only; no capacity poll, cleanup, full/Node24 build, game, run-folder
allocation, commit, pull or push. Both owned files remain uncommitted WIP.
Safe headroom and applicable publication checks remain required. Conditional
`scratch/runs/progman-dde-fixture-context-10524-20261220/result.json` is absent,
not fabricated. Exact owned Git/new-note patches and relevant dependency diff
are retained in the task session, without source snapshots or module copies.
All foreign WIP, originals, holds, donors, recovery maps and reservations
6531/6848 remain preserved. No Python, Wine, workers, boxes, media, deployment,
CPU controls, source views or DESKTOP_APPS. Box ID/state/expiry/stop receipt:
null/null/null/null.
Telegram sendMessage API accepted completion message 6895; owner read status
is unknown. All focused subprocesses exited and emulator locks were released.
