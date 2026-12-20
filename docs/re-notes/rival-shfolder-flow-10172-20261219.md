# Rival ShFolder child control flow — 2026-12-19

The LS32 bridge wrongly treated a present NE companion's missing dependency as
an absent companion and resumed its caller with an unconnected relay. The fix
preserves that dependency failure. The original installer now exposes
`Missing NE image SETUPX`; installation, first board, controls and guest Quit
remain unproved. This is guest PE/NE and x86 compatibility work inside the
Windows 98 emulator.

Evidence: `scratch/runs/rival-shfolder-flow-10172-20261219/`. Original installer:
6,144,240 bytes, SHA-256
`451bd58080e4afa7e08fb02116cfd8d303777c3271864e6a876706228d01f5cf`.
Only that ordinary original was launched through the established wizard/GDFLog
OK route. The 9560 export remained an output destination, never installed input.
No child/game was launched directly and no guest bytes were patched.

## Loaded image and first cause

The prior published cleanup `284633e95` reached real Games.dll detach, followed
by ordinary `ShFolder.exe /Q`. Its retained child batch-747 failure was opcode
`0x6f` at `0x012d409a`, preceded by `0x012d4064/63`.

The first current ordinary scope captured actual dynamic VFS files at batch
745 under `c:\windows\temp\ixp000.tmp`:

| Image | Bytes | SHA-256 |
| --- | ---: | --- |
| w95inf32.dll | 4608 | 6c6fd79c7f2e248bce830f08937625d4d16466fd7a3e72163f0528d058b31de5 |
| w95inf16.dll | 2272 | 337d2fb5252fc532b7bf67476b5979d158ca2ac589e49c6810e2e1afebe296af |
| advpack.dll | 89360 | ca8f77ddc6d85c7d306c3f07d5824850419275280f7149438ba2571038448999 |

Actual ThunkConnect32 argument 5 gives W95INF32's base `0x012d1000`;
observed DllMain `0x012d20de` minus PE entry RVA `0x10de` agrees. Preferred
base is `0x00400000`. The historical fault is RVA `0x309a`, inside `.data`
(flags `0xc0000040`, non-executable), not `.text` (RVA `0x1000`, executable).
The first observed relay entry was `0x012d4024`: 64 unchanged `INT3` bytes.
The current decoder advances through those guards into adjacent strings,
including the eventual `0x6f`. A live 256-byte data window matches the actual
VFS PE's raw section exactly. No missing ISA instruction is inferred.

The GenFormStrWithoutPlaceHolders32 export reaches `call [0x401024]` at
preferred `0x4010c4`; its pointer is `0x403024`, correctly relocated to
`0x012d4024`. Current CL=0 and relay ESP `0x080ff984` agree with that entry.
The historical 10164 stack encodes continuation `0x012d20ca` at that ESP;
this is explicitly cross-run supporting evidence, not a current stack read.
The requested loader map/live PE header capture emitted no record and is not
claimed. `loaded-image-proof.json` records the independent base/section proof.

W95INF16's actual NE imports require KERNEL, USER and SETUPX. SETUPX is not a
builtin. Source inspection established that `serviceNativeFtConnect` caught
any file-not-found error from the entire source closure and settled TRUE via
`win16_guest_ls32_settle_absent`, even when the companion itself existed.
That incorrectly consumed the parked request without publishing the relay.

## Fix and validation

`lib/ne-guest-bridge.js` now observes whether resolution actually found the
named companion. A missing transitive dependency propagates the original
NeLoadError; only a genuinely missing companion retains the existing fallback.
The wrapper is synchronous and retains no source lease or callback. The
callback ownership review records the parked CPU/token and unwind contracts.
No WAT, opcode, host port I/O, OS detection, helper bypass or success stub changed.

The authored public PE/NE regression was RED on the old bridge (missing expected
exception). GREEN tests exercise synchronous and asynchronous native requests,
checking exact CPU/segment state, request identity, empty relay guards and
unpublished instance data after missing LEAF, then a valid native connection
and retirement. It is discovered in the unit tier and passes on both normal
and compat modules. NE source/image/service neighbors pass; existing LS32/FT
static fixtures pass. Seven focused executions pass in total.

Required Node 24 `WINE_SKIP_COMBINED_WAT=1 flock /tmp/wine-build.lock bash
tools/build.sh` passes (`build-2.log`). The first build correctly rejected the
changed producer pending its substantive callback ownership review; that
failure is retained. Current normal module SHA-256 is
`b739e305218acdccbb9f2df104168f07e3b25fe9d12997ebc59d7518447041d1`, compat
`f2b68185c27802a05f475e06228ef91917c8ddc94b871eeeb066311a55124bd9`.
All 163 canonical input identities were checked. Modules are unchanged by this
JavaScript fix; no module copies or pinned source trees were created.

The first ordinary diagnostic scope closed UNKNOWN after child-control fetch
failure at 747; its observed bad relay flow and prior full bad-opcode evidence
are preserved. No endpoint was contacted afterward. A separately authorized,
fresh ordinary post-fix scope reached the same child and stopped during
W95INF32 DllMain with `Missing NE image SETUPX`, EIP `0x012d217e`, yield 18,
halt 3. It did not enter the empty relay. The controller's closed-scope label
includes UNKNOWN; the actual fatal loader error is retained explicitly in
`attempt2/fatal-observation.json` and `attempt2/original.log.gz`.
Both native scopes closed with no leaked processes; supervisor exit 0/SIGTERM
is not guest exit. No further installation or gameplay success is claimed.

Both scopes rechecked all 98 original baseline byte/hash/private-link guards
and all 68 protected archive/helper paths. Only the first scope's own changed
outputs needed restoration, with reconstructable XOR evidence; current inode
generations were preserved. The fresh post-fix scope changed none. Its sampled
minimum free disk was 1,688,305,664 bytes. No boxes, workers or deployment.

The remaining blocker needs genuine Win98 SETUPX compatibility work grounded
in its real imports and contracts. Existing absent-root fallback and INT3
semantics are unchanged and are not certified here as general Win98 behavior.
Microsoft's [PE format](https://learn.microsoft.com/en-us/windows/win32/debug/pe-format)
defines the RVA/section interpretation;
[ThunkConnect32](https://learn.microsoft.com/en-us/windows/win32/DevNotes/thunkconnect32)
confirms the six-argument signature only. Its modern always-FALSE behavior was
not used as a Windows 98 behavioral reference.
