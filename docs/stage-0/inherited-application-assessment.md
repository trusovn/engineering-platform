# Inherited Application Current-State Assessment

- Assessed: 2026-08-22
- Application checkout: `app/` at commit `1d15368`
- Claim sources: `app/README.md` and `app/GEMINI.md`

## Purpose and limits

This document compares the inherited application's claims with the implementation currently
visible in the ignored `app/` checkout. It distinguishes substantive implementation from
scaffolding, placeholders, and design intent.

This is a static assessment. No service was built, started, or exercised during this pass.
Therefore, **present** means that substantive source or configuration exists; it does not mean
that the behavior has been demonstrated at runtime. Paths beginning with `app/` refer to the
local ignored checkout and will not resolve in a clone of this portfolio repository by itself.

Status terms:

- **Present, unverified** — substantive implementation exists, but no current execution
  evidence was reviewed.
- **Partial** — part of the claimed behavior exists, with a material part absent or reduced to
  a stub.
- **Placeholder/design only** — the artifact names an intended feature but does not provide a
  usable implementation.
- **Missing** — no implementation evidence was found in the checkout.

## Verification pass (2026-08-24)

Each claim below was checked against the `app/` checkout at commit `1d15368` in a read-only
pass on 2026-08-24. Verdicts: **TRUE** = claim matches the evidence; **TRUE (refined)** =
claim is correct in substance but a detail is corrected; **MISSED** = the original claim
omitted a material fact found during verification. Verdicts and comments appear in the
"Verified" column of the table and in the notes beneath it.

## Executive finding

The checkout contains a plausible small baseline, but not the complete hybrid SOA described by
the README. The strongest implementation path is:

```text
Client -> OrdersService -> PostgreSQL
                         -> RabbitMQ -> PaymentsService log listener
                                     -> ShippingService log listener
```

CatalogService is a separate SOAP endpoint returning hard-coded book data. The checked-in BPEL
process attempts to call CatalogService, but it does not call OrdersService and returns a fixed
order ID. No demonstrated implementation connects the SOAP, REST, persistence, messaging, and
BPEL pieces into the complete order workflow claimed by the documentation.

## Claim-by-claim assessment

| Claimed capability | What is actually present | Status | Material gap or caveat | Verified (2026-08-24) |
|---|---|---|---|---|
| SOAP `CatalogService` | A WSDL, generated Java contract classes, a JAX-WS endpoint, servlet configuration, and WAR packaging exist under `app/services/catalog-service/`. `CatalogServiceImpl` returns a book object. | Present, unverified | The response is hard-coded apart from the supplied ISBN. There is no catalog database access, input validation, or automated test. Runtime deployment and WSDL reachability have not been demonstrated in this assessment. | **TRUE.** Confirmed: `catalog.wsdl`, 7 generated JAX-WS classes, `CatalogServiceImpl` (hard-codes "The Lord of the Rings"/Tolkien/25.99, echoes ISBN), `web.xml`+`sun-jaxws.xml`, WAR packaging. No `src/test`, no persistence deps, no validation. See table note 1. |
| REST `OrdersService` | `POST /v1/orders` and `GET /v1/orders/{id}` are backed by Spring Data JPA. A created order is saved and published to RabbitMQ with routing key `order.created`. | Present, unverified | There are no source tests, validation rules, explicit failure handling, migrations, or repeatable seed data. Configuration contains machine-local values rather than consuming the README's `.env` contract. | **TRUE (refined).** Confirmed endpoints, save-then-publish (`rabbitTemplate.convertAndSend("orders","order.created",newOrder)`), no tests/validation/migrations. Refinements: (a) topology is declared identically in all three Spring services plus an orphan `app/integration/messaging/RabbitMQConfig.java` and two JSON files — not just OrdersService; (b) an `app/.env` file does exist and is tracked (see note 2), so the gap is non-consumption of the contract, not absence of the file. |
| `PaymentsService` | A Spring Boot application exposes `GET /health` and listens to `orders.payments`. | Partial | The listener only prints the received message. There is no payment domain logic, API for processing payments, persistence, status event, idempotency, or error handling. Calling this a payment-processing service overstates the implementation. | **TRUE.** Confirmed: health endpoint returns `"Service is running"`; `@RabbitListener(queues="orders.payments")` body is a single `System.out.println`. Only web+amqp deps. **MISSED detail:** listener consumes `String` while OrdersService publishes JSON `Order` — a latent deserialization-type mismatch (only the publisher side configures `Jackson2JsonMessageConverter`). |
| `ShippingService` | A Spring Boot application exposes `GET /health` and listens to `orders.shipping`. | Partial | The listener only prints the received message. There is no shipment domain logic, persistence, tracking, status event, idempotency, or error handling. | **TRUE.** Same shape as PaymentsService (`orders.shipping` queue, println-only listener, port 8083). Same **MISSED** String-vs-JSON consumer mismatch applies. |
| RabbitMQ integration | A local RabbitMQ Compose file exists. Each Spring service declares the `orders` topic exchange, both queues, and bindings for `order.created`; OrdersService publishes an event. | Partial | No runtime flow has been captured. There is no dead-letter configuration despite the implementation plan, no retry or failure policy, and no automated consumer assertion. Publisher/consumer message conversion compatibility also remains unverified. | **TRUE (refined).** All sub-claims confirmed: 8-line compose (`rabbitmq:3-management`, no DLX/env), topology ×3 services + orphan config, no DLX anywhere, no consumer assertion. Refinement: the DLQ rhetoric lives in `app/task_completion.md`/`GEMINI.md`/viva docs, not a single formal "implementation plan". JSON definitions are at `app/integration/rabbitmq/config/{exchanges,queues}.json` (queues have empty `"arguments"`). |
| PostgreSQL-backed services | SQL creates four named databases. OrdersService has a JPA entity and repository for `globalbooks_orders`. | Partial | CatalogService is hard-coded; PaymentsService and ShippingService have no database dependencies or persistence code. `sample-data.sql` is a placeholder. Four databases are claimed, but only one has application persistence code. | **TRUE (refined).** Confirmed, but the four database names are `globalbooks_catalog`, `globalbooks_orders`, `globalbooks_payments`, `globalbooks_shipping` (namespaced, not the bare `catalog`/`orders`/`payments`/`shipping`). `sample-data.sql` is exactly one comment line. |
| Apache ODE/BPEL `PlaceOrder` orchestration | A process, WSDL, deployment descriptor, ZIP archive, and two scenario-shaped XML files exist. The process contains an invocation of CatalogService. | Placeholder/design only | The process explicitly leaves the OrdersService invocation as a comment and returns fixed order ID `12345`. Its referenced partner-link types are not defined in the checked-in WSDLs. Its relative imports do not match the paths packaged in `PlaceOrderProcess.zip`. Deployability has not been established. | **TRUE (refined; understates the breakage).** All confirmed: line-37 comment `<!-- Add logic to invoke OrdersService (REST) here -->`; literal `'12345'` assigned; no `<partnerLinkType>` in any WSDL. Stronger: (a) the `./wsdl/PlaceOrderService.wsdl` import is wrong relative to BOTH the zip and the checkout (only the catalog.wsdl import resolves, and only against the checkout); (b) `deploy.xml` is at `deploy/` not zip root (non-standard for ODE); (c) the fetched `catalogOutput` is never read. See note 3. |
| WS-Security on CatalogService | The catalog POM includes WSS4J, a standalone UsernameToken policy exists, and the SoapUI asset contains a UsernameToken. | Placeholder/design only | `wss4j.properties` is empty, and no handler, callback, servlet filter, policy attachment, or endpoint configuration was found that enforces authentication. The endpoint implementation itself has no security wiring. | **TRUE (refined).** All enforcement-absence claims confirmed (no handler/callback/filter/policy attachment anywhere; no `@HandlerChain`; no security elements in `web.xml`/`sun-jaxws.xml`; inherited `task_completion.md` itself admits the properties file is empty). **Location correction:** `wss4j.properties` (0-byte) is at `app/services/catalog-service/src/main/webapp/WEB-INF/`, not under `app/security/`; `app/security/ws-security/` holds only `security-policy.xml`. See note 4. |
| OAuth2 for REST services | OrdersService includes the resource-server dependency and an issuer URI in `application.yml`; a separate three-line client configuration file names a token URL. | Placeholder/design only | `SecurityConfig` permits every request. No authorization-server application exists, and PaymentsService and ShippingService have no Spring Security dependency. The README's bearer-token narrative does not match current enforcement. | **TRUE.** Confirmed: `spring-boot-starter-oauth2-resource-server` + issuer `http://localhost:9000` in OrdersService; `SecurityConfig` has `.anyRequest().permitAll()` (CSRF also disabled); Payments/Shipping have no security dependency. The client file is `app/security/oauth2/oauth2-config.yml` (4 lines, token URI `http://localhost:9000/oauth2/token`, secret placeholder `your-secret`, unreferenced by code). |
| Automated SOAP testing | A SoapUI project and a standalone SOAP request exist. | Placeholder/design only | No SoapUI Maven/headless runner or assertions exist. The project XML is not well-formed (`is  "request-response"`) and points CatalogService at port `8084`, while the WSDL and deployment narrative use `8080`. | **TRUE.** Malformed XML confirmed empirically — `xml.dom.minidom` fails to parse at line 4 col 41 (`is  "request-response"`). Port 8084 confirmed in the project; 8080 in the WSDL, README, `.env`, UDDI XML, docs, and Dockerfile EXPOSE. No runner/assertions. |
| Automated REST testing | Three Postman collections exist. Orders has create/get requests; Payments and Shipping have health requests. | Partial | The collections contain no pass/fail assertions. The Orders script only stores an ID. Nothing executes the collections in CI, verifies persistence, or proves RabbitMQ delivery. Payments and Shipping collections do not process payments or shipments. | **TRUE.** All confirmed: 3 collections, exact request shapes, only script is `pm.environment.set("order_id",...)`, zero `pm.test`/`pm.expect` anywhere, no `newman`/CI reference. |
| BPEL and integration testing | Two XML files describe a success response and an invalid-ISBN fault. | Placeholder/design only | No runner or executable test framework was found. CatalogService returns a book for every ISBN, and the BPEL process defines no invalid-ISBN fault path, so the error scenario is not backed by implementation. | **TRUE.** Confirmed: ad-hoc `<testScenario>`/`<expectedFault>` vocabulary mirrored in docs; no parser/executor. `InvalidISBNFault` is unproducible at two levels — no `<faultHandlers>`/`<catch>`/`<throw>` in the BPEL and no fault in either WSDL, AND CatalogService returns the same hard-coded book for `INVALID_ISBN`. |
| Local setup automation | RabbitMQ Compose and a database-creation script are usable starting points. A Python script packages BPEL files. | Partial | The REST and SOAP deployment scripts contain only comments. Tomcat and ODE configuration files are placeholders. The BPEL builder contains a hard-coded Windows project path. Setup is not reproducible from the checked-in scripts. | **TRUE.** Confirmed: `deploy-soap.sh`/`deploy-rest.sh` are shebang+comment only; `tomcat/server.xml` and `deployment-config.xml` are single-comment placeholders; `build-bpel.py` line 4 has `D:\PROJECTS\Java\globalbooks-soa\bpel`. |
| CI/CD | Two push workflows attempt Maven builds for SOAP and REST services. A main-branch workflow also builds them. | Partial | There are no test stages because no source tests exist. Both deployment steps only print placeholder messages. No runtime dependencies, integration checks, reports, artifacts, or release process are configured. Current workflow execution has not been verified. | **TRUE.** Confirmed: `ci-soap.yml` (`on:[push]`, JDK 8, catalog `clean install`), `ci-rest.yml` (`on:[push]`, JDK 18, three REST services), `deploy.yml` (`push` to `main`, two jobs whose deploy steps echo "(manual step for local setup)"). No test/deploy steps; no CI reference to Postman/SoapUI/BPEL artifacts. |
| OpenTofu/AWS | Several `.tf` files name example AWS resources, and three Lambda handler source files return hello messages. | Placeholder/design only | Root OpenTofu files are comments and do not wire modules. Examples contain hard-coded sample values and unresolved dependencies. Lambda sources sit outside the Maven source roots, their POMs lack Lambda dependencies, and no package/deploy flow builds them. | **TRUE (refined).** All confirmed: three root `.tf` are 1-line comments, no `module` block anywhere, hard-coded `foo`/`foobar`/`mydb`/`ami-0abc…`/`guest` values, three lambda handlers under `<service>/lambda/` (not `src/main/java`) returning "Hello from … Lambda!", no `aws-lambda-java-*` deps, no shade/package/`lambda.zip` anywhere. Refinement: intra-module references are self-contained; the "unresolved" part is the missing root wiring, missing `provider "aws"`, and missing `lambda.zip` artifact. |
| UDDI governance | A registry-entry XML document describes the four services. | Design only | No UDDI registry runtime, import step, discovery client, or verification exists. The XML is documentation, not an operating service registry. | **TRUE.** Confirmed: `app/governance/uddi/registry-entries.xml` describes all four services (duplicated verbatim in `task_completion.md`); zero references to `juddi`/UDDI client/registrar/runtime anywhere. |
| Architecture and API documentation | Architecture, API, deployment, governance, report, and viva documents exist. | Present as documentation | These files mostly describe intended behavior. Their existence is not evidence that integrations, security, deployment, or cloud resources work. Several claims conflict with implementation or with other documentation. | **TRUE.** Spot-checks confirm conflicts: `documentation/api/catalog-soap-api.md` claims WS-Security is enforced (no wiring exists); README tech-stack says Tomcat 9 while prerequisites/deploy say Tomcat 10; DLQ prose contradicts the empty queue arguments. |

### Table notes from the 2026-08-24 verification pass

1. **CatalogService generated-client caveat:** the generated `CatalogService.java` client stub
   embeds a stale absolute WSDL path `file:/D:/PROJECTS/Java/globalbooks-soa/...` — more evidence
   of the hard-coded-Windows-path pattern seen in `build-bpel.py`. This only matters if someone
   uses the client stub; the runtime endpoint comes from `sun-jaxws.xml`.
2. **`.env` nuance:** the tracked `app/.env` actually exists and mirrors the README template for
   DB/RabbitMQ keys (with plaintext `DB_PASSWORD`/`RABBITMQ_PASSWORD`), but it is *missing* the
   `OAUTH2_CLIENT_ID`/`OAUTH2_CLIENT_SECRET`/`OAUTH2_TOKEN_URI` keys the README's own template
   requires. There is no `.env.example`. The core claim stands: services never read it.
3. **BPEL deployability is worse than "not established":** the undefined `partnerLinkType`s,
   broken relative imports, and non-root `deploy.xml` would each independently fail Apache ODE
   process-store compilation/shadow custom deployment as packaged. The process also discards
   `catalogOutput`, so even a successful deploy would not propagate catalog data.
4. **WSS4J inert dependency:** `wss4j:1.6.19` is on the classpath but with no handler configured
   it does nothing at runtime. The `app/security/ws-security/security-policy.xml` UsernameToken
   policy is not referenced by the WSDL, any annotation, or any descriptor.
5. **Additional missed evidence (not previously stated):**
   - `app/integration/messaging/MessageConfiguration.java` and `MessageProducer.java` are empty
     4-line class stubs (no methods) — an orphan messaging abstraction layer.
   - Publisher/consumer serialization mismatch: OrdersService publishes a JSON-serialized `Order`
     via `Jackson2JsonMessageConverter`; both listeners consume plain `String` with the default
     converter. Delivery may "work" but the contract is fragile and unverified.
   - `docker-compose.rabbitmq.yml` sets no RabbitMQ credentials, so the `guest`/`guest` default is
     what the hard-coded `application.yml` values rely on.
   - The README itself labels the OpenTofu/CI-CD artifacts "(Future)"/"Placeholder", consistent
     with their observed state.

## Concrete placeholders and contradictions

### Runtime and configuration

- The README calls for a root `.env`, but service configuration hard-codes database and
  RabbitMQ settings. No dotenv loader or documented environment-to-Spring mapping was found.
- A credential-bearing `.env` is tracked in the application checkout. Its values should not be
  treated as safe examples or copied into this repository.
- The README identifies Tomcat 9 in the technology stack and local setup file, but its
  prerequisites and deployment example say Tomcat 10. The catalog Dockerfile uses Tomcat 9 on
  Java 17, while the catalog POM targets Java 8 bytecode.
- The database script creates `globalbooks_catalog`, `globalbooks_orders`,
  `globalbooks_payments`, and `globalbooks_shipping` databases, but only OrdersService contains
  persistence code.
- `app/local-setup/database/init-scripts/sample-data.sql`,
  `app/local-setup/tomcat/server.xml`, and
  `app/local-setup/apache-ode/deployment-config/deployment-config.xml` contain placeholder
  comments rather than working configuration.

### Integration

- The implemented OrdersService does not call CatalogService.
- The BPEL process does not call OrdersService; it contains a comment where that integration
  should be and returns a constant order ID.
- PaymentsService and ShippingService consume messages but do not perform the business actions
  their names and documentation claim.
- Queue and exchange definitions exist both as JSON files and as repeated Spring configuration,
  but no source of truth or provisioning workflow is identified.

### Security

- OrdersService is configured with `.anyRequest().permitAll()`, so the OAuth2 dependency and
  issuer setting do not produce access control.
- No runnable OAuth2 authorization server was found at the documented port `9000`.
- The WS-Security policy is not attached to CatalogService, and its WSS4J properties file is
  empty.

### Test and delivery evidence

- No `src/test` tree, JUnit dependency, or other source-test implementation was found in any
  service.
- The CI workflows compile/package only; they do not start dependencies or execute a functional
  flow.
- The deployment workflow labels its own deployment steps as placeholders.
- Existing `target/` output suggests that some Maven packaging occurred previously, but build
  artifacts are not current, repeatable execution evidence.
- The SoapUI project is malformed and uses a conflicting endpoint port. The Postman collections
  are request examples rather than asserted automated tests.

### Infrastructure and cloud

- OpenTofu root files contain only placeholder comments.
- Example modules are not composed into a deployable root configuration and reference values or
  resources that are not defined locally.
- The Lambda handlers are hello-world stubs and are not part of their services' Maven builds.
- GitHub Actions deployment steps do not deploy anything.

## What can be claimed today

Subject to successful build and runtime verification, the code supports these narrow claims:

- An inherited JAX-WS CatalogService contract and hard-coded endpoint implementation exist.
- An inherited Spring Boot OrdersService contains basic create/read persistence and publishes an
  order-created RabbitMQ event.
- Two inherited Spring Boot consumers are intended to receive that event and log it.
- The checkout contains design and client artifacts for BPEL, security, tests, deployment, and
  cloud migration that can serve as backlog inputs.

The current evidence does **not** support claiming a working secured hybrid SOA, complete BPEL
orchestration, payment or shipping processing, automated integration tests, functioning CI/CD
deployment, or provisioned cloud infrastructure.

## Missing evidence for a stable baseline

Before treating any component as stable, Stage 0 still needs evidence for:

1. The exact JDK, Maven, and Tomcat combination that builds and runs CatalogService.
2. A successful CatalogService deployment, reachable WSDL, and recorded SOAP response.
3. Individual clean builds of all four services.
4. PostgreSQL and RabbitMQ startup using documented configuration.
5. A recorded order creation that persists data and reaches both consumers.
6. A second run from a stopped environment using only the written procedure.
7. Explicit classification of BPEL, OAuth2, WS-Security, UDDI, CI/CD, and OpenTofu as repaired,
   deferred, or intentionally removed.
8. A safe configuration contract replacing the tracked `.env` and hard-coded credentials.

At assessment time, the ignored-checkout boundary avoided copying the inherited source into this
portfolio repository but did not establish a redistribution license. On 2026-08-31, the upstream
owner added an [MIT license](https://github.com/AchiraNadeeshan/globalbooks-soa/commit/6dd9db70124f81666ad18dc9eca7cf68a5fc987f);
the fork incorporates it at app commit `eddba10`. Continue to distinguish inherited source from
portfolio-authored work.

## Recommended Stage 0 disposition

- **Verify first:** CatalogService, OrdersService persistence, RabbitMQ publication, and both
  consumers. These have enough implementation to justify a baseline attempt.
- **Label partial:** PaymentsService, ShippingService, local setup, CI builds, and client test
  collections.
- **Defer or repair before demonstrating:** BPEL deployment, OAuth2, WS-Security, asserted test
  automation, deployment workflows, OpenTofu, Lambda, and UDDI runtime.
- **Do not use as proof:** architecture prose, API prose, planned test scenarios, generated
  artifacts, or placeholder files without matching execution evidence.

This disposition keeps Stage 0 focused on establishing an honest baseline. Reproducible
container orchestration, broader automated testing, CI/CD expansion, and cloud infrastructure
belong to later stages unless needed to unblock the baseline.
