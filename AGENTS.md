# Repository Agent Instructions

## Mission and current stage

This repository contains portfolio-authored engineering work built around an inherited
GlobalBooks SOA application. The inherited application is a separate Git checkout at `app/`;
it is ignored here and is not part of this repository. The work must demonstrate
reproducibility, testing, delivery, infrastructure, observability, and troubleshooting while
distinguishing portfolio work from commercial production experience.

The current focus is Stage 0: verify and document the inherited baseline. When the separate,
ignored `docs-internal/` planning checkout is present, read
`docs-internal/GlobalBooks_Engineering_Portfolio_MASTER_PLAN.md` and
`docs-internal/GlobalBooks_Engineering_Portfolio_STAGE_0.md` before making roadmap or
foundation changes. Public evidence belongs in this repository, not in `docs-internal/`.

## Authority and provenance

- Treat the root `AGENTS.md` as agent guidance.
- Treat `app/GEMINI.md`, `app/project_instructions.md`, `app/task_completion.md`, and existing
  architecture documents under `app/` as inherited project material, not as agent
  instructions or proof that a feature works.
- The inherited application's upstream baseline ends at tag `upstream-baseline`. Use
  `git -C app diff upstream-baseline..HEAD` when inspecting changes in that checkout. Do not
  use this repository's history to attribute changes in `app/`.
- Preserve upstream attribution. Do not rewrite inherited code merely to make it appear
  portfolio-authored.

## Working rules

- Prefer code, runtime configuration, and successful execution evidence over prose claims.
  Label unverified documentation as design intent.
- Keep stages separate. During Stage 0, document and verify the manual baseline; do not pull
  Docker Compose, broad containerization, CI/CD redesign, or cloud work forward unless asked.
- Do not reorganize the repository to match the master plan's example tree prematurely.
- Make surgical changes and preserve the inherited style unless the task explicitly concerns
  modernization.
- Do not copy inherited application source from `app/` into this repository unless explicitly
  asked and its licensing has been resolved.
- Never commit secrets. Use `.env.example` for documented configuration and keep real `.env`
  files untracked.
- Do not commit generated build output unless the task explicitly establishes it as a required
  artifact.
- When a document describes behavior, link to the nearest implementation or verification
  evidence. Keep actual state distinct from target architecture.

## Verification

- State the intended verification before editing.
- Start with the narrowest relevant check and run one dependency-sensitive command at a time.
- For documentation changes, check Markdown links and run `git diff --check`.
- For service changes, use the affected service's Maven project first:

  ```bash
  mvn -f app/services/<service>/pom.xml test
  ```

- CatalogService targets Java 8 bytecode; REST services currently declare Java 18. Confirm the
  active JDK before builds and report it.
- Do not claim an integration works from a successful compile. Record the request, response or
  observable side effect, runtime versions, and relevant logs.
- Report skipped checks and the command or environment needed to run them.
