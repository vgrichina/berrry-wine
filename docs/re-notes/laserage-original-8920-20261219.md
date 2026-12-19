# LaserAge 1.7 original package intake — 2026-12-19, worker 8920

Outcome: **authentication/licence blocker before execution**. No installer,
game, emulator, browser, original admission queue or benchmark box was started.
No compatibility repair or app registration was made. Movement, firing,
enemy/score consequence and normal game Quit are all untested.

Evidence: `scratch/runs/laserage-original-8920-20261219/`. The parent intake at
`scratch/runs/coordinator-laserage-intake-20261219T0241Z/` was reused read-only;
neither original package was reacquired or modified. Strict pull of main passed.
Case-insensitive searches of `lib/apps.js`, the investigation notes, `TODOS.md`
and the candidate manifest found no existing LaserAge entry. This note does not
create a corpus candidate or a local app entry.

## Package identity and limits

The [BBS catalogue](https://bbsfiles.retropc.se/filegate/gamesnet/stuff/index5.html)
lists `lasera17.zip` as Laser Age 1.7, dated 1999-11-01. The shipped BBS
`FILE_ID.DIZ` says 1.7, 24-Oct-1999 and Win9x. These are catalogue/package claims,
not an authenticated publisher chain.

The retained outer ZIP is 3,973,850 bytes, SHA-256
`4a5411f03f355193300ba742abd2c2b49f9ed9e192d2ddfa7fb082743c93823b`.
Its original SFX `LASERA~1.EXE` is 3,980,087 bytes, SHA-256
`554a85234fde1b9a27c312aeebbd2d6b19e06bb62884912af2598f140b210f2a`.
Both hashes were independently recalculated; ordinary `7z t` container checks
passed. This establishes continuity with the parent intake, **not publisher
byte-equivalence**.

Only ordinary archive tools and documented package text/metadata were used.
`DATA.TAG` identifies Company=Ingava, Application=LaserAge, Version=1.7.
The InstallShield string table `value.shl` independently says
`TITLE_MAIN=LaserAge 1.7`, `PRODUCT_VERSION=1.7`, and default path
`Ingava\LaserAge`. The installed-program instruction says to double-click
the program icon when setup completes; no extracted executable was launched.

The shipped `readme.html` credits **Freeform Interactive** as copyright owner
of LaserAge and its HTML, images and music, and links `www.freeformint.com`.
Its release link is `www.ingava.com`; its author metadata says Ingava. Thus the
package supports Freeform Interactive/Ingava attribution. It does not establish
an individual author, an earlier speculative developer attribution, or
third-party claims about a later Gold edition.

The help documents mouse control in the lower quarter of the playfield,
first-button firing, 14 power levels, 15 enemy types and 25 waves per level.
These are instructions, not observed gameplay. Its footer reserves use without
express permission; it supplies no clear software licence grant or evaluation
terms. No separate licence/README was found in the complete listed SFX,
program cabinet or support-cabinet member tables. Installer UI terms remain
unread because execution was not admitted. No permission is inferred from a
search result labelling a different version freeware.

The program cabinet lists 16 members totaling 3,675,832 bytes, including
`laserage.exe`, help HTML/GIFs, RMF music and `Patches.hsb`.
`unshield t data1.cab` reported 15 tested files and failed extraction of
`laserage.exe` (exit 1). The log is retained unchanged. This is an archive-tool
failure, **not proof of corruption, encryption, or an emulator API gap**.
Full payload verification and the genuinely installed closure remain unknown.
No executable extraction workaround, guest disassembly, code/data inspection,
memory dump, patch, key recovery or Wine reference run was used.

## Bounded primary-source check

The first period-publisher CDX query timed out after 25 seconds with no body.
A separate Internet Archive availability request returned a closest capture
of `www.ingava.com` at **2000-05-10 14:27:40 UTC**, rather than the requested
1999 date. Availability metadata is not the page contents or a binary digest.
The first request for that exact archived page returned **HTTP 429**; no retry,
alternate archive replay route or repeated blocked-range loop followed.
The two completed direct source bodies total 2,101 bytes, below 16 MiB.
Search previews supplied no primary licence or authenticated 1.7 binary and
were not used as authority. `source-bodies.json` retains URLs, response headers,
byte counts, hashes, timeout and 429.

Required next input: the exact original **LaserAge 1.7 Win9x laptop media**,
preferably its original publisher download or period CD directory containing
the complete original SFX and accompanying licence/readme, plus the CD title,
date and source directory. Retain the original filename and SHA-256. A media
copy matching the mirror hash corroborates continuity but does not by itself
prove publisher authorship or licence permission. Do not substitute Gold 2.0A,
a modern port, an installed executable, borrowed configuration or paid content.

## Execution, performance and recovery

Zero of the two allowed originals were used. No locks, Chrome profile, guest
state, child-process policy change, settings/registry/clock seed, native test
scope or runtime endpoint was created. No API failure was observed, so no
speculative compatibility change or public x86 baseline/fixed claim exists.
The Node 24 document helper verifies intake hashes, container CRCs, member
listing and document identity; its retained payload-test failure is explicit.
This documentation-only change does not require or claim a full code build.
If later execution is authorized, first obtain a canonical Git-plus-owned
Node 24 build with complete module/map/facts and current review predecessors;
then run the original SFX with real original children and ordinary defaults.
Any input/API work is Windows 98 emulator compatibility, not real input capture
or security research.

`scratch/perf-suite/laserage-original-8920/laserage_original_17/recipe.json`
is **UNREADY preparation only**: no eligible gameplay window, snapshot, WARP,
measurement, CPU or FPS inference. Box ID/state/expiry/stop receipt are all null.
Active MIDI/NSIS work, foreign WIP, frozen Rainbow/Moto scopes, recovery maps,
patches and RAW donors were not touched.

The original SFX remains the recovery source for temporary cabinet/document
extraction. The task's `inspect-package.cjs`, extraction logs, cabinet member
list and SHA-256 manifest record the recipe. Selected help and installer text
are retained directly; duplicate temporary cabinets can be removed without
removing or rewriting the read-only parent intake. Git is the source archive;
only this dated note is committed.
