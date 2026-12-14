# Lumina - kos-lumina2

Lumina application workspace. The bundled local profile uses synthetic demo data.
This repository has its own Git history; no history, local env, data dump, release
runbook or email preview from the source workspace was imported.

## Start with Docker

Requirements: Node.js 22.12+ and Docker with Compose v2+. Internet is needed for
initial package/image downloads. API and Web run only on an internal Docker network; the gateway, Mailpit and database also join an access network to publish loopback ports.

```sh
node scripts/setup.mjs
docker compose up --build -d
```

On this Windows workstation, Docker runs in Ubuntu WSL. The wrapper handles it:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\local.ps1 up
```

Open **http://localhost:8089**. Choose Admin, PMO, Project Manager or Employee.
No Google account, OAuth client or production secret is needed. Mail is captured
at **http://localhost:8029**. PostgreSQL is available at `127.0.0.1:55439` for local development.
All published ports bind to loopback. Do not expose this passwordless demo login
on a shared server, public host or tunnel.

The first start runs migrations and an idempotent seed. Starting again preserves
existing demo edits. Seed dates are relative to the day it first runs.

```sh
docker compose ps -a
docker compose logs --tail 80 api migrate
# Discard local edits and recreate synthetic records in kos_lumina2 only:
docker compose run --rm migrate node dist/demo/seed.js --reset
# Stop; preserve the local database:
docker compose down
```

Windows equivalents: `local.ps1 status`, `local.ps1 logs`,
`local.ps1 reset`, `local.ps1 down`.
Reset removes all business records in the dedicated local database. It does not
remove another Compose project's volumes or touch the original Lumina database.

## Develop with hot reload

Start only infrastructure, then install dependencies locally:

```sh
node scripts/setup.mjs
docker compose up -d postgres mailpit
cd api
npm ci
npx prisma generate
npm run db:migrate
npm run seed:demo
npm run dev
```

In a second terminal:

```sh
cd web
npm ci
npm run dev -- --host 127.0.0.1 --port 5179 --strictPort
```

Open **http://localhost:5179**. Native API uses port 4400; Vite proxies `/api` so login stays on the same origin. Setup creates ignored
`.env`, `api/.env.local`, `web/.env.local` with random local secrets and preserves
existing files. Never copy env from the source workspace. If you recreate root
`.env`, also regenerate native `api/.env.local` deliberately so passwords match;
existing database volumes retain their original PostgreSQL password.

## Sandbox boundaries

- Runtime and seed refuse nonlocal databases or a DB not named `kos_lumina2`.
- Runtime requires development mode, cron off and startup sync off.
- Google/ERP/Sheets/push credentials are rejected; sync, cron and Google-login
  endpoints return 403. Project writeback stays `db_only` in the seed; without
  integration credentials and network access it cannot write to a real sheet.
- Email transport accepts local Mailpit only; no Ethereal or real-SMTP fallback.
- API and Web use only an internal Docker network. Gateway, Mailpit and PostgreSQL join an additional access network for loopback port publishing. Native development relies on the same
  environment checks; it does not create an OS network sandbox.
- Local uses a separate session cookie from the original application.
- Demo identities: `admin@example.test`, `pmo@example.test`, `pm@example.test`,
  `employee@example.test`. These are fictional addresses, never corporate accounts.

## Verify

```sh
cd api
npm run build
npm test
cd ../web
npm run lint
npm run typecheck
npm test
npm run build
cd ..
node scripts/check-shareable.mjs
node --test scripts/tests/setup.test.mjs
node scripts/smoke-local.mjs
```

The destructive seed verification runs inside the local API container and resets
all local edits. Run only on a disposable local database (POSIX shell / WSL):

```sh
docker compose exec -T api node < scripts/verify-seed.cjs
```

Smoke checks require the full Docker stack at localhost:8089 and Mailpit:8029.
To scan precisely the files eligible for Git, export them then run Gitleaks:

```sh
node scripts/check-shareable.mjs --export
docker run --rm --network none --read-only --cap-drop ALL -v "${PWD}/.verification/shareable:/src:ro" ghcr.io/gitleaks/gitleaks:latest dir /src --redact --no-banner
```

Use a fresh export after removing/renaming files (old exported files are not
removed automatically). Scanner results supplement code review; they do not
prove that every possible credential or confidential fact has been detected.

See [Onboarding](docs/onboarding.md), [Mentor handoff](docs/mentor-handoff.md)
and [Verification](docs/verification.md).

## Future deployment

The application can evolve into a deployed product; the bundled profile is for
local development. A production profile must replace passwordless demo sign-in
with verified authentication, remove automatic demo seeding/reset entry points,
configure database access and HTTPS/secure cookies, and explicitly enable only
approved integrations. Resolve dependency advisories and review deployment CI
secrets/permissions before enabling shared or public access. Renaming the local
profile does not enable production mode automatically.

The guarded `npm run db:migrate` command loads the API env and validates the local
database before invoking Prisma. Use `npm run db:migrate -- --check` to validate
the effective target without executing migrations. Do not use bare Prisma migration
commands for the local profile.
# kos-lumina2
