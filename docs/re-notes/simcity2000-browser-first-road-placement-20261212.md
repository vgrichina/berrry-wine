# SimCity 2000 Demo: current browser first road (2026-12-12)

One fresh default browser reached the original built-in DEMOCITY and placed
one road tile. After release and pointer withdrawal, the grey road remained
visible and funds were **$966,996**, down exactly **$10** from **$967,006**,
matching the displayed `Road $10` quote. The controller stopped at that first
response. No emulator blocker was demonstrated, so no core fix, invented
regression, second original launch or further gameplay was needed.

Evidence: `scratch/runs/simcity2000-browser-first-road-placement-20261212T4448/`.
Tested source: `bc4f5c2cb4847bdcce808bcdf7459ce5a2acd3f9`; module SHA-256
`bea7ceea511eb1db8808c1fbbb91c5c4e03fba40e4fb183f259d589e59d19d88`.
This is new browser evidence, separate from the historical CLI run 3680.

## Original and defaults

All **46 installed payload files plus the manifest** match the retained 3680
path/size/SHA-256 pins. The generated manifest's **45 members** pass its
check. No download, alternative DLL, version substitution, installation or
new terms acceptance occurred. The original source installer archive remains
absent; neither source-package authentication nor native installer acceptance
is established by this task.

The registered `simcity2000_demo` was selected and launched once, with its
**100000 blocks/s setting preserved unchanged**, indexed desktop, audio,
rendering, threads, clock, CPU flags and UI defaults unchanged. Actual browser
execution used the default checked Threads setting and worker backend with
512 MiB guest memory. A fresh temporary browser profile supplied run-only
registry/VFS state; no historical save or snapshot was imported. This was the
ordinary local single-player demo, without Network Edition or a server.

Before launch, a fresh Node 24 locked build passed, along with LoadPE caller,
Worker startup, launch progress, manifest and CPU-capacity timer checks.
The authored browser exercised successful Worker startup, actual import
failure, the unchanged 20-second readiness timeout, visible capture, trusted
balanced mouse input and release. The reused execution-path adapter passed
pending/loading/nonterminal-404 and terminal PE/Worker/page/cancellation
controls. Actual served identity matched 248 static or decoded bundle
members across three bundles, with 158 compiler inputs, 2185 pinned runtime
inputs and 29 supplemental published Git assets verified. Original files
were rehashed unchanged afterward.

## Visible route and one placement

Coordinates below are browser viewport pixels in the recorded
937×773 viewport, not historical CLI coordinates.

1. `02-menu-ready.png`: ordinary startup menu. Balanced click at **(305,365)**
   selected **Load Demo City**. `03-load-builtin-demo.png` shows the drawn
   January DEMOCITY with $967,006.
2. `04-neutral-city-a.png` and `05-neutral-city-b.png`: April and May views
   show the same peninsula/camera and **$967,006**. Date, weather and water
   animation advanced autonomously; they are not construction evidence.
3. The first palette selection, recorded under the mistaken label
   `select-roads`, selected **Power Lines $2** at (100,289). No ground click
   followed it. Selecting **(100,317)** corrected this to the actual
   **Road $10** tool in `07-roads-tool-quote.png`, still at $967,006.
4. `08-road-target-preview.png`: hover at **(220,336)** highlights one open,
   visibly flat terrain diamond on the peninsula, adjacent to open ground.
   This cyan preview is not construction. October treasury is $967,006.
5. Exactly one ground press/release at **(220,336)** lasted **510 ms**.
   The pointer moved away to (900,600). After the controller's one-second
   settling interval, `09-one-road-first-response.png` shows the grey road
   tile, no preview, and **December $966,996**. The first-response stop state
   reports buttons 0, no physical keys down and queue 0. No second placement,
   rotation, building, zoning, save or later simulation wait followed.

Months advanced during ordinary browser inspection; this was not a frozen
clock. The observed proximate treasury difference is exactly $10. No separate
monthly economy discrepancy was observed. Acceptance rests on visible terrain
and currency, without private city-layer reads or guest patches. It proves
short in-process persistence through release and pointer withdrawal, not
save/reload durability or an exhaustive private-memory tile-count comparison.

## Closure and limits

The placement has both CDP edge receipts and guest-window
`WM_LBUTTONDOWN`/`WM_LBUTTONUP` trace records. The document-level input listener
retained the original mousedown but not its mouseup; release is corroborated
by those receipts, the guest trace and final all-up state. Three generic
404 responses and two aborted requests did not prevent successful loading.
No page/Worker exception, page crash or collector error occurred. The event
collector's final page-closed event came from normal browser shutdown.

Normal host stop reports memory released and no pinned memory. Browser exit
was 0 with stdout/stderr EOF; the native supervisor returned 0 with
`leaked:false`. Build, focused tests and authored browser scopes also returned
0 with no leaks. Nested renderer/voice acknowledgement coverage remains
unknown; host memory release does not independently prove every nested ACK.

Actual Chrome graphics were **ANGLE/Mesa llvmpipe software rendering**.
No GPU hardware, FPS, performance or audio-quality result is claimed.
CI status is unverified; local checks are not a CI pass. No external Boat box
was created: box ID, state, expiry, creation/deletion times and stop receipt
are all null. Evidence closure and publication details are in the run record.
