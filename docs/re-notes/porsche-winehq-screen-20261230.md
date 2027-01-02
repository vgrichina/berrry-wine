# NFS: Porsche Unleashed demo — WineHQ screen

P4 owner1062/1064/1071 follow-up, 30 December 2026.
Run: `scratch/runs/P4-porsche-winehq-screen-20261230/`.
The geometry issue remains a provisional historical demo lead. Current live
bug state and exact-edition rating are unverified. No game payload, music,
worker, emulator, browser, benchmark box or production edit was involved.

WineHQ's indexed [bug 25066 resolution notice](https://www.winehq.org/pipermail/wine-bugs/2018-November/502688.html)
records a 9 November 2018 change to RESOLVED/FIXED. The commenter explicitly
retested the demo on Wine 3.19 and reported an in-game race without the
pic16.fsh creation crash. This establishes a historical successful retest,
not the first fixing release or our emulator's gameplay. The full direct
bugmail open was inaccessible; this observation relies on indexed primary
text. Earlier reproduction material used a patched installation and must not
be treated as the unchanged original demo.

The full public [bug 37627 thread](https://list.winehq.org/hyperkitty/list/wine-bugs@list.winehq.org/thread/PIABS4UF34VYB7NRPGWHHPQCLRUOHKSJ/?noscript=)
was readable through its own non-JavaScript link. It reports absent world
geometry with the dx7z renderer on Wine 1.7.31. A June 2015 comment explicitly
extends the issue to the demo on 1.7.45: 32-bit display mode reveals cars,
but not the missing track/world. It also names the community archive object
`NeedForSpeedPorscheUnleashedDemo/Porsche.zip`; that is a recovery lead,
not publisher-authenticated or locally inspected media.

A January 2017 comment confirms the problem on Wine 2.0-rc4. Another cannot
reproduce it on 2.0-rc4-41-g05f9b02 with a GTX 760; a later comment still
reports it with a GeForce 210. The last visible comment, June 2022, asks for
a vanilla Wine 7.10 retest without supplying its outcome. No FIXED resolution
is established by this thread. Neither the old confirmation nor the
hardware-dependent non-reproduction proves today's behavior.

Both direct live issue requests returned challenge pages instead of issue
records. No challenge was solved. No current Bronze/Garbage rating was
established, and bug 25066's fixed demo result does not resolve the distinct
geometry report. Numeric demo build, installed PE, original file hashes and
eligible nonmusic asset tree remain unverified.

Keep the original demo as a provisional rendering candidate, with that
uncertainty explicit. Intake and a fresh original-game result are still
required; a WineHQ report is not a playable emulator addition. Higher-priority
IRC and P1 runtime work remains waiting for its unchanged startup reserve.
