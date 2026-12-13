# Sprint Notes

Work is tracked on the Jira Scrum board (project SCRUM). This page summarizes each sprint.

## Sprint 1: MVP (November 2026)

**Goal:** A working, tested, containerized budget tracker with a CI/CD pipeline.

| Story | Branch / PR | Result |
|---|---|---|
| As a student, I can add and delete income and expenses | `feature/backend-api` (#1) | Done |
| As a student, I can see my income, expenses and balance | `feature/frontend-ui` (#2) | Done |
| As a developer, I can run the app in Docker | `feature/docker` (#3) | Done |
| As a developer, tests run and the app deploys on every push | `feature/ci-cd` (#4) | Done |
| As a reader, I can set up the project from the README | `docs/readme` (#5) | Done |

**Review:** The instructor liked the summaries, tests, Docker setup, feature branches and README. Two things to fix: the cloud deployment was not working, and data was lost on every restart.

**Retrospective:** In-memory storage was quick for the MVP but not enough for real use. Deployment needed to be checked end to end, not just written.

## Sprint 2: CI/CD (Unit 13, December 2026)

**Goal:** Automated tests on every code change, and a pipeline that deploys to Google Cloud only when the tests pass. Also fix the MVP feedback about losing data on restart.

| Story | Branch / PR | Result |
|---|---|---|
| As a student, my data is still there after the app restarts | `feature/database` (#6) | Done |
| As a developer, tests run on every push and pull request, and a bad build never reaches users | `feature/cicd-hardening` (#7) | Done |

**What changed in deployment:** The deploy job was failing because the Google Cloud secrets were not set in the repository, and the workflow pushed to Container Registry (gcr.io), which Google has retired. The pipeline now uses Artifact Registry, checks for missing secrets with a clear error, deploys each revision with no traffic, smoke tests it, and only then sends traffic to it.

**Review:** Tests now run on every push and pull request (18 tests at the end of the sprint, each API test running against both in-memory storage and PostgreSQL). Pull requests run tests only; pushes to `main` test and then deploy.

**Retrospective:** Running every API test against both storage backends caught a real bug: PostgreSQL dates could shift by a day depending on the server's time zone. Checking the actual Actions logs, not just the workflow file, was what showed the missing secrets.

## Sprint 3: Feature implementation (Unit 14, December 2026)

**Goal:** Add features beyond the MVP, polish the UI, fix remaining bugs, and finish the documentation.

| Story | Branch / PR | Result |
|---|---|---|
| As a student, I can set a monthly limit per category and get warned at 80% and when I go over | `feature/budget-limits` (#8) | Done |
| As a student, I can fix mistakes, filter by month, category and type, and export to a spreadsheet | `feature/edit-filter-export` (#9) | Done |
| As a reader, the README describes the finished project | `docs/final-readme` (#10, #11) | Done |

**Bugs fixed:** negative balances showed as `$-230.00` instead of `-$230.00`; CSV export now escapes commas and quotes and blocks spreadsheet formula injection.

**Review:** 38 automated tests pass. Every feature went through its own pull request and passed CI before merging.

**Retrospective:** The pipeline made it safe to add features quickly, since each pull request was tested before merge. Testing the UI in a real browser caught display issues that the API tests could not.

## Future work

- User accounts so each student has their own data
- Charts of spending over several months
- Recurring transactions such as rent
