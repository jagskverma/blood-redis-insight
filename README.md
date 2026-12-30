# Current

Current is a native Redis explorer for Apple Silicon Macs. The Blood executable uses AppKit directly. It opens one window and connects to Redis on IPv4 loopback. It needs no browser, HTTP service, Node, Redis Insight or Keychain item.

[Measurements](BENCHMARK.md) · [Detailed memory accounting](MEMORY.md) · [Decisions and attribution](DECISIONS.md) · [Profiles](evidence/optimized/profiles.png) · [Inspector](evidence/optimized/inspector.png) · [Workbench](evidence/optimized/workbench.png) · [Growth](evidence/optimized/growth.png)

![Native key browser on the disposable QA fixture](evidence/optimized/keys.png)

## Build and run

Run from this directory with Blood 0.0.25 and Apple command-line tools. Put the Blood compiler on PATH.

```sh
mkdir -p bin
(cd src && blood build --release -o ../bin/current)
bin/current
```

Use the same private working directory as the previous release to keep your saved profiles and sample history. Close the window or press Command-Q to quit. To try a disposable database, follow the lab setup below. Do not use a production database for tests.

## Use Current

1. Enter a name and a local Redis port from 1024 to 65535. Add an ACL user and password if required. Choose **Connect and save**. A saved profile fills the name and port. Enter credentials again when needed.
2. **Keys** starts a cursor scan. Enter a glob such as `user:*`, select a type, choose 200 or 500 and click **Filter**. Redis treats COUNT as a hint. Use **Next page** even after an empty page. A changing dataset can produce duplicates or omissions.
3. Select a row or enter an exact key and choose **Inspect**. Check its type, expiry and memory. Use **Back to keys** to keep the page. For an editable string, replace the complete text and check the confirmation box before saving. The app uses WATCH, compares the original text and applies SET XX KEEPTTL inside MULTI/EXEC. Verify the value after any connection loss. A change followed by restoration of identical text before WATCH cannot be detected.
4. **Workbench** accepts one read command from the displayed list. Try `TYPE user:record:420000` or `GET user:record:420000`. Separate arguments with spaces. There is no quoting or scripting. GET shows up to 4,096 bytes.
5. In **Growth**, choose **Take sample**, change the workload and sample again. The bars compare current family sizes. The table splits byte growth into count and size effects. Size includes Redis storage overhead. A delta within its margin is weak evidence. The sample occupies the window for about two seconds.

The app writes up to 12 names and ports to `.current/profiles.json` and the two most recent aggregate samples to `.current/<port>.json`. It uses an owner-only creation mask. Family labels may be sensitive. Check that the same server still owns the port before comparing samples. Passwords and ACL users stay in session memory. Disconnect clears the session. Memory, system swap and clipboard history cannot be guaranteed to be erased. Use a trusted Mac and trusted local server. Each operation opens and authenticates a new connection.

## Parity and limits

| Workflow | Native Current | Redis Insight reference |
|---|---|---|
| Profiles | Same file format, loopback, DB 0, optional AUTH. Saved rows fill the form before connect. | Broader server and database management |
| Browse | Cursor, glob, type, exact lookup, TTL and MEMORY USAGE. Added 500-key option. | List and tree. Matched list and metadata requests tested. |
| Inspect | Text or hex string preview, first list and sorted set page, initial hash and set scan, first 20 stream entries | Broader editors and module support |
| Edit | Confirmed UTF-8 string replacement up to 4,096 bytes, no CR or NUL, TTL preserved | More write operations |
| Workbench | Same allowlist of reads | General command execution |
| Analysis | Two bounded random samples, family growth and approximate uncertainty | Point-in-time report, history and recommendations |
| Platform | Single native macOS window, fixed 1060 × 680 content, synchronous I/O | Electron desktop |

The original browser UI and its HTTP endpoint are retired. The release targets ordinary standalone Redis 7. It omits TLS, cluster discovery, bulk changes and background monitoring. Binary names are skipped. Replies have a roughly 2 MiB limit, 8,192 items per array and bounded nesting. A server may do work before a limit trips. A preview can change between reads. Operation errors are redacted. Slow servers can block the window during the connection and I/O deadlines.

## Verify

```sh
(cd src && blood test --release)
bench/build.sh
bench/setup.sh
node bench/ui.mjs
```

The unit tests need only the product toolchain. The optional lab needs Node, npm, Python 3, Apple command-line tools and free loopback ports 5530 and 36581–36584. Setup verifies the Redis 7.2.7 source archive and Redis Insight 3.12.0 ARM64 disk image, builds Redis, mounts the image read-only and installs Playwright Core under `lab/`. The native control test uses Node and an isolated password-protected Redis on 36584. It stops its own server. This test sets CURRENT_LAB_OFFSCREEN and runs the normal AppKit controls without ordering a window or activating the app. It checks rendered names after scrolling to the bottom and back, refreshed rows, the six key types, protected editing, summaries and reconnects.

[Unit test result](evidence/optimized/tests.txt) · [Native UI test result](evidence/optimized/ui.txt) · [Build and execution audit](evidence/optimized/machine.txt) · [Evidence verification](evidence/optimized/verification.txt)

## When a headless run is useful

Scheduled growth snapshots, CI checks on disposable data and before/after comparisons do not need the GUI. The separate Blood lab executable already calls the same sampler and comparison functions without importing AppKit. It is restricted to the verified disposable fixture. While that fixture is running, two invocations of the following command with different output names can bracket a workload.

```sh
id=$(cat lab/runid)
bin/lab sample "$id" > lab/first.json
# After the workload
bin/lab sample "$id" > lab/second.json
bin/lab diff "$id" lab/first.json lab/second.json
```

These commands retain summary statistics. They do not store sampled values. They have the same cost on Redis as the GUI sampler. The desktop still provides browsing, value inspection and confirmed edits. The lab tool is not a general connection manager or a background service.

## Repeat the comparison

**Use an unattended desktop for this step.** Both clients activate windows in the measured comparison. The official Electron release requests focus again on reload. The four pairs include four launches and reloads of Redis Insight. Unit tests, the offscreen control suite, headless samples and offline reporting can all run without switching desktops.

Use the dedicated lab profile only. The desktop launcher acknowledges the [upstream SSPL](https://github.com/RedisInsight/RedisInsight/blob/3.12.0/LICENSE) for this authorized profile. It disables Keytar and uses a mock Chromium keychain. Never reset the system Keychain. The original runs from its own mount. See [isolation details](DECISIONS.md).

1. Complete setup and the UI test. Start `bench/fixture.sh` in another terminal. The fixture checks the ports, verifies its PID and writes a random Redis run ID. Keep that terminal open.
2. Run the commands below from this directory. Use fresh result directories. Both profiles should be warm before recording. For a completely new lab only, an optional preliminary pair is `bin/lab trials "$id" lab/preflight 1 2 1` after seeding. That pair requires an additional desktop launch. The last step changes the lab data. Always reseed a fresh fixture before another full comparison.

```sh
id=$(cat lab/runid)
python3 bench/lock.py bin/lab seed "$id"
python3 bench/lock.py sh -ec '
  bench/compare.sh lab/repeat 4
  bench/growth.sh lab/repeat-growth
  bin/lab score lab/repeat-growth
'
```

3. Use `bin/lab report lab/repeat 4` and `bin/lab account lab/repeat 4` for offline regeneration. The trace files and screen-level reports are described in [MEMORY.md](MEMORY.md). An optional additional foreground diagnostic is `python3 bench/lock.py node bench/breakdown.mjs current` after the growth test. It writes footprint snapshots under `lab/`.
4. Stop only this fixture with Ctrl-C in its terminal. Detach its image with `hdiutil detach "$PWD/lab/volume"`.

The harness validates the run ID and fixed port. Its seed and growth commands also check key counts. Never use an existing database for the benchmark.

## Release verification

The clean build passed nine release tests. Offline replay reproduced the [metrics](evidence/optimized/final/metrics.csv) and the memory reports. All nine product source hashes and all 14 file-backed Mach-O sections matched the measured app. The file hash changed with the executable headers and signature. The [desktop test](evidence/optimized/ui.txt) is from the original study.

The public benchmark logs use generic local paths and host names. The timing and memory samples are unchanged.
