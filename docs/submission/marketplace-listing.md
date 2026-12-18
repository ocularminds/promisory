# Promisory · Atlassian Marketplace listing copy

Updated 18 December 2026.

**Status.** App 261938314, *Promisory for Jira*, partner Decionis Inc. Version **4.3.0** has passed Atlassian’s technical review; the listing is in review on ticket [ECOHELP-188076](https://ecosystem.atlassian.net/servicedesk/customer/portal/34/ECOHELP-188076). The earlier submission was [ECOHELP-186301](https://ecosystem.atlassian.net/browse/ECOHELP-186301). Publication is manual. The Privacy & Security answers were submitted on 3 December (§8).

**Next version.** The next deployment includes PRs #14, #16, #20 and #22. PR #22 adds **Ask Rovo** on each commitment and the cited commitment brief behind it. Rows marked **CHANGE** describe that build. Send them once it is deployed, and send the Rovo rows only after the golden-question check in §10 passes.

**How to change the listing.** The listing editor is locked while approval is pending. Rows marked **CHANGE** differ from the submitted listing. Send them to Atlassian through the review ticket, as was done for the 17 November media update. That is an owner action. Character counts in brackets were measured.

**Voice.** Calm and precise. Say what changes for the team and back it with something the product does. No superlatives, no invented ROI, and nothing implying that Atlassian built or endorses the app. Never put an Atlassian product name first in the app name.

**Claims rule.** Describe only what a customer can switch on today. Governed Jira writes run only on the bound test installation. Customer executor provisioning is launch work ([ADR 0021](../decisions/0021-production-origin-and-journal-retention.md)). The slip-budget authorization policy is an unpublished draft ([policy](../authority/promisory-dci-policy.slip-budget-v1.draft.json)). On every other site, Apply is held and the app says why.

---

## 1. Identity

| Field | Limit | Copy |
|---|---|---|
| **App name** | 60 | `Promisory for Jira` [18] |
| **Tagline** | 130 | `See which promises a Jira change puts at risk, act within agreed limits, and prove delivery against the original commitment.` [124] |
| **Summary** (shown in search) · **CHANGE** | 250 | `Know when a Jira change threatens a customer or launch promise, who can act, and whether the promise was kept. Linked to your real Jira hierarchy, owners and PRD requirements.` [175] |

The summary now leads with the customer's problem rather than the mechanism. The submitted text began "Promisory links customer and launch commitments to real Jira work…".

The rules forbid the words *Atlassian, plugin, beta, add-on* and *app* in the name, and the name must not start with *Jira*.

---

## 2. Highlights (exactly three)

The current media is the 17 November installed-app set: `inbox-live`, `governed-recovery-live` and `outcome-live`, with 580×330 previews ([media package](assets/ui-retake-2026-11-17)). The next version (PRs #14, #16, #20 and #22) renames headings and filters and changes the review and Rovo flows, so recapture all three from that build. Do not include edited Atlassian logos, other vendors' apps, real names or the "Dev" badge.

### Highlight 1: Spot risk the moment work changes

- **Title** [50]: `See what a change puts at risk` [30]
- **Summary** [220]: `Reopen a bug, add a blocking link or edit a PRD section, and Promisory shows which commitments are affected, the owners who can act and any stated value at stake, filtered to what each person may see.` [200]
- **Caption** [220]: `A reopened bug on the delivery path immediately shows the customer promise it threatens, its owner and the value stated when the promise was agreed.` [148]

### Highlight 2: Recover without breaking trust · **CHANGE**

The submitted text promised that "small, reviewed date changes inside an agreed slip budget are authorized and applied to Jira". A customer cannot get that today. Replace it with:

- **Title**: `Recover with an independent review` [34]
- **Summary**: `Compare repair, scope and renegotiation options. Every Jira date change needs an independent reviewer, slip budgets show what is used and left, and the original promise stays on record.` [185]
- **Caption**: `On our test site, a reviewed date change is authorized, applied and read back from Jira. Elsewhere it is held, with the reason, until governed execution is set up.` [163]

### Highlight 3: Prove delivery, not just status

- **Title**: `Prove the promise was kept` [26]
- **Summary**: `A closed ticket is not a delivered outcome. Verify each commitment against its agreed conditions, track promises kept by their original date, and keep later regressions visible.` [177]
- **Caption**: `The designated verifier accepts the agreed evidence. A linked deployment supports the decision; it does not replace it.` [119]

### Additional screenshots (up to 5 per highlight; captions ≤ 220)

| Attach to | Capture | Caption |
|---|---|---|
| H1 | Jira issue panel on the bug | `From the engineer's bug: the commitment it blocks, the path to it and who to coordinate with.` [93] |
| H1 | Rovo turning a PRD into candidates | `Ask the Promisory agent in Rovo to turn a PRD into candidate commitments, each cited to the exact section. People confirm the owner and date.` [141] |
| H1 · **CHANGE** (new) | A commitment's **Ask Rovo** answer to "Why is this at risk?" | `Ask Rovo from a commitment: the answer cites the blocking Jira item by its key and names who decides. Rovo can draft a stakeholder update for you to send; it cannot approve, apply or send.` [188] |
| H1 | Work map with the typed path | `Your real Jira hierarchy: stories, tasks and bugs stay peers, and blocking links are shown as dependencies, not invented parents.` [129] |
| H2 | Recovery comparison with the slip check | `Repair the blocker, reduce scope or renegotiate the promise. The slip check shows how much of the agreed budget a date change uses.` [130] |
| H3 | Promise ledger | `Project-level reliability against original dates, notice before a slip and the stated value at risk. No individual rankings.` [124] |
| H3 | Confluence macro on the PRD | `The PRD shows which commitments rely on it and whether the latest edit still applies to the release-readiness review.` [117] |

---

## 3. More details (≤ 1000 characters) · **CHANGE**

```
For software teams that promise outcomes to customers, launches and other teams, and deliver them in Jira and Confluence.

• Commitments with one accountable owner, a deadline in an explicit time zone and checkable acceptance conditions
• Works with your configured Jira hierarchy; initiatives without native levels appear as labelled planning links
• Versioned PRD requirements: an edit to the relevant section flags the affected commitments and readiness reviews
• Rovo agent and MCP tools give cited summaries and draft updates, but cannot approve, apply or send
• Independent review for every Jira date change, with slip budgets measured from the agreed date
• Leaders see promises kept by the original date and how early customers were warned, per project, never per person
• Every view, answer and export rechecks the user's current access; Teamwork Graph context stays inside Atlassian

Documentation: https://github.com/ocularminds/promisory#readme
Support: https://decionis.com/contact
```

Measured at **994 characters**. Changes from the submitted text:
- Governed apply is no longer listed as a feature.
- The Rovo line now covers cited summaries and update drafts (PR #22), and says the agent cannot send.
- A line for the buyer (leadership reliability) is added.
- The draft URL placeholders are replaced with the published README and contact page. Confirm that these match the documentation and support URLs already saved in the listing.

---

## 4. Visual assets

| Asset | Spec | Current file |
|---|---|---|
| Logo | 144×144 PNG | [`marketplace-logo.png`](assets/marketplace-logo.png) |
| Banner | 1120×548 PNG | [`marketplace-banner-v2.png`](assets/marketplace-banner-v2.png): "See what's at risk. Act within limits. Prove delivery." |
| Video | YouTube | Sent on 17 November: <https://www.youtube.com/watch?v=4-14LxhZySo> (2:19). A new demo of the build with PRs #14, #16, #20 and #22 is being recorded ([script](devpost/submission-v3.md#5-demo-video-for-todays-build)). Send its link through the ticket once it is published, so the listing video matches today's build. |

---

## 5. Categories and keywords

- Primary: **Project management** (or delivery/release management if offered)
- Secondary: **Reporting** or **Workflow**

Search terms to work into copy (the form has no keyword field): commitments, delivery risk, release readiness, PRD traceability, dependencies, customer promises, independent review, Rovo agent, stakeholder updates.

---

## 6. Release and support fields

| Field | Value |
|---|---|
| "What's new" for the next version · **CHANGE** | `Ask Rovo on each commitment: cited answers on risk and recovery, and stakeholder update drafts you review and send. Review requests reach the approver's inbox, slip budgets count from the agreed date, and Apply asks for confirmation.` [233]. Describes PRs #14, #16, #20 and #22. Use it when that build is the version under review or the next version. |
| Customer terms | <https://decionis.com/terms> (submitted; not the standard agreement) |
| Privacy statement | <https://decionis.com/privacy> |
| Support | support@decionis.com · <https://decionis.com/contact> |
| Privacy and DPA requests | privacy@decionis.com · <https://decionis.com/trust#dpa> |
| Security contact | security@decionis.com |
| Atlassian Community link | Off until support coverage exists |
| Pricing | See [pricing and editions](marketplace-pricing-and-editions.md): $10 flat for 1–10 users, then $4.90, $3.20, $2.00 and $1.10 per user in progressive bands. Do not advertise an Advanced edition; editions are not implemented. |

---

## 7. Submission details Atlassian asks for

### Scope justifications

| Scope | Why Promisory needs it |
|---|---|
| `read:jira-work` | Read the selected project's issues, hierarchy, links, statuses and due dates, as the current user, to trace impact |
| `read:jira-user` | Resolve owners, reviewers and verifiers by account ID and check that they are active |
| `write:jira-work` | Apply one reviewed, authorized change to a Jira issue's due date. No other field is written |
| `read:page:confluence`, `read:space:confluence`, `read:confluence-content.summary` | Read selected PRD and lifecycle pages, as the current user, to map requirements and detect edits to their sections |
| `storage:app` | Store commitments, reviews, readiness gates, change signals and preferences in Forge SQL |
| `read:graph:issue:jira`, `read:graph:user:atlassian`, `read:graph:project:jira` | Teamwork Graph context for assigned work and project-scoped traversals |
| `read:graph:team:atlassian` | Show teams linked to the project as discovered context (never as a role) |
| `read:graph:goal:atlassian` | Show goals linked to supporting work as labelled planning context |
| `read:graph:deployment:external` | Show deployments linked to supporting work as candidate delivery evidence |
| `read:app-user-token` | Let the optional executor perform the reviewed Jira date change as the current user for that one invocation, without a broader app token |

### Remote host and data sent

| Host | Data sent | Why |
|---|---|---|
| `https://promise.decionis.com` (Marketplace profile; [ADR 0021](../decisions/0021-production-origin-and-journal-retention.md)). It currently serves only the bound test installation. | Installation, cloud and principal identifiers; operation and proposal hashes; idempotency key; Jira issue ID; the issue's last-updated timestamp; the current and requested due dates; and, when a budget exists, the server-computed within-budget flag and budget days. No issue text, page content or Teamwork Graph data | Request institutional authorization and perform one enforced, allowlisted Jira due-date change, then reconcile its result |

---

## 8. Privacy & Security tab (submitted 3 December 2026)

Marketplace confirmed "Responses submitted successfully" on 3 December at 09:19 UTC; the answers went live immediately. Keep this summary in step with any later change, and change the answers only with the owner's confirmation.

| Question | Submitted answer |
|---|---|
| End-user data stored outside Atlassian | Yes, when governed Jira changes are enabled. The data: the requester's account ID; tenant, installation and issue IDs; current and requested dates; revision timestamp; operation hashes; authority references. Recovery material is sealed while a claim awaits finalization |
| Additional processing outside Atlassian | Forge's short-lived current-user token, held in memory for identity, permission checks and the approved action. No issue descriptions, page bodies or Teamwork Graph data |
| Operational logs | Yes. Bounded diagnostic records can carry identifiers; Azure Central US. Sharing them is optional for core functionality |
| Remote APIs for other tools | No. The executor accepts only authenticated, installation-bound Forge requests; Atlassian hosts the Rovo and MCP integrations |
| Hosting subprocessor | Microsoft Azure, United States, for the optional executor, its encrypted journal, claim vault and diagnostic logs |
| Residency | No customer-selectable region or migration; the executor uses Azure Central US |
| Retention | Journal deleted 90 days after uninstall. Unresolved claims are kept until reconciled. Forge records: administrator-set 30–365 days, default 180 |
| Privacy controls | Closed accounts pseudonymized; change events hold IDs and field names only; exports recheck access and exclude Teamwork Graph data |
| Encryption and credentials | Full-disk encryption at rest plus AES-256-GCM for recovery material. No Atlassian passwords or personal access tokens |
| GDPR / CCPA | Decionis acts as processor and service provider for customer data. Standard Contractual Clauses apply for EEA transfers. DPA on request |
| CAIQ Lite | Not completed |
| Compliance certifications | None claimed for the app |

The commitment brief and Ask Rovo (PR #22) add no scope, remote host or data flow. Rovo answers stay in Atlassian, and the MCP brief excludes Teamwork Graph data like the other MCP views. No answer above needs to change for them.

The app is **not** eligible for "Runs on Atlassian", because of the optional remote executor. Do not claim it.

---

## 9. Reviewer notes

```
Promisory reads Jira and Confluence as the current user and rechecks access for every view, answer and export.
To review on your own site:
1. Install, open Apps → Promisory, choose one project in Connections.
2. Create a commitment and link an issue; reopen a linked bug to see the change notice.
3. Open the commitment and, under Ask Rovo, choose "Why is this at risk?". The answer cites the Jira items behind it.
The only write is a Jira due-date change. It needs an independent reviewer and the vendor's authorization service, which is configured per installation. On your site, Apply is held by design and the app says why.
To see a successful governed change, use our dedicated test site; we will invite two separate reviewer accounts on request. A recording of a hold, approval, read-back and authority receipt: <link to the new demo once published>
```

---

## 10. Checklist

- [x] Marketplace identity registered, separate from the judge and development apps; release profiles checked
- [x] Production origin declared (`promise.decionis.com`); test host not listed
- [x] Partner profile, terms, privacy policy, support, privacy and security contacts published
- [x] Logo, banner and three highlight screenshots from the real app (replacement media sent 17 November)
- [x] Privacy & Security answers submitted (3 December)
- [x] Pricing bands entered; licensing enabled only in the Marketplace profile
- [x] Listing submitted; review ticket ECOHELP-188076 recorded
- [x] Technical review of version 4.3.0 passed
- [ ] Deploy the next version (PRs #14, #16, #20 and #22): rerun `npm run release:profiles` first
- [ ] On the deployed test site, ask the nine golden Rovo questions and grade them with `npm run eval:rovo -- <answers.json>`; keep the answers under `docs/evidence/<release-id>/`
- [ ] **Send the CHANGE rows (summary, Highlight 2, the new Ask Rovo screenshot, More details, "What's new") through the review ticket**
- [ ] Recapture the highlights from the deployed build
- [ ] Before any claim that in-budget changes proceed without escalation: approve and publish the slip-budget policy and provision the customer executor
