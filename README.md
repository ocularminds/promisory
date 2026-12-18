# Promisory

**Keep every commitment connected.**

Promisory is an Atlassian Forge app for software teams that make promises to customers, launches and other teams. It links each promise to the real Jira work, the accountable owner and the PRD requirements behind it. When work changes, it shows which promises are at risk and who can act. A Jira date can only change after an independent review and an authorization check outside the app. A promise counts as kept only when its agreed acceptance conditions are verified.

## Try it in two minutes

You need Node 22.23.4 (see `.node-version`) and npm 10.9.9.

```sh
npm ci
npm run dev -- --port 4173
```

Open <http://127.0.0.1:4173/?mode=example>. The workspace loads fictional data labelled **Example data**. It runs in memory, makes no Atlassian requests and cannot change anything outside the browser.

Things to try:

- Open the **At risk** commitment and choose **Compare recovery options**.
- Prepare a date change as Maya, then switch the example actor to Jon Bell and approve it under **Reviews**.
- Apply the change and see it **held**: example mode never writes.

## What Promisory guarantees

These rules hold in every entry point: the workspace, the Jira issue panel, the Confluence macro, Rovo and MCP. Automated tests cover each one.

- **No silent writes.** The only external write is a Jira due date. It needs an independent reviewer and an execution grant from Decionis, then Promisory reads the value back from Jira. If a write's result is uncertain, Promisory reconciles it before any retry. ([execution tests](tests/domain/execution.test.ts), [authority contracts](tests/contracts/authority.test.ts))
- **The agent drafts; people decide.** Rovo can read, explain, summarise and propose. It has no tool to approve, apply, send or choose recipients, and a Rovo-drafted change cannot leave Atlassian. Nine golden questions check what its answers may and may not say. ([Rovo contracts](tests/contracts/rovo.test.ts), [answer evals](scripts/rovo-eval/golden.ts))
- **Access is checked every time.** Each view, answer and export rechecks the user's current Jira and Confluence access. Restricted records are left out of lists and counts.
- **The original promise is never rewritten.** Revisions keep the original deadline and any breach on record. Slip budgets are measured from the date the owner agreed to ([ADR 0024](docs/decisions/0024-cumulative-slip-budget.md)).
- **A closed ticket is not a kept promise.** A promise is fulfilled only when the designated person verifies the agreed acceptance conditions. ([closure tests](tests/domain/closure.test.ts))
- **Unknown stays visible.** Missing access, stale sources and incomplete coverage are shown as they are. They are never averaged into a green state.
- **Teamwork Graph data stays in Atlassian.** MCP responses, exports and the execution request are built without it. ([MCP contracts](tests/contracts/mcp.test.ts))

## Status (18 December 2026)

|                           |                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **New in this build**     | A cited **commitment brief** for Rovo and MCP: decisions waiting and who makes them, at-risk promises with their blocking Jira items, recent changes, slip budget and fulfillment. **Ask Rovo** questions on each commitment, including a stakeholder update that Rovo drafts and the person sends. Live verification is pending. ([ADR 0025](docs/decisions/0025-commitment-brief-and-rovo-answer-evals.md)) |
| **Live on the test site** | Jira and Confluence surfaces, Rovo agent, read-only MCP tools, change notices and outcome verification. A reviewed Jira date change has completed end to end with read-back. ([evidence](docs/evidence/2026-11-17-live-retake/README.md))                                                                                                                                                                     |
| **Submitted**             | Codegeist 2026 entry on [Devpost](https://devpost.com/software/promisory). Marketplace version 4.3.0 has passed Atlassian’s technical review; its listing is in review. ([submission links](docs/evidence/2026-11-16-release-rollout/submission-links.md))                                                                                                                                                    |
| **Not yet available**     | Governed writes on customer sites: Apply is held until an execution service is set up for that site. The slip-budget authorization policy is still a draft ([policy](docs/authority/promisory-dci-policy.slip-budget-v1.draft.json)).                                                                                                                                                                         |
| **Known limitation**      | The authority grant from the 18–19 November recovery test is still unresolved. It was issued before the fix that binds every grant to its expected effect. ([operator review](docs/authority/recovery-operator-review.md))                                                                                                                                                                                    |

## How it works

The Forge UI, Rovo actions and MCP tools all call one domain service. Permissions, assessments and the commitment lifecycle are therefore decided in one place. Rovo and MCP summaries come from one pure function, the commitment brief, so an answer cites the same facts the workspace shows. Commitments, reviews and readiness gates are stored in Forge SQL with optimistic concurrency. A single allowlisted remote executor performs the Jira due-date change: Decionis authorizes it, and AgentSafe enforces it.

| Path                                               | Contents                                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `apps/forge`                                       | Jira workspace and issue panel, Confluence macro, Rovo actions, MCP tools, Forge entry points    |
| `apps/remote`                                      | The Jira due-date executor, its invocation boundary, operation journal and encrypted claim store |
| `packages/contracts`                               | Versioned, runtime-validated contracts (zod)                                                     |
| `packages/domain`                                  | Commitment lifecycle, impact assessment, reviews, slip budgets and recovery                      |
| `packages/integrations-*`                          | Atlassian and Decionis adapters                                                                  |
| `packages/design-system`, `packages/test-fixtures` | Tokens, licensed fonts, fictional example data                                                   |
| `tests`                                            | Domain, contract, permission, authority, recovery and browser tests                              |

## Develop

```sh
npm run check        # types, unit and contract tests, builds, manifest, bundle, release profiles
npm run test:e2e     # browser tests with axe accessibility scans
npm run eval:rovo -- answers.json   # grade Rovo answers captured from a test site
```

Continuous integration runs both on every push and pull request. It never deploys. Installing on a Jira site is a separate procedure: see [development and installation](docs/runbooks/development-and-installation.md).

## Troubleshooting

- **Playwright can't find a browser.** Run `npx playwright install chromium`, or use the installed Google Chrome: `PROMISORY_BROWSER_CHANNEL=chrome npm run test:e2e`.
- **Browser tests changed files under `docs/evidence`.** Screenshots go to an evidence folder by default. For local runs, send them elsewhere: `PROMISORY_EVIDENCE_DIRECTORY=/tmp/e2e npm run test:e2e`.
- **`release:check` says the profiles are stale.** The generated release profiles no longer match the source. Run `npm run release:profiles`, then `npm run check`.
- **Apply always ends in "Held".** This is expected unless that site has a verified execution service. The held panel names what is missing. Nothing in Jira changes.
- **An approver never sees a review request.** Review requests appear only in the Promisory inbox; no email is sent. The approver needs an **Approver** role in **Connections**. Proposals expire after 30 minutes.

## Documentation

- [Development and installation](docs/runbooks/development-and-installation.md) · [Judge installation](docs/runbooks/judge-installation.md) · [Live acceptance](docs/runbooks/live-acceptance.md)
- [Architecture decisions](docs/decisions) · [Authority and policies](docs/authority/README.md)
- [Evidence by release](docs/evidence) · [Release dossier](docs/submission/release-dossier.md) · [Privacy and data handling](docs/submission/privacy-and-data-handling.md)
- [Product specification and design system](docs/product/README.md), including the lifecycle supplement, brand assets and font licenses
