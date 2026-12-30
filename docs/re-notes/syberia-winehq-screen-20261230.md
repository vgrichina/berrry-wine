# Syberia original demo — WineHQ screen

P4 owner1062/1064/1071 follow-up, 30 December 2026.
Run: `scratch/runs/P4-syberia-winehq-screen-20261230/`.
The original demo has a provisional pixel-depth lead, not a verified current
Wine regression. No payload, music, worker, emulator, browser, benchmark box,
Wine reference run, binary patch or production edit was involved.

WineHQ's indexed [1.1.27 release announcement](https://www.winehq.org/announce/1.1.27)
lists black-screen bug 8345 among its fixes. This older issue cannot simply
be treated as a current unresolved defect. It does not settle every later
report of black output, especially when editions and rendering modes differ.

A [June 2019 demo comment in bug 21796](https://www.winehq.org/pipermail/wine-bugs/2019-June/516324.html)
attributes a failure to pixel-format recognition: the commenter reports
success at 32-bit depth and failure at 16-bit depth, with resolution changes
not affecting that distinction. That individual comment does not name its
Wine build or numeric demo version. It supplies a specific historical mode
comparison for future unchanged-demo testing, not a present-day result.

The indexed [GOG-specific bug 44009 thread](https://list.winehq.org/hyperkitty/list/wine-bugs@list.winehq.org/thread/XDAT3XKEOHMCJYAF6OQNP4ZDYRPG3O7U/)
records FIXED followed by CLOSED. The [Wine 9.9 release list](https://list.winehq.org/hyperkitty/list/wine-releases%40list.winehq.org/latest?noscript=958045509&page=7&view=messages)
independently includes that post-cinematic crash in its fixes. This is a
different edition and failure from the original-demo mode comparison; it
must not be promoted into an unresolved demo defect or emulator acceptance.

WineHQ's indexed [WWN 346 source](https://www.winehq.org/pipermail/wine-patches/2008-April/054272.html)
contains a historical **Syberia 1.0** rating change from Gold on Wine 0.9.41
to Bronze on 0.9.59, linked to AppDB version 2549. It does not establish a
current rating or that this row describes the selected original demo.
Syberia II and its separate reports are outside this screen.

These historical observations rely on indexed primary text; direct complete
release/thread opens were inaccessible. The direct [bug 21796](https://bugs.winehq.org/show_bug.cgi?id=21796)
request returned a challenge page, and [AppDB version 2549](https://appdb.winehq.org/objectManager.php?sClass=version&iId=2549)
returned access denied. No challenge was solved. Current live issue state,
current exact-edition rating, installed PE, numeric demo build and file
hashes remain unverified.

Retain the original demo as a provisional display-mode candidate. Original
eligible nonmusic files and a fresh emulator run remain necessary; historical
ratings and other-edition fixes are not a playable addition. Higher-priority
IRC and P1 runtime work still awaits its unchanged startup disk reserve.
