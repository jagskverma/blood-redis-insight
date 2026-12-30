Archived first native release. See [current measurements](BENCHMARK.md) for the optimized release.

# Current for macOS vs Redis Insight 3.12.0

Current's native Blood UI used **37.4 MiB** of macOS physical footprint on Profiles and **55.8 MiB** on a 500-key list. The corresponding Redis Insight totals were **399.5 MiB** and **834.6 MiB**. Both products displayed the same ordered list. The mean sampled peak was 121.0 MiB for Current and 877.3 MiB for Redis Insight, using the per-process charge method in the memory report.

[Detailed memory accounting](NATIVE_BASELINE_MEMORY.md) · [Raw trials](evidence/native/final/) · [Latency, throughput and CPU](evidence/native/final/metrics.csv) · [Profile disk usage](evidence/native/final/resources.csv) · [Growth accuracy](evidence/native/growth/accuracy.csv)

## Response times

Four alternating pairs used the same one-million-key fixture. Every measured operation passed its parity checks. Both clients returned [200 browse rows](evidence/native/final/browse.json), [54 filtered rows](evidence/native/final/filter.json) and the [same string with its metadata](evidence/native/final/inspect.json). The [500-row list](evidence/native/final/view.json) was a separate memory check.

| Task | Current p50 / p95 ms | Insight p50 / p95 ms | Insight ÷ Current p50 | SD ms, Current / Insight |
|---|---:|---:|---:|---:|
| Start to saved profile | 130.94 / 150.01 | 1,344.35 / 2,875.09 | 10.27× | 9.33 / 637.34 |
| Browse | 0.578 / 0.661 | 8.199 / 22.000 | 14.18× | 0.049 / 5.500 |
| Filter | 0.273 / 0.333 | 8.199 / 15.800 | 30.00× | 0.045 / 3.555 |
| Inspect | 0.433 / 0.574 | 8.599 / 33.500 | 19.84× | 0.431 / 9.780 |
| Different analysis tasks | 2,035.10 / 2,036.72 | 33.60 / 76.60 | — | 1.21 / 14.68 |

These ratios apply to the measured request paths. Native timing includes the AppKit display request. Redis Insight timing ends after its renderer receives response text, before React updates the table. Neither clock measures the final on-screen frame. Redis Insight had a live database view open here. The [older web comparison](WEB_BENCHMARK.md) used a different renderer state, driver, fixture and measurement boundary. Its speed ratios are not a baseline for calculating the effect of this UI change.

| Task | Serial ops/s, Current / Insight | Wall ops/s, Current / Insight | Redis CPU ms/op, Current / Insight |
|---|---:|---:|---:|
| Browse | 1,698 / 104 | 1,339 / 66 | 0.180 / 0.557 |
| Filter | 3,719 / 111 | 2,633 / 76 | 0.079 / 0.382 |
| Inspect | 2,067 / 85 | 1,194 / 65 | 0.043 / 0.294 |
| Different analysis tasks | 0.49 / 25.10 | 0.49 / 19.96 | 25.065 / 10.309 |

**Analysis is the main loss.** Current deliberately spreads 2,000 random draws and up to 2,000 memory requests across at least two seconds. It used 2.43× as much Redis CPU per sample as the official point-in-time report. Redis Insight scanned a cursor range and generated its own report. Only Current performed the time-separated attribution tested below.

## Effect on other Redis requests

Pooled PING p99, in microseconds. Each change is relative to that product's idle trace.

| Task | Current p99 | Insight p99 | Change, Current / Insight | PING count, Current / Insight |
|---|---:|---:|---:|---:|
| Idle | 429.8 | 134.6 | — | 3,515 / 3,534 |
| Browse | 147.0 | 2,738.8 | −282.8 / +2,604.1 | 269 / 4,607 |
| Filter | 82.5 | 2,945.1 | −347.3 / +2,810.5 | 150 / 3,947 |
| Inspect | 1,930.4 | 2,589.6 | +1,500.6 / +2,455.0 | 287 / 4,720 |
| Analysis | 133.8 | 7,670.6 | −296.0 / +7,536.0 | 13,116 / 263 |

The p99 results were unstable. Current's second idle run and first inspection run had large outliers. Insight's first report block also had large outliers. In short blocks, a few PINGs can set the percentile. These data do not establish that operating the client lowers Redis latency.

| Product and pair | Idle | Browse | Filter | Inspect | Analysis |
|---|---:|---:|---:|---:|---:|
| Current 1 | 95 | 147 | 106 | 5,135 | 100 |
| Current 2 | 1,351 | 163 | 83 | 73 | 136 |
| Current 3 | 135 | 185 | 58 | 89 | 134 |
| Current 4 | 134 | 127 | 77 | 63 | 137 |
| Insight 1 | 139 | 5,369 | 5,112 | 510 | 23,057 |
| Insight 2 | 94 | 1,097 | 955 | 3,884 | 1,848 |
| Insight 3 | 134 | 155 | 111 | 111 | 3,597 |
| Insight 4 | 145 | 247 | 103 | 113 | 1,803 |

## Disk

Allocated space from du was **736 KiB** for Current and **398,752 KiB** for the mounted Redis Insight application, a 99.82% reduction. Current needs no separate browser. AppKit is an OS component. Image allocation can differ from an installed copy.

From first live start to last live end, Current's warmed profile remained at 8 KiB. Redis Insight's app directory grew from 3,256 to 4,408 KiB and its Electron directory fell from 1,908 to 1,896 KiB. The combined increase was 1,140 KiB. This includes caches, SQLite and logs. The live measurements can miss later writes on shutdown.

## Growth accuracy

The independent full census counted 119,984,000 bytes [before](evidence/native/growth/before.csv) and 185,184,000 bytes [after](evidence/native/growth/after.csv) the change. These are sums of MEMORY USAGE for every expected key, excluding shared database overhead. The harness took [0.44 seconds](evidence/native/growth/before.time) for 1,000,000 keys and [1.13 seconds](evidence/native/growth/after.time) for 1,050,000 keys in unthrottled batches of 500. The product never performs this exhaustive verification.

| Family | Actual change B | Range of five estimated changes B | Cause |
|---|---:|---:|---|
| media:blob: | +59,200,000 | +55,968,600 to +70,830,200 | Larger strings |
| cart:item: | +6,000,000 | +5,166,000 to +6,801,000 | More keys |
| feed:cache: | 0 | −240,000 to +1,527,000 | 50,000 replacements |
| user:record: | 0 | −3,090,000 to +423,000 | Stable |
| audit:event: | 0 | −1,758,000 to +2,721,000 | Stable |

All ten samples had 2,000 usable draws and no misses. Media ranked first and cart second in **5/5 pairs**. Mean absolute percentage error was 6.83% for media growth and 9.29% for the cart count effect. The inferred media count effect varied from −1.54 to +2.76 million bytes despite a true count effect of zero. All five cart size effects were zero. The approximate 95% intervals covered 24 of 25 true changes. The fifth media estimate overshot by 11.63 million bytes with a margin of 10.35 million. Five pairs on one dataset cannot establish calibration on other workloads.

[Summaries, deltas and truth](evidence/native/growth/) · [Scorer](bench/score.blood) · [Census](bench/truth.blood)

## Method and limits

[Machine, versions, executable hashes and linked libraries](evidence/native/machine.txt) · [Seed](evidence/native/seed.txt) · [Run order and load](evidence/native/final/run.log) · [Blood request plan](bench/run.blood) · [Automation](bench/browser.mjs) · [Reproduction commands](README.md#repeat-the-comparison)

The Mac has a 10-core M5 and 24 GiB RAM. Both applications used the same Redis 7.2.7 process on 127.0.0.1, port 36581, DB 0. This nonpersistent fixture had one million deterministic strings with 32-byte values. Redis chooses a fresh hash seed at startup, so SCAN order varies between fixtures.

The reference was the official arm64 Redis Insight 3.12.0 desktop executable from a verified read-only DMG. Its own renderer called its bundled API. A private profile held one synthetic connection. The [launcher](bench/desktop.sh) used a local encryption key with Keytar disabled, a mock Chromium keychain, a DevTools endpoint and a loopback-only outbound policy. The [isolation record](DECISIONS.md) describes the Electron sandbox exception. Current used the release executable with a fixture-checked stdin controller. Both applications ran in separate processes with warmed caches. Only one product was active at a time.

An initial functional check exposed a mismatched filter action in the new driver. Its results were discarded. The corrected preflight used one pair, two operations and one report. The full run used four pairs, ordered Current first in pairs 1 and 3 and Redis Insight first in pairs 2 and 4. Each launch discarded one warm-up per task, then timed 100 iterations each of browse, filter and inspect, plus two reports. The two programs used the same port, data and request parameters. The full run and the subsequent growth experiment held the shared advisory lock.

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
