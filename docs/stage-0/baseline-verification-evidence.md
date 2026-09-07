# Stage 0 Baseline Verification Evidence (public)

- Verified: 2026-08-24, single session (~16:05–16:08 +01:00), macOS arm64.
- Inherited checkout: `app/` at commit `1d15368`.
- Revision reconciliation (2026-09-07): Stage 1 pins the fork at `eddba10`. The delta
  `1d15368..eddba10` adds only the upstream MIT license, a host-WAR-based catalog Dockerfile
  (superseded by portfolio Dockerfiles), non-runtime-wired payments exercise classes with
  test-scoped dependencies, and a manual SOAP request example. All runtime observations below
  were made at `1d15368`; re-verification against the pinned revision is part of Stage 1
  (Steps 3 and 6).
- The procedure is now maintained as [running-the-baseline.md](running-the-baseline.md); this file
  preserves the originally recorded evidence and observations. Full internal log, including
  reproduce/teardown commentary, remains in `docs-internal/stage-0-baseline-verification.md`.

## Environment used vs. inherited README

| Concern | README claim | Actually used | Reason |
|---|---|---|---|
| Catalog build JDK | JDK 8 only (`wsimport`) | OpenJDK 26.0.1 | Generated JAX-WS sources are checked in; no `wsimport` run needed. `mvn clean package` (source/target 1.8) compiled clean |
| REST build/run JDK | OpenJDK 18 | OpenJDK 25.0.3 | `spring-boot-starter-parent` 3.0.0 requires Java 17+; JDK 25 compiled `release 18` bytecode without error |
| Catalog runtime | Local Tomcat 9 or 10 | Docker `tomcat:9-jre17-temurin` (checked-in Dockerfile) | Avoids host Tomcat install; Tomcat 9 (not 10) matches the `javax.*` code |
| PostgreSQL | Local 17.5 install | Docker `postgres:17` | No `psql` on host; env set to match hard-coded `spring.datasource` values |
| RabbitMQ | Local or Docker | Docker `rabbitmq:3-management` via `app/local-setup/rabbitmq/docker-compose.rabbitmq.yml` | No credentials in the compose file → guest/guest defaults match the services' hard-coded values |

Tool versions observed: Maven 3.9.16, Docker 29.7.2. Host JDKs present: 25.0.3, 26.0.1 only.

## CatalogService (SOAP) <a id="catalogservice-soap"></a>

Previously "Present, unverified" → **Verified at runtime.**

- WSDL reachable: `curl http://localhost:8080/catalog-service/CatalogService?wsdl` returned a
  JAX-WS RI 2.3.3 `<definitions>` document for `CatalogServiceImplService`.
- Live `getBookDetails` call (no UsernameToken or auth header) returned:

  ```xml
  <ns2:getBookDetailsResponse xmlns:ns2="http://catalog.globalbooks.com/">
    <book><isbn>1234567890</isbn><title>The Lord of the Rings</title>
    <author>J.R.R. Tolkien</author><price>25.99</price></book>
  </ns2:getBookDetailsResponse>
  ```

- Confirms: hard-coded Tolkien book; supplied ISBN echoed back; **WS-Security is inert**.

## OrdersService REST + persistence + publication <a id="ordersservice-rest--persistence--publication"></a>

Previously "Present, unverified" → **Verified at runtime.**

- `POST /v1/orders` (`{"customerId":"cust-1","isbn":"1234567890","quantity":2}`) → `HTTP 200`
  `{"id":1,"isbn":"1234567890","quantity":2}`. No `Authorization` header — the assessment's
  `permitAll()` finding holds; the `issuer-uri` at localhost:9000 was never contacted.
- Read round-trip: `GET /v1/orders/1` → same body, `HTTP 200`.
- Persistence observed in PostgreSQL:

  ```text
   id |    isbn    | quantity
  ----+------------+----------
    1 | 1234567890 |        2
  ```

- RabbitMQ topology via management API: exchange `orders` (topic); queues `orders.payments`,
  `orders.shipping` — declared by the services at startup.

## PaymentsService & ShippingService consumers

Previously "Partial" → **Verified for their actual behavior.**

- `GET :8082/health` and `GET :8083/health` → `Service is running`.
- After the single order POST, each consumer log contained exactly one line:

  ```text
  Received <{"id":1,"isbn":"1234567890","quantity":2}>
  ```

- Resolves the assessment's open serialization question for the happy path: OrdersService
  publishes JSON via `Jackson2JsonMessageConverter`; both listeners consume `String` with the
  default converter and receive the raw text. Delivery works, but the consumer contract is untyped
  and fragile — a non-String DTO would fail without a matching converter. No payment/shipment
  business action occurs; only the log line.

## Claimed-vs-observed deltas <a id="claimed-vs-observed-deltas"></a> (recorded so future passes don't re-derive them)

1. **README §7.1 (JDK 8 mandatory) is stale for building the WAR**: generated sources are checked
   in. JDK 8 is only needed to regenerate them.
2. **README §1 (OpenJDK 18) is not the only REST option**; JDK 25 worked. The Tomcat 9-vs-10
   contradiction resolves in favor of Tomcat 9 (`javax.*` artifacts).
3. **The tracked `app/.env` is not consumed by any service** — connectivity comes from hard-coded
   `application.yml` values. Any future safe configuration contract must replace those; the compose
   file must then set RabbitMQ credentials to match, or document the defaults as the contract.
4. **OrdersService has no `/health` endpoint** (only Payments/Shipping do). Liveness was confirmed
   by the successful POST/GET and the `Started OrdersApplication` log line.

## Status after the verification pass

| Component | Assessment status | After this evidence |
|---|---|---|
| CatalogService | Present, unverified | **Verified at runtime** |
| OrdersService REST + persistence + publish | Present, unverified | **Verified at runtime** |
| PaymentsService consumer | Partial | **Verified for its actual behavior**; still no payment logic |
| ShippingService consumer | Partial | **Verified for its actual behavior**; still no shipping logic |
| RabbitMQ integration | Partial | **Verified for the single happy-path flow**; DLX/retry/consumer-assertion gaps remain |
| PostgreSQL backing | Partial | **Verified for OrdersService only**; other three databases created but unused |

Not exercised (unchanged, per the Stage 0 disposition): BPEL/ODE deployment, OAuth2 authorization
server, WS-Security enforcement, UDDI, CI/CD deployment steps, OpenTofu/Lambda.

## Second-pass status

The Stage 0 checklist requires a second run from a stopped environment using only the written
procedure. **Completed 2026-08-31** by the repository owner, following
[running-the-baseline.md](running-the-baseline.md) end-to-end from a stopped environment.

Findings from the second pass:

- One runbook defect found and fixed: zsh aborts the WSDL check on the unquoted `?` glob
  (`no matches found`) before curl runs — a shell-quoting issue, not a service failure. The
  command is now quoted in the runbook.
- The pass completed with no further deviations reported.
