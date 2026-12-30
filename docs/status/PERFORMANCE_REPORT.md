# Peel performance report

Local run on macOS arm64, 30 December 2026. Tested commit `7c8aaf5c28160dade7e0228fe3ef06435c566785`.

React recording and extension runtime performance. Keep the packaged Chrome size within the existing 8 MiB limit.

The isolated profiler captured 200 synthetic 100-component commits. Capture p50 was 0.0367 ms and p95 was 0.0681 ms. Aggregate analysis took 16.94 ms. The Chrome directory measured 3,828 KiB against the 8,192 KiB budget.

## Repeat and extend

Run `scripts/verify-release.sh performance` from a clean checkout. Archive the machine details and raw output. Repeat three times on an otherwise idle host using the same inputs and a known good revision. These local measurements include shared-machine effects. They do not establish production capacity.

## Sustained workload still required

Cycle all tools on separate tabs, reconnect the editor host and import exported React profiles under sustained updates. Count active listeners, retained nodes, dropped commits and frame stalls. Stop All must remove overlays and leave unrelated tabs intact.

Use disposable data. Record a cold baseline, warm up for five minutes and run for 60 minutes at the expected peak rate. Then ramp to twice that rate in a controlled environment and drain. Capture throughput, error counts, p50, p95 and p99 latency, CPU, memory and queue depth where applicable every minute. Compare steady state and recovery with the baseline. Stop on an integrity failure, growing backlog that fails to drain or a breached service objective. Record the workload, threshold, decision and raw trace for each supported platform.

[Release checklist](RELEASE_CHECKLIST.md) · [Production readiness](PRODUCTION_READINESS.md)
