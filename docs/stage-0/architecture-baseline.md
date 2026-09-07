# Architecture Baseline — Actual Current State

- Baseline recorded: 2026-08-27 (runtime evidence: 2026-08-24; static assessment passes: 2026-08-22/24)
- Inherited checkout: `app/` at commit `1d15368` (baseline tag `upstream-baseline` at `959a350`)
- Companion docs: [inherited-application assessment](inherited-application-assessment.md),
  [baseline verification evidence](baseline-verification-evidence.md),
  [baseline runbook](running-the-baseline.md), [known problems](known-problems.md)

## Scope, method, and status labels

This document describes the inherited system **as verified today**, not as its documentation
intends it to be. Every claim cites the nearest source file or carries a status label:

- **Verified at runtime** — observed during the 2026-08-24 execution pass.
- **Present, unverified** — substantive implementation exists, not exercised at runtime.
- **Partial** — part of the claimed behavior exists; a material part is absent or stubbed.
- **Design only** — the artifact names an intended feature without a usable implementation.

`app/diagram.png` describes the **intended** design (full orchestrated hybrid SOA). It is retained
as a design artifact only; it does not match the verified current state and must not be read as
such. The diagram below is the actual-today baseline.

## Verified end-to-end picture ("actual today")

```text
                          ┌─────────────────┐
        SOAP :8080        │                 │
   Client ───────────────►│ CatalogService  │  WAR on Tomcat 9 / JRE 17 (Docker image)
   getBookDetails         │  (JAX-WS)       │  Hard-coded book response; WS-Security inert
                          └─────────────────┘

                          ┌─────────────────┐   JPA    ┌──────────────────┐
        REST :8081        │                 ├─────────►│  PostgreSQL :5432│
   Client ───────────────►│ OrdersService   │          │  (Docker)        │
   POST/GET /v1/orders    │                 │          │  db: globalbooks_│
                          └───────┬─────────┘          │       orders     │
                                  │ publish            └──────────────────┘
                                  │ exchange "orders", key "order.created" (JSON)
                                  ▼
                          ┌─────────────────┐
                          │  RabbitMQ :5672 │  guest/guest defaults
                          │  mgmt UI :15672 │
                          │  topic exchange "orders"
                          └───┬─────────┬───┘
              queue "orders.payments"   "orders.shipping"
                              ▼         ▼
                    ┌──────────────┐ ┌──────────────┐
                    │ PaymentsSvc  │ │ ShippingSvc  │  println-only listeners (no business
                    │ :8082        │ │ :8083        │  logic, no persistence); GET /health
                    └──────────────┘ └──────────────┘  returns "Service is running"
```

**Not working today and therefore not shown as working:** BPEL/ODE orchestration (port 8084),
any OAuth2 authorization server (port 9000), OAuth2/WS-Security enforcement, a UDDI registry
runtime, payment or shipment business processing, and payment/shipping persistence.

## Component inventory

| Component | Verified role | Interfaces | Port | Runtime / build (verified) | Data | External deps | Status | Nearest sources |
|---|---|---|---|---|---|---|---|---|
| CatalogService | JAX-WS SOAP endpoint returning a hard-coded book | In: SOAP `POST /catalog-service/CatalogService`; WSDL at `?wsdl` | 8080 | WAR (bytecode 1.8 per POM) built with JDK 26; runs `tomcat:9-jre17-temurin` via Dockerfile | None (hard-coded Tolkien/book response; supplied ISBN echoed) | None | **Verified at runtime** (WSDL reachable, live call succeeded with no credentials) | `app/services/catalog-service/pom.xml`, `Dockerfile`, `src/main/java/com/globalbooks/catalog/CatalogServiceImpl.java`, `WEB-INF/sun-jaxws.xml` |
| OrdersService | Spring Boot REST: create/read orders, persist, publish event | In: `POST /v1/orders`, `GET /v1/orders/{id}`. Out: JPA → PostgreSQL; publish exchange `orders`, routing key `order.created` | 8081 | Spring Boot 3.0.0, `<java.version>18</java.version>`; built and run on JDK 25 (2026-08-24) | `orders` table in `globalbooks_orders` (schema via `ddl-auto=update`) | PostgreSQL, RabbitMQ | **Verified at runtime** (create/read/persist/publish observed). No `/health` endpoint | `app/services/orders-service/src/main/resources/application.yml`, `SecurityConfig.java` (`permitAll`), `RabbitMQConfig.java`, order controller/entity |
| PaymentsService | Spring Boot consumer of `orders.payments`; logs message content only | In: RabbitMQ listener; `GET /health` → "Service is running" | 8082 | Spring Boot 3.0.0, Java 18 target; built/run on JDK 25 | None | RabbitMQ | **Verified at runtime for its actual behavior** — no payment logic or persistence exists | `app/services/payments-service/src/main/...` listener, `application.yml` |
| ShippingService | Spring Boot consumer of `orders.shipping`; logs message content only | In: RabbitMQ listener; `GET /health` → "Service is running" | 8083 | Same as PaymentsService | None | RabbitMQ | **Verified at runtime for its actual behavior** — no shipment logic or persistence exists | `app/services/shipping-service/src/main/...` listener, `application.yml` |
| RabbitMQ | Message broker for the order-event fan-out | AMQP; management API/UI | 5672, 15672 | `rabbitmq:3-management` via `app/local-setup/rabbitmq/docker-compose.rabbitmq.yml`; no credentials set → guest/guest defaults | — | — | **Verified at runtime** for the single happy-path flow (exchange/queues observed via mgmt API). No DLX/retry | `app/local-setup/rabbitmq/docker-compose.rabbitmq.yml`; topology declared identically in all three Spring services |
| PostgreSQL | Runtime database for OrdersService only | JDBC | 5432 | `postgres:17` Docker container | 4 databases created by script: `globalbooks_{catalog,orders,payments,shipping}`; only `orders` is used | — | **Verified at runtime** for OrdersService persistence only; other three databases unused | `app/local-setup/database/init-scripts/create-databases.sql` (`sample-data.sql` is a one-line placeholder) |
| Apache ODE / BPEL | Intended `PlaceOrder` orchestrator | Would be SOAP on 8084 | 8084 | Not deployed in this baseline | — | CatalogService (partial), OrdersService (comment only) | **Design only / undeployable as packaged**: OrdersService call is a comment; returns fixed ID `12345`; no `<partnerLinkType>` in any WSDL; broken relative imports; `deploy.xml` not at zip root; `catalogOutput` discarded | `app/bpel/processes/PlaceOrderProcess.bpel`, assessment table note 3 |
| OAuth2 / security | Intended token issuer + resource-server enforcement | Issuer URI `http://localhost:9000` | 9000 | No runnable authorization server exists | — | — | **Design only**: OrdersService `SecurityConfig` has `.anyRequest().permitAll()`; `app/security/oauth2/oauth2-config.yml` is a 4-line placeholder unreferenced by code | `app/services/orders-service/.../SecurityConfig.java`, `application.yml`, `app/security/oauth2/oauth2-config.yml` |
| WS-Security on CatalogService | Intended UsernameToken enforcement | SOAP headers | — | WSS4J 1.6.19 on classpath but inert | — | — | **Design only**: `wss4j.properties` is 0 bytes; no handler/callback/filter/policy attachment anywhere; policy XML unreferenced | `app/services/catalog-service/src/main/webapp/WEB-INF/wss4j.properties`, `app/security/ws-security/security-policy.xml` |
| UDDI registry | Governance/service-directory intent | — | — | No registry runtime | — | — | **Design only**: `app/governance/uddi/registry-entries.xml` is documentation; zero juddi/UDDI client references | `app/governance/uddi/registry-entries.xml` |
| CI/CD, OpenTofu, Lambda | Intended delivery/cloud path | — | — | 3 compile-only workflows; root `.tf` files are one-line comments; Lambda handlers are hello-world stubs outside Maven source roots | — | — | **Placeholder/design only** — do not present as portfolio work | `app/.github/workflows/*.yml`, `app/*.tf`, `app/services/*/lambda/`, assessment |

## Verified runtime/version matrix

Versions actually used in the 2026-08-24 verification pass (these supersede the inherited README
where they conflict — see [verification evidence](baseline-verification-evidence.md#claimed-vs-observed-deltas)):

| Concern | Verified working choice | Inherited README claim |
|---|---|---|
| Catalog WAR build | JDK 26.0.1, Maven 3.9.16 (generated JAX-WS sources are checked in; no `wsimport` needed) | JDK 8 mandatory |
| REST services build + run | JDK 25.0.3 (Spring Boot 3.0.0 sets the floor at Java 17; `java.version` = 18) | OpenJDK 18 |
| Catalog runtime | Docker `tomcat:9-jre17-temurin` (`javax.*` code — Tomcat 9 correct, Tomcat 10 incompatible) | Tomcat 9 *and* 10 mentioned contradictorily |
| PostgreSQL | Docker `postgres:17` | local install 17.5 |
| RabbitMQ | Docker `rabbitmq:3-management` | local install or Docker |
| Docker | 29.7.2 | — |

## Verified end-to-end flows

1. **SOAP catalog lookup** — `getBookDetails` returns the hard-coded book; succeeds with no
   WS-Security credentials (evidence: [verification](baseline-verification-evidence.md#catalogservice-soap)).
2. **Order fan-out** — `POST /v1/orders` → row persisted in `globalbooks_orders.orders` →
   `order.created` event published → both `orders.payments` and `orders.shipping` consumers log the
   payload (evidence: [verification](baseline-verification-evidence.md#ordersservice-rest--persistence--publication)).

## Tracked generated/binary artifacts — recorded decision

Per the Stage 0 guide these must be classified, not silently kept:

| Artifact | Classification | Decision |
|---|---|---|
| `app/com/globalbooks/catalog/generated/*.class` (6 files) | Upstream-committed build output, duplicated by checked-in generated *sources* | Leave untouched as inherited-state evidence. Cleanup is not Stage 0 scope; revisit if a later stage changes the acquisition process (Stage 1) |
| `app/bpel/PlaceOrderProcess.zip` | Upstream-committed build output of a design-only process | Same: retain as upstream evidence; the BPEL disposition itself is a [known problem](known-problems.md) |
| `app/.env` (plaintext local-dev values) | Upstream-committed config template that **no service consumes** (services use hard-coded `application.yml` values: `postgres`/`123`, `guest`/`guest`) | Recorded, not a blocker: all values are local-development defaults matching the upstream public README; nothing real to rotate. Replacing it with `.env.example` plus a real configuration contract is **Stage 1 scope**. Correction to the assessment: at commit `1d15368` the file *does* include the OAuth2 keys — assessment table note 2's "missing keys" remark is superseded |

## Licensing status

At the Stage 0 assessment revision, the `app/` checkout contained **no LICENSE file**, so upstream
redistribution status was undetermined. On 2026-08-31, the upstream owner added an
[MIT license](https://github.com/AchiraNadeeshan/globalbooks-soa/commit/6dd9db70124f81666ad18dc9eca7cf68a5fc987f);
the fork incorporates it at app commit `eddba10`. The root [README](../../README.md) records the
current status and ownership boundary.

## Revision reconciliation (2026-09-07)

The original assessment examined `app/` at commit `1d15368`. Stage 1 pins the fork at
`eddba10` via [scripts/bootstrap-app.sh](../../scripts/bootstrap-app.sh) (repository tag
`stage-0-complete` was also re-pointed onto the reachable Stage 0 closeout commit `4191d2e`).
The `1d15368..eddba10` delta contains no changes to the verified Stage 0 runtime path:

| Delta content | Disposition |
|---|---|
| `LICENSE` (upstream MIT text, fork copyright line) | Adopted; recorded in [README](../../README.md) and [known problems #16](known-problems.md) |
| `services/catalog-service/Dockerfile` (copies a host-built WAR) | Inherited artifact; superseded by portfolio-owned, source-building Dockerfiles in Stage 1 Step 3 |
| `services/payments-service` exercise classes (`Payment`, `PaymentProcessor`, `PaymentStatus`, `PaymentSubmissionRejectedException`) plus four test classes; `spring-boot-starter-test` added to the POM (test scope) | Not wired into any controller or messaging bean — no runtime effect on the verified path; the test dependency matters only for image-build phases in Step 3 |
| `testing/manual/get-book-details.xml`, `.gitignore` edits | Documentation/tooling only |

Full runtime observations remain attached to `1d15368` in this document and
[baseline-verification-evidence.md](baseline-verification-evidence.md); re-verification against
`eddba10` happens when Stage 1 builds and smokes the containerized path.

## Not in this baseline (deferred, by design)

BPEL/ODE deployment, OAuth2 enforcement/provider, WS-Security enforcement, UDDI runtime, CI/CD
functional stages, OpenTofu/Lambda — all classified above and routed to owning stages in
[known-problems.md](known-problems.md). Reproducible one-command startup is explicitly **Stage 1**
scope, per the Stage 0 guide's guardrails.
