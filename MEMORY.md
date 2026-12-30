# Current memory accounting

The new release averaged **29.33 MiB idle, 33.58 MiB with 500 keys and 36.30 MiB at peak**. All three means met the 30 / 50 / 75 MiB targets for macOS physical footprint. **Two of four idle runs exceeded 30 MiB.** The largest observed lifetime charge was 40.42 MiB. None of the targets hold for RSS.

[Desktop results and method](BENCHMARK.md) · [Previous native release](NATIVE_BASELINE_MEMORY.md) · [Verification](evidence/optimized/verification.txt) · [Source changes](evidence/optimized/optimization.patch)

## Four desktop launches per product

Values in MiB are means ± population SD. Reductions use this round's official Redis Insight 3.12.0 results. The previous native version ran in a separate session. Its results show the change between releases, with some variation from system load and visibility.

| Counter | Previous Current | Current | Redis Insight | Less than previous | Less than Insight |
|---|---:|---:|---:|---:|---:|
| Idle on Profiles | 37.40 | 29.33 ± 2.81 | 400.46 ± 11.48 | 21.6% | 92.7% |
| 500 keys | 55.80 | 33.58 ± 2.54 | 811.80 ± 19.41 | 39.8% | 95.9% |
| Sampled peak charge | 121.02 | 36.30 ± 2.64 | 864.84 ± 19.68 | 70.0% | 95.8% |
| Profiles RSS | 113.49 | 105.18 ± 2.83 | 819.19 ± 18.46 | 7.3% | 87.2% |
| Keys RSS | 122.85 | 110.24 ± 2.60 | 1,122.24 ± 10.87 | 10.3% | 90.2% |
| Sampled peak RSS | 128.89 | 113.27 ± 2.84 | 1,225.84 ± 18.29 | 12.1% | 90.8% |

| Pair | Current visible at snapshots | Profiles | Keys | After tasks | Sampled peak | Lifetime high through last snapshot |
|---|---|---:|---:|---:|---:|---:|
| 1 | Yes | 33.27 | 37.03 | 39.25 | 40.08 | 40.42 |
| 2 | No | 26.64 | 31.33 | 33.49 | 33.66 | 34.64 |
| 3 | No | 30.72 | 34.97 | 37.24 | 37.44 | 38.30 |
| 4 | Yes | 26.69 | 30.97 | 33.41 | 34.02 | 34.53 |

All pairs ran the desktop path. AppKit reported Current visible in pairs 1 and 4 at each of the three checkpoints. The two visible pairs alone averaged **29.98 / 34.00 / 37.05 MiB**. All four Insight runs reported a visible renderer document. The AppKit occlusion flag and browser document visibility use different tests. Neither proves continuous visibility. No pair was removed. Treat visibility as a possible source of bias.

## What changed

The old 500-key list added 18.40 MiB above Profiles. The new list adds **4.25 MiB**. At that screen the total saving of **22.22 MiB** consists of 8.20 MiB in IOSurface, 1.22 MiB in other graphics, 7.21 MiB in malloc, 0.03 MiB in Mach-O data and 5.56 MiB in other regions. A transient during rendering accounted for much of the old peak. A settled screen alone misses it.

1. The [original heap sample](evidence/optimized/diagnostics/initial-heap.txt) found 10.08 MiB of live allocations and a separate empty large allocation region of about 4 MiB. Framework and runtime objects were prominent. Malloc charge includes metadata, slack and framework allocations. It cannot be assigned entirely to Redis rows.
2. [Sampled stacks](evidence/optimized/diagnostics/sampled-stacks.txt) showed table drawing and QuartzCore accelerated rendering with Metal context creation. See the [transient footprint](evidence/optimized/diagnostics/initial-metal.json). [Short diagnostic runs](evidence/optimized/diagnostics/pilots.txt) still reached 108.1 MiB with animation changes and 102.5 MiB with simplified controls and backgrounds. These were exploratory runs with variable visibility.
3. [Native table delegates](src/mac.blood) now recycle small text and indicator views. Each visible row paints its own tint. The [scroll views and text views](src/ui.blood) use the existing page background. This avoids large redundant painted areas. The [screen probe](evidence/optimized/diagnostics/view-probe.txt) on a development build then reached 33.8 MiB. Its columns are variant, action, screen, visibility, footprint, lifetime high, malloc, graphics tag, IOSurface and Core Animation in MiB. The four release pairs above are the primary evidence.
4. [Refresh logic](src/main.blood) still queries Redis every time. It checks every displayed field and row order before skipping an unchanged table rebuild. It also reuses repeated type and expiry labels. The 1060 × 680 window, 200/500 key choices, table stripes and growth bars remain. [Control tests](evidence/optimized/ui.txt) verify scrolling, changed rows, edits and reconnects.

No IOSurface bytes were charged to Current at the twelve release snapshots. Graphics memory can still be allocated between samples or charged to a system process. The sweeps captured total charge only. They cannot identify an exact region split at the instant of the peak.

**Next constraint.** Malloc represents about 66% of idle footprint. A strict 30 MiB limit needs at least 3.27 MiB more headroom on the heaviest observed launch. The other screens already build on first use. A further experiment would compare live allocation stacks on low and high Profiles launches with visibility held constant before changing the startup path.

## Process accounting

The Electron main process hosts the browser and backend together. OS counters cannot reliably split them. The GPU, renderer and network service run separately. Current uses one process for Blood and AppKit. The two peak rows below use simultaneous per-process charges, which can count shared memory twice. Screen rows count the shared dirty charge once. Small differences in totals come from rounding.

| Physical charge in MiB | Main | Renderer | GPU | Network | Shared once | Total |
|---|---:|---:|---:|---:|---:|---:|
| Current, Profiles | 29.33 | 0 | 0 | 0 | 0 | 29.33 |
| Insight, Profiles | 212.38 | 120.16 | 58.75 | 7.40 | 1.77 | 400.46 |
| Current, Keys | 33.58 | 0 | 0 | 0 | 0 | 33.58 |
| Insight, Keys | 226.49 | 404.19 | 171.81 | 7.56 | 1.75 | 811.80 |
| Current, after | 35.84 | 0 | 0 | 0 | 0 | 35.84 |
| Insight, after | 282.03 | 453.67 | 60.57 | 7.63 | 1.63 | 805.52 |
| Current, peak | 36.30 | 0 | 0 | 0 | included | 36.30 |
| Insight, peak | 257.99 | 434.12 | 164.89 | 7.84 | included | 864.84 |

| RSS in MiB | Main | Renderer | GPU | Network | Total |
|---|---:|---:|---:|---:|---:|
| Current, Profiles | 105.18 | 0 | 0 | 0 | 105.18 |
| Insight, Profiles | 412.48 | 273.88 | 83.29 | 49.55 | 819.19 |
| Current, Keys | 110.24 | 0 | 0 | 0 | 110.24 |
| Insight, Keys | 426.00 | 550.59 | 95.87 | 49.77 | 1,122.24 |
| Current, after | 112.95 | 0 | 0 | 0 | 112.95 |
| Insight, after | 480.88 | 601.95 | 90.92 | 49.84 | 1,223.58 |
| Current, peak | 113.27 | 0 | 0 | 0 | 113.27 |
| Insight, peak | 480.88 | 604.21 | 90.92 | 49.84 | 1,225.84 |

## Region accounting

Each column breaks down the same footprint shown in the process table. Adding process totals and region totals would double count the memory.

| Region in MiB | Current Profiles | Current Keys | Current after | Insight Profiles | Insight Keys | Insight after |
|---|---:|---:|---:|---:|---:|---:|
| Malloc and metadata | 19.41 | 22.61 | 24.70 | 6.16 | 6.17 | 6.17 |
| IOSurface | 0 | 0 | 0 | 32.87 | 75.97 | 31.88 |
| Other graphics | 2.54 | 2.64 | 2.73 | 4.73 | 70.55 | 4.94 |
| Mach-O data | 4.07 | 4.15 | 4.16 | 11.43 | 11.47 | 11.47 |
| App tag 14 | 0 | 0 | 0 | 176.97 | 233.76 | 244.99 |
| App tag 16 | 0 | 0 | 0 | 148.52 | 393.62 | 487.00 |
| Remaining regions | 3.31 | 4.18 | 4.25 | 19.77 | 20.25 | 19.07 |
| **Total** | **29.33** | **33.58** | **35.84** | **400.46** | **811.80** | **805.52** |

The [earlier 750.8 MiB result](NATIVE_BASELINE_MEMORY.md#reconciliation-with-the-old-7508-mib) came from the retired browser setup and included other browser activity. The current executable launches no browser.

## Headless sampling

Ten separate [Blood sampler runs](evidence/optimized/growth/) peaked at **1.191 MiB physical footprint on average** (1.172–1.203 MiB) and 2.316 MiB RSS (2.297–2.328 MiB). Mean wall time was 2.153 seconds including process startup. These are high-water marks from macOS time for each 2,000-draw sample. The process does not load AppKit. It shares the desktop estimator and Redis command budget.

[Headless mode](README.md#when-a-headless-run-is-useful) is useful for periodic checks, before/after comparisons and CI. The executable is a fixture-restricted lab tool. No background service was installed. Running the UI test offscreen still loads AppKit and serves a different purpose.

## Reading the counters

- **Screen footprint** comes from one macOS `footprint -f bytes -j` capture of the process tree per screen. The process columns use private dirty bytes. The remainder is the shared charge counted once. These columns sum to the reported total. Clean mapped pages are separately available. Do not add them to footprint or subtract them from RSS to infer private memory.
- **RSS** counts resident mappings in each process. Shared mappings can occur in more than one process. Graphics allocations, compressed memory and file-backed pages cause RSS and physical footprint to differ even for a single process.
- **Peak** comes from a [Blood sampler](bench/watch.blood) that reads Darwin `proc_pid_rusage` for the processes in the Profiles snapshot, with a 10 ms sleep between sweeps. The component columns use one sweep at the largest total, separately for resident bytes and physical charges. The latter sums per-process charges and can include shared pages more than once. These observations start after the launch and stop after the final snapshot. A short transient or a short-lived helper can escape sampling. Individual lifetime high-water marks appear separately in the process file. Adding them would combine different times.
- **Region types** come from the group summary. Malloc includes its small, large, tiny, medium, nano and metadata buckets. Graphics includes Core Animation, Core Graphics, CG Image, IOAccelerator and graphics charged as unmapped. IOSurface is separate. Mach-O data combines the selected data, auth and Objective-C segments in the [Blood report](bench/account.blood). The two numbered buckets are opaque application tags. They do not identify JavaScript objects or library owners. The residual includes stacks, page tables, other mappings and unclassified allocations.
- **Test state** uses 4.5 seconds after reaching Profiles and after loading a matching list. The last snapshot follows 4.5 seconds of settling after all tasks. Current displays the growth table there. Redis Insight still displays its key browser after API requests. This last state is useful for retained costs but does not match screens. Both desktop clients request activation. Only the routine control tests run offscreen.

## Evidence

[Per-screen totals](evidence/optimized/final/footprint.csv) · [Per-process costs and lifetime highs](evidence/optimized/final/processes.csv) · [Simultaneous peak components](evidence/optimized/final/peaks.csv) · [Region totals](evidence/optimized/final/regions.csv) · [Secondary ps and disk readings](evidence/optimized/final/resources.csv) · [Full data](evidence/optimized/final/)

Each `.usage` line starts with monotonic nanoseconds, followed by resident and physical bytes for each PID in the same order as `profiles.processes` in the corresponding run JSON. The independent ps trace samples around every 85 ms and can miss peaks caught by the faster sampler. Each `.footprint.json` is the unedited macOS snapshot.
