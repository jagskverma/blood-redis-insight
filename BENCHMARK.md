# Current vs Redis Insight 3.12.0

Four alternating desktop pairs used the same million-key server. **Current averaged 29.33 MiB idle, 33.58 MiB with 500 keys and 36.30 MiB at sampled peak.** Redis Insight averaged 400.46, 811.80 and 864.84 MiB respectively. These are macOS footprint and physical charge numbers. Current exceeded the 30 MiB idle goal twice. Its highest individual lifetime charge through the last snapshot was 40.42 MiB.

[Memory by process, region and visibility](MEMORY.md) · [Raw trials](evidence/optimized/final/) · [Blood metrics](evidence/optimized/final/metrics.csv) · [Verification](evidence/optimized/verification.txt) · [Reproduction](README.md#repeat-the-comparison)

## Response times

All runs matched the [ordered 500-row list](evidence/optimized/final/view.json), [200 browse rows](evidence/optimized/final/browse.json), [57 filter results](evidence/optimized/final/filter.json) and [inspected value with metadata](evidence/optimized/final/inspect.json). We checked 400 timed calls per product for each common operation, four starts and eight separate reports. The two analysis tasks differ.

| Task | Current p50 / p95 ms | Insight p50 / p95 ms | Insight ÷ Current p50 | SD ms, Current / Insight |
|---|---:|---:|---:|---:|
| Start to saved profile | 135.313 / 173.059 | 1,302.673 / 2,821.998 | 9.63× | 16.398 / 656.368 |
| Browse | 0.414 / 0.489 | 7.800 / 18.000 | 18.81× | 0.044 / 5.291 |
| Filter | 0.232 / 0.282 | 7.899 / 10.399 | 34.00× | 0.042 / 3.246 |
| Inspect | 0.552 / 0.661 | 7.800 / 15.099 | 14.12× | 0.059 / 4.814 |
| Different analysis tasks | 2,040.013 / 2,066.646 | 32.800 / 34.299 | — | 10.779 / 0.536 |

These ratios measure the specific request paths below. Current includes AppKit updates and a display request. The Insight timer stops at complete HTTP response text in the renderer, before React updates the screen. Startup includes the instrumentation needed for each product. No measurement captures the final frame on the display.

The repeated first page favors Current's unchanged-row check. It still queries Redis on each refresh. New cursors or changing TTLs can require more UI work. The desktop tests requested normal window activation. AppKit reported Current visible at all three checkpoints in two of the four launches. The renderer reported its document visible in all four Insight launches. All runs count. See the [visibility sensitivity check](MEMORY.md#four-desktop-launches-per-product).

| Task | Serial ops/s, Current / Insight | Wall ops/s, Current / Insight | Redis CPU ms/op, Current / Insight |
|---|---:|---:|---:|
| Browse | 2,340.78 / 109.69 | 1,694.39 / 73.29 | 0.178 / 0.514 |
| Filter | 4,503.10 / 119.13 | 3,077.64 / 90.23 | 0.077 / 0.321 |
| Inspect | 1,798.22 / 127.05 | 1,002.15 / 97.59 | 0.043 / 0.186 |
| Different analysis tasks | 0.49 / 30.27 | 0.49 / 25.90 | 23.364 / 10.508 |

**Analysis cost.** Current paces 2,000 random draws and up to 2,000 memory lookups across at least two seconds. It took 2.04 s per sample and used 2.22× the Redis CPU of Insight's 32.8 ms point-in-time report. Insight used a cursor scan. The growth test below measures Current against a census independently.

## Effect on other Redis requests

PING p99 in microseconds, pooled by workload. Changes use each product's idle trace. Only 125 active PINGs were available for Current's filter. A few delayed requests can dominate the tail. Negative changes provide no evidence that the client makes Redis faster.

| Task | Current p99 | Insight p99 | Change, Current / Insight | PING count, Current / Insight |
|---|---:|---:|---:|---:|
| Idle | 128.3 | 132.6 | — | 3,409 / 3,539 |
| Browse | 175.2 | 1,936.5 | +46.8 / +1,803.9 | 210 / 4,165 |
| Filter | 101.5 | 1,927.6 | −26.8 / +1,795.0 | 125 / 3,452 |
| Inspect | 88.8 | 984.0 | −39.5 / +851.4 | 337 / 3,261 |
| Analysis | 129.5 | 3,416.2 | +1.1 / +3,283.6 | 12,712 / 258 |

| Individual p99 in µs | Idle | Browse | Filter | Inspect | Analysis |
|---|---:|---:|---:|---:|---:|
| Current 1 | 82 | 147 | 102 | 94 | 119 |
| Current 2 | 130 | 204 | 110 | 92 | 110 |
| Current 3 | 134 | 166 | 81 | 80 | 132 |
| Current 4 | 85 | 183 | 83 | 76 | 131 |
| Insight 1 | 113 | 170 | 105 | 109 | 3,798 |
| Insight 2 | 136 | 3,659 | 242 | 107 | 4,501 |
| Insight 3 | 132 | 2,484 | 3,161 | 2,410 | 621 |
| Insight 4 | 133 | 1,357 | 112 | 104 | 2,913 |

## Disk and changes since the last release

Allocated space from du was **752 KiB** for Current and **398,752 KiB** for the mounted Redis Insight application, a 99.81% reduction. Current loads system frameworks already on the Mac. The mounted image may use a different allocation from an installed copy.

From first live start to last live end, the [warmed profile](evidence/optimized/final/resources.csv) remained at 8 KiB for Current. Insight app data grew from 4,568 to 4,632 KiB. The Electron profile remained at 1,896 KiB. Combined growth was 64 KiB, including caches, logs and SQLite. Shutdown writes can fall outside the live readings.

Compared with the [first native release](NATIVE_BASELINE.md), mean peak charge fell 70.0%. Browse p50 fell from 0.578 to 0.414 ms and filter from 0.273 to 0.232 ms. **Inspection p50 rose 27.5%**, from 0.433 to 0.552 ms. Startup rose from 130.94 to 135.31 ms, sampling from 2,035.10 to 2,040.01 ms and the executable grew 16 KiB. These comparisons span different sessions, hash seeds, visibility states and loads. They do not isolate the effect of each source change. The [older browser experiment](WEB_BENCHMARK.md) used a different process model.

## Growth estimates against known changes

The [before census](evidence/optimized/growth/before.csv) counted 1,000,000 keys and 119,984,000 bytes in 0.45 s. The [after census](evidence/optimized/growth/after.csv) counted 1,050,000 keys and 185,184,000 bytes in 0.52 s. These are sums of per-key MEMORY USAGE. They exclude global server overhead. The census pipelines all requests without the app's load cap.

| Family | Planted change | True byte change | Estimated byte change, min to max |
|---|---|---:|---:|
| media:blob: | Same count, larger values | +59,200,000 | +55,747,200 to +64,325,200 |
| cart:item: | Add 50,000 keys | +6,000,000 | +4,569,000 to +7,209,000 |
| feed:cache: | Replace 50,000 names | 0 | −264,000 to +855,000 |
| user:record: | Unchanged | 0 | −1,656,000 to +2,076,000 |
| audit:event: | Unchanged | 0 | −2,781,000 to +1,461,000 |

All ten samples had 2,000 usable draws and no misses. Media ranked first and cart second in **5/5 pairs**. [Mean absolute percentage error](evidence/optimized/growth/summary.txt) was 4.31% for media growth and 17.36% for the cart count effect, compared with 6.83% and 9.29% in the previous run. The sampler uses fresh random draws. The [estimated media count effect](evidence/optimized/growth/accuracy.csv) ranged from −832,372 to +617,554 bytes even with no true count change. The cart size effect was zero in every run. All 25 approximate intervals covered the actual changes. Five pairs on one fixture cannot establish calibration.

The [standalone lab sampler](MEMORY.md#headless-sampling) averaged 1.191 MiB peak physical footprint over the same ten samples. This is the sampling process alone. It does not include the server or a desktop client.

## Method and limits

[Machine, versions, executable hashes and linked libraries](evidence/optimized/machine.txt) · [Seed](evidence/optimized/seed.txt) · [Run order and load](evidence/optimized/final/run.log) · [Blood request plan](bench/run.blood) · [Automation](bench/browser.mjs) · [Reproduction commands](README.md#repeat-the-comparison)

The Mac has a 10-core M5 and 24 GiB RAM. Both applications used the same Redis 7.2.7 process on 127.0.0.1, port 36581, DB 0. This nonpersistent fixture had one million deterministic strings with 32-byte values. Redis chooses a fresh hash seed at startup, so SCAN order varies between fixtures.

The reference was the official arm64 Redis Insight 3.12.0 desktop executable from a verified read-only DMG. Its own renderer called its bundled API. A private profile held one synthetic connection. The [launcher](bench/desktop.sh) used a local encryption key with Keytar disabled, a mock Chromium keychain, a DevTools endpoint and a loopback-only outbound policy. The [isolation record](DECISIONS.md) describes the Electron sandbox exception. Current used the release executable with a fixture-checked stdin controller. Both applications ran in separate processes with warmed caches. Only one product was active at a time.

Both saved profiles were warm from earlier runs. This run used four pairs, ordered Current first in pairs 1 and 3 and Redis Insight first in pairs 2 and 4. Each launch discarded one warm-up per task, then timed 100 iterations each of browse, filter and inspect, plus two reports. The two programs used the same port, data and request parameters. The full run and the subsequent growth experiment held the shared advisory lock.

| Workload | Input and check |
|---|---|
| Launch | Stopped process to saved profile. Current signalled after its initial display request and fixture check. Redis Insight included DevTools attachment and visible profile detection. |
| Key list | Open the saved fixture and request list mode with COUNT 500. Validate all key names and their order before measuring memory. |
| Browse | Cursor 0, COUNT 200, glob *. Compare each key, type, TTL and memory in order. |
| Filter | Same first scan with glob `user:*` and threshold 200. Compare the same metadata. |
| Inspect | `user:record:420000`. Compare the name, type, TTL, memory and all 32 bytes. |
| Analysis | Request 2,000 keys. Check usable draws in Current and processed count in Redis Insight. The reports answer different questions. |

The native clock covers control dispatch, Redis communication, model and AppKit updates through displayIfNeeded. It excludes input injection, encoding test output and returning to the list between repeated inspections. The official renderer clock covers fetch through complete response text. Inspection needs two sequential requests for metadata and value. The list API also computes length where supported. Renderer JSON decoding, React layout and paint are excluded. These are operation times with different client boundaries. Neither is an input-to-screen frame time.

The Blood report pools individual operations and uses nearest-rank p50 and p95, population standard deviation and serial throughput from summed operation times. The wall column includes driver traffic, validation and CPU counter reads. Four launch observations and eight reports per product give coarse tail estimates. The analysis speed ratio in the machine-generated CSV is arithmetic only. It should not be interpreted as a comparison of equivalent algorithms.

A second Blood process sends sequential PINGs at a target 1 ms period. Each block includes probe startup and Redis INFO CPU reads. Pool the idle and active traces separately for each product. The difference is descriptive and includes local scheduling, loopback and Redis. A negative change can be noise. CPU per operation divides the server's user plus system CPU delta by completed operations. It includes probes and background work. The server, driver, measurement helpers and operating system are excluded from product memory.

## Growth method

The generator uses sequential integer suffixes. Baseline families contain 100,000 media blobs, 100,000 carts, 100,000 feed items, 300,000 user records and 400,000 audit events. The change expands the media values to 512 bytes, adds 50,000 cart keys and replaces 50,000 feed keys under fresh identifiers with the same payload size. Five independent baseline samples and five independent changed samples give five comparisons. The dedicated census checks DBSIZE and every expected key with pipelined MEMORY USAGE before and after. These exhaustive requests are benchmark-only.

The app issues up to 50 RANDOMKEY requests and then at most 50 MEMORY USAGE requests per 50 ms cycle. A normal run uses 40 cycles and one DBSIZE. The cap is an average of 2,000 commands per second plus the initial size check, with bursts of 50. There is no full scan or raw value read in the product analyzer.

For each draw, assign the observed bytes to its family and zero to other families. Multiply the sample mean by DBSIZE to estimate the family's total. Estimate count from the same sample fraction and bytes per key from that family's hits. Count effect equals change in count times the old average size. Size effect equals the remaining byte change. Newly observed families use their new mean for the count term. The approximate 95% margin is 1.96 times the square root of the two independent estimated total variances added together. Each total variance uses the sample variance of zero-filled draws multiplied by the squared population size and divided by the draw count.

Group on at most two colon-delimited segments before the last component. Replace segments outside a short alphabetic, underscore and hyphen pattern with a wildcard. Cap named groups at 128 plus overflow. Family labels can be sensitive. Snapshots retain labels, counts and moments without complete sampled keys or values. Random-key selection bias, moving populations, skipped binary names, compact-collection memory estimates and rare groups limit inference. No multiple-comparison correction is applied.
