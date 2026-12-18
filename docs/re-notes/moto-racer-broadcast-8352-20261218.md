# Moto Racer: foreign Win16 broadcast delivery repaired

2026-12-18. Windows 98 emulator compatibility engineering. Evidence:
`scratch/runs/moto-racer-broadcast-8352-20261218/`.
The generic delivery repair passes native authored NE tests. The one post-fix
original browser scope now reports **Setup Initialization Error 112** at 81%:
“Setup is unable to decompress and copy all of the program files needed to
proceed with the installation.” Installation, solo racing, owned driving,
visible race progress and normal Quit remain **UNREADY**.

Read the [8320 recipient/transport investigation](moto-racer-broadcast-8320-20261218.md)
and [8296 original-media handoff](moto-racer-original-8296-20261218.md).
The baseline original's first foreign recipient was thread 1's native DIALOG
FFFF0004 retaining real FAR DLGPROC 000f:3684; next was FAR 000f:0096.
The sender was thread 2. Those are baseline observations; the post-fix browser
was uninstrumented and does not provide a separate original callback census.

## Production change

The existing broadcast snapshot still includes every live nonchild top-level
window, with its full 64-bit generation. Before each delivery it rechecks the
lifetime. Foreign recipients now park through the existing synchronous
owner-thread send mechanism, keeping the broadcast continuation and iterator
on the sender's own Win16 stack. Native recipients also travel to their owner.
There is no sender-context foreign FAR call, skipped foreign recipient,
private message carrier or fabricated ACK.

The maintained root, nested, cooperative and Worker transport copies carry
four WORD-independent DWORDs: generation low/high, resolved procedure and
window-table procedure. Receiver admission checks generation, retirement,
creator TID and both procedure identities immediately before entry. The
ordinary optional four-argument entry remains compatible with existing Win32
callers. Stale identities return zero without entering a callback or changing
callback depth. Only a task actually parked on the Win16 send continuation
exports its Win16 identity, so unrelated Win32 sends cannot inherit it.

The Win16 receiver resolves DIALOG's retained FAR DLGPROC and enters it on the
receiver's DS/SS. Every maintained callback frame snapshots all six segment
registers; successful return and restoring abort balance segments along with
the existing register/stack/interpreter context. This fixes the demonstrated
failed-callback DS leak. Existing terminal-target retirement behavior and
callback wait/frame ownership are preserved. Native argument conversion uses
the existing Win16 control-message and scratch-stack bridge on the receiver.
The five existing metafile union-attribution line references moved with the
Win16 source insertion; no GDI variant behavior changed.

## Native tests and build

`test/test-win16-cross-task-broadcast.js` is discovered in the **unit** tier.
It constructs original authored NE tasks with real loader-relocated USER and
KERNEL imports, genuine WinExec child startup, disjoint scheduler HWND ranges
and actual FAR Pascal procedures. It reads no retained scratch evidence.
The frozen pre-fix production module fails the public broadcast at the original
explicit unimplemented guard (`baseline.log`, exit 1); the final candidate
passes all nine cases (`focused-ready.log`):

- Ordinary foreign FAR send and individual retained FAR dialog send return
  real DX:AX 12345678, preserving payload and receiver DS/SS 0017/0017 versus
  sender 0037/0037.
- Broadcast reaches both foreign procedures; another case includes a native
  foreign STATIC recipient and checks all three actual deliveries/results.
- Independent corruption of either generation DWORD, resolved procedure or
  window-table procedure is refused; a valid identity at the wrong receiver
  is also refused without callback/context/depth effects.
- An actual callback changes DS and traps. Cooperative and local restoring
  aborts restore all segments, SP/IP, registers and depth.
- Reverse sends nest while the sender is parked. An actual guest-worker.js
  root slice carries the identity, receives two reverse callbacks in its own
  DS/SS, returns real DX:AX and restores its interrupted continuation. The
  actual Worker also rejects stale identity and restores a trapped callback.

The local DDE/discovery/ACK/reentry suite, atoms/Toolhelp and all 39 unique FAR
thunk-offset controls pass on the final module. Existing cross-thread sends
(25 checks), Worker/local frame ownership and scoped callback-yield controls
also pass. `flock /tmp/wine-build.lock bash tools/build.sh` passes with the
canonical Git source view plus owned changes (`build-ready.log`). A preceding
build hit the existing peak-RSS budget; subsequent locked builds passed the
unchanged budget. Early fixture mistakes and failed iterations remain in the
run and are not represented as emulator failures.

## One original post-fix scope

Base Git: `9eeb3fa8d00f0770984e04918a9cdd7b836ca936` plus the recorded owned
patch. Final tested/served module SHA-256:
`2623ccef47a4d80af008caaec9cec594e7e89451021d0f748e534899e105f6e8`.
The source view excludes all unrelated shared-tree WIP and preserves the
region-map guard. `candidate-facts.json`, source journals and
`browser1/served.json` identify actual inputs.

The same retained MOTORACE.rar recovered exactly the original sixteen setup
members: every original length, RAR CRC and SHA-256 was rechecked. The untouched
SETUP.PKG and original NE SETUP.EXE were used. There was no DATA.Z payload
expansion/direct game launch, guest patch, replacement PKG, installed registry
seed or alternative demo. `stage.cjs` and `staged.json` are the recovery recipe;
the temporary 21 MB setup folder is retired after verifying these identities.

Fresh `/opt/google/chrome/chrome`, normal Threads Auto, default clocks and
original quality launched original SETUP at C:\MOTOSET through the visible UI.
The scope reached the guest Error 112 dialog, with original preparation still
at 81%. The prior broadcast UNIMPLEMENTED/FATAL trap is absent. This is the
next observed application failure; its underlying failing file/API is not
identified. Error 112 alone does not establish disk exhaustion, damaged media,
stale PKG causality or a Windows contract discrepancy. Earlier CLI scopes also
reported Error 112; no claim that this error exists only after the repair is
made. No Wine reference or Windows VM result was used.

Selected evidence: `browser1/setup-error112.png`, its state JSON and the actual
MessageBox text in `browser1/events.jsonl`. No installed icon, installed hashes,
race, owned action or normal Quit was obtained. No second original scope ran.
The failed installer scope was closed: native exit 0/no tracked leaks, Chrome
exit 0/both EOFs, profile removed, guest retired and memory released. Host
`forced=true` is cleanup, not guest Quit. Sampled disk minimum was
2,033,467,392 bytes; normal 1.55 GB running guard and 2.5 GB RAM admission
were retained. All owned emulator locks were released. No external box:
ID/state/expiry/stop receipt are all null.

## Shared checkout preservation

The inherited uncommitted host birth/join delta was preserved as an exact patch
and full preimage before edits. Under the coordinator's explicit board handoff,
only that delta was temporarily set aside during exclusive host transport
ownership. Tests and original browser used clean HEAD plus owned transport.
The explicit-path commit excludes the inherited hunks, which are reapplied
unchanged and verified afterward. No foreign WIP is adopted or committed.

The [performance recipe](../perf/recipes/moto_racer_bmg_demo/broadcast-8352/README.md)
is preparation only: zero runnable measurements, no gameplay WASNAP or WARP.
