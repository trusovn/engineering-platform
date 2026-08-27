# GlobalBooks Local Performance Experiment

- Status: repeatable baseline and first load step complete; stepped-load experiment continuing
- Updated: 2026-08-25
- Scope: local Performance QA exercise, not a production capacity assessment

## Question

Can the inherited order-creation path sustain a small, fixed local arrival rate repeatably while
preserving its observable HTTP contract, database writes, and drained RabbitMQ queues?

The exercised path is `POST /v1/orders` through OrdersService, PostgreSQL, RabbitMQ, and the two
inherited consumers. The consumers log events; this experiment does not claim implemented payment
or shipping processing.

## Environment

| Component | Recorded state |
| --- | --- |
| Host | Apple M4 Pro, 14 physical/logical CPUs, 48 GiB RAM, macOS 26.5.2 build 25F84, ARM64 |
| Docker | Docker Desktop 4.87.0; Engine 29.7.2; Linux/ARM64 VM with 14 CPUs and about 7.75 GiB RAM |
| SUT source | Clean `app/` checkout at `1d15368e2cd2edb78d7a84c7a52910e4061a35bb` |
| Orders, Payments, Shipping | Host processes running Microsoft OpenJDK 25.0.3 LTS |
| CatalogService | `globalbooks/catalog-service:1.0.0`, Eclipse Temurin OpenJDK 17.0.20+8 |
| PostgreSQL | 17.11, Debian ARM64 container |
| RabbitMQ | 3.13.7 management image, ARM64 container |
| Load generator | k6 2.2.0, `linux/arm64`, pinned image digest `sha256:5221b620a4f874faff6e32ba597aa667c058391fe4898b1c6f6377f062c6cdec` |

The k6 container reached the host OrdersService through `host.docker.internal`. This adds Docker
Desktop networking to the measured request path.

## Workload and oracles

The measured baseline used [`orders-load.js`](../tests/performance/orders-load.js) with:

- a constant arrival rate of 5 iterations/s for 30 seconds;
- 10 preallocated VUs and a maximum of 50;
- one synthetic order per iteration with a unique run identifier;
- four response checks: HTTP 200, integer order ID, unchanged ISBN, and unchanged quantity;
- functional thresholds requiring all checks to pass, no HTTP failures, and no dropped
  iterations; and
- summary statistics for average, minimum, median, maximum, p90, p95, and p99 latency.

These thresholds are correctness gates, not a latency SLA. The earlier
[`orders-smoke.js`](../tests/performance/orders-smoke.js) check passed, then deliberately failed
when its expected status was changed from 200 to 201. The correct assertion was restored before
the baseline runs.

## Baseline results

| Trial | Requests | Requests/s | Average | Median | p90 | p95 | p99 | Maximum | Failed | Dropped |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `baseline-20260825-1` | 151 | 5.032 | 11.46 ms | 11.95 ms | 13.83 ms | 14.17 ms | 15.57 ms | 15.70 ms | 0 | 0 |
| `baseline-20260825-2` | 151 | 5.032 | 10.44 ms | 10.87 ms | 12.35 ms | 12.78 ms | 13.48 ms | 14.20 ms | 0 | 0 |
| `baseline-20260825-3` | 150 | 5.000 | 9.83 ms | 10.45 ms | 12.45 ms | 12.76 ms | 13.32 ms | 13.75 ms | 0 | 0 |

The two 151-request results reflect the generator's achieved arrival scheduling at the duration
boundary. Reconciliation used achieved request counts rather than assuming exactly 150 requests.

## Persistence and queue reconciliation

The database contained 23 rows before the measured baseline and 475 afterward. The 452-row
increase equals the 151, 151, and 150 successful requests from the three trials. Each run's
identifier matched its expected row count and a contiguous ID range:

| Trial | Matching rows | ID range |
| --- | ---: | --- |
| `baseline-20260825-1` | 151 | 24-174 |
| `baseline-20260825-2` | 151 | 175-325 |
| `baseline-20260825-3` | 150 | 326-475 |

After every trial, both `orders.payments` and `orders.shipping` reported one consumer, zero ready
messages, and zero unacknowledged messages.

## Interpretation

### Observations

- All three trials sustained the requested local arrival rate without HTTP failures or dropped
  iterations.
- Median latency ranged from 10.45 to 11.95 ms; p95 ranged from 12.76 to 14.17 ms.
- Latency decreased across the short sequence while throughput and workload settings stayed
  stable.
- Successful HTTP responses and traceable PostgreSQL rows agreed exactly.
- No RabbitMQ backlog remained after any trial.

### Inferences

- Five orders/s is below an obvious limit in this local environment.
- The downward latency trend may reflect a warmer JVM, database, or host state, but no concurrent
  resource evidence identifies its cause.
- Drained queues show that no backlog remained at inspection time. Queue depth alone does not
  prove that every expected event was published or that consumers performed business processing.

### Limitations

- Three 30-second local trials are useful for a practice baseline but are not statistically
  strong or production-representative.
- The database grew during the experiment, so trial starting states were comparable but not
  identical.
- CPU, memory, process, database activity, and broker rates were not captured concurrently with
  these baseline runs.
- The SUT, dependencies, and load generator share one laptop and Docker Desktop networking.
- Raw k6 result files were not retained; this document records the terminal summaries and
  reconciliation queries.
- No product latency requirement or production workload model was available.

## First stepped-load result

The first load step used the same request and response oracles at a constant arrival rate of 25
iterations/s for 60 seconds, with 10 preallocated VUs and a maximum of 50. Run
`step-25-20260825-1` completed 1,501 requests at 25.013 requests/s. All 6,004 checks passed, with
zero HTTP failures, dropped iterations, or interrupted iterations.

| Requests | Requests/s | Average | Median | p90 | p95 | p99 | Maximum | Failed | Dropped |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,501 | 25.013 | 6.60 ms | 6.72 ms | 8.76 ms | 9.27 ms | 10.67 ms | 14.98 ms | 0 | 0 |

PostgreSQL contained 475 rows before the step and 1,976 afterward. The 1,501 rows tagged with the
run identifier occupied IDs 476 through 1,976, exactly matching the achieved request count.
`pg_stat_database.tup_inserted` also increased by 1,501 during the sampled load window, while
`numbackends` remained 11.

Both RabbitMQ queues had one consumer and zero ready or unacknowledged messages at each roughly
20-second observation during the load and after it. The sampling interval leaves open the
possibility of short-lived backlog between observations.

During the correlated load window, OrdersService averaged 8.05% CPU and peaked at 21.9%.
PaymentsService and ShippingService each averaged less than 1% CPU and peaked at 3.0%.
PostgreSQL and RabbitMQ showed low container CPU and stable memory. Host samples retained 82-85%
CPU idle, about 3.3-4.1 GiB unused memory, and no interval swap-ins or swap-outs. The transient k6
container was not included in these container samples.

These observations show substantial headroom at 25 orders/s in this lab. They do not establish a
capacity limit or bottleneck. OrdersService is the leading component to watch as demand rises,
but its relative CPU use is only a hypothesis about future pressure, not bottleneck evidence.

## Second stepped-load result

Run `step-100-20260825-1` used:

- constant arrival rate of 100 iterations/s for 60 seconds;
- the same order shape, response checks, and functional thresholds;
- 20 preallocated VUs and a maximum of 100;
- a unique traceable run identifier; and
- a named k6 container included in resource monitoring.

The run completed 6,001 requests at 100.007 requests/s. All 24,004 checks passed, with zero HTTP
failures, dropped iterations, or interrupted iterations.

| Requests | Requests/s | Average | Median | p90 | p95 | p99 | Maximum | Failed | Dropped |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 6,001 | 100.007 | 3.00 ms | 2.90 ms | 4.23 ms | 4.59 ms | 5.58 ms | 16.34 ms | 0 | 0 |

PostgreSQL contained 1,976 rows before the step and 7,977 afterward. The 6,001 distinct rows
tagged with the run identifier occupied IDs 1,977 through 7,977, exactly matching the achieved
request count. `pg_stat_database.tup_inserted` also increased from 2,016 to 8,017, while
`numbackends` remained 11.

The named k6 container appeared throughout the observed load window. It averaged 9.28% container
CPU, peaked at 11.31%, and used about 20-26 MiB of memory. OrdersService averaged 16.56% CPU and
peaked at 37.9% in host-process samples. PostgreSQL averaged 3.59% container CPU and peaked at
4.46%; RabbitMQ averaged 9.10% and peaked at 11.28%. PaymentsService and ShippingService each
averaged less than 5% host-process CPU. Host observations retained 78.94-82.86% CPU idle during
the load and showed no interval swap activity.

Every roughly 20-second RabbitMQ observation reported one consumer and zero ready or
unacknowledged messages on each queue, including a post-run observation. Short-lived backlog
between observations remains possible.

The 100 orders/s demand was achieved without correctness failures, queue buildup at the sample
points, or resource saturation. This is stronger headroom evidence, not a capacity result.
Latency was lower than at 25 orders/s, but the capture does not identify a cause; warm state and
short-run variance remain plausible alternatives.

## Third stepped-load result

Run `step-250-20260825-1` used:

- constant arrival rate of 250 iterations/s for 60 seconds;
- the same order shape, response checks, and functional thresholds;
- 50 preallocated VUs and a maximum of 200;
- run identifier `step-250-20260825-1`; and
- named k6 container `globalbooks-k6-step-250` included in resource monitoring.

The run completed 15,001 requests at 250.000 requests/s. All 60,004 checks passed, with zero HTTP
failures, dropped iterations, or interrupted iterations.

| Requests | Requests/s | Average | Median | p90 | p95 | p99 | Maximum | Failed | Dropped |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 15,001 | 250.000 | 1.34 ms | 1.32 ms | 1.75 ms | 1.91 ms | 2.52 ms | 11.97 ms | 0 | 0 |

PostgreSQL contained 7,977 rows before the step and 22,978 afterward. The 15,001 distinct rows
tagged with the run identifier occupied IDs 7,978 through 22,978, exactly matching the achieved
request count. `pg_stat_database.tup_inserted` also increased by 15,001, while `numbackends`
remained 11.

During the observed load window, OrdersService averaged 11.99% CPU and peaked at 19.9% in
host-process samples. PostgreSQL averaged 2.98% container CPU and peaked at 3.66%; RabbitMQ
averaged 8.83% and peaked at 10.61%; and k6 averaged 10.49% and peaked at 13.78%, using about
26-35 MiB of memory. Host observations retained 76.64-81.44% CPU idle and showed no interval
swap activity.

Each RabbitMQ queue briefly showed one unacknowledged message and then returned to zero. This is
evidence of transient in-flight consumption, not accumulating backlog.

## Stepped-load conclusion

Across 25, 100, and 250 orders/s, achieved throughput tracked the requested arrival rate, all
functional gates passed, no iterations were dropped, database reconciliation was exact, and no
persistent RabbitMQ backlog was observed. The local system therefore showed a meaningful
headroom trend through 250 orders/s, but no capacity limit or bottleneck was established.

Median latency decreased as the arrival rate increased. The experiment does not establish why;
warm runtime state, short-run variance, and measurement effects remain plausible. The sampled
process CPU values also did not scale monotonically, so they should not be treated as a demand
model.

The strongest next experiment is a controlled repeat designed around one specific hypothesis,
such as warm-state effects, with time-segmented latency evidence. A higher arbitrary arrival
rate is lower priority because it would add persistent data without resolving the main
uncertainty.

Stop the run if unexpected HTTP or check failures or dropped iterations persist, a service exits
or becomes unreachable, swapping or memory pressure threatens host stability, or sustained host
saturation risks unrelated work. A latency increase or transient RabbitMQ backlog is useful
evidence and is not by itself a stop condition. No latency SLA is imposed.

No component is identified as a bottleneck from latency or relative CPU alone.
