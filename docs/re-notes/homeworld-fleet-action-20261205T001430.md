# Homeworld ordinary harvest order and restored progress, 2026-12-05

Evidence: `scratch/runs/20261205T001430-homeworld-fleet-action/`.
Windows 98 emulator compatibility engineering using ordinary controls, reviewed
images and emulator API delivery only. The licence forbids guest reverse
engineering/disassembly; no guest disassembly, private memory probes, patches,
cheats or Wine were used. All earlier closed failed WARP scopes stayed closed.

## Visible action

The retained exact `1ed327e82428fed8930e503f2ad810db5740185089739ea0c3392cdcfe0ab3e9`
base module normally restored mission S5541, snapshot SHA-256
`29d6080468bb849389fad340b27843136c07d516839831d840b8997da198c380`.
The runtime accepted all 19 host parts and three cooperative instances without
an override. A capture before the first restored step showed the background
and label without scene geometry; stepping rendered the fleet beside Kharak.

Moving the pointer to the bottom revealed these current objectives at S5821:

- Destroy Target Drones using a formation — incomplete.
- Harvest asteroids — incomplete.
- Construct a Research Ship — incomplete.

Ordinary mouse down/up at (398,220), S5821/S5831, selected **1 x RESOURCE
COLLECTOR**, visibly confirmed at S5861. Exactly one fleet command followed:
**H** down/up at S5861/S5871, the installed quick-reference card's Harvest
command. The input log records ordinary dequeue and DispatchMessage delivery;
these tuples are not unique completion-correlation identifiers.

At S6031/S6211 the collector had left its initial position and the taskbar's
OTHER order indicator was filled. The documented **F** camera-focus key at
S6211/S6221 made the selected collector visible again. Captures at S6321,
S6481 and S6502 show it maneuvering with a bright gold plume/cone; an asteroid
is visible at the left of the final view. No second fleet command was issued.
The visible consequence is the collector's response to its harvest order,
not a completed harvest objective: the taskbar still reads incomplete and
RUs remain 750. The focused camera views cannot establish displacement
against a fixed camera or a measured resource yield.

## Durable checkpoint and normal restore

`fleet-progress.wasnap` saved at **S6482**: 15,130,465 bytes, SHA-256
`7a35f667f40491a1a2219cd1d1ac047e5c052ae858323f26982682dddb03f1aa`.
It retains 19 host parts and three instances. The original process then
advanced 20 batches to S6502 and saved `baseline-6502.png` before normal quit.
A fresh supervised process normally restored S6482, advanced the same 20
batches, and saved `restored-6502.png`. Both PNG files are byte-identical,
SHA-256 `1a5ea1c50ece0e1eb978d3ac6f655a71df9d661952578174953c5506fc6c9e62`.
Both native receipts record exit 0 and `leaked:false`.

`restore-proof.json` records supported container verification and the normal
restore/image comparison. This is not the three-arm snapshot VERIFY protocol:
no continuation whole-memory hash or import-crossing digest was compared.
The supported loader checked its normal saved host-part digests. No ordinary
Load Game menu test or new extracted game save is claimed; the predecessor's
authentic autosave remains unchanged. Its fingerprint-required `.sav` export
option was retained verbatim; neither runtime exported any `.sav` file or
wrote to the predecessor's output directory.

One host-source file changed between the two fresh processes:
`lib/snapshot/process-tree.js`. The ordinary process loaded SHA-256
`130e06a9e513df7c8b05d4fe34a610af3562ad81efc84b1ce3ad073f07e33049`,
exactly its recorded Git version. The restore process loaded
`c9357a6959e3613239fd3a7ea39c32aa1f8e0af9866854fb63fb9760e788a549`,
covered by its retained source patch. The other 128 loaded source identities
matched between scopes. The successful normal restore/image comparison is
therefore an observation across these recorded host revisions, not a
same-source deterministic equivalence proof. No peer file was edited.

## Resource and recovery scope

The exclusive `/tmp/wine-ordinary-progress-budget.lock` was acquired before
task output allocation or guest startup, with one finite 600-second flock
wait. Admission required 6,500,000,000 bytes: 6 GB actual floor, 300 MB peer
reserve and 200 MB own budget. The unallocated corpus forecast was serialized,
not added to this reservation. Each guest used one globally flocked slot:
decoded memory is exactly 536,870,912 bytes. Slot waits were bounded to 60
seconds under native supervision; each native scope had a 440-second runtime
deadline and finite cleanup.

Native free-space monitors sampled every 100 ms and stopped below 6.2 GB,
before the 6 GB floor. The lowest native sample was 6,491,938,816 bytes;
neither guard triggered. A separate 100 ms own-allocation monitor stopped
above 175 MB, before the 200 MB budget. Small final evidence/recipe allocation
and cleanup checks are recorded in the run's closure metadata. Sampling is
not proof about unsampled instants. No giant media copy, WARP capture, CPU
measurement, production fix or new build occurred.

Both actual snapshot modules, loaded-source hashes, Git commits, relevant
binary diffs and untracked runtime-source patches identify the executed
inputs. `RECOVERY.md` gives the exact module/checkpoint continuation recipe.
All 19 media/provenance identities and 69 frozen identities were checked
unchanged. The fresh nested perf entry is explicitly preparation-only;
measurement loading refuses it. No performance number or strict WARP proof
is claimed. No benchmark box was created: ID, state, expiry and stop receipt
are null. All owned processes, slots and budget lock are released at closeout,
with `result.json` published last.
