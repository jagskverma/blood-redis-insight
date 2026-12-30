Archived first native release. See [current memory accounting](MEMORY.md) for the optimized release.

# Where the memory went

The native Blood build used **37.4 MiB** at the profile screen and **55.8 MiB** with the same 500 keys loaded as Redis Insight. That reduced the measured macOS footprint by **90.6%** and **93.3%**. The native app ran as one process. During the full workload its mean sampled peak was **121.0 MiB**. The highest individual process high-water mark was **124.8 MiB**.

## Matched screens and peaks

Means across four launches in MiB. The ± values are population standard deviations. Screen footprint counts shared dirty pages once. Peak physical charge sums the same sweep of process counters. These two methods differ for a multi-process app.

| Measurement | Native Current | Redis Insight | Reduction |
|---|---:|---:|---:|
| Profiles footprint | 37.40 ± 1.91 | 399.51 ± 19.41 | 90.6% |
| 500-key footprint | 55.80 ± 1.32 | 834.63 ± 25.07 | 93.3% |
| Sampled peak physical charge | 121.02 ± 2.22 | 877.29 ± 25.26 | 86.2% |
| Profiles RSS | 113.49 ± 1.92 | 806.64 ± 18.96 | 85.9% |
| 500-key RSS | 122.85 ± 1.08 | 1,129.77 ± 17.01 | 89.1% |
| Sampled peak RSS | 128.89 ± 0.81 | 1,214.66 ± 13.62 | 89.4% |

The native peak physical charges ranged from 119.39 to 124.80 MiB. Redis Insight ranged from 844.47 to 902.65 MiB. The peak RSS ranges were 128.06–129.89 and 1,196.66–1,234.28 MiB. The sampler took 1,165–1,413 sweeps per launch at a mean interval of about 12 ms. All 24 macOS footprint snapshots had no errors or warnings. A second calculation from the raw sweeps reproduced all 16 peak totals.

A separate [normal launch](evidence/native/launch.txt) without the lab controller measured [34.83 MiB footprint](evidence/native/standalone.footprint.json) and 110.83 MiB RSS after five seconds. It had no TCP socket and no child process while waiting for input. The four-run averages above include the lab controller inside the native executable.

## Process accounting

The Electron main process combines the browser host and backend. Its memory cannot be split reliably between those functions using OS process counters. Current's single process contains both the AppKit interface and the Blood Redis logic. The only additional process in the measured Insight tree besides main, renderer and GPU was its network service. All numbers are MiB.

| Physical footprint | Main | Renderer | GPU | Network | Shared once | Total |
|---|---:|---:|---:|---:|---:|---:|
| Current, Profiles | 37.40 | 0 | 0 | 0 | 0 | 37.40 |
| Insight, Profiles | 206.43 | 118.99 | 64.79 | 7.51 | 1.79 | 399.51 |
| Current, Keys | 55.80 | 0 | 0 | 0 | 0 | 55.80 |
| Insight, Keys | 222.16 | 420.14 | 182.94 | 7.65 | 1.73 | 834.63 |
| Current, after work | 62.46 | 0 | 0 | 0 | 0 | 62.46 |
| Insight, after work | 282.65 | 440.84 | 83.79 | 7.69 | 1.62 | 816.60 |
| Current, peak charge | 121.02 | 0 | 0 | 0 | included | 121.02 |
| Insight, peak charge | 259.81 | 439.90 | 169.63 | 7.93 | included | 877.29 |

| RSS | Main | Renderer | GPU | Network | Total |
|---|---:|---:|---:|---:|---:|
| Current, Profiles | 113.49 | 0 | 0 | 0 | 113.49 |
| Insight, Profiles | 401.54 | 271.55 | 83.88 | 49.67 | 806.64 |
| Current, Keys | 122.85 | 0 | 0 | 0 | 122.85 |
| Insight, Keys | 416.86 | 566.08 | 96.95 | 49.88 | 1,129.77 |
| Current, after work | 128.82 | 0 | 0 | 0 | 128.82 |
| Insight, after work | 478.98 | 589.78 | 93.02 | 49.93 | 1,211.71 |
| Current, peak | 128.89 | 0 | 0 | 0 | 128.89 |
| Insight, peak | 479.00 | 590.61 | 95.12 | 49.93 | 1,214.66 |

## Allocation categories

These are a second breakdown of the same screen footprints in MiB. Do not add these totals to the process table. Component rounding can change the last decimal place.

| macOS region | Current Profiles | Current Keys | Current after | Insight Profiles | Insight Keys | Insight after |
|---|---:|---:|---:|---:|---:|---:|
| Malloc including metadata | 23.19 | 29.82 | 34.06 | 6.20 | 6.22 | 6.22 |
| IOSurface | 4.27 | 8.20 | 7.80 | 38.27 | 83.46 | 32.92 |
| Other graphics | 2.50 | 3.86 | 4.29 | 4.77 | 73.30 | 25.69 |
| Mach-O data | 4.07 | 4.18 | 4.19 | 11.38 | 11.41 | 11.41 |
| App-specific tag 14 | 0 | 0 | 0 | 176.42 | 234.46 | 244.70 |
| App-specific tag 16 | 0 | 0 | 0 | 142.11 | 405.14 | 475.61 |
| Remaining regions | 3.37 | 9.74 | 12.11 | 20.36 | 20.64 | 20.05 |
| **Total** | **37.40** | **55.80** | **62.46** | **399.51** | **834.63** | **816.60** |

The native key list adds 18.40 MiB to the Profiles footprint. Of that increase, 6.63 MiB was malloc, 5.29 MiB was IOSurface plus other graphics, 0.11 MiB was Mach-O data and 6.37 MiB was other regions. The allocation categories include system framework allocations. They do not tell us how much is specifically Redis payloads, strings or AppKit objects. The 500-row table does not hold the million-key database.

## Reconciliation with the old 750.8 MiB

The [retired browser benchmark](WEB_BENCHMARK.md) recorded **750.78 MiB of idle RSS**. The Blood HTTP process accounted for 2.72 MiB, the browser main process 220.10 MiB, web renderers 335.32 MiB and other helpers 192.63 MiB. This summed shared mappings across processes. The reused browser profile also carried extra tabs. A [three-run fresh profile control](evidence/native/web-control/) measured 575.62 MiB RSS and 147.87 MiB footprint on Profiles, then 616.65 MiB RSS and 170.04 MiB footprint with the old 202-row result settled. These earlier measurements used a different fixture and process setup. They explain the original cost. Only this release's four paired runs support the head-to-head percentages.

## Optimization record

- The new release removes the separate browser, HTTP server, HTML generation, automatic tab restoration and browser cache. It keeps the original bounded Redis protocol and growth samples. It requests table values through an AppKit data source and keeps only the current page.
- An [initial native run](evidence/native/initial/break.log) allocated all views at launch. Deferring the table, workbench, growth and inspector controls until first use and draining the startup autorelease pool reduced Profiles from 37.4 to 33.1 MiB in the [next diagnostic](evidence/native/lazy/break2.log). Keys went from 51.8 to 49.5 MiB, and the single-process high-water mark went from 107.8 to 105.5 MiB on the first connection. These single-run checks used 200 rows. The release adds native relative-size bars and the paired benchmark uses 500 rows. The first improvement did not consistently survive the full run. The [source changes](evidence/native/lazy.patch) also include the final control fixes.
- The working targets of 30 MiB idle, 50 MiB on Keys and 75 MiB at peak were all missed in the full run. The largest remaining cost at rest is malloc. The 62.46 MiB retained after the workload includes the controls already visited. A single pass does not establish a leak. A useful next experiment is to measure allocation lifetimes across repeated page changes, then compare reusing the visible cell strings with rebuilding all 500 rows.

### Transient graphics

The largest native physical charge in all four paired runs occurred just after the final growth operation, before the last settling period. A [separate locked view test](evidence/native/views/run.log) used the same release on the changed 1,050,000-key fixture, the default 200-row page and previously saved growth summaries. It sampled each screen at 0.8 seconds and again after an additional 3.7 seconds. The file suffix 3700 is the additional wait. This diagnostic is separate from the four paired trials.

| View | Footprint at 0.8 s | Footprint at about 4.5 s | Graphics at 0.8 s | Graphics at about 4.5 s |
|---|---:|---:|---:|---:|
| Profiles | 35.6 | 35.6 | 0.02 | 0.02 |
| Keys | 98.4 | 55.9 | 44.47 | 1.98 |
| Inspector | 90.2 | 49.8 | 42.47 | 1.98 |
| Growth | 103.3 | 60.8 | 44.63 | 2.14 |

Here graphics means only the two macOS tags ending in `(graphics)`. On Keys the graphics charge fell 42.48 MiB while malloc stayed at 28.98 MiB and IOSurface stayed at 8.20 MiB. On Growth the graphics charge fell by the same amount and malloc stayed at 33.61 MiB. This accounts for the observed drop between captures. It cannot assign every byte at the earlier instantaneous peak. The first optimization to test for peak memory is reducing layer creation and redraws during view changes, with the same screen size and readable text. Reducing the Redis page size alone would leave this measured graphics cost unaddressed.

## Reading the counters

- **Screen footprint** comes from one macOS `footprint -f bytes -j` capture of the process tree per screen. The process columns use private dirty bytes. The remainder is the shared charge counted once. These columns sum to the reported total. Clean mapped pages are separately available. Do not add them to footprint or subtract them from RSS to infer private memory.
- **RSS** counts resident mappings in each process. Shared mappings can occur in more than one process. Graphics allocations, compressed memory and file-backed pages cause RSS and physical footprint to differ even for a single process.
- **Peak** comes from a [Blood sampler](bench/watch.blood) that reads Darwin `proc_pid_rusage` for the processes in the Profiles snapshot, with a 10 ms sleep between sweeps. The component columns use one sweep at the largest total, separately for resident bytes and physical charges. The latter sums per-process charges and can include shared pages more than once. These observations start after the launch and stop after the final snapshot. A short transient or a short-lived helper can escape sampling. Individual lifetime high-water marks appear separately in the process file. Adding them would combine different times.
- **Region types** come from the group summary. Malloc includes its small, large, tiny, medium, nano and metadata buckets. Graphics includes Core Animation, Core Graphics, CG Image, IOAccelerator and graphics charged as unmapped. IOSurface is separate. Mach-O data combines the selected data, auth and Objective-C segments in the [Blood report](bench/account.blood). The two numbered buckets are opaque application tags. They do not identify JavaScript objects or library owners. The residual includes stacks, page tables, other mappings and unclassified allocations.
- **Test state** uses 4.5 seconds after reaching Profiles and after loading a matching list. The last snapshot follows 4.5 seconds of settling after all tasks. Current displays the growth table there. Redis Insight still displays its key browser after API requests. This last state is useful for retained costs but does not match screens. The standalone check activates Current normally. The automated process does not force itself to the foreground.

## Evidence

[Per-screen totals](evidence/native/final/footprint.csv) · [Per-process costs and lifetime highs](evidence/native/final/processes.csv) · [Simultaneous peak components](evidence/native/final/peaks.csv) · [Region totals](evidence/native/final/regions.csv) · [Secondary ps and disk readings](evidence/native/final/resources.csv) · [Full data](evidence/native/final/)

Each `.usage` line starts with monotonic nanoseconds, followed by resident and physical bytes for each PID in the same order as `profiles.processes` in the corresponding run JSON. The independent ps trace samples around every 85 ms and can miss peaks caught by the faster sampler. Each `.footprint.json` is the unedited macOS snapshot.
