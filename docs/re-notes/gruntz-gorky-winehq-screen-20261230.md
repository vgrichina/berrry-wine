# Gruntz and Gorky 17: WineHQ screening, 2026-12-30

P4 source screening only. Neither title is selected as a verified current
Bronze/Garbage candidate or added as a playable application. Current ratings,
original demo package identity and Wine Assembly compatibility remain unknown.
P1 SimCity and Cave retain priority when runtime disk headroom recovers.

## Gruntz

[Designer/programmer Kevin Lambert's account](https://kevinlambert.com/gruntz/)
identifies the 1999 release and describes overhead movement, puzzles and combat.
It supplies primary development context, not a demo version or executable hash.

Wine bug34807 reported a startup crash after the first intro video with Wine1.7.4,
in the Direct3D path. The historical report is indexed in the
[Wine bug-mail archive](https://list.winehq.org/hyperkitty/list/wine-bugs%40list.winehq.org/2016/7/?count=100&page=73).
Wine's own [2.0-rc4 release announcement](https://raw.githubusercontent.com/wine-mirror/wine/wine-2.0-rc4/ANNOUNCE)
lists34807 among its fixed bugs. It must not be presented as a current open
startup defect; that release list does not prove a specific demo works today.

Bug33385 is a different historical report: a black map at800×600/1024×768,
with actors still visible, reported on Wine1.4 and1.5.28 but not1.2. The
[original April2013 reply](https://www.winehq.org/pipermail/wine-bugs/2013-April/351754.html)
asks for regression testing. The indexed [full report in Wine's archive](https://list.winehq.org/hyperkitty/list/wine-bugs%40list.winehq.org/2017/6/?count=200&page=28)
mentions either retail or a demo and explicitly requires a resolution patch
before reproduction. Thus this is not evidence that an unchanged demo fails
at its default resolution. Exact demo build and current status are unverified.
Archive month labels are not treated as original report dates.

Direct access to [bug33385](https://bugs.winehq.org/show_bug.cgi?id=33385)
returned an Anubis challenge; [AppDB](https://appdb.winehq.org/) returned access
denied. No bypass was attempted. Historical indexed text is distinguished from
retrieved release source and does not establish a current rating or resolution.

Disposition: **HOLD — exact original demo and current bug/rating unverified**.
No resolution patch, retail package or replacement engine is proposed.

## Gorky 17 / Odium

Wine's [2.17 announcement](https://raw.githubusercontent.com/wine-mirror/wine/wine-2.17/ANNOUNCE)
lists bug19177 as fixed. Its scope is failure to start in Direct3D HAL, with
software rendering working. The [historical title update](https://www.winehq.org/pipermail/wine-bugs/2017-January/459997.html)
separates those renderer paths. The old general startup wording is therefore
too broad, and this bug is not a verified current failure.

The indexed [Wine discussion for19153](https://list.winehq.org/hyperkitty/list/wine-bugs%40list.winehq.org/thread/7RP7AVQYVYRGEIVM3FS47M5XL35NMQSX/)
names a Gorky17/Odium demo among hardware-mode examples. That reference alone
does not identify the original executable, exact version or reproducible issue
on current Wine. A native Linux release and later commercial rereleases are
separate targets and are not substitutes for the original Windows demo.

Disposition: **NOT SELECTED on bug19177 — listed fixed; current demo evidence
missing**. This does not claim whole-game compatibility on Wine or Wine Assembly.

## Scope and retained evidence

Evidence: `scratch/runs/P4-gruntz-gorky-winehq-screen-20261230/`.
The local check found no Gruntz/Gorky-named notes and no title matches in the
current app registry. It does not claim an exhaustive search of all old work.
No executable, archive, music or game data was downloaded; no game, browser,
worker, box, registry entry, compiler or test campaign was started. Only this
source note is published. A future original intake needs separately established
demo provenance and authorized original files before any compatibility claim.
