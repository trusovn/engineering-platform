# Running the Inherited Baseline

- Verified: 2026-08-24 on macOS (arm64); written up publicly 2026-08-27.
- Applies to: `app/` checkout at commit `1d15368` (see [README](../../README.md) for provenance).
- Evidence from the original pass: [baseline-verification-evidence.md](baseline-verification-evidence.md).

This is the documented Stage 0 startup for the **inherited** application path. It runs the four
services plus PostgreSQL and RabbitMQ. BPEL/ODE, OAuth2, and UDDI are intentionally not started
(see [known-problems.md](known-problems.md)).

## Prerequisites

| Tool | Verified version | Notes |
|---|---|---|
| Docker (with `docker compose`) | 29.7.2 | any recent Docker works |
| Maven | 3.9.16 | |
| JDK for catalog build | OpenJDK 26.0.1 | the checked-in generated JAX-WS sources mean **JDK 8 is not required** |
| JDK for REST services | OpenJDK 25.0.3 | JDK 17+ works (Spring Boot 3.0.0 floor); the POMs target Java 18 bytecode |

No local Tomcat, PostgreSQL, or RabbitMQ installation is needed — all three run in Docker.

> **Credentials:** all connectivity below uses the inherited hard-coded local defaults
> (`postgres`/`123` for PostgreSQL, `guest`/`guest` for RabbitMQ), because the services read them
> from their own `application.yml` files, not from any `.env`. Treat them as local-only disposable
> values; a proper configuration contract is Stage 1 scope.

## Startup (from a stopped environment)

Run everything from the repository root, in this order. Infrastructure first, then builds, then
services.

```bash
# 1. PostgreSQL
docker run -d --name globalbooks-postgres \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=123 \
  -p 5432:5432 postgres:17

# 2. Databases
docker exec -i globalbooks-postgres psql -U postgres -f - \
  < app/local-setup/database/init-scripts/create-databases.sql
# verify: docker exec globalbooks-postgres psql -U postgres -c "\l"
# expect globalbooks_catalog, globalbooks_orders, globalbooks_payments, globalbooks_shipping

# 3. RabbitMQ (5672 AMQP, 15672 management UI)
docker compose -f app/local-setup/rabbitmq/docker-compose.rabbitmq.yml up -d
# (compose prints a harmless "'version' is obsolete" warning)

# 4. CatalogService WAR (default host JDK is fine)
mvn -f app/services/catalog-service/pom.xml clean package

# 5. CatalogService container
docker build -t globalbooks/catalog-service:1.0.0 app/services/catalog-service
docker run -d --name catalog-service -p 8080:8080 globalbooks/catalog-service:1.0.0

# 6. REST service JARs (pin JAVA_HOME to JDK 17+ if your default is older)
JAVA_HOME=$(/usr/libexec/java_home -v 25) \
  mvn -f app/services/orders-service/pom.xml clean package -DskipTests
JAVA_HOME=$(/usr/libexec/java_home -v 25) \
  mvn -f app/services/payments-service/pom.xml clean package -DskipTests
JAVA_HOME=$(/usr/libexec/java_home -v 25) \
  mvn -f app/services/shipping-service/pom.xml clean package -DskipTests
# (no test sources exist in the inherited code, so -DskipTests is a formality)

# 7. REST services (logs to a directory of your choice, e.g. ./gb-logs)
mkdir -p gb-logs
JAVA_HOME=$(/usr/libexec/java_home -v 25); export JAVA_HOME
java -jar app/services/orders-service/target/orders-service-*.jar   > gb-logs/orders.log   2>&1 &
java -jar app/services/payments-service/target/payments-service-*.jar > gb-logs/payments.log 2>&1 &
java -jar app/services/shipping-service/target/shipping-service-*.jar > gb-logs/shipping.log 2>&1 &
# wait until each log contains "Started ...Application"
```

## Verify the two baseline flows

**Flow 1 — CatalogService SOAP:**

```bash
curl "http://localhost:8080/catalog-service/CatalogService?wsdl"   # expect a <definitions> document
# (quote the URL: zsh aborts unquoted `?` as a glob pattern with "no matches found")

curl -X POST http://localhost:8080/catalog-service/CatalogService \
  -H "Content-Type: text/xml" \
  -d '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cat="http://catalog.globalbooks.com/"><soapenv:Body><cat:getBookDetails><isbn>1234567890</isbn></cat:getBookDetails></soapenv:Body></soapenv:Envelope>'
# expect getBookDetailsResponse with title "The Lord of the Rings", price 25.99, ISBN echoed.
# Note: succeeds with no credentials — WS-Security is inert (documented, not a failure of this run).
```

**Flow 2 — order persistence + asynchronous fan-out:**

```bash
curl -X POST http://localhost:8081/v1/orders -H "Content-Type: application/json" \
  -d '{"customerId":"cust-1","isbn":"1234567890","quantity":2}'
# expect HTTP 200 with the created order JSON (no Authorization header needed — permitAll)

curl http://localhost:8081/v1/orders/1

docker exec globalbooks-postgres psql -U postgres -d globalbooks_orders \
  -c "SELECT * FROM orders;"   # expect the new row

curl http://localhost:8082/health   # "Service is running"
curl http://localhost:8083/health   # "Service is running"

grep Received gb-logs/payments.log gb-logs/shipping.log
# expect one "Received <{...order JSON...}>" line in each
```

RabbitMQ topology (exchange `orders` type `topic`, queues `orders.payments`, `orders.shipping`)
can be inspected at `http://localhost:15672` (guest/guest); it is declared by the services at
startup.

## Restart from stopped

```bash
docker start globalbooks-postgres rabbitmq-rabbitmq-1 catalog-service
# wait ~10s, then re-run step 7
```

## Teardown

```bash
kill $(lsof -ti:8081,8082,8083)      # REST services
docker stop catalog-service globalbooks-postgres
docker compose -f app/local-setup/rabbitmq/docker-compose.rabbitmq.yml down
```

The PostgreSQL container has no volume: `docker rm globalbooks-postgres` deletes the data; re-running
steps 1–2 recreates empty databases, and OrdersService recreates the `orders` table at startup via
`ddl-auto=update`.

## Known limitations of this procedure

- `lsof -ti` / `java_home` invocations are macOS-flavored; on Linux use your JDK manager and
  `fuser`/PID files instead.
- Ports 8080–8083, 5432, 5672, 15672 must be free.
- OrdersService has no `/health` endpoint; its liveness is proven by the POST/GET and the startup
  log line.
- This runbook describes the Stage 0 manual baseline. Repeatable one-command startup, health
  checks, and deterministic data seeding are Stage 1 deliverables.
