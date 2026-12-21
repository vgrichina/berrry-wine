# Cave Story English: asset-derived Gunsmith ledges and ordinary route

**The requested Gunsmith/Polar Star/combat goal remains incomplete.** This
investigation derived the route from the actual English assets **before**
its fresh ordinary attempt. That scope failed during opening dialogue because
an overlong run-local input sequence exceeded the unchanged15-second CDP
evaluation bound. It never supplied new First Cave or Hermit route evidence.
Evidence: `scratch/runs/P1-cave-story-gunsmith-geometry-20261220/`.
Guest input and read-only original analysis serve Windows 98 emulator
compatibility engineering. No guest patch, teleport or fabricated progress is
used. The earlier failed pool traversal remains a failed traversal.

## English identity and geometry

The strict initial pull selected published main
`24578998a473b93e79e44ce0cc35aab3c0b8cdf2`. The maintained Git source reader
excludes 14 foreign tracked WIP files. The retained canonical module is
`03de806d6d2bba635143e4743d60dc81d9330968be7d373d261996b55b635f61`;
all 163 compiler inputs match the selected main. All 439 English media files
were verified in place. No fetch or unlocked corpus smoke ran.
English `Doukutsu.exe` is SHA-256
`fa18379fe942ecb5fd69360ede81675ad6bb8b743bef2120305c4b439c732218`.

The original stage records at file offset `0x937b0 + stage*200` identify
stage12 as Cave/Cave, stage13 as Cave/Start and stage90 as Cave/Pole
(tileset/map). Their seven unique PXM/PXE/PXA files are byte-identical to the
Japanese originals locally. The English movement `0x4156c0..0x416468`, solid
collision `0x416e30..0x4171c8`, and attribute dispatch
`0x417ed0..0x4187e8` bytes also match. These comparisons authorize geometry
reference only; no Japanese gameplay or performance result transfers.
`geometry.json` retains complete tile/attribute and entity rows plus hashes.

PXM stores width/height as LE16 at offsets4/6, then row-major tile bytes at8.
PXA maps each tile byte to its collision attribute. PXE stores a LE32 count at4
and 12-byte entity records from8. Cave is60×45 with88 entities. Its lethal
spikes are actor211, including800/544 and896/544 near the entrance; they are
not inferred from a decorative tile. Solid attribute0x41 uses the original
solid collision handler; decorative0x40 has no solid collision handler.

| Feature | Actual English geometry | Route consequence |
| --- | --- | --- |
| Lower barricade | Solid cell32,37; x504–520/y584–600 | A grounded run-up must clear its top before crossing. |
| Entrance approach | Slope cell49,37 beside solid cell50,37 | x787/y586.5 is below the next ledge; ordinary walking blocks there. |
| Intermediate ledge | Cell50,37; x792–808; top584 | First hop must land near800/y576. |
| Gap | Cell51,37; x808–824 | A second fresh jump bridges this16-pixel gap. |
| Door platform | Solid cells52–54,37; x824–872; top584 | Land near840–848/y576, then press Down. Passing872 drops to the pool. |
| Entrance | PXE event110 at848/576 | English Cave script110 executes `TRA0090:0092:0007:0009`. |
| Chest | Pole event200 at224/144 | Original script sets flag1640 and executes `AM+0002:0000`, displaying “Got the =Polar Star=!”. |

The original jump requires a new jump edge, support bits8/16/32, and absence
of bit0x2000. Normal/water jump velocities are−1280/−640 fixed units;
held-ascent gravity32/16 versus ordinary gravity80/40. Coordinates use512
units/pixel. Held ascent therefore changes range materially. The airborne
branch has no neutral horizontal friction; opposite-arrow input brakes with
32/16 units per step. At dry speed812, stopping takes about20pixels.

The previous English trace released Z after four steps at787.445/577.125,
then continued Right until821.625/611.518. The next jump began while falling
at825.867/616.934. Neither observation establishes an emulator defect.
The pre-run plan therefore uses two controlled hops and active braking over
the intermediate ledge and door platform. An initial one-hop proposal was
superseded before admission after inspecting the exact intervening solid cell.
The narrow ledge and spike800/544 rule out an indiscriminate full-height jump
directly underneath that spike. Original English scripts are retained in
`english-scripts.json`; script awards alone do not prove acquisition.

## Fresh ordinary outcome

All three emulator locks were acquired at17:07:51.458UTC with4,717,312KiB
available memory. Native deadlines started after acquisition. The disk guard
required8GiB free and sampled at least12,166,447,104bytes. The fresh headful
Chrome profile used the default Worker backend, unchanged15,000ms startup and
evaluation timeouts, and omitted only `DBUS_SESSION_BUS_ADDRESS` from the
Chrome child environment. No snapshot or old endpoint was used.

The initial image shows the original Studio Pixel presentation. Ordinary Z
started New and the last acknowledged observation was opening dialogue,
stage18, HP3, x32/y0. The next command requested up to24 ordinary Z pulses,
each150ms down plus650ms up. Its potential19.2-second duration exceeded the
existing15-second evaluation bound. `browser/browser-error.json` records
`Runtime.evaluate timed out`; this is an avoidable harness planning error,
not evidence of an emulator defect. The terminal guest coordinates and key
state are unknown; the unacknowledged sequence is not counted as progression.

The failed scope was permanently closed without another endpoint request or
another original attempt. Chrome and its profile were removed. Native
supervision ended17:08:42.091UTC, exit1/no signal/no leaks; all26 tracked PIDs
are absent and all three locks released. Native process closure is not normal
guest Quit. **No new First Cave traversal, Hermit entry, chest opening, Polar
Star, firing, enemy consequence, audio sample, gameplay cadence or normal Quit
was earned in this task.** Earlier tasks' nonzero audio and exact
Escape→Escape guest1 Quit remain historical results, not this run's passes.

The correct future Quit assertion remains original WinMain return1 together
with stopped=true, Worker=false and memory=null. It was present in the new
harness, but was never reached. Menus/opening dialogue and failed input windows
supply no gameplay cadence. The English perf entry remains open; no Japanese
relabeling, partial acceptance, full-memory recorder, new framework or CPU
benchmark was attempted.

The maintained Cave Story controller and Git source-reader focused checks
passed. Final audits verify all439 media, all163 compiler inputs, all119
served paths and the source reads, with no mismatch; the14 foreign tracked
WIP diffs remain byte-identical. No maintained code changed and no locked-build
or emulator-fix pass is claimed. Only this owned note is published. There was
no deployment, worker or benchmark box; box ID/state/expiry/stop receipt are
all null. `result.json` is written last after publication and cleanup.
