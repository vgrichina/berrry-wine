# Original BMG Moto Racer demo: cross-task Win16 broadcast blocker

2026-12-18. Run `scratch/runs/moto-racer-8296-20261218/`.
Windows 98 emulator compatibility engineering only. Original installation,
solo racing, owned driving, normal Quit and performance remain **UNREADY**.
No emulator or guest code was changed.

## Original package and tested route

Read the [intake](moto-racer-package-intake-20261218.md) and
[December 2 source note](moto-racer-demo-source-20261202.md).
The retained `MOTORACE.rar` is 20,090,906 bytes, SHA-256
`1bf14dcf7ceb162a18ba5944ddaeef084437fef844af59e6dcd9906021c9dc33`.
Archive-published MD5/SHA-1 match; publisher wrapper authenticity remains
unresolved. Its inspected BMG/Delphine Speed Bay/Dirt Arena demo differs from
EA's later Fun Fair/Sea of Sand package. Keep original notices and local-only
use; do not infer a public redistribution grant.

Only the original 16 setup files (21,031,020 bytes) were staged. Every member's
RAR CRC and length was rechecked with `unar`; SHA-256 values are in
`staged.json`. The original NE `SETUP.EXE` is 47,616 bytes, SHA-256
`321f5230b44b427cf691254f16e8b96c9828c39b016d94ee8084b8bdadb8c723`.
No 34 MB DATA.Z host expansion, direct extracted-game launch, corrected PKG,
guest patch, fabricated API success, installed registry or settings seed was
used. The original stale FallDemo PKG names were preserved.

The browser route serves these 16 files at `C:\MOTOSET`, with original
`SETUP.EXE` and working directory `C:\MOTOSET`. Its run-local app entry is
not a corpus or desktop-app registration. A visible Launch click starts setup
in fresh Chrome (`/opt/google/chrome/chrome`), normal Threads Auto, original
quality/default clocks and the ordinary Win16 task loader.

Tested source is canonical Git `2b527b0b6e0379dcc269a7d4006a77591561cc37`,
module SHA-256
`b148c091db626a7628ec161bd60dc3ee74d0c79d68525924b92f0205adc7c323`,
whose runtime is equivalent to `18adddf7880a2c213f5243b61a8deab25bd4d7c9`.
The retained canonical module and generated map are served coherently through
the existing Git-source-view helper, retaining the region-layout guard.
`served.json` and source journals contain actual served byte hashes; foreign
shared-worktree WIP was excluded. The initial strict pull was up to date.

## First real compatibility blocker

Browser1 visibly reached the original preparation dialog at 81%. All four fresh
browser attempts reproduced the same installer-worker trap.
Setup created the genuine `InstallShieldSetup30` task, staged its generated
`C:\WINDOWS\TEMP\_ins0433._mp` as Win16 module 14 and `_ISDEL.EXE` as
module 16. The installer task's worker 1 then hit the emulator's explicit
`UNIMPLEMENTED API: (null/ordinal)` / `FATAL: implement this API` trap:

- EIP `0x0036277a`, previous EIP `0x00362718`, ESP `0x0077fde6`.
- Saved far return `013f:2786`; saved outer return `013f:03aa`.
- Task DS `0347`; thread entry `0xfffe1600` denotes Win16 task startup.

These are observed guest runtime addresses, not fixed region bases to copy
into source. The worker's generic report calls its Win16 stack outside its
Win32 allocation; that alone does not establish a Win16 stack overflow.
The parent remains on its preparation dialog after the worker trap. Native
controller exit 0 is cleanup, not installation success or normal guest Quit.
The final fresh diagnostic identifies **USER.111 SendMessage** (module 2,
ordinal 111, ordinal import). Its Pascal frame is
`SendMessage(0xffff, 0xc001, 0, 0)`: HWND_BROADCAST, a registered message,
zero wParam and zero lParam. This is setup's own original call, with no supplied
guest input. Before invoking the unchanged crashing import, the passive observer
read the calling instance's existing `win16_last_module`,
`win16_last_ordinal`, `win16_last_is_name` and EIP getters.

The observed Wasm call stack is `$crash_unimplemented` (14922) ←
`$win16_broadcast_start` (14070) ← `$win16_SendMessage` (14071) ←
`$win16_user` (14004) ← `$win16_dispatch` (14355). These names come from
the retained compiler facts whose artifact SHA exactly matches the tested
module, not from a source-text function counter. The canonical source at
`src/09e-win16-api.wat` explicitly frees the broadcast snapshot and calls
`$crash_unimplemented(0)` when a qualifying top-level window's owner differs
from the current task. This branch is the precise causal blocker. It refuses
before any delivery, to avoid calling a foreign FAR procedure under the sender's
DS and stack. The stale PKG names are not the cause of this observed failure.

**Filed unresolved:** implement genuine synchronous broadcast task switching
while preserving receiver DS/stack, return value, nested sends, recipient
lifetime and failure handling. Do not remove the owner check, ignore recipients,
return fabricated success or launch the payload directly. A Windows 98 reference
is required if the callback/ordering contract remains uncertain; Wine must not
be used as ground truth. This task files the blocker without a speculative
implementation.

Two CLI diagnostics (`cli1.log`, `cli2.log`) instead displayed Setup
Initialization Error 112 and exited before the generated child ran. The second
used explicit browser guest paths/cwd, real threads and real process spawning.
They do not reproduce the browser's first trap; do not promote their exit 0
or error dialog to installation success or an archive-corruption diagnosis.

## Diagnostic limitations

Browser2 enabled the existing Win16 trace export but did not obtain the worker's
API stream. Browser3 attempted a CDP-installed passive import wrapper; attachment
raced instantiation and produced no identity observation. Neither is represented
as an exact API trace. Browser4 prepends the retained `import-observer.js` to
canonical `lib/guest-worker.js` solely in its private server: the wrapper reads
getters and records the existing Wasm stack before calling the original import
with the original arguments/return/throw behavior. It records instance creation
and the first crash through a private local HTTP POST. Both the canonical worker
SHA and prefixed worker SHA are retained in `browser4/served.json`; the module
and map are unchanged. The same original failure was already observed without
this instrumentation in browser1. No production source was edited.

## Reproduction and cleanup

Recover/stage exactly the outer members using retained `stage.cjs`, which
refuses an existing staging file. The 21 MB temporary staging directory was
retired after all 16 hash checks; rerun that script before reproducing or
rerunning `verify.cjs`. `staged.json` and the single original RAR remain.
Run the normal installer
using run-local `browser1.cjs` and its finite detached
`supervise-browser1.cjs`; its `source-view.cjs`, `base.txt`, `canonical.wasm`
and `browser1/app.json` record exact source/media inputs. Fresh endpoints and
profile are mandatory. Never contact an old failed scope.

Use actual emulator locks and board queue, >=2.5 GB available RAM, >1.5 GB
free disk and the normal 1.55 GB running guard. No external box was created:
box ID/state/expiry/stop receipt are all null.

Browser1 closed with native exit 0/no tracked leaks, Chrome exit 0 and both
EOFs, profile removed. Host memory release and guest retirement were observed;
`forced=true` is retained honestly because the guest worker had failed.
Browser2 closed with native exit 0/no tracked leaks, Chrome exit 0 and both
EOFs, profile removed. Its host list was still empty at terminal capture,
so host memory/retirement are unobserved, not asserted successful.

Browser3 and browser4 also closed with native exit 0/no tracked leaks, Chrome
exit 0/both EOFs and profile removal. Both observed host memory release and
guest retirement with `forced=true`; neither completed normal guest Quit.
Browser1's sampled disk minimum was 1,650,749,440 bytes, browser2's
1,570,226,176; all scopes retained the normal 1,550,000,000-byte running guard.
The final diagnostic was admitted above 1.70 GB free. All emulator locks are
released and all owned native scopes are closed.

Focused evidence checks verify archive/setup hashes, all native/Chrome closure
receipts, canonical compiler/module provenance, exact Win16 API identity, Pascal
arguments and the source refusal branch. Preparation validation reports zero
runnable recipes and one preparation. Documentation/source-catalog only: no code
fix or build is claimed for this task.

The [performance recovery recipe](../perf/recipes/moto_racer_bmg_demo/original-8296/README.md)
is preparation only: no installed gameplay snapshot, WARP, CPU or FPS result.
