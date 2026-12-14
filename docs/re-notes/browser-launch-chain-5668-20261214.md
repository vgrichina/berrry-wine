# Static host-browser launch chain, 5668

Status: **narrowed static prerequisite; exact launch-chain/readiness cause UNKNOWN**.
The installed executable is a locally replaced, BetterChromium-marked ELF,
not authenticated by the `google-chrome-stable` package version label. Its
timezone-bootstrap markers provide a specific explanation to investigate for
the retained `chrome -> timeout -> chrome` chain. Strings and wait channels
alone do not establish that explanation as the executed call path.

Evidence: `scratch/runs/browser-launch-chain-20261214T5668/`, especially
`package-elf.json`, `elf-launcher-markers.json`, `retained-review.json`, the
two complete scalar-series JSON files, `source-pins.json`, and `result.json`.
This browser hosts the Windows 98 emulator; this is host compatibility work,
not security research, exploitation or system bypass. This task executed no
Chrome (including version/help), browser API, original game, repository page,
PE/WASM guest or input operation. No production/helper/test WIP was adopted.

## Direct retained observations

Both 5636 and 5660 retained four samples of twelve PID/start identities and
all five field groups per sample: stat, wchan, whitelisted status, executable
link and descriptor-type counts. All 480 field groups were observed, with
no reported descendant/descriptor cap reached. The full scalar series, not
just the root's wait channel, was reviewed. Each root had one thread, state S,
four descriptors (one character, two sockets, one pipe), and `pipe_read`.
Its direct timeout child had three descriptors (two character, one pipe),
one thread and `sigsuspend`. The next child was the same executable pathname,
with poll/futex activity elsewhere in the tree.

| Run | Root PID/start | Timeout PID/start | Chrome child PID/start | Child threads; user/system ticks across four samples |
| --- | --- | --- | --- | --- |
| 5636 | 1694015/104915472 | 1694016/104915485 | 1694017/104915485 | 31; 32/11, 47/13, 58/15, 65/16 |
| 5660 | 1738895/105077549 | 1738896/105077576 | 1738897/105077576 | 29; 21/9, 35/11, 45/13, 52/13 |

The forty root arguments agree after substituting their distinct private
profile paths: maintained Puppeteer defaults, `--headless=new`, explicit
`about:blank`, and `--remote-debugging-port=0`. Both output streams stayed at
zero bytes through the fixed 15-second failure. In 5660, DevToolsActivePort
was absent in 149 helper polls and 150 separate observations. Neither run
retained timeout/descendant command lines or numbered descriptor targets.
Descriptor counts cannot identify which pipe the root was reading or which
child stream it carried.

Both actual root exits were SIGTERM, followed by both EOFs and close; sampled
identity absence/closed-scope evidence is retained in the original runs.
No endpoint, CDP browser identity, blank inventory or graceful Browser.close
was authenticated. A descendant executable path is not a browser PID receipt.
No old endpoint was contacted or process scope reopened here.

## Installed identity and launcher source

The current regular executable `/opt/google/chrome/chrome` is 508,514,200 bytes,
ELF64 x86-64 PIE, dynamically linked through `/lib64/ld-linux-x86-64.so.2`,
not stripped, Build ID `b16d4b7eac92480cd465a3813e8569f75aa373e8`.
SHA-256 is
`22e4d5ef0c637a87b59a9baad42625aba3284dc03d4a5908748e253556318c97`.
The local dpkg database owns this path as `google-chrome-stable`, version
`151.0.7922.71-1`, but records MD5 `84e6610a2d5ccc88c873763a087c7b8b`;
the actual MD5 is `d45c3e091e29b82650cdd8fa63645ce0`. The adjacent shell
launcher also differs from its recorded MD5. Thus package ownership/version
does not identify the replacement's upstream version or certify its bytes.
The retained runs did not pin the historical ELF digest, so this inspection
does not retroactively authenticate those exact executable bytes.

`/usr/bin/google-chrome` resolves through `/etc/alternatives/google-chrome`
to `/opt/google/chrome/google-chrome`; `google-chrome-stable` resolves there
too. That readable script explicitly calls itself the BetterChromium drop-in
launcher. It sources `betterchromium-timezone.sh`, supplies a profile-derived
seed/class and runtime options, then execs the adjacent ELF. Its timezone
function invokes curl with a 2-second connect/4-second total bound against
the public `ipwho.is` timezone endpoint, validates an IANA zone and appends
`--bw-timezone`. It has no timeout executable or recursive Chrome launch.
It also arranges stdin from `/dev/null` and stdout/stderr through `cat` process
substitutions. These are source facts; neither script was executed here.

The maintained diagnostic selects the ELF directly, so this shell's option
addition and stream arrangement are not part of the project call path.
That distinction describes the existing source, not a recommendation to
change launch paths or evade environment behavior.

A bounded exact-string scan of the installed ELF finds these independent
markers (file offsets retained):

| Marker | Decimal file offset |
| --- | --- |
| `/usr/bin/timeout` | 84205277 |
| `--bw-timezone-probe` | 77722628 |
| `betterchromium-timezone` | 79876117 |
| `https://ipwho.is/?fields=success,timezone` | 79721145 |
| `--dump-dom` | 80419520 |
| symbol string `kBetterChromiumTimezoneProbe` | 340414683 (mangled name start) |

The symbol strings also name `TimezoneCachePath`, `TimezoneRouteKey`,
`ExtractEgressTimezone`, `WriteCachedTimezone` and `IsSafeIanaTimezone` near
the `chrome_main.cc` file marker. This directly establishes fork-specific
timezone machinery in the current ELF. It does not establish references,
branches, launch arguments, timeout duration or output redirection. No
disassembly, binary patch, loader execution or network probe was performed.

## Where the project arguments and transport come from

`tools/browser-chrome-diagnostic.cjs:main` creates a fresh disk-backed private
profile, reads the dpkg version as a label, and selects the explicit ELF with
headless true, null viewport and fixed empty-browser options.
`tools/browser-chrome-start.cjs:startChrome` calls public
`puppeteer.defaultArgs`, rejects a preexisting remote-debugging argument,
appends port 0 and checks the sole explicit profile argument.
`PuppeteerNode.defaultArgs` delegates to `ChromeLauncher.defaultArgs` in the
installed puppeteer-core source. That method builds an argument array,
including headless/profile options, and returns it; it executes no launcher.
`startProcess` then uses Node `spawn(executable,args,{detached:true,
stdio:['ignore','pipe','pipe']})`, without a shell or custom environment.

The native supervisor wraps the **consumer Node**, not each Chrome exec.
Both retained native receipts selected `pdeathsig`: their wrapped command
starts `setpriv --pdeathsig KILL -- Node ...`. Its source supports unshare
at other levels but does not insert `/usr/bin/timeout`; native-proc supplies
identity/observation primitives and does not wrap this Chrome launch.
Therefore none of the reviewed project/Puppeteer call sites creates the
observed timeout between the root ELF and its child. This is stronger than
inferring a cause from `pipe_read`, but does not rule out unretained host hooks.

Root stdout/stderr are read and counted separately; the fresh profile is
passed by absolute argv and leased by inode/device for standard-file polling.
No project service transports those streams or translates the profile path.
How the replacement ELF transports them to its timeout child is UNKNOWN.

## Environment boundary and remaining prerequisite

The current inspector environment has no LD_PRELOAD, LD_LIBRARY_PATH,
LD_AUDIT, NODE_OPTIONS, BASH_ENV, ENV, CHROME_WRAPPER, CHROME_DEVEL_SANDBOX,
CHROME_EXECUTABLE, PUPPETEER_EXECUTABLE_PATH, PUPPETEER_SKIP_DOWNLOAD,
NATIVE_SUPERVISE_LEVEL or either Puppeteer argument-generation hook inspected.
DISPLAY is present; its value was not recorded. `/etc/ld.so.preload` is absent.
Presence checks are allowlisted for launch relevance, not a full environment
dump, and do not reconstruct either historical consumer's environment.
ELF dynamic metadata lists normal shared-library dependencies and no
RPATH/RUNPATH/AUDIT entry; this is not proof that no host interposition exists.

The local public browser-view setup source describes a separate confined
desktop service invoking the shell launcher through setpriv and a mount
namespace, with an intentionally transported profile. Its named installed
unit `/etc/systemd/system/ascii-box-browser.service` and launcher
`/usr/local/sbin/ascii-box-browser-launch` are absent here. That setup source
does not document a direct-exec interception or supported CDP launch API for
this diagnostic. No evidence establishes that this service owns these retained
Chrome trees. No service state, policy, permissions or transport was changed.
Bounded filename discovery in the relevant local installation/doc directories
found no matching BetterChromium source/help contract. The two adjacent scripts
are the only directly inspected local fork launcher contract; they do not
explain the internal timeout child.

**Inference:** a synchronous BetterChromium egress-timezone probe before normal
browser startup is the strongest specific lead. The same-image child, embedded
timeout path, probe marker and root pipe wait fit an internal output-capturing
probe; lack of the shell-supplied timezone fits needing such a bootstrap.
These observations do not prove that the branch ran, that it caused the
15-second failure, or that its eventual browser would publish DevTools to the
requested streams/profile. Network/kernel/hardware failure remains UNKNOWN.

The narrowed prerequisite is the environment owner's supported launcher
contract or source matching the recorded ELF SHA, specifically the
`ChromeMain` timezone-probe construction, timeout duration, inherited argv,
profile selection, fd redirection/joins and conditions for normal-browser exec.
That static material could establish whether readiness is delayed behind a
probe or the endpoint is transported elsewhere. No concrete implementation
change is justified without it. No flag changes, timezone overrides, preload
removal, binary replacement, guard/service bypass or new browser run follows
from this note.

Verification here was retained JSON/scalar/source review and static metadata,
under a finite 60+10-second native inspection scope (actual exit 0, both outer
EOFs, `leaked:false`). No prose-triggered build or browser tests were run.
The retained browser tools/tests/notes and named foreign browser WIP are
byte-unchanged. Earlier 5612 scope error and 5604 geometry/5608 font limits
stand; this does not qualify those scopes, guest Stop, CI, Windows parity,
performance or a clean module. Only this new note is eligible for the requested
local commit; the single normal publication attempt and its actual outcome
are recorded in the run result, preserving foreign publication blockers.
No remote box exists: ID, state, expiry and stop receipt are all null.
