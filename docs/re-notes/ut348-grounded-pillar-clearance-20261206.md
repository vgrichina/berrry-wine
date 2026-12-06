# UT348: supported lateral saves; backward input dispatches release before press

Run `scratch/runs/ut348-grounded-pillar-clearance-20261206T054939/` retained
two normal DONE checkpoints but did **not** clear the interior pillar or find
a visible opponent. This is input/rendering compatibility engineering for the
original game inside Wine Assembly. No game memory, configuration or media
was patched, and no shots were sent.

The ONE original restored normal S1643 using the predecessor recovery chain's
`checkpoint-verification.json` **restoreArgs verbatim**. Source SHA256 remains
`f2b1657a02b6de6133d147a5649a78bf77192e9d3496d95a0bc3ccaf14f9a5f4`.
The historical `--save-vfs` path was unchanged; its exact two-file inventory
was verified before launch and restored after Quit. Attempt log bytes are
retained separately. No retained rejected-scope temporary file or staged result
was modified and no rejected metadata/cleanup action was retried.

Fresh S1643 showed the crate at left, pillar ahead and foreground floor, HUD100.
Rooted state matched Walking1, zero velocity, Base496315648 and the original
position. One balanced numeric38 tap produced no displacement through S1650.
A balanced numeric40 tap was followed by the same S1652 Falling/Base0 state
and S1657 resettlement as the predecessor's different input sequence. This
weakens attributing that earlier displacement/support loss to a particular
movement command. HUD90 then80 and red feedback were visible; no attacker
was visible. Native health/Floor offsets remain unresolved.

After resettlement, numeric37 held for one advance and released produced
supported lateral movement. At S1664 the pawn was stationary at
`(814.6533203125,-545.1378784179688,1963.800048828125)`, Walking1 with the
same Base and collision height39. The fresh image shows the crate close at
left and pillar at right, not completed passage. Relative to S1657 the
horizontal displacement was about93.23 units. The earlier saved S1658 is
normal but already at HUD80; it is not an improved-health replacement for S1643.

## Retained normal checkpoints

| File | DONE batch | SHA256 |
|---|---:|---|
| `early-supported.wasnap` |1658|`de40edf2d21282ca16dbc3062191b2a01d46b324af621fda71c1fb5ac53fa195`|
| `supported-lateral.wasnap` |1665|`d0b32a68a8f592b2d04f84de83a4a70e933ef3ae98a19e087529437d12fdf216`|

Each corresponding `*-verification.json` verifies every chunk hash/trailer,
full512MiB memory extent, four instances of4411 saved globals,19 host parts,
and saved Walking/zero-velocity/location bytes. Each contains its exact recovery
`restoreArgs`, preserving the historical VFS spelling. Use absolute
`/home/user/.nvm/versions/node/v24.18.1/bin/node` from this checkout. Verification
was offline; there was no second original restore.

## Concrete input-ordering blocker

A subsequent balanced numeric40 tap, down at1665 and up at1666, initially
retreated with Walking support. At S1674 it had continued to
`(917.5341186523438,-1176.81591796875,1926.3118896484375)`, Falling2/Base0.
No further movement or advance was sent; ordinary Quit closed the original.

The raw dispatch log establishes an ordering failure worth investigating:
at batch1666 **WM_KEYUP(0x101), Down40, dispatches before the earlier
WM_KEYDOWN(0x100), Down40**. Both physical edges were balanced. The down edge
was dequeued at1665 with focusHwnd0; the up edge was dequeued at1666 with
focusHwnd0x10003 and directly dispatched before the queued down. This explains
why a released short request can leave guest movement active. It does not
identify a maintained-source fix. The short forward tap's two edges likewise
both dispatched in batch1649, after their separate requested advances.
`route-evidence.json` retains exact dispatch lines, sends/ACK counts and rooted
states. Future movement work should resolve delivery order before treating
one-advance physical holds as bounded guest movement. No code change was made.

## Qualification and closure

One208219ms resource admission acquired weighted slots1/2 after free space
recovered. Before admission, free disk briefly read1479778304bytes while no
task emulator ran; the task evidence then occupied716KiB. Runtime minimum was
1583935488bytes, above the1.5GB floor. Slots remained held through both harmless
fixture scopes and the original, then released. Native supervision exited0,
no termination and `leaked:false`; all six owned runtime/holder PIDs are absent.

The awaited harmless fixture qualified exact isolated rooted query syntax,
balanced numeric37/38/40, steps1/2/3/5, read-only snapshot, PNG, save/status
DONE and Quit. A second harmless fixture scope restored that saved fixture
exactly before original transport. Strict memory/global restoration checks
passed. Fresh464 dependency pins include runtime/MIDI/compiler/generated facts
and153 retained-module compiler inputs; all499 actual source-load records
matched, with zero final drift. Every preparation/runtime/supervisor Node used
the required absolute v24.18.1 with executable SHA and native-zstd guards.

Original totals:31 advances, four choices, no UNKNOWN, resend, stale contact,
second original or camera turns. No collision defect, opponent damage
attribution, firing or safe onward route is claimed. No workers, WARP,
benchmarks, boxes, guest writes, broad dumps or module/media copies occurred.
Box ID/state/expiry/stop receipt are null. No maintained code changed or code
build was needed. Evidence is local, documentation published on main, and
`result.json` written last.
