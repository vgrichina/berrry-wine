# Icewind Dale: current original-media prerequisite, 2026-12-02

Assignment T-a3c04bfb / T-797f7d86 ended before guest execution. Character
creation, Prologue DONE, visible unpaused tavern movement and a ten-second
perf capsule remain unverified. This is a fixture provenance dependency,
not a newly reproduced DirectPlay failure or an emulator regression.

Evidence: `scratch/runs/20261202-icewind-current-gameplay/`.

## Current files verified against original media

The retained source directory contains all 56 files, totaling 679,877,981
bytes. An HTTPS Range request retrieved only the final 65,536 bytes of the
original upstream ZIP. Its central directory describes 60 entries, including
56 files. Every retained source file matches its ZIP member's size and CRC32;
each local SHA-256 is recorded. This did not download the archive payload or
verify the complete ZIP's previously recorded SHA-1/SHA-256 again.

Source URL:
`https://archive.org/download/icewind_dale_eng_demo/icewind_dale_eng_demo.zip`.
The manifest pins its SHA-1 as `cc6345ae7decb43341bde25bb1302f422a42666c`.
The previously authenticated package SHA-256 remains
`992b3d9054ff089f40dba40debd0fe902117c1a21f80d7e34678ae3313c9ff80`.
The README's restriction continues to require local ignored media only.

All 920 registered files exist and match their declared sizes. The maintained
`tools/is5-extract.js` reader decoded the original Recommended compressed
cabinet payloads in memory, without writing media or installing anything:
all 1,077 payload files exist locally, and 1,076 are byte-identical. The only
changed payload is `icewind.ini`:

| Configuration | Bytes | SHA-256 |
| --- | ---: | --- |
| Original cabinet, relative aliases | 316 | `3836880052037a113e23a17a6036e8f17ae4e8f6fb09cf2cfb7f8ee9b8552e3e` |
| Available prepared fixture | 319 | `feceb019b2d6945e85d0bedcb00367b9e5d5d65d722ad625ce4b81539eaf4e14` |
| Previously native-installed configuration, unavailable here | 449 | `eec07e40a941ea22c9ebf19631250bac021ecc57cdb8b251b3506b2c004be9fb` |

The original EXE and original 216,476-byte `CHITIN.KEY` are present and match
their historical acceptance pins. Current registration nevertheless maps
the 181,980-byte `CHITIN-full.KEY` to guest `C:\CHITIN.KEY`, selects the
prepared INI, merges CD2 paths, and supplies 24 host-expanded `Full/Data`
archives. Classification of its 920 entries is 867 original cabinet bytes,
27 original CD2 bytes, one changed INI and 25 prepared extras (KEY plus 24
archives). None of these complete-file checks establishes a native original
installation or qualifies the legacy acceptance script's registered route.

## Exact remaining prerequisite

The recorded original exports are absent:
`scratch/runs/20261031T2058Z-icewind-install/installed-vfs/` and
`/private/tmp/iwd-profile-fixed-installed-vfs/`. A bounded filename search
under `scratch/`, `test/binaries/` and `/tmp/` found only the prepared INI;
this makes no claim about other machines or archives. The coordinator also
reported no independently known recovered original export.

Recover the authentic native-installed 449-byte INI, with its installation
and mount provenance, or the corresponding original export. Its documented
aliases are `HD0:=C:\Program Files\Black Isle\Icewind Dale Demo\`,
`CD1:=C:\Program Files\Black Isle\Icewind Dale Demo\CD1\`, and
`CD2:=C:\CD2\`. A subsequent original route must present authentic CD2 media
on a read-only optical drive and retain the original installed C: paths and
working directory. Existing original payload bytes can be reused after their
recorded hashes are checked. Do not fetch the complete package or reinstall
blindly: the source and all cabinet payloads already exist.

No configuration was reconstructed, guest field changed, session fabricated,
historical module/snapshot/WARP executed, or rejected action retried. The
earlier provider-zero/GetSessionDesc ambiguity remains unresolved and does
not authorize a production repair. Input/API investigation, if resumed,
serves only compatibility of this Windows 98 emulator's guest programs.

## Validation and limits

`audit.cjs` and `cabinet-compare.cjs` in the run reproduce the media checks.
The latter ran in a finite native-supervise scope: exit 0, no leaks. An
initial path-joining error incorrectly listed every cabinet file as missing;
that invalid comparison is preserved separately. The corrected comparison
and byte comparison agree. No guest or stale endpoint was contacted.

An excluded `game-preparation` is saved below
`scratch/perf-suite/icewind_dale_demo/current-20261202/icewind_dale_demo/`.
The maintained loader accepts it as preparation and rejects normal measurement
admission. Initial CLI layout errors and the corrected schema check are
preserved. There is no canonical recipe update or quiet-queue admission.

Original-install preflight prevented a fresh named compile and runtime reader
window from opening. No loaded module identity, snapshot equivalence,
strict FULL replay, guest-time/presentation denominator or CPU result is
claimed. No emulator code changed; no build gate was needed for this doc-only
publication. Box ID/state/expiry/create/delete/stop receipt are all null.
