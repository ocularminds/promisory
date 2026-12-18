# Codegeist 2026 submission pack

16 November 2026 · Phase 6 of the [closure plan](../reviews/2026-11-16/gap-report.md). Status updated 18 December 2026.

**Status.** The entry is submitted on [Devpost](https://devpost.com/software/promisory) and the demo video is published. Marketplace version 4.3.0 has passed Atlassian’s technical review; its listing is in review (ECOHELP-188076). Copy for the final edit before the deadline is in [Devpost submission v3](devpost/submission-v3.md). The listing changes are in [Marketplace listing](marketplace-listing.md). The plan below is kept as written on 16 November, with corrections where it claimed more than the product does.

Deadline: **22 Dec 2026 21:00 Europe/Stockholm**; internal cutoff 22 Dec 12:00. The existing Devpost draft (submission 1294240) and its prepared copy are in the working-tree folder `docs/submission/devpost/`, which is not committed in this stack. Update that draft with the copy below.

## 1. Positioning

**One-liner (Devpost "elevator pitch", ≤ 200 chars):**
> See which customer promises a Jira change puts at risk, act within limits an agent can't bypass, and prove delivery.

(Updated 18 December; the live pitch is the 150-character version in `devpost-story-applied.md`.)

**Category:** Apps for Software Teams. **Bonus selection:** the saved form allowed one selection. Keep **Best Agents (Rovo)**: the agent reads a PRD, proposes cited commitments, traces impact and drafts recovery through shared services, and cannot approve itself. Before submitting, re-check the rules page by hand. If several bonus selections are allowed, add Teamwork Graph (deployments, goals and teams in the workflow), Atlassian MCP (`rovo:mcp` tools with a graph-egress guard) and Marketplace (review-ticket URL), each only once its evidence exists.

## 2. Story copy (outcome-led; replaces the "What it does" section of the draft)

**The problem.** Jira can say a release is 92% done while the promise behind it, to a customer, a launch or a partner team, is about to break. Status rollups average away the one blocker that matters, deadlines get silently moved, and "done" means a ticket closed rather than an outcome delivered.

**What Promisory does.**
1. **Promise radar.** Every accepted commitment is linked to the real Jira hierarchy, explicit dependencies and versioned PRD requirements. When a bug is reopened, a Blocks link is added or a PRD section changes, Promisory shows within a refresh which commitments, beneficiaries and stated value are now exposed, and who can act.
2. **PRD → owned promises.** The Rovo agent reads a permitted PRD, proposes candidate commitments cited to the exact section and revision, and leaves owner, deadline and acceptance for a person to confirm.
3. **Governed recovery.** Changing a Jira date goes through exact review and Decionis institutional authorization, with a grant claimed, the write read back and the result reconciled if uncertain. Moving a Jira date never silently moves the promise. Slip budgets are measured cumulatively from the agreed dates ([ADR 0024](../decisions/0024-cumulative-slip-budget.md)). The policy that would let in-budget changes skip escalation is still an unpublished draft, so do not claim it.
4. **Proof of delivery.** A commitment is fulfilled only when its agreed acceptance conditions are verified. Linked deployments from Teamwork Graph are candidate evidence, the designated verifier decides, and regressions stay visible.
5. **A promise ledger.** Stated value exposed, promises kept by the **original** date, and how many days before a deadline the beneficiary heard about a slip. Project-level only, with no individual rankings.

**Built with.** Forge (Custom UI, Forge SQL, triggers and scheduled jobs), Rovo agent and actions, Teamwork Graph curated queries, a `rovo:mcp` server, Jira and Confluence REST, Decionis and AgentSafe for execution authority, TypeScript, React and Zod. Claims about tests and live checks come from `docs/evidence/` only.

**What's next.** Pilot with three design-partner teams and measure time to the first evidence-linked finding, notice lead time and reliability against their own baseline. No customer results are claimed yet.

## 3. Video script (4:30, real app on the test site; example-mode images are not used)

| Time | Beat | Shown in the real app | Evidence needed first |
|---|---|---|---|
| 0:00–0:20 | Problem: "92% done, promise about to break" | Overview: promise ledger with stated value exposed | Ledger on test data with entered values (label them as entered values) |
| 0:20–0:55 | PRD → candidates with Rovo | Rovo: "Turn this PRD into candidate commitments"; owner accepts one | R03 passes |
| 0:55–1:40 | Bug reopened → promise radar | Reopen MX bug and add a Blocks link → What changed card and inbox notice; issue panel shows the commitment and owner | Event-to-notice latency recorded |
| 1:40–2:15 | Ask Rovo and use the IDE | Rovo R01 answer with citations; the same question through an MCP client with no graph fields in the response | R01, R12 |
| 2:15–3:15 | Governed recovery | Slip inside the budget → SUCCEEDED with read-back; slip outside it → HELD with reason; original deadline still shown | Selector switch done; slip policy published, otherwise show the reusable policy SUCCEEDED plus a non-bound HELD |
| 3:15–3:55 | Proof of delivery | Graph relations panel: deployment as candidate evidence; verifier accepts; adoption measured separately | Graph selections recorded |
| 3:55–4:30 | Install and close | Judge install link, Marketplace ticket, repository; "measured on our test site" numbers only | Submission links |

Say plainly, on screen or in narration: the test site has no Premium hierarchy above epics, so initiatives are labelled planning links.

## 4. Final checklist (status 18 December 2026)

| Item | Owner | Status |
|---|---|---|
| Merge PRs #2–#6 in order (stacked) | Owner review | Done (merge baseline `a03cb33`) |
| Executor selector switch to the reusable policy `33c97bbd…` | Owner | Done; valid to 31 January 2027 |
| Deploy the new major version to development; admin approves scopes and MCP | Owner | Done (development 4.3.0) |
| Executor image rebuild for slip signals; publish the slip-budget policy after approval | Owner | Open. The policy remains a draft; the product computes cumulative slip (PR #16) |
| Run `docs/runbooks/release-acceptance.md` | Owner with agent | Live checks recorded in `docs/evidence/2026-11-16-release-rollout/`; the November recovery grant remains unresolved |
| Register judge and Marketplace identities; judge share link; listing submitted | Owner | Done; technical review passed, listing in review on ECOHELP-188076 |
| Judge guest accounts on the test site; credentials only in the Devpost private testing field | Owner | Confirm. No repository evidence records them, which is correct for credentials; check that the private field holds working accounts |
| Record and upload the public YouTube video (< 5 min) | Owner | Done (3 December, captioned) |
| Update Devpost: pitch, story, App ID, install link, video, bonus, survey, eligibility, terms | Owner | Submitted; optional final edit with [v3](devpost/submission-v3.md) |
| Deploy PRs #14 and #16 to the judge build; recapture the gallery | Owner | Deploying 18 December; see v3 §0 and §3 |
| Record and publish the demo video for today's build; replace the demo field link | Owner | In progress; script in v3 §5 |
| Final edits before 22 Dec 21:00 Stockholm | Owner | Open |
