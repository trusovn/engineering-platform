This is a work for 'getting my hands dirty' on actual e2e platform engineering portfolio. 
Currently I'm targetting https://github.com/AchiraNadeeshan/globalbooks-soa as SUT. 
It is referenced in this repository under `app` folder and is sourced separately.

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
