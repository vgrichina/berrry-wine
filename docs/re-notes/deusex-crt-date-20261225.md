# Deus Ex demo: narrow CRT local date/time, 2026-12-25

Implements the observed `_strdate` startup dependency and the immediately
following `_strtime` call. Evidence is retained in
`scratch/runs/P2-deusex-crt-date-20261225/`. This is Win98 guest compatibility
engineering; local Core.dll inspection only identifies the emulated API
contract. It is not security research or real-user input capture.

## Observed caller

The preceding [original](deusex-after-wide-crt-20261225.md) on published module
`b4ca1370f1d4418252651185a917d0f1bed7d2d67198a54bfe0502e05bed6949`
finished the logged DLL initializers, then trapped at unimplemented `_strdate`.
Its process is permanently closed. Training was not reached. The retained raw
fault is `P1-deusex-after-wide-crt-20261225/prepared-v2/original-startup-failure.json`.

Read-only parsing of authorized installed `system/core.dll` (SHA-256
`2de35e0b4cf498e3587c76c0d0d332e5c29e1915986a79fa1521d8124a4c6167`)
identifies `MSVCRT.dll!_strdate` at original IAT VA `0x102ab4d4` and
`MSVCRT.dll!_strtime` at `0x102ab4d0`. Preferred Core base is `0x10100000`;
the recorded runtime base is `0x10bca000`. The observed runtime EIP
`0x10bed4b6` maps to original VA `0x101234b6`, the ANSI branch of the
function beginning at `0x10123440`.

That branch initializes a 1024-byte stack buffer at `[ebp-0x418]`, pushes its
address, calls `_strdate` at `0x101234db`, converts and appends the date, then
pushes the same buffer for `_strtime` at `0x10123515`. The caller batches
its own stack cleanup (`add esp,8` and later `add esp,0x18` across intervening
calls), proving one-argument cdecl. It does not use a length parameter or
require a constant date. The alternative wide branch imports `_wstrdate` and
`_wstrtime`; those remain outside this narrow discovered path and this change.
The runtime argument is not invented from missing diagnostics.

## Contract and implementation

Microsoft documents [date as `mm/dd/yy`](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/strdate-wstrdate)
and [local time as `hh:mm:ss`](https://learn.microsoft.com/en-us/cpp/c-runtime-library/reference/strtime-wstrtime),
with a buffer of at least nine bytes and the original buffer pointer returned
on success. Hours use 24-hour notation. Both write exactly eight ASCII bytes
and a terminating NUL. These legacy functions have no size argument and cannot
detect a too-small allocation. They are not the `_s` variants.

The new helper reads local SYSTEMTIME once through the existing
`host_wall_clock(kind=1)` interface used by `GetLocalTime`. That interface
already includes the process virtual calendar changed by `SetLocalTime`.
No direct host-clock read, elapsed-tick conversion, per-game patch or host
import change is introduced. Every output byte uses guest stores, including
odd pointers and noncontiguous sparse pages. The 16-byte calendar scratch is
allocated and freed within the call. Success preserves errno and LastError.
The handlers pop only the return address; arguments belong to the caller.

The documented modern NULL policy is date return -1, time return NULL, errno
EINVAL. We use those returns for defensive failures without introducing the
modern invalid-parameter-handler framework. NULL or a wrapping nine-byte range
is rejected before clock access (EINVAL=22). Scratch OOM is ENOMEM=12; failed
or invalid local calendar data is EIO=5. Output remains untouched on these
failures. Those defensive extensions are emulator policy, not measured Win98
invalid-pointer behavior. No Wine reference or Windows reference run was used.

The change appends two API entries and regenerates both tables. It does not
edit the loader, `lib/host-imports.js`, FPU, uop or fold WIP.

## Qualification

`test/test-crt-date.js` is discovered in the unit tier and supplies its own PE.
It executes actual x86 calls through both MSVCRT and CRTDLL IATs, including
`_errno`, and through kernel32 calendar APIs. It checks returned pointers,
cdecl stack ownership and nonvolatile registers, ASCII/NUL layout, exact
nine-byte writes with prefix/suffix guards, every sparse page split, local/UTC
year disagreement, month/year/century rollover, leap-day boundaries, midnight,
SetLocalTime changes, NULL/wrap rejection and failed/invalid calendar reads.
The exact pre-fix b4ca13 module fails at `_strdate` in the same authored test.

The new test passes 273 actual IAT calls on each physical FULL artifact and
each independently compiled clean-source artifact. Both clean-source tail
and production-trampoline compatibility modules pass the existing 233 wide
formatting cases and the exact-production SetLocalTime test. Existing
date/time formatting and 37 system-time sparse-boundary cases pass. The normal
locked FULL passes. The separate clean modules reconstruct Git source in
memory with only owned changes, retaining 167 actual source-input hashes and
eight actual frontend-read hashes, compiler executable identity and module
digests. Physical dirty FULL is explicitly not gameplay authority.

The first calendar fixture expected a standard-to-daylight SetLocalTime change
to settle in one call. Its failure is retained; the corrected fixture makes
the established second call before asserting local time. An exploratory
`check-parens.js` invocation against stale combined text reported macro branch
scope errors; the normal FULL's fresh concatenation, fragment and compiler
gates passed without changing foreign files. No failing code is published.

Publication and any separately admitted fresh original are recorded below as
they occur. The earlier failed original is never resumed. No gameplay, audio,
ordinary Quit, census, awaited finish, normal whole joins or performance claim
is earned by API tests. No box has been created; box ID/state/expiry/stop
receipt are all null.

## Published API and fresh-original preparation

API commit `acdba7a1e2095a76fb442dc4791f5192871800b5` contains exactly the
owned CRT fragment, appended API entries, both generated tables, focused test
and this report. Two normal locked FULL builds passed before publication;
immediate strict pull/push verified local HEAD, origin/main and remote main.
Post-publication equality authenticates all 167 actual source reads and eight
actual frontend reads against published Git. The retained tail-call module is
`ddca56e2d7e15b6787f5efb4032e02a5887b8e3a44af1fd43f72a2ad44235e43`;
the production-trampoline compatibility module is
`c05396fdb7944a4cf4e97a9d76fe6d0fef98630d04e41ef23cfb7fef8232b1f6`.
Both passed the focused and affected tests above. All 18 foreign modified
files remained byte-identical; they are excluded from these modules.

Fresh caller namespace `prepared-v3` passes 89 offline control groups: actual
maintained picker, ordinary guest input paths, namespace isolation, command
grammar, module authority, raw admission and five-guardian validation. Seven
additional groups execute the actual verification body with controlled inputs
across successive saved-chain refreshes, preserving prior positive identity
proof through natural expiry and rejecting wrong start, missing proof and
changed script hash. No live verifier or guardian state is touched. Its 44
scripts and 134 generated expressions parse; 21 exact shell delivery plans
pass syntax checks without invocation. Six terminal helpers match the prior
actual original byte-for-byte; the full 16-field host and seven-alias census,
input retirement and final handler are preserved. These are preparation
checks, not a game outcome. A missing media-presence metadata file closed the
first LIGHT namespace before any runtime allocation; that authored failure
and all joined command outcomes are retained. The second namespace adds
stat-only presence metadata, without copying media or authenticating payloads
before its own admission. It was preserved closed before fresh namespace three
added the successive-refresh qualification requested by ROOT. Neither LIGHT
namespace allocated a runtime or consumed the one fresh original.

## Sole admitted runtime scope: operator failure before Chrome

ROOT's distinct final handoff at 21:43:39 authorized one fresh scope after
independent UT closure and both P3 workers' complete shutdowns. Fleet count
was one, available RAM about 4.6 GB, disk about 10.7 GB, and all seven leases
were free. The author accepted at least 60 minutes for the route, with new
scope deadlines 23:20 runtime, 23:30 cleanup and 23:45 whole-task closure.
The final guardian expires at 00:19:56.957. These bounds changed no earlier
allocated scope. Actual admission reacquired all seven leases and checked
current published source, module, media and 1,619 reader controls. The final
45 caller scripts and 134 generated expressions parsed.

The real TTY scope was session `59452`. At 21:46:08 it failed on the first
`boot` command: the author omitted the required local `transportProbe` nonce
handshake before sending `boot`. The existing client supports that handshake;
the browser correctly required its receipt. Reading absent
`transport-probe.json` raised ENOENT and permanently closed the scope. This is
an operator sequencing error, not an emulator or API failure. No caller repair,
new scope, retry or stale endpoint contact followed. Chrome and HTTP were
never started, no launcher gesture was made, and the guest original is UNRUN.
There is no new game blocker diagnosis and no Training, sound, input, door,
NanoKey, keyring, NPC, ordinary Quit, retirement census or awaited finish credit.

Native supervision, client, browser controller, outer launch and real TTY
returned failure; the finite watchdog returned zero. Actual parent joins and
both EOF streams are retained, but normal whole joins are false. Post-close
verification proves all 221 recorded PIDs absent, all seven leases physically
reacquired and released, and both temporary workspace directories absent.
All 45 frozen caller hashes, 7,839 current Git source entries, 128 actual source
reads including the locked PNG dependency, module and 110 media plus one Git
INI pins authenticate. The 19 physical dirty files stayed unchanged: 18
foreign WIP files and this author's report. Their exact binary diff is
retained; they were excluded from current published-source runtime authority.
No resource guard triggered, and no performance claim is made. The source
freeze was released after these checks. All box fields remain null.

The API deliverable is tested and published. Training remains unproved because
this sole admitted runtime scope ended before browser or guest launch. The
remaining operational blocker is the author's omitted transport handshake;
this report does not imply the guest would pass startup after `_strdate`.
