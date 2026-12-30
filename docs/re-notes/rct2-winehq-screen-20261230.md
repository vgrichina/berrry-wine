# P4 RCT2 original demo: WineHQ source screen, 2026-12-30

The requested original RollerCoaster Tycoon 2 demo remains a conditional intake
candidate. Its current Wine rating is unknown. Historical startup behavior
depends on display configuration and backend; a later successful report does
not erase the conflicting report on the same Wine release. This source screen
does not reopen the [closed separable-file intake](rct2-separable-original-intake-20261229.md)
or establish an eligible installed tree.

| Report | Primary-source observation | Disposition |
| --- | --- | --- |
| 19279: requires emulated desktop | The [archived thread](https://list.winehq.org/hyperkitty/list/wine-bugs%40list.winehq.org/thread/VUUKSKQCH3CN24Y7YS4FUNNGNXL3QZCB/) reports demo startup/display differences on Wine1.3.0 and1.5.30. A Wine1.7.36/i915 test reached the app after manual focus but crashed at exit. Wine2.1-git did not reproduce the focus problem. On7.0-rc3, one reporter requested closure, while another still reproduced startup failure without a virtual desktop on NVIDIA460.73.01/openSUSE15.2; status was changed to NEW. | Hardware/mode disagreement retained. Last indexed discussion is December2021; current bug status and current-version reproduction are unknown. |
| 18042: right-button crash | [Comment1, April2009](https://www.winehq.org/pipermail/wine-bugs/2009-April/171804.html) reports the RCT2 demo working on Wine1.1.19 and closes the reported CrossOver Games7.2.0 issue RESOLVED/INVALID. | Neither an outstanding Wine failure nor evidence of a current Wine fix. |
| 53751: hidden rename dialog | The [archived status change](https://list.winehq.org/hyperkitty/list/wine-bugs%40list.winehq.org/2025/12/?count=200&page=3&view=messages) records RESOLVED/FIXED with commit98d1f8bb3847b18ca0797cbc58e9a65311a21381. | Existing fixed-scope disposition remains closed. No rename repair or runtime task is reopened here. |

The indexed [WWN361 source patch](https://www.winehq.org/pipermail/wine-patches/2010-April/087330.html)
lists AppDB version7541, RCT2 Demo, changing from Platinum/Wine1.1.19 to
Garbage/Wine1.1.42. That is a historical demo row, not a current rating.
It also does not identify the exact installed bytes or establish the requested
2002 demo edition by itself. RCT1, expansion/Triple Thrill Pack, OpenRCT2 and
other replacement engines are separate targets.

These are indexed primary WineHQ observations. Direct retrieval of the full
19279 thread was unavailable, its current Bugzilla page returned a challenge,
and the AppDB7541 page was inaccessible. No challenge was solved. Consequently
current live issue status, current rating and complete discussion remain
unverified; the table must not be used as current compatibility acceptance.

No package, installer, executable, asset or music was fetched. No license or
copy-protection workaround was followed. No Wine reference run, Wine Assembly
game run, worker model, browser, lease, remote box or production edit occurred.
The earlier missing-original-files prerequisite remains unchanged. If eligible
unchanged nonmusic original files become available, a future authorized run
should cover first-scenario action, display/focus behavior and ordinary Quit
on the actual backend, keeping the old Wine reports distinct from emulator
observations. SimCity, Cave and the owner's IRC pair request retain priority.

Evidence: `scratch/runs/P4-rct2-winehq-screen-20261230/`.
