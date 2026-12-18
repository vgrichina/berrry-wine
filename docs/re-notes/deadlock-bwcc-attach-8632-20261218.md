# Deadlock BWCC attach investigation — 2026-12-18, worker 8632

This task concerns original Windows 98 game compatibility in Wine Assembly.
Guest inspection serves only to identify emulator behavior needed by the
original demo. Evidence is in
`scratch/runs/deadlock-bwcc-attach-8632-20261218/`.

**UNREADY: the bounded baseline admission queue expired before any original
launch. No attach root cause, production repair or gameplay was established.**
The known real-DLL process-attach failure in
[run 8616](deadlock-installed-gameplay-8616-20261218.md) remains unresolved.

Main was pulled first. The pinned source for this task is
`bdbf46ab4c95bf6c2233e79cbf7be672d2906d6c`. The published private-DLL search
repair `95426a02a` is present and byte-identical to the retained repaired
browser source. Canonical compiler input hashes (162), compiler/build sources,
module and region map match the retained passing build from run 8592.
The reused module SHA-256 is
`eb075a294e7f5595d93cc2801791b355b9571c2b05f94fc90597373bfe533a7c`.
This is verified reuse, not a fresh full-build claim. No production source
changed; foreign WIP, reviews, frozen actions, donors and recovery maps remain
untouched.

The authenticated original 1.20 package from
[run 8568](deadlock-demo-8568-20261218.md) was reused without downloading or
substituting anything: 7,305,599 bytes, SHA-256
`fff4b2d08229bac59498a5dfc67571c7b8ce8c496da4925cdc615a1d5937b8b4`.
All 13 installer file sizes/hashes passed before and after the task. Its
retained catalog covers all 135 original members. The original README was read
in full; the other bundled text was checked for additional license terms.
No reverse-engineering prohibition, account or registration gate was found.
All demo restrictions remain in effect, including the limited turns, research,
world sizes and unavailable saves. The README expressly documents CD-prompt
Cancel. No restriction was bypassed.

The original archive member `DEADDLLS\BWCC32.DLL` was decompressed solely for
compatibility inspection and matched its retained catalog: 211,488 bytes,
SHA-256 `3ca20aa74055f2865c13bb61e177b4707c74b9b0924aa62e3ceb63f5f6a35907`.
This authenticates the **source member**, not the installed DLL's path or
runtime identity. Limited entry/init listings are retained as static context;
they do not prove which branch failed in the original runtime.

## Prepared diagnostic and checks

The existing browser/controller/native-supervise route was prepared with
explicit `/opt/google/chrome/chrome`, Threads Auto, normal clocks and quality,
genuine default installation and the installer-created shortcut. Before
shortcut launch, the inventory reader can capture mounted DLL path/hash.
The built-in API tracer is capped at 256 calls around game launch. A run-local
DLL-loader source patch adds identity, entry-frame and restored-context records;
it changes no guest bytes, callback arguments, return values or loader policy.
Its canonical/observed hashes and exact patch are retained. The observer never
ran against an original game in this task.

`observer-controls.cjs` passed 16 authored cases in main and 16 in an actual
Worker. Baseline/observed cases cover notification reasons 0–3 and zero/one
returns, preserving the run receiver, arguments, result, parent registers,
stack, SEH and yield state. These are JS loader controls, not a Windows oracle
or original-game validation. Fresh pinned-source tests also passed:

- `test/test-browser-mounted-dll.js`
- `test/test-dllmain-load-context.js`
- `test/test-dll-nested-attach-current-main.js`

## Bounded outcome and next step

The queue ran from 23:17:16 to 23:27:17 UTC with its fixed 600-second limit.
Admission required 1,950,000,000 free disk bytes and 2,621,440 KiB available RAM.
Disk remained below admission; its final queue sample was 1,924,952,064 bytes.
The below-2.2-GB path requires all three existing emulator locks ascending,
nonblocking with full release on contention. No admission occurred, and no
emulator lock was held. Runtime guard stayed 1,750,000,000 bytes and owner floor
1,500,000,000 bytes. There was no extension, waiver or foreign cleanup.

Native supervision ended with exit 75, no leaks, no signal and no disk-guard
trigger. Its sampled disk minimum was 1,924,902,912 bytes. The finite independent
watchdog observed closure; all owned queue/supervisor/helper processes were
checked absent. No browser, profile, guest, input or endpoint was created.
Both original allowances remain unused; the second remains repair-only.

The remaining technical question is unchanged: capture the actual installed
BWCC32 identity and attach frame, then establish the first failed operation
leading to its zero return, including loader context and cleanup. Only that
causal evidence can justify an API repair. Do not force attach TRUE, stub
BWCCRegister, suppress unwind, or patch the guest. If a Windows reference is
needed, request the owner's real Windows VM; never substitute Wine.

No colony action, turn consequence, normal game Quit, gameplay WASNAP, verified
restore, WARP or CPU measurement was earned. The local perf-suite entry is
`game-preparation`: validation reports zero measurement recipes and one
preparation; measurement refuses it. The
[recovery recipe](../perf/recipes/deadlock_demo/bwcc-attach-8632/README.md)
records the permitted route. No benchmark box was created; box ID, state,
expiry and stop receipt are all null.
