# Robin Hood: The Legend of Sherwood — P4 screening, 2026-12-30

Disposition: **HOLD — original demo identifiable by a published historical
checksum, but current Wine rating and unresolved demo defect unverified**.
This source check adds no playable application. SimCity and Cave retain P1
runtime priority after storage headroom recovers.

## Demo identity and edition boundaries

Wine's [September2018 comment on bug45875](https://www.winehq.org/pipermail/wine-bugs/2018-September/499513.html)
explicitly identifies a Robin Hood demo installer as `setup_us.exe`, with
published MD5 `a8c4df5cbf009f3381ba582e6fe6c5f2`. That is a historical
reference identifier, not a local download, verified file hash, exact executable
version or installed dependency manifest. No installer was acquired or executed.

The same comment lists a separate Desperados demo archive and discusses a
patched THQ rerelease of the original2001 Desperados game. That comparison must
not be assigned to Robin Hood or used to identify its demo. Likewise, later
Linux/Mac/Amiga ports and commercial rereleases do not replace the original
Windows demo. The [publisher's contemporary announcement, reproduced by
Worthplaying](https://www.worthplaying.com/article/2002/11/4/news/6680-robin-hood-legend-of-sherwood-screens/),
names Spellbound and Strategy First and announces a November12,2002 North
American release. This is release context, not a demo-build authentication.

## Concrete Wine reports

| Report | Historical evidence | Screening consequence |
| --- | --- | --- |
| [7337](https://www.winehq.org/pipermail/wine-bugs/2007-February/047198.html) | Original February2007 report names the demo and Wine0.9.30: installation succeeds, startup crashes; DirectDraw component. | An old demo-specific report exists. Current status and exact tested file identity remain unknown. |
| [1410](https://www.winehq.org/pipermail/wine-bugs/2007-February/048766.html) | February2007 comment names the official English demo and Wine0.9.31, reporting cursor recentering that prevents option/dialog navigation. | A historical input problem, not a current failure claim. |
| [1410 resolution notification](https://www.winehq.org/pipermail/wine-bugs/2007-March/050788.html) | March2007 dependent-bug notification records RESOLVED/FIXED. | Do not retain the earlier mouse report as a verified open issue. This notification does not independently prove Robin Hood gameplay. |
| [45875](https://www.winehq.org/pipermail/wine-bugs/2018-September/499513.html) | A later report identifies Robin Hood as also affected by an in-game cursor regression associated with a Wine-staging patchset; this differs from an indiscriminate vanilla-Wine failure. | Preserve staging versus vanilla and original versus rerelease distinctions. |
| [45875 resolution](https://www.winehq.org/pipermail/wine-bugs/2018-November/503951.html) | November2018 follow-up reports the problematic patchset removed, successful retest on3.21 Staging, and RESOLVED/FIXED. | A fixed historical report. The notification does not separately authenticate a Robin Hood demo retest or today's compatibility. |

The rows above use indexed Wine mailing-list records. Direct retrieval of the
two45875 archive pages failed in this check. Direct [bug7337 access](https://bugs.winehq.org/show_bug.cgi?id=7337)
returned an Anubis challenge; the [linked AppDB test](https://appdb.winehq.org/appview.php?iVersionId=3752&iTestingId=9484)
was inaccessible. No bypass was attempted. Empty search results for a7337 fix
are not evidence that it is still open. No current Bronze/Garbage rating is
claimed.

## Next eligible work and limits

An independently authorized original-file intake would first need actual
installer provenance, a modern hash and unchanged installed-file inventory;
the published MD5 alone does not provide those. A later fresh runtime would
need visible startup, ordinary unit movement/action, input and rendering,
normal Quit and complete lifecycle closure. None ran in this task.

Evidence: `scratch/runs/P4-robin-hood-winehq-screen-20261230/`. Only metadata and
sources were inspected. No music, executable, package or retail data was
downloaded; no worker, box, game, browser, compiler, emulator patch, registry
entry or broad test campaign was started. Existing Tzar, Rage of Mages and
Desperados notes were detected and their scopes were not reopened.
