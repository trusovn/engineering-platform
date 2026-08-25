# GlobalBooks Local Performance Experiment

- Status: repeatable baseline complete; stepped-load experiment pending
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

## Next experiment

Increase the arrival rate in documented steps while observing host and service processes,
container resource use, PostgreSQL activity, and RabbitMQ queue state. Stop if the host becomes
unstable, failures obscure diagnosis, or the local lab affects unrelated work. A limit or trend
must be described from correlated evidence rather than latency alone.
