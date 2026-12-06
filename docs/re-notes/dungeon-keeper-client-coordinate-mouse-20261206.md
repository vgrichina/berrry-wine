# Dungeon Keeper: verified fixture client point, 2026-12-06

Run `scratch/runs/dungeon-keeper-client-coordinate-mouse-and-lair-20261206T074237/`
qualifies ordinary left input in the retained harmless fixture. This is
Windows emulator compatibility work: inputs affect only the original guest.

Offline inspection restores the fixture's memory and saved globals into the
D9 module's export twin, without running guest x86 code. Its actual WAT window
is screen `(50,50)`, size `320×240`, with client origin `(54,74)` and local
client bounds `(4,24)..(316,236)`. Screen `(100,100)` therefore maps exactly
to client `(46,26)` and `hittest_sync` returns `HTCLIENT=1`. The renderer's
saved cached client rectangle starts at `(53,73)`; use the WAT geometry for
message coordinates. The former guessed `(200,140)` also returns HTCLIENT,
so geometry does not establish a defect or explain its previous missing edges.

One fresh strict fixture restore passes full512MiB, one instance with all4411
saved globals and all19 host parts. Its ordinary Down40 key press/release,
relative mouse motion, all planned read-only queries, PNG and normal Quit
pass. One balanced left click uses screen100,100: DOWN queued at9, five
advances, UP queued at14, two advances. Both `[input-dequeue]` and
`[dispatch-input]` report201 at14 and202 at15, each with client lParam
`0x001a002e`. NCHITTEST dequeues at10. The observation window is longer than
the previous task's13 advances; this does not isolate a coordinate-dependent
cause. No emulator defect or maintained code fix is established.

Both fixture/original canonical fingerprints compare exactly offline before
runtime. Retain the original argv JSON in
`dungeon-keeper-consumed-input-east-portal-20261206T045445/portal-checkpoint-resume-args.json`
and its `ordinary/portal-progress.wasnap`, SHA
`2718b709f5bde4e42fe0ed8abfeb304ebaff742397b33e48334e83f91a6a5787`.
D9 module SHA remains
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`,
with b992412b facts. The original restores once at3795 with full512MiB,
three4411-global instances,19 host parts and23 chunks. Node24.18.1 is explicit
for every runtime child. Dynamic source hooks verify actual loaded files.

Live slot25 is enabled, kind14, tooltip625, content rect34,238,32,36; gold4500
and Lair cost100 establish affordability. Relative motion reaches guest50,256
at3805. The sole original's disk guard then triggers at1493110784 free bytes.
Its closed-scope guard rejects the pending click before any wire send. No
Lair selection, freshly picked owned floor, payment, construction or creature
arrival is established. Last gold remains4500. No second original or stale
endpoint contact follows. Native exit0/bothEOF after supervisor termination
is not ordinary Quit. HeroesIII acquired its two priority slots first; this
run used slot3 and released it. No snapshot, WARP, quiet CPU, workers or boxes
ran; performance is excluded, CPU=null.
