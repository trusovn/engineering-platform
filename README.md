This is a work for 'getting my hands dirty' on actual e2e platform engineering portfolio. 
Currently I'm targetting https://github.com/AchiraNadeeshan/globalbooks-soa as SUT. 
It is referenced in this repository under `app` folder and is sourced separately.

## Provenance and attribution

This portfolio builds on the inherited **GlobalBooks SOA** application:

- **Upstream project:** <https://github.com/AchiraNadeeshan/globalbooks-soa>
- **Inherited baseline:** commit `959a350`, tagged `upstream-baseline` inside the `app/` checkout.
- **Ownership boundary:** `app/` is a separate Git checkout that this repository ignores (see
  `.gitignore`). Its remotes are `upstream` (original project) and `origin` (my fork). Everything in
  `app/` up to and including `upstream-baseline` is inherited upstream work. Commits after that tag
  inside `app/` (catalog-service Dockerfile, manual SOAP envelope, ignore rules) and everything
  outside `app/` (`docs/`, `tests/`, `terraform/`, tooling) are portfolio work. To list portfolio
  changes inside the checkout: `git -C app log --oneline upstream-baseline..HEAD`.
- **Stage 0 baseline evidence:** [architecture baseline](docs/stage-0/architecture-baseline.md),
  [baseline runbook](docs/stage-0/running-the-baseline.md),
  [verification evidence](docs/stage-0/baseline-verification-evidence.md),
  [inherited-application assessment](docs/stage-0/inherited-application-assessment.md),
  [known problems](docs/stage-0/known-problems.md).
- **Licensing:** the upstream owner added an
  [MIT license](https://github.com/AchiraNadeeshan/globalbooks-soa/blob/6dd9db70124f81666ad18dc9eca7cf68a5fc987f/LICENSE)
  at upstream commit `6dd9db7`. The fork incorporates that license at `eddba10`. The MIT
  `LICENSE` in this portfolio repository covers portfolio work maintained here; the separate
  `app/LICENSE` covers the application checkout.

## Performance test tooling

Repository-owned k6 scripts under `tests/performance/` use ESLint and Prettier. The inherited
application under `app/` keeps its own tooling and conventions.

Install the pinned dependencies:

```bash
npm ci
```

Run the formatting and lint checks:

```bash
npm run check
```

Apply formatting when needed:

```bash
npm run format
```
