# P4 WineHQ screening: edition and driver exclusions

30 December2026, owner1062/1064 metadata follow-up while P1 runtime work
awaits resource recovery. This batch establishes no confirmed current
Bronze/Garbage demo candidate. Its value is keeping specific historical
reports separate from the requested original editions. No payload or runtime
is acquired, and the original source-only intakes remain closed.

| Original candidate | Primary evidence | Disposition |
| --- | --- | --- |
| [Majesty pre-release Windows demo](majesty-demo-source-20261227.md) | [Bug33819's initial report](https://www.winehq.org/pipermail/wine-bugs/2013-June/357283.html) names Wine1.5.29/1.4.1 and refresh only during mouse movement after changing from Intel to Radeon-r600 graphics. [Comment5](https://www.winehq.org/pipermail/wine-bugs/2013-June/357313.html) asks whether the demo reproduces. A [2015 comment](https://www.winehq.org/pipermail/wine-bugs/2015-October/425536.html) quotes the reporter finding improvement under Openbox and with the `nothreadedcursor` option, and considering the issue closed. | Historical hardware/display lead. A request to try the demo is not a demo reproduction. The quoted closure intent is not a verified formal resolution or fixing release. Exact tested edition, current status and demo rating remain unknown. |
| [Beasts & Bumpkins original Windows demo](beasts-and-bumpkins-demo-source-20261227.md) | [Bug48381's public thread](https://list.winehq.org/hyperkitty/list/wine-bugs%40list.winehq.org/thread/WDR225OYGNC3YUIMNWBIHDK5BQNZNDJZ/) reports black mission-intro video on Wine5.0-rc3 with initial trailers unaffected. On2 December2024, comment27 records RESOLVED/NOTOURBUG after a distribution/graphics-driver update, with the same Wine, game and computer. | A driver-resolved historical issue, not a confirmed current Wine defect. The reporter used an owned original copy; this thread does not identify a demo build. It does not justify treating all video paths as broken or changing the emulator's decoder. |
| [Industry Giant original demo](industry-giant-demo-source-20261227.md) | [Bug23261's2020 resolution](https://www.winehq.org/pipermail/wine-bugs/2020-January/528037.html) concerns **Industry Giant2** demo and marks its display-mode failure FIXED following a Wine5.0-rc6 retest. | Wrong edition for the original1998 target, and historically fixed. It supplies no original-demo failure or current rating. |
| [Magic & Mayhem original1998 demo](magic-and-mayhem-demo-source-20261227.md) | [Bug34695](https://www.winehq.org/pipermail/wine-bugs/2013-October/367169.html) explicitly names **Magic & Mayhem2: The Art of Magic Demo** and its video-selector registry warning. [Bug34696's source addition](https://www.winehq.org/pipermail/wine-bugs/2013-October/367173.html) identifies the same sequel. | These are sequel reports, not evidence about the requested original demo. No original-demo current failure or rating was authenticated. |

The source observations use primary WineHQ indexed messages and the public
Beasts & Bumpkins thread. Direct opens of the
[current33819](https://bugs.winehq.org/show_bug.cgi?id=33819) and
[current48381](https://bugs.winehq.org/show_bug.cgi?id=48381) pages returned
access challenges; no challenge was solved. Their present issue fields and
the four exact-demo AppDB ratings remain unverified. A2024 archived resolution
is a historical disposition, not an assertion that no later regression exists.

No retail download, game executable, archive, attachment, music or recording
was fetched. No Wine reference run, emulator, browser, worker or remote box
was allocated. The selective nonmusic recovery and installed-manifest blockers
in the linked source reports are unchanged. No production fix, gameplay,
sound, normal Quit or performance claim follows. If future original testing
needs expected Windows behavior, request a real Windows VM reference from the
owner. P1 SimCity and Cave retain their earlier runtime turns.

Timestamped source observations and limitations are retained in
`scratch/runs/P4-winehq-edition-batch-20261230/`. Only documentation changes;
no compiler or broad unchanged-body test campaign was run.
