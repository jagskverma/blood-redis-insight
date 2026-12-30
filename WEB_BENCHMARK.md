# Archived web build

Historical results for the retired browser UI. The commands below refer to that version only. See [native results](BENCHMARK.md) for the current build.

# Redis Insight 3.12.0 comparison

[Environment and hashes](evidence/machine.txt) · [Fixture log](evidence/seed.txt) · [Optimization diff](evidence/optimization.patch)

## Findings

On a 10-core Apple M5 with 24 GiB RAM, Current returned the same first 201 keys, 61 filtered keys and string inspection as the official app. Every measured request passed the shared result checks. Median renderer-to-response times improved by **3.10× for browse, 3.71× for filter and 3.00× for inspect**. The UI itself was exercised separately. These request times exclude painting.

[Raw final trials and response checks](evidence/final/) · [Latency and throughput](evidence/final/metrics.csv) · [Memory and disk](evidence/final/resources.csv) · [Trial order and load](evidence/final/run.log)

| Task | Current p50 / p95 ms | Insight p50 / p95 ms | Current / Insight wall ops per second | Redis CPU per op ms, Current / Insight |
|---|---:|---:|---:|---:|
| Start to profile | 527 / 693 | 1,247 / 2,508 | — | — |
| Browse | 1.0 / 1.4 | 3.1 / 4.4 | 436 / 204 | 0.229 / 0.315 |
| Filter | 0.7 / 0.9 | 2.6 / 3.3 | 751 / 288 | 0.105 / 0.174 |
| Inspect | 0.6 / 0.8 | 1.8 / 2.4 | 938 / 412 | 0.048 / 0.081 |
| Different analysis tasks | 2,144 / 2,176 | 27.7 / 29.7 | 0.47 / 31.9 | 21.656 / 10.242 |

Redis Insight completed its point-in-time report far sooner. Current deliberately spreads work over at least two seconds, but also used **2.11× as much Redis CPU per sample**. The measured PING impact favored pacing. A request cap trades elapsed time for shorter bursts. It does not save total work.

| Redis PING p99, µs | Current | Insight | Change from own idle, Current / Insight |
|---|---:|---:|---:|
| Idle | 84.6 | 78.4 | — |
| Browse | 147.3 | 595.7 | +62.7 / +517.2 |
| Filter | 76.6 | 90.8 | −8.0 / +12.4 |
| Inspect | 72.5 | 108.6 | −12.2 / +30.2 |
| Analysis | 92.4 | 4,899.8 | +7.8 / +4,821.3 |

The short Insight analysis blocks yielded only 204 PINGs compared with 13,768 for Current. The p99 difference is descriptive. A few scheduling outliers can change the result substantially. Individual latency standard deviations for browse, filter and inspect were 0.22, 0.10 and 0.11 ms for Current and 0.65, 0.34 and 0.28 ms for Insight.

### Memory and disk

Mean RSS in MiB over four launches per product. Peak columns show mean components at each run's sampled total peak.

| Component | Current idle | Insight idle | Current peak | Insight peak |
|---|---:|---:|---:|---:|
| Application main | 2.72 | 404.27 | 3.01 | 477.77 |
| Separate browser main | 220.10 | bundled | 222.93 | bundled |
| Web renderers | 335.32 | 326.73 | 387.60 | 345.67 |
| Other helpers | 192.63 | 136.91 | 188.95 | 131.68 |
| Total | **750.78** | **867.91** | **802.49** | **955.12** |

Charging the full browser gives Current 13.5% less idle RSS and 16.0% less mean peak RSS. The highest observed totals were 812.16 and 960.08 MiB. Current's browser helpers were more expensive. Shared pages can be counted more than once in these process sums.

- Current occupied 736 KiB. Redis Insight occupied 398,752 KiB on the mounted image. Brave added 657,792 KiB if installed solely for Current. Counting that browser gives 643.1 MiB vs 389.4 MiB, about 65% **more** disk. Filesystem allocation on an image can differ from a copied app.
- From the first live start to the last live end, Current data stayed at 8 KiB and Brave data rose from 9,264 to 9,476 KiB. Redis Insight app data rose from 2,728 to 3,048 KiB and its Electron profile stayed at 1,896 KiB. Current plus Brave ended with 4,540 KiB more profile data. These figures include caches and reused lab state.

### Optimization and retest

The [initial measurements](evidence/baseline/metrics.csv) identified browsing as the slowest common Current operation. The first implementation issued a separate DBSIZE round trip, cloned the page and repeated five HTML replacements on each identifier. The [revision](evidence/optimization.patch) pipelines DBSIZE with SCAN, reuses each key's length-prefixed encoding for the metadata batch, skips replacements on plain identifiers, borrows the child list and builds the RANDOMKEY batch once per sample. The revised build also distinguishes missing GET replies and labels truncated values. Eight Blood tests and the browser suite passed.

Current's pooled browse/filter/inspect p50 went from 1.2/0.9/0.7 to 1.0/0.7/0.6 ms. Insight also improved from 3.7/3.1/2.2 to 3.1/2.6/1.8 ms. Load averages fell between runs. The gains cannot be attributed entirely to the code changes. The speed ratio for filter increased from 3.44× to 3.71×. The inspect ratio fell from 3.14× to 3.00×. Current's paced sample rose from 2,132 to 2,144 ms, idle RSS rose from 738 to 751 MiB including Brave and the binary grew from 720 to 736 KiB. The baseline grouped Brave renderers with helpers, so only process totals are comparable across revisions.

The initial command was `python3 bench/lock.py bin/lab trials "$id" evidence/baseline 2 60 1`, then `bin/lab report evidence/baseline 2`. Use a copy of src and reverse the patch with `patch -R -p1` from inside that copy to reproduce the initial app. The final command was `CURRENT_BIN=optimized python3 bench/lock.py bench/compare.sh evidence/final 4`. That tested binary was copied byte-for-byte to bin/current. The new offline scorer was compiled separately after the timed driver. See [hashes](evidence/machine.txt).

### Measured attribution

The independent [baseline census](evidence/growth/before.csv) totaled 119,984,000 bytes. The [changed census](evidence/growth/after.csv) totaled 185,184,000 bytes. Both sums measure per-key MEMORY USAGE. They exclude process and database-wide overhead.

| Family | True change | Estimate range, five pairs | Interpretation |
|---|---:|---:|---|
| media:blob: | +59,200,000 B | +45,526,600 to +62,573,600 B | Same 100,000 keys, larger strings |
| cart:item: | +6,000,000 B | +3,798,000 to +6,453,000 B | 50,000 new keys with unchanged average size |
| feed:cache: | 0 B | −99,000 to +1,551,000 B | 50,000 replacements, no net growth |
| user:record: | 0 B | −1,383,000 to +2,253,000 B | Stable |
| audit:event: | 0 B | −2,004,000 to +222,000 B | Stable |

Current ranked media first and cart second in **5 of 5** comparisons. Mean absolute percentage error was 7.61% for media growth and 14.50% for the cart count effect. It correctly reported zero size effect for cart. The inferred media count effect ranged from −2.65 MB to +1.48 MB despite a true effect of zero. The 95% intervals contained 24 of 25 actual deltas. In trial 4 the media estimate fell 13.67 MB short with a margin of only 8.91 MB. Five pairs on a single workload do not establish calibration on other datasets.

[All 25 comparisons](evidence/growth/accuracy.csv) · [Raw summary samples](evidence/growth/) · [Scoring code](bench/score.blood)

The locked command was `python3 bench/lock.py bench/growth.sh evidence/growth`. All ten samples reported 2,000 usable draws. The only retained sample fields are time, database size, usable and missed counts, family labels, hits, byte sums and squared byte sums. No raw Redis values are present in these snapshots. The separate parity evidence contains only deterministic lab data.

## Method

Use the official Redis Insight ARM64 desktop image with the SHA-256 in the environment record. Use the same nonpersistent loopback Redis 7.2.7, DB 0, one million deterministic string keys and 32-byte payloads for both products. Current uses a fresh dedicated headless Brave process. Redis Insight uses its bundled desktop renderer and Node API. Both use persistent lab profiles. Both start from stopped processes with warm OS caches. Startup includes launching the full app and reaching a visible saved fixture profile. Current also launches its browser. The interventions for isolation and instrumentation are described in [DECISIONS.md](DECISIONS.md).

One preliminary run prepared the profiles and verified operations. The initial build runs twice in opposite orders with 60 requests per common task and one analysis. The final build runs four times per product in alternating order with 100 requests per common task and two analyses. The harness discards one warm-up per task per process. It checks each common response against the same ordered list before timing and checks it again after each operation. A differing redis-server hash seed changes the SCAN page across fresh fixtures.

Timing starts immediately before fetch in the browser and stops after reading the entire response body. It includes backend work, local transport, JSON generation in Redis Insight or complete HTML generation in Current. It excludes validation, table layout and paint. The numbers measure operation latency at the renderer, not a user's click-to-paint latency. Each inspection reads both metadata and value. Redis Insight receives two sequential requests. Current renders both from a single form request. Redis Insight's keys API additionally computes length where supported.

| Task | Input and acceptance |
|---|---|
| Browse | Cursor 0, COUNT 200, glob *, first page. Ordered key, type, TTL and memory must match. |
| Filter | Same scan, glob user:*, threshold 200. Same metadata checks. |
| Inspect | user:record:420000, persistent, string. Same name, type, TTL, bytes and all 32 value bytes. |
| Analysis | 2,000 requested keys. Redis Insight scans a cursor range, requests more metadata and creates a database report. Current draws random keys with replacement, requests MEMORY USAGE and stores family moments. These are separate workloads. |

Metrics use pooled nearest-rank percentiles, population standard deviation, and serial operations per second based on summed fetch times. Wall throughput includes validation and automation inside the timed block. The ratio column divides reference p50 by Current p50. Ignore the ratio for analysis. Startup has no ping or CPU measurement. Four startup samples and eight analysis samples per product give coarse tail estimates.

A separate Blood process sends a sequential PING, targets a 1 ms period and records monotonic nanoseconds plus latency. The OS can coalesce sleeps. Each active trace spans one task block, including brief probe startup and CPU counter reads. Compare against that product's idle PING p99, pooled over runs. This measures scheduling, network stack and server together. A negative difference can be noise. Redis CPU is the INFO CPU user plus system delta divided by completed operations. It includes probes and any product background work.

RSS is a sampled sum, not unique physical memory. The adapter samples the application process tree about every 85 ms. Idle is the first observation after a short settling delay. Peak is the largest combined observation after startup. Components at that instant need not be at their individual maxima. Electron's main process includes browser and backend. Current has a separate browser main process. Renderer processes and other helpers are counted separately where identified. The Playwright driver, probe, Redis server and operating system are excluded from product RSS. Disk numbers use allocated KiB from du, including profile caches and logs. A browser installed for other work may have zero incremental installation cost. Each profile's live disk change can miss later flushes on shutdown.

## Growth experiment

The generator uses sequential integer suffixes. Baseline families contain 100,000 media blobs, 100,000 carts, 100,000 feed items, 300,000 user records and 400,000 audit events. The change expands the media values to 512 bytes, adds 50,000 cart keys and replaces 50,000 feed keys under fresh identifiers with the same payload size. Five independent baseline samples and five independent changed samples give five comparisons. The dedicated census checks DBSIZE and every expected key with pipelined MEMORY USAGE before and after. These exhaustive requests are benchmark-only.

The app issues up to 50 RANDOMKEY requests and then at most 50 MEMORY USAGE requests per 50 ms cycle. A normal run uses 40 cycles and one DBSIZE. The cap is an average of 2,000 commands per second plus the initial size check, with bursts of 50. There is no full scan or raw value read in the product analyzer.

For each draw, assign the observed bytes to its family and zero to other families. Multiply the sample mean by DBSIZE to estimate the family's total. Estimate count from the same sample fraction and bytes per key from that family's hits. Count effect equals change in count times the old average size. Size effect equals the remaining byte change. Newly observed families use their new mean for the count term. The approximate 95% margin is 1.96 times the square root of the two independent estimated total variances added together. Each total variance uses the sample variance of zero-filled draws multiplied by the squared population size and divided by the draw count.

Group on at most two colon-delimited segments before the last component. Replace segments outside a short alphabetic, underscore and hyphen pattern with a wildcard. Cap named groups at 128 plus overflow. Family labels can be sensitive. Snapshots retain labels, counts and moments without complete sampled keys or values. Random-key selection bias, moving populations, skipped binary names, compact-collection memory estimates and rare groups limit inference. No multiple-comparison correction is applied.
