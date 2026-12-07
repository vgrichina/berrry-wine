# UT348: ordinary native fire verified on current main

Run `ut348-native-fire-cause-and-current-main-fix-20261207T1396`, 2026-12-07.
This is Windows 98 emulator compatibility engineering: original guest input,
read-only reflected actor inspection and bounded original native input tracing.
No guest memory patch, forced guest call, Wine reference or maintained-code
change was used. The prior1364 dispatched-Fire/no-ammo observation was **not
reproduced**. A generic API, interpreter or input defect was not established.

## Result and provenance

The one fresh original used committed main
`5acb1cb029f82f4b3f2d4867ece028c174933939`, excluding foreign worktree changes
through the published scoped Git loader and descriptor/empty-Worker seal.
All 6,165 source pins were audited; observed reads matched their pinned OIDs
and hashes. The native compiler produced 2,706,851 bytes, SHA-256
`54a1a1a1ea673a95535964540893cb01ad7f49ab2e24dfacc759c9b300b16a6b`.
This was a pinned compiler check, not a full locked-build claim.

After ordinary match join, Player1 had health100, Enforcer Idle and Miniammo30.
A small relative mouse gesture changed rooted ViewRotation yaw from -25904 to
-26456. Ordinary LeftMouse down was queued at S851. At S852 it had not yet
reached native Input0: native key0, pawn bFire0, ammo30. At **S853**, native
LeftMouse was1, typed pawn bFire was1, Enforcer state was **NormalFire**, and
typed ammo was **29**. At S854 ammo was28; the button was released then.
S870 and S911 had native key0, bFire0, Enforcer Idle, health100 and ammo28.
The final queue and held buttons were both0. Reviewed PNGs show HUD30 before
the press and HUD28 afterward, including a firing presentation at S870.
The fresh run used no EIP trace. It proves ordinary shot/ammunition consequence
on this committed current main, independently of camera or HUD inference.

The historical diagnostic restored the **unchanged** prior1364 FIRST S801:
31,823,456 bytes, SHA-256
`39b1b79db132eca4ec0326fa5efbde4a94144acd80060d33b6428ee7e0dbfe1c`.
Its source was `90ccf23e7a7e4c044e3998875aa2db26d41219f9`, base module
`e88d7fc5fb8bbf15d8487b601c04b2d39b3e6fbdabf6b62c7ec3d76461cc5151`,
snapshot twin `6a4d274fffb71116b6ceb68cf081aea1937b788b5c034ea7a5ae3a1a766d8174`.
These are historical provenance, not current HEAD. Strict comparison after
all host serializers and before any STEP passed all 536,870,912 memory bytes
(including 108,541 zero pages), all four instances ×4,415 mutable globals,
instance identities/run-depth0, and all19 canonical host JSON/blob states.
After exactly40 advances to841, one ordinary balanced press produced native
key1/bFire1/NormalFire/ammo29 at843, then settled healthy100/ammo28/Idle with
released input at855 and895. Four bounded native UInput Exec entry records
show Fire/Button bFire command routing. Entry-action capture was not produced;
tracing is a diagnostic scheduling difference, not a causal explanation.

## Native input contract and remaining uncertainty

The query roots engine/client/viewport/pawn through reciprocal native pointers,
checks original class identities, follows the pawn's owned Enforcer and ammo,
and resolves typed properties through original reflected metadata. Input0 is
the viewport's input object; native key storage and binding strings agree with
the original UInput PreProcess/Process code. LeftMouse binds Fire; the authored
User.ini alias is `Button bFire | Fire`. The viewport's native window resolves
to HWND0x10003. Original UBoolProperty code establishes the mask at metadata
offset0x5c; weapon-up and client-fire readiness are true. Console/menu/typing
flags are clear and the pawn is PlayerWalking. No extra guest polling was
introduced; the passive consumption observer preserves returns and treats
raw -1 as fallback rather than a pressed key. Its negative control passed.

This distinguishes host dispatch, native key consumption, pawn bFire and
weapon state. It does not explain why prior1364's settled HUD remained30.
The historical trace and fresh run both shoot, so changing generic emulator
code would lack a demonstrated failing case. No identified opponent damage,
projectile trajectory, player kill or aim-ray agreement is claimed. Rooted
bot identities and first-blood messages alone do not establish player action.

## Saves, gates and custody

Fresh FIRST S801 is 31,887,874 bytes, SHA-256
`04985b704c3c24c718d199194fc7b78aedbf68089d85b254128b13c97c4ffdfe`;
its original continued exactly40 to841. Shot-earned BEST S871 is 32,379,205
bytes, SHA-256 `b68b6d3113baf7969ff5654ccb18ec000e533a6874a29a7bc1dc4fcc57ea5db6`;
its original continued exactly40 to911. Both saves were quiet. BEST denotes
settled ordinary fire, not an encounter result. Their instrumented twin is
2,763,747 bytes, SHA-256
`9d8b3a949dffa100266ee72e72454d1b5e7e399f0608e1f7ea51596d7a60ce91`.
New strict restores remain **OPEN/unattempted** under the one-restore limit.

One historical restore94 advances plus one fresh original911 advances equals
1,005 family advances and seven reviewed PNGs. Both game scopes normalQUIT0,
released input and drained/fsynced gzip logs. Finite900 weighted admission
honored latest Heroes priority without preemption; historical slot1 and fresh
slot3 were released. Detached finite watchdogs and custody children joined.
Native disk guards stayed above1.5GB free on /home. A preparation deadline
validation failure occurred before any emulator/admission launch; its complete
receipts remain preserved. No runtime failure or automatic-review rejection
occurred in this task. Foreign WIP and frozen rejected actions/parts were
preserved. No heavy capture, local WARP, timed benchmark or temporary box was
used; box ID/state/expiry/stop receipt and CPU/FPS are null.

Evidence is ignored `scratch/runs/ut348-native-fire-cause-and-current-main-fix-20261207T1396/`:
`audit.json`, `strict-restored.json`, both `original/commands.jsonl`, typed
`response-*.json`, `personal-png-review.json`, before/after original-media
proofs, native receipts, source manifests/read observations, authored-input
patches and `RECOVERY.txt`. Original UTDEMO348.EXE is55,647,232 bytes,
SHA-256 `59e65276c67af7859935d79001b93934928b3e1c3a8cc300807cdfa95208f708`;
all600 archive members and599 registered paths were checked before/after.
No media was edited. Final evidence is sealed by `result.json`.

Open gates include identified target consequence, fresh strict restores,
A/C/R equivalence, complete-END WARP/presentation denominator, quiet repeated
CPU measurement, browser/Worker input and renderer/packaging parity. This
documentation does not promote the application or claim a compatibility fix.
