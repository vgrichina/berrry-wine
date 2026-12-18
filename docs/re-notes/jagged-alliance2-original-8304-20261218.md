# Jagged Alliance 2 original demo: acquisition incomplete — 2026-12-18

**The requested installation/gameplay/Quit task is incomplete.** The one
allowed acquisition reached its worker-selected 180-second deadline. This is
an acquisition infrastructure limit, **not an established package defect or
emulator compatibility blocker**. No installer, game, browser or emulator ran.
No installed version, English-language content, licence acceptance, tactical
action, normal Quit, gameplay WASNAP or WARP is verified.

Evidence: `scratch/runs/ja2-original-8304-20261218/` (ignored; `result.json`
published last). Initial strict pull of `origin/main` passed. Shared checkout
and foreign WIP were preserved; no core code changed. Guest binary/input work
would serve Windows 98 emulator compatibility engineering only.

## Source checks

The [December source investigation](jagged-alliance2-demo-source-20261202.md)
remains the provenance baseline. Filename and exact-size searches in
`/home/user` and `/tmp` found no existing 62,733,966-byte archive or installed
JA2 tree, so no complete local source was downloaded twice.

Fresh [Archive metadata](https://archive.org/metadata/JaggedAlliance2_1020)
still publishes `ja2demo.zip`, **62,733,966 bytes**, SHA-1
`819475ff74b25e61af8fccc576c5aee050833bc3`, MD5
`609984299a3b91419f43c2fc403ab57f`, CRC32 `502dc807`. These are Archive
retained-file identifiers, not a publisher signature. No published SHA-256
was present. The independent HEAD followed to
`https://dn710702.ca.archive.org/0/items/JaggedAlliance2_1020/ja2demo.zip`,
returned 200, exact Content-Length, Accept-Ranges bytes and ETag
`"5046510d-3bd3e8e"`. Actual GET headers were checked by the acquisition
script before opening its partial file, but were not durably recorded before
the timeout; the retained header receipt is the separate HEAD.

One bounded 65,557-byte HTTP 206 catalog read checked its exact Content-Range
and all **15 root regular files**. Names pass existing ZipMount path checks;
flags are zero and compression methods are stored/deflate. Expected members
include `SETUP.EXE` **60,416 bytes**, `_INST32I.EX_`, `SETUP.INI`, `setup.ins`,
`layout.bin`, `_sys1.cab`, `_user1.cab`, and `data1.cab` **61,999,121 bytes**.
This checks catalog metadata only; no full-archive or member CRC was verified.
The Archive HTML directory request exceeded its small response cap and was
abandoned; the independently ranged central directory supplies the listing.

The [Sir-Tech listing](https://www.jaggedalliance2.com/download/index2.html#demo-english)
again returned the English demo **1.0.0.6** listing. It does not establish this
package's installed version. Its separately named German demo and updates
remain different distributions. Original bundled notices/version have not
been inspected. Private compatibility investigation only; no asset deployment
or redistribution permission is inferred.

## Acquisition terminal and recovery

Initially only small static metadata work ran while the coordinator recovered
cold storage. Once actual free disk reached about **1.934 GB**, the single
180-second GET began, with an exact response-size cap and the normal
**1,550,000,000-byte** disk guard. No full cabinet or game payload was expanded
on the host. It stopped with `TimeoutError` at **18:55:45.232 UTC**, Node exit 1.
The resource guard did not cause this failure.

Retained **unverified response prefix**, not an accepted original:

- `scratch/runs/ja2-original-8304-20261218/ja2demo.zip.partial`
- **36,929,290 bytes**
- Prefix-only computed SHA-256:
  `f3213b039b9db16234bfe8cc01a975b78d81e167d801931cf0318c0e032e82f5`

That hash must not be reported as the ZIP's SHA-256 or compared with the
published whole-file SHA-1/MD5. There was no second acquisition, source
substitution, installer bypass, registry seed, guest patch or success stub.

A future **explicitly authorized** continuation should reuse this prefix
instead of starting another full download. First verify its size and prefix
hash, recheck source metadata/ETag, then request only bytes
`36929290-62733965` under a suitable finite bound and unchanged resource
guards. Require HTTP 206 with exact Content-Range and unchanged entity;
refuse a whole-file 200 response rather than appending it. The missing suffix
is **25,804,676 bytes**. Only after the complete file matches the published
SHA-1/MD5, computed whole-file SHA-256, CRC, safe paths and every member's
length/CRC may it be renamed and accepted. `inspect.cjs` is prepared but
**was not run**. Inspect original notices and actual version/content first.

Then use existing lazy HTTP ZIP/media-import support to mount the complete
original at `C:\JA2SET`, launch its actual `SETUP.EXE`, finish the normal
installer and use its created launch icon/path. Do not pre-extract an
installed game, guess `ja2.exe`, substitute another release, seed registry
state or patch guest bytes. A prepared browser controller and native
supervisor are retained as unexecuted inputs, not runtime evidence. Before
any later run, re-pin current canonical module plus matching JS/map, keep
the layout guard, honor the live board/weighted locks, use explicit Chrome,
normal Auto/clocks/quality and the existing lifecycle rules.

No app/candidate or `test/binaries/SOURCES.md` registration was added for an
unaccepted partial package. The performance preparation is **UNREADY**, with
zero runnable measurements. No full build was required or claimed for these
documentation-only changes. No external box was created: box ID, state,
expiry and stop receipt are all null. No emulator slot was acquired.
