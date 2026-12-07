# Civilization II MGE: ordinary Escape returns from the nested city

Run `civilization2-nested-city-tutorial-ordinary-close-20261207T1572`,
2026-12-07 UTC. Ordinary guest inspection and input here are Windows 98
emulator compatibility engineering.

The nested city/tutorial boundary **does progress through ordinary input**.
After dismissing Your First City, press Escape while focus is still on the
main game window, then click the remaining tutorial's visible OK. This
returns to the Roman map with its End of Turn prompt. No generic emulator
contract violation or production fix was demonstrated. This run nevertheless
ends with a **controller failure**, without a new save or normal QUIT.

The prerequisites are [1388](civilization2-mge-exact-media-and-current-main-gameplay-20261207T1388.md),
[1456](civilization2-tutorial-modal-render-and-dismiss-cause-20261207T1456.md)
and [1500](civilization2-native-modal-callback-producer-cause-20261207T1500.md).
1500 already established the cleared tutorial latch and suspended consumer;
this run tests the inner city's ordinary exit rather than repeating the
older tutorial click while that city continuation remains active.

## Live ownership, focus and continuation

At **3391**, live inspection finds Your First City HWND **65686**, owned by
main **65542**, foreground, with focus on its custom OK **65687**. Older
tutorial **65676** is also owned by main and disabled. Native modal HWND is
zero: these are custom guest windows, not a native dialog-manager modal.
The current city **65655** is a hidden child of main; its client/control
geometry is read from the live tables. No target HWND is guessed.

PNG 01 shows the First City text and visible OK. The first balanced click
is **(320,163)**, down **3391**, up **3411**, followed to **3451**. First
City is destroyed. The older tutorial is enabled and above main, while
**focus and foreground are main 65542**. City 65655 is now visible, with
its controls created. Its outer rectangle is (-6,33,660,460), relative to
the screen; its native client origin is (-5,34). PNG 02 still shows the
black older tutorial over the map, so this does not qualify city rendering.
The EBP chain contains city return **0x4d00b3**, followed by **0x535707**
and the original main WM_CHAR **98** dispatch frame, matching 1500.

One balanced **Escape** pair, down **3451**, up **3456**, dispatches to
main HWND 65542. At **3496**, the city is **hidden**: its style changes
from **1447034880** to **1178599424**. The API trace records
`ShowWindow(65655, SW_HIDE)`. The city return and main WM_CHAR 98 frames
are absent from the stack; the older tutorial's pump can now resume.
This is an actual city-window/guest-continuation consequence, not merely
successful input scheduling.

Only then does a second balanced click target the still-live tutorial OK,
**(320,119)**, down **3496**, up **3516**. By **3556**, the trace records
destruction of **65677** and **65676**, and main's disabled style bit is
cleared. Neither tutorial remains in the live renderer table. The stack
has returned beyond both modal consumers. Reviewed PNG 03 shows Rome,
population 1, **4000 B.C.**, 50 gold, and **End of Turn (Press ENTER)**.

One balanced Enter pair, down **3556**, up **3561**, is dequeued and
dispatched to main. At **3741**, 185 batches after Enter down, PNG 04 is
byte-identical to PNG 03. No later year, production order/completion,
resource change or unit displacement is claimed. The sampled EIP
**0x453512** is a guest function epilogue, not proof of an emulator hang.
The bounded trace does not establish a causal keyboard-translation defect.

The ordering matters: earlier attempts focused the old custom tutorial OK
before Escape, whereas here Escape reaches main while the city continuation
is active. This run establishes a working ordinary route; why the guest
originally admitted founding during the older tutorial pump remains open.

## Exact restore and native checks

The unchanged 1388 BEST is batch **3351**, **5,729,230 bytes**, SHA-256
`cf86d25627a2da25a141f2ffba1adc2d8280da1c81f387407304bd2f7ee4e863`.
It remains the recommended recovery checkpoint. Node is **24.22.1**;
the retained canonical module is
`54a1a1a1ea673a95535964540893cb01ad7f49ab2e24dfacc759c9b300b16a6b`,
and the observed compiled twin is
`9d8b3a949dffa100266ee72e72454d1b5e7e399f0608e1f7ea51596d7a60ce91`.
No module, save or media is reminted, copied or fetched.

Published source pin is **7d56b0e2744eb7850a97a9ce8b98793e9b88176c**,
accessed through the scoped Git loader, descriptor boundary and an
empty-environment/empty-execArgv Worker. All **155** earning compiler inputs
match this inventory. The five fingerprint arguments remain
`--app=civ2_mge --batch-size=100000 --clock=batch --screen=640x480 --tick-ms-per-batch=20`.
All **160** media pins and the production mixed-mode adapter pass before
and after the original.

After **all** host serializers and **before STEP**, the live restore
comparison passes every **536,870,912 memory byte**, including **120,154
zero pages**, both instances' **4,415 globals**, and all **19 complete
canonical JSON/blob host parts**. The next advancement is exactly **40**,
to 3391. Native checks first pass the loader, descriptor/Worker seal,
full-source audit, initialized 512 MiB/2×4415/all-19 observer twice without
advancing, initialized finite startup timing, fake-clock control tests,
and equal-digest/altered-canonical-JSON rejection before STEP.

## Controller failure and custody

The scratch driver accidentally changed its per-request wait from 180,000
to **70,000 ms** while reducing the old 1800-advance budget to 700 with a
string replacement. After the last capture, that finite request deadline
expired at **19:09:21 UTC**, terminating the supervisor. The guest native
receipt reports exit **0**, null signal, **supervisor SIGTERM**, no leak;
the driver and outer control scope report failure. This is **not normal
QUIT**. The later mailbox invocation refused locally before writing a
request or contacting the closed endpoint. No retry or second game ran.
There is **no save request, new save, actual-save+40 or earned restore**.
The intended save was never sent. Separate preparation errors (missing
native log parent before child spawn, and an incorrect offline EXE path)
are retained without being attributed to the guest.

The one original advances **390/700** batches, uses **4/8** choices and
**4/4** personally reviewed PNGs. Two mouse pairs and two key pairs are
balanced; the last live input queue and mouse mask are zero. Final physical
and asynchronous key-map sampling was refused by the closed-scope guard,
so direct final-map qualification is not claimed. Root, keeper, independent
finite watchdog and board watcher join, with completed gzip/CRC/fsync logs.
Weighted slot **1** is released by admission's finally block. Admission
honors latest Heroes priority, with finite 900-second waits and no
preemption. The native original's sampled minimum home free space is
**1,576,460,288 bytes**, above the 1.5 GB floor; no disk guard triggers.

No production or tracked test changed, so no new full locked-build result
is claimed. CPU/FPS are **null**. No heavy capture, WARP, timed benchmark,
temporary box, worker spawn or public deployment occurred. Box ID, state,
expiry, create/delete time and stop receipt are all **null**. Foreign WIP
and automatic-review rejected actions **and parts** remain untouched.

Evidence, read-only queries, source/module/media authentication, recovery
inputs, failure receipts and publication records live in the named run;
Git remains the source archive. The per-app entry is
`scratch/perf-suite/civ2_mge/nested-city-tutorial-ordinary-close-20261207T1572.json`.
`result.json` is written last. City/tutorial progress is established, while
healthy checkpoint and normal-QUIT completion remain unfulfilled.
