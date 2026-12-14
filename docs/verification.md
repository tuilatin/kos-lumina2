# Verification ? 2026-10-27

## Scope

Prepared a new local demo repository from selected Git-tracked application files
at source baseline `85315d5fbaf9479fe792ef3d274dfcbd27a0d8d5`.
The existing empty Git repository and origin were retained. No commit/push was run.
Source history, real env, data dumps, operational scripts, historical docs, generated
logs and email preview links were not copied. Original repository status remained clean.

## Completed checks

| Check | Result |
| --- | --- |
| API build | Passed |
| API tests | 54 suites, 516 tests passed |
| Web lint and typecheck | Passed |
| Web tests | 18 files, 85 tests passed |
| Web build | Passed |
| Compose configuration, image builds and startup | Passed; API/Postgres/Web/Mailpit healthy; migration exited 0 |
| Fresh database migration/seed | All five migrations applied; synthetic records created |
| HTTP smoke | Four identities, session, business reads, Employee RBAC, PM milestone CRUD and logout passed |
| Integration endpoints | Sync, cron and Google login return 403 |
| Mail delivery | Current smoke report appeared as a new message in local Mailpit |
| Seed repeat/reset | No duplicates; repeat preserves edits; reset restores demo records/RBAC |
| Reset target guard | External/non-local DB refused before writes |
| Network isolation | API internal-only; external fetch failed; published ports bind loopback |
| Shareable-file check | Passed |
| Gitleaks | No leaks found in shareable export; scanner had no network and source was read-only |
| Independent code review | No critical/important findings; same-origin API and new-message mail assertion applied |

API and Web have no external Docker network. Gateway, PostgreSQL and Mailpit also
join an access bridge for loopback port publishing and therefore have outbound
connectivity. Native development is not an OS-level network sandbox.

## Inherited dependency advisories

`npm audit --omit=dev --json` reported:

- API: 26 findings ? 20 high, 5 moderate, 1 low, 0 critical.
- Web: 11 findings ? 10 high, 1 moderate, 0 critical.

These are advisory counts, not confirmed exploitable application paths. Dependencies
were not upgraded as part of source/data/environment separation. Schedule remediation
separately and review current advisories before broader deployment. Reproduce with
`npm audit --omit=dev` in each package. Raw output is in ignored `.verification/`.

## Not verified or changed

- Remote GitLab visibility, inherited memberships, branch protection, runner rights,
  CI variables, hooks and deploy tokens. Review these before inviting interns.
  A CI file was added; no remote pipeline ran.
- Pixel-level browser QA. Login is covered by frontend tests and the built frontend
  was served successfully in the runtime smoke test.
- Real Google/ERP/SMTP relay/push integrations, intentionally disabled.
- A full security audit of inherited business logic, or proof that scanners detect
  every possible confidential fact. Original history was not transferred.

## Reproduce

Start the stack as described in README.md. Run package checks, then
`node scripts/smoke-local.mjs`. Test destructive reset only on disposable local
DBs: `docker compose exec -T api node < scripts/verify-seed.cjs` in a POSIX shell/WSL.
This removes all local edits. Export Git-eligible files with
`node scripts/check-shareable.mjs --export` and run the documented Gitleaks command.

## Dashboard seed correction

The original fixture omitted Employee.typeName. Headcount and availability queries
exclude missing types, so the dashboard showed zero employees and an empty capacity
chart while projects/claims were populated. The fixture now sets Full-time; repeated
seeding backfills only null/empty types on known demo IDs, preserving explicit types
and other local edits. No reset is needed. Regression checks assert nonzero
headcount and availability with allocations, in addition to HTTP success.

Dashboard correction verified in Docker and Playwright: headcount 4, active projects 2, pending claims 1, forecast values 10%/22% and Demo Aurora capacity distribution visible. API build and all 509 tests passed.

## Full local review and English UI ? 2026-10-27

- Translated all Vietnamese strings found in application source, including Dashboard
  sync dialogs/progress, Settings prompts, sync error labels and email templates.
  Source scan found no remaining Vietnamese diacritics in web/src or api/src.
- Disabled unsupported Sheets/cron controls with local explanations. Settings
  rejects Sheets writeback server-side; only DB-only mode can be saved.
- Weekly report keys now hash project/week within the existing 20-character ID
  column. Existing IDs are reused for the same project/week; different weeks no
  longer collide. The runtime smoke verifies separate records for two weeks.
- Fixture report labels use the current ISO week, including ISO year boundaries.
  Repeated seed repairs only the known legacy DEMO-WEEK placeholders.
- Demo login respects edited DB roles. Demo Admin cannot be demoted through the
  API and its role editor is disabled, preserving a recovery administrator.
- All API 514 tests (53 suites), Web 85 tests (18 files), API/Web builds, Web lint
  and typecheck passed. Updated Docker stack and HTTP smoke passed without reset.
- Playwright visited 22 pages, including Project Detail and all main sidebar pages.
  Each main area rendered, with no page JavaScript exceptions and no Vietnamese
  text found in the visible main content. Settings integration controls also have
  regression coverage. This is not an exhaustive test of every business scenario.
- An independent read-only review found no critical/important issues in the fixes.

Remaining known limits: inherited dependency advisories listed above; a transient
Recharts initial-size warning during first layout measurement (charts render after
measurement); remote GitLab settings and remote CI have not been verified. Existing
business features may still contain placeholder interactions; the page sweep verifies
rendering, while automated tests/smoke cover the specified workflows.

## Neutral application naming and local migration guard

Application branding is now Lumina. Local orchestration uses local.ps1 and the
kos-lumina2-local Compose project. The local DB/user are kos_lumina2/lumina2;
root env keys are POSTGRES_PASSWORD and JWT_SECRET, the API bind setting is
API_BIND_HOST, demo auth is /api/auth/demo, and the isolated cookie is lumina2_session.
Git-eligible filenames/content and current local env files were scanned for the
previous environment keyword with no matches.

The stopped PostgreSQL volume was copied and byte-compared before renaming its
DB/role in the copy. The previous volume is retained outside Git as a fallback.
Secrets were preserved; native and Docker connections to the renamed DB succeeded.
All four employees and two projects remain. The manually migrated named volume may
produce a Compose ownership warning on this workstation; fresh setups create it
normally. This does not affect database access or remove data.

Native db:migrate now loads the API config/env.local and validates its effective
target before spawning Prisma. Tests prove an external URL never starts Prisma.
Both db:migrate and its --check mode passed; five existing migrations have no pending
changes. The Docker migration service uses the same guarded entry point.

Fresh setup credentials and repeat preservation passed a Node test; all ten
PowerShell wrapper action/backend combinations passed. API build and 516 tests,
Web lint/typecheck/build and 85 tests, Compose startup and renamed HTTP smoke passed.
Source naming is neutral; real production auth, infrastructure and dependency
remediation still require a separate deployment preparation step.
