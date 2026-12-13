# Student Budget Tracker

A web app that helps college students keep track of the money coming in and going out. You can log income and expenses, sort them into categories, set monthly budgets, and see your balance and where your money is going. I built it with international students in mind, since adjusting to new living costs in a new country is hard to keep track of.

**Live app:** https://student-budget-tracker-2jozajjuoa-uc.a.run.app

## Features

| Feature | Status |
|---|---|
| Add income and expense transactions | Done (Sprint 1) |
| Categories (Food, Rent, Books, Transport, Fun, Income, Other) | Done (Sprint 1) |
| Delete a transaction | Done (Sprint 1) |
| Summary cards: income, expenses, balance | Done (Sprint 1) |
| Spending by category view | Done (Sprint 1) |
| Input validation | Done (Sprint 1) |
| Docker container and CI/CD pipeline | Done (Sprint 1) |
| Automated tests on every push and pull request | Done (Sprint 2) |
| Permanent storage in PostgreSQL | Done (Sprint 2) |
| Safer deploys: Artifact Registry, smoke test, automatic rollback | Done (Sprint 2) |
| Monthly budget limits with warnings at 80% and when over | Done (Sprint 3) |
| Edit a transaction | Done (Sprint 3) |
| Filter by month, category and type | Done (Sprint 3) |
| Export transactions to CSV | Done (Sprint 3) |
| User accounts / login | Future work |

Sprint details are in [docs/sprints.md](docs/sprints.md).

## Tech Stack

- **Backend:** Node.js + Express (REST API)
- **Frontend:** HTML, CSS, and plain JavaScript (served by Express)
- **Database:** PostgreSQL (Neon in production, a Postgres container locally, in-memory fallback when no database is set)
- **Testing:** Jest + Supertest, with pg-mem so every API test runs against both storage backends
- **Containerization:** Docker, Docker Compose
- **Cloud:** Google Cloud Run, Google Artifact Registry
- **CI/CD:** GitHub Actions
- **Project management:** Jira (Scrum board) and Confluence

## Project Structure

```
student-budget-tracker/
├── .github/workflows/deploy.yml   # CI/CD pipeline
├── docs/sprints.md                # Sprint planning and review notes
├── public/                        # Frontend
│   ├── index.html
│   ├── style.css
│   └── app.js
├── src/
│   ├── app.js                     # Express app and API routes
│   ├── store.js                   # PostgreSQL and in-memory storage
│   └── server.js                  # Starts the server
├── test/                          # Jest tests
├── Dockerfile
├── docker-compose.yml
└── package.json
```

## Setup Instructions

### Run locally with Node

You need Node.js 18 or newer.

```bash
git clone https://github.com/paudelsneha17/student-budget-tracker.git
cd student-budget-tracker
npm install
npm start
```

Open http://localhost:8080. Without a `DATABASE_URL` the app keeps data in memory, which is fine for trying it out.

To use a real database, set `DATABASE_URL` first:

```bash
DATABASE_URL=postgres://user:password@host:5432/dbname npm start
```

The app creates its tables on startup.

### Run with Docker (app + PostgreSQL)

```bash
docker compose up --build
```

Open http://localhost:8080. Data is saved in a Docker volume, so it is still there after a restart.

### Run the tests

```bash
npm test
```

There are 38 tests. Each API test runs twice, once with in-memory storage and once with PostgreSQL (pg-mem), and one test checks that data survives an app restart.

## API Endpoints

| Method | Endpoint | What it does |
|---|---|---|
| GET | `/api/health` | Health check (also shows which storage is in use) |
| GET | `/api/categories` | List of categories |
| GET | `/api/transactions` | List transactions. Optional filters: `?month=YYYY-MM&category=Food&type=expense` |
| POST | `/api/transactions` | Add a transaction (`description`, `amount`, `type`, `category`, `date`) |
| PUT | `/api/transactions/:id` | Edit a transaction |
| DELETE | `/api/transactions/:id` | Delete a transaction |
| GET | `/api/transactions/export.csv` | Download transactions as CSV (same filters as above) |
| GET | `/api/summary` | Income, expenses, balance and spending by category. Optional `?month=YYYY-MM` |
| GET | `/api/budgets` | Budgets with spent, remaining, percent and status for a month (`?month=YYYY-MM`, default this month) |
| PUT | `/api/budgets/:category` | Set a monthly limit (`{ "limit": 200 }`) |
| DELETE | `/api/budgets/:category` | Remove a budget |

## Deployment

Every push to `main` runs the GitHub Actions pipeline:

1. Install dependencies, run the Jest tests, and check that the Docker image builds.
2. Check that the Google Cloud secrets are set, with a clear error if one is missing.
3. Build the Docker image and push it to Artifact Registry (the repository is created automatically the first time).
4. Deploy the new revision to Cloud Run with **no traffic**.
5. Smoke test the new revision's `/api/health` endpoint.
6. If it passes, send all traffic to the new revision. If it fails, users stay on the previous working revision, so a bad build never goes live.

Pull requests only run step 1, so broken code is caught before it is merged.

Repository secrets used by the pipeline:

| Secret | What it is |
|---|---|
| `GCP_SA_KEY` | JSON key for the deploy service account |
| `GCP_PROJECT_ID` | Google Cloud project ID |
| `GCP_REGION` | Cloud Run region (`us-central1`) |
| `DATABASE_URL` | Neon PostgreSQL connection string |

The service account needs the Cloud Run Admin, Artifact Registry Admin, Service Account User and Storage Admin roles.

## Git Workflow

Every feature was built on its own branch and merged into `main` through a pull request after the tests passed:

- `feature/backend-api` → PR #1
- `feature/frontend-ui` → PR #2
- `feature/docker` → PR #3
- `feature/ci-cd` → PR #4
- `docs/readme` → PR #5
- `feature/database` → PR #6
- `feature/cicd-hardening` → PR #7
- `feature/budget-limits` → PR #8
- `feature/edit-filter-export` → PR #9
- `docs/final-readme` → PR #10

## AI Tool Usage

I used AI tools throughout this project and reviewed and tested what they produced.

| Tool | What I used it for |
|---|---|
| Claude (Anthropic) | Planning the MVP scope, writing the Express API and frontend, writing the Jest tests, creating the Dockerfile and GitHub Actions workflow, and drafting this README |
| Claude (Anthropic) | Sprint 2 (CI/CD): writing more automated tests, adding PostgreSQL storage, and moving the pipeline to Artifact Registry with a smoke test and rollback |
| Claude (Anthropic) | Sprint 3 (features): building budget limits, editing, filters and CSV export, and polishing the UI |
| Claude (Anthropic) | Walking through Google Cloud setup: creating a service account, giving it the right roles, and adding GitHub secrets |

What I learned from using AI: it was fast for boilerplate like the Dockerfile and workflow, but I still had to check the details myself. Examples: making sure the Cloud Run port matched the app's port, finding out that the original deploy failed because the Google Cloud secrets were missing from the repo, and catching that PostgreSQL dates could shift by a day depending on the server's time zone.

## Author

Sneha Paudel, Loras College
