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

## How It Works

```
Browser (public/)  ──HTTP──>  Express API (src/app.js)  ──>  Store (src/store.js)
  HTML, CSS, JS                 validation, routes            PostgreSQL if DATABASE_URL is set,
  summary, budgets,             summary and budget math       in-memory otherwise
  filters, CSV export
```

- **Frontend:** a single page that calls the API with `fetch` and redraws the summary cards, budget bars, category bars and transaction table.
- **API:** Express routes validate input (positive amounts, known categories, `YYYY-MM-DD` dates) and compute totals, budget status and CSV.
- **Storage:** `src/store.js` has two backends with the same functions. The app creates its tables on startup, so a new database needs no setup.
- **Deploy:** every push to `main` runs the tests, builds a Docker image, and ships it to Cloud Run only if a smoke test passes (see Deployment).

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

## Troubleshooting

| Problem | Fix |
|---|---|
| Deploy fails with *Missing repository secrets* | Add `GCP_SA_KEY`, `GCP_PROJECT_ID` and `GCP_REGION` under Settings > Secrets and variables > Actions. |
| Deploy fails at the auth step with bad credentials | `GCP_SA_KEY` must be the whole JSON key file, starting with `{` and ending with `}`. |
| Deploy fails with a permission error | The service account needs Cloud Run Admin, Artifact Registry Administrator, Service Account User and Storage Admin. |
| Data disappears after a while on the live app | No `DATABASE_URL` is set, so the app is using memory. Add a Neon connection string as the `DATABASE_URL` secret. |
| `/api/health` shows `"storage": "memory"` locally | Expected without `DATABASE_URL`. Use `docker compose up` to run with PostgreSQL. |
| Port 8080 already in use | Run with another port: `PORT=3000 npm start`. |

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
- `docs/sprint-numbering` → PR #11
- `fix/first-deploy` → PR #12
- `docs/ai-usage-and-polish` → PR #13

## AI Tool Usage

I built this project with Claude (Anthropic) as my AI coding assistant. I owned the project: I picked the idea, planned and tracked the sprints, made the decisions, set up the cloud side, and tested the app. Claude helped me write the code, tests and documentation, and helped me debug.

| My work | How Claude helped |
|---|---|
| Chose the idea and the users (college students, including international students adjusting to new living costs) and scoped the MVP | Brainstormed feature ideas with me |
| Ran the project in Jira: set up the SCRUM board, planned Sprints 1, 2 and 3, decided what went into each sprint, and tracked progress | Helped me write and update the stories |
| Decided the Sprint 3 features: budget limits, editing, filters and CSV export | Wrote the code for the features I chose |
| Set up Google Cloud myself: project, service account, IAM roles, key and Artifact Registry | Walked me through the console step by step |
| Added the GitHub repository secrets and got the pipeline deploying successfully | Read the Actions logs with me to find why deploys failed, and fixed the workflow |
| Tested the app and checked the live deployment | Wrote the automated tests and drafted this README |

**What I learned:** AI was fast at writing code, but it could not finish the project on its own. The deploy kept failing until I set up the Google Cloud permissions and secrets myself, and the first version of the new pipeline had a bug that only showed up on the first real deploy. I learned how to read CI logs, how service accounts and secrets connect GitHub to Google Cloud, and to check AI output against what actually happens in production.

## Author

Sneha Paudel, Loras College
