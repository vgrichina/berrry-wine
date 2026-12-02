# AoE II: emulator DirectPlay component provisioning, 2026-12-02

Task `AOE2-DPLAYX-VERSION-PROVISIONING-20261202`, original registered `aoe2`
trial. Evidence: `scratch/runs/20261202-aoe2-directplay-provision/`.
This is Windows API compatibility engineering for the unmodified game.

## Component contract

`lib/process-boot.js` provisions DPLAYX as the identity of Wine Assembly's
existing emulated DirectPlay component. It remains `staticModule`, with no
native implementation or exports offered to the PE loader. Both browser and
CLI use this shared boot helper. Nothing installs a Microsoft runtime or
changes the guest, app manifest, registry or version-reader policy.

The immutable `DIRECTPLAY_COMPONENT` descriptor records the implemented
DirectPlay2/3/4 A/W interface family and the emulator-local / virtual-LAN
`dpl/1` provider. Its file version is the legacy DirectPlay4 / DX6.1a
compatibility target `4.6.3.518`; its product version is the emulator contract
revision `1.0.0.0`. Standard version strings name **Wine Assembly**, describe
the bounded provider, and explicitly say this is not a Microsoft runtime
installation. `VS_FF_SPECIALBUILD` identifies that distinction in the fixed
resource too. No claim is made that every method or native service provider
is implemented. In particular the W methods GetPlayerAddress, SetSessionDesc,
GetGroupConnectionSettings, SecureOpen, SendChatMessage,
SetGroupConnectionSettings and GetPlayerAccount retain explicit E_NOTIMPL.
No DirectPlay8 component is advertised.

The resource uses ordinary RT_VERSION bytes, including StringFileInfo and
translation metadata, read through the real VERSION APIs. The PE resource
section and file sizes grow with the resource. No magic filename/version
fallback was added to VERSION. A real installed file at the system path
remains authoritative, including an older version or no version. Only an
explicitly marked emulator placeholder is refreshed; repeated mounts are
idempotent.

## Validation and original game

The focused tests cover positive A/W file-resource reads and identity strings,
negative absent/unversioned files, installed-file preservation and search
precedence. The DirectPlay4W behavioral regression now starts through the
legacy `DirectPlayCreate` entry point, checks every advertised inherited IID
through actual COM thunks, balances references, rejects malformed IIDs, and
ties the descriptor's unsupported methods to their actual failure results.
Its existing Unicode names, player/group state, callbacks, sparse buffers and
auxiliary-instance behavior remain under test, alongside ANSI/session/message
regressions. A locked full build is required before publication.

All 96 original registered media files matched the preceding worker's hashes
before execution. The retained module and binary diff identify the tested
shared checkout; foreign work is preserved and this is not a clean-tree claim.

All eight focused suites passed: static DX versions (92 checks), DirectX
system files, DirectPlay4W, DirectPlay4, network names/data, send/receive,
message queue and STOPASYNC. The final locked full build passed. An initial
test-only missing W-query export was corrected; its failed scope and log are
retained. A separate initial slot-admission timeout ran no guest.

The original startup now returns **908** from GetFileVersionInfoSizeA at
`0x00465012`, and succeeds in GetFileVersionInfoA and VerQueryValueA. The
original QI request is the exact IDirectPlay4W IID. The personally reviewed
startup capture is the Ensemble Studios splash rather than the DirectX error.
`startup-command.json` is the literal ordinary startup reproducer.

`route-command.json` follows EULA Accept at batch 30, Single Player, new
player, Random Map, Start Game and Trial Coastal Map. The reviewed captures
show the name entry and the live terrain, units, Town Center and HUD. H selects
the Town Center; C reduces food 200 -> 150 and advances villager training.

Corrected A/C/R uses the same prepared snapshot at batch 1800 and the identical
`gameplay-input2.txt` in all roles. At batch 1900 it passes memory
`3d41515e:a8ed1c79`, 224,295 crossings, crossing digest
`f140f3c4:999f2cb7`, all 19 host parts, exact PNG and all non-META bytes in
23 chunks. `acr2-commands.json` and `acr-verdict.json` retain the vectors and
checks. The earlier comparison loaded at 1800 then saved at 1900, so its
crossing windows differed despite matching memory/PNG; it is excluded.

## Next input checkpoint

`AOE2-COASTAL-MOUSE-SELECTION-20261202`: the ordinary left press/release at
canvas (170,267) maps to guest (272,427), directly over the villager. With
`--trace-input`, the renderer reports it dispatched to `0x1000f` as a native
child of the same top-level window. The Town Center remains selected; the
subsequent ordinary right click has not demonstrated movement. Holding left
for 20 batches also does not select the unit. This is an observed input
failure, not proof of a particular handler defect. No foreign input/window
source was changed in this bounded DirectPlay repair.

The separate fresh `idle-command.json` probe confirms the ordinary period
hotkey selects an idle villager and re-centres the camera. Its right-click
probe still does not establish movement. Reproduce the original mouse case
with the C vector in `acr2-commands.json` (load `S-correct.wasnap`, identical
input script, trace-input); `unit-selected.png` and `unit-moved.png` show the
unchanged Town Center selection. `idle-villager-selected.png` and
`idle-villager-moved.png` retain the distinct keyboard-selected case.

The remaining investigation should follow the actual mouse delivery through
that window and the guest's button handling. Keyboard training, a successful
snapshot comparison, and input-delivery trace lines do not prove responsive
unit movement or complete gameplay qualification.

## Recording qualification remains open

The finite original recorder scope exited 3 at its 300-second deadline, before
batch 1900 or the requested end snapshot. Its finalizer wrote a structurally
closed, single-segment WARP with contiguous marks 1800..1881, 179,183 imports,
47,696 exports and 271 memory events / 46,818 bytes. Those are prefix counts,
not a completed 1800..1900 capture. The JSON's nominal requested bounds must
not be used as actual guest duration. Only the original start presentation
boundary exists (guest milliseconds 179900; main 148 frame ends and 107 pump
frames); no original end boundary or all-instance delta is available.

A separate finite strict correctness replay, with its clock held at zero and
no CPU sampling, also fails: event 8078 after batch 1801 calls `math_pow2`
where the recording expects `get_ticks`. The module fingerprint matches the
retained generated snapshot twin. `prefix-audit.json`, `prefix-failure.json`
and the closed supervisor receipts retain both findings. No hash relaxation,
loose import result or timing result was substituted. The requested window,
strict full hash and actual presentation denominator are therefore **not
qualified**. The first replay divergence and the original mouse-selection
reproducer are precise next checkpoints; this bounded component task does
not change the foreign recorder or input implementation.

The canonical AoE2 recipe remains `game-preparation`, with the old startup
blocker/recipe preserved as dated history. No quiet benchmark is queued and
no benchmark box was created: box ID, state, expiry, creation/deletion times
and stop receipt are all null. All guest scopes use the common one-weighted
slot and finite native supervisor; failed scopes are closed and retained.
