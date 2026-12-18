# Jagged Alliance 2 original demo after cache repair

**UNREADY.** Generic large async ChunkCache reads are repaired and published
as `6dad8c442`. The original retained ZIP completed normal browser installation;
its installer-created desktop shortcut launched original `ja2.exe` 1.0.0.1
to the Sirtech splash. Installed file inventory and exact build/source hashes
are retained in `scratch/runs/ja2-cache-8336-20261218/`.

Next concrete blocker: repeated original main EIP `0x44980e` follows Surface2
Blt returning `0x887601ae` (SURFACEBUSY). Source slot3 retains a whole-surface
lock. Its first Lock/Unlock history and the reason it remains held are open.
See the [full route and evidence](../../../../re-notes/jagged-alliance2-cache-8336-20261218.md).

No tactical gameplay, owned action/consequence, normal Quit, gameplay WASNAP,
WARP, restore verification or CPU measurement exists. Preparation validation
reports zero runnable entries and one preparation. Browser startup/splash and
shared-host timing supply no performance claim.

Recovery uses the single protected original ZIP in
`scratch/runs/ja2-original-8328-20261218/`, via normal visible SETUP and its
default destination/program folder. No host-expanded payload tree or duplicate
archive is retained. Preserve original notices; no public asset deployment or
global app/candidate registration. Benchmark box ID/state/expiry/stop receipt
are all null.
