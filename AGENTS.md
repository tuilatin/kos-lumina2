# Lumina

This is the Lumina application repository. Its bundled local profile has synthetic data and passwordless demo identities.
Never add production data, real env, service account JSON, corporate recipient lists or credentials.
Never change the source repository while working on local tasks.
Do not commit or push automatically. The owner controls Git history.

Start with README.md. Branches: feat/<issue>-<description>. One module/task per MR.
Do not weaken api/src/demo/policy.ts, re-enable external integration endpoints,
expose demo auth publicly, or replace the internal Docker network for an exercise.
Changes to auth, permissions, Prisma migrations, seed/reset or integration boundaries
require mentor review.

Required checks: api build + tests; web lint + typecheck + tests + build;
node scripts/check-shareable.mjs. For runtime changes also run the Docker smoke check.
Do not claim success without command output. Record limitations honestly.

Production deployment requires a separate reviewed profile and real authentication; do not weaken local guards to deploy the demo configuration. Use npm run db:migrate for guarded local migrations.
