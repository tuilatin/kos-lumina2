# Mentor handoff

## Before inviting interns

- Keep this GitLab project private. Review inherited namespace memberships; use an isolated local namespace if membership or secrets would otherwise be inherited.
- Review group/project CI variables, runners, deploy keys, access tokens, hooks and integrations. This local preparation does not change GitLab settings.
- Give interns Developer access to this local project only. Protect main: direct push No one; merge Maintainers; no force push.
- Use a local runner without production network access or credentials. The provided CI has no deploy jobs.
- Run the shareable check, dedicated secret scan and Docker smoke test, then review the first commit contents yourself before committing/pushing.
- Source files were copied from baseline commit `85315d5fbaf9479fe792ef3d274dfcbd27a0d8d5`; source history and operations documentation were excluded. The new repository's existing .git directory and origin were preserved.

## Bring intern work into the product

Record the issue, local commit(s), affected modules and verification notes.
Review the diff, then apply selected business-code commits/patches to a product
branch. Do not merge the entire local branch: demo auth, seed, domain replacement,
Compose configuration and sandbox guards are local-specific. Re-run the product
checks and use the product's normal MR review process. Avoid automatic two-way mirroring.

## Synthetic data

The seed creates fictional employees, clients, projects, contracts, payments, budgets,
allocations, an allocation claim, milestones, RAID, actions, logwork, expenses, P&L,
weekly reports, a CRM opportunity and cashflow. It also creates RBAC defaults.
IDs are stable. Repeated seeding preserves user edits; reset deliberately restores
the demo fixture in the dedicated DB. No production DB/Sheets was read to build fixtures.

## Remaining limits

This is an application sandbox, not a security boundary against someone editing its source.
Native development does not block arbitrary outbound network traffic. The API's internal
network and local credentials reduce accidental integrations; don't attach the API or Web
to another network or mount production credentials. The app must stay local because
local login intentionally has no passwords.

## Local behavior after review

Other demo identities can change roles through Settings and continue logging in with
their assigned identity button; current DB role/permissions apply. Demo Admin retains
Admin for recovery. Scheduled summaries and Google Sheets controls are visibly disabled.
Use Project Detail to send a report to local Mailpit. Report keys distinguish weeks.
