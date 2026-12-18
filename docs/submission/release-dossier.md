# Draft release and submission dossier

Candidate 0.1.0 · 11 November 2026 · **unpublished; development live checks recorded; release acceptance incomplete**.

> **Status 18 December 2026.** This dossier describes the 11 November candidate and is kept as a record. Since then:
>
> - Development is at 4.3.0, the judge build is installed, and Marketplace version 4.3.0 has passed technical review, and its listing is in review (ECOHELP-188076).
> - Reviewed Jira date changes completed under the reusable policy (KAN-6, KAN-7).
> - The Devpost entry and the demo video are published.
> - The 18–19 November recovery grant is still unresolved.
>
> For current state, use the [release rollout evidence](../evidence/2026-11-16-release-rollout/README.md), the [Marketplace listing](marketplace-listing.md) and [Devpost submission v3](devpost/submission-v3.md).

This dossier prepares a reviewable release. It does not authorize or record production deployment, public publication, a video upload, outreach, pricing or a paid hosting resource. Replace every pending item with verified owner information and installed evidence before submission.

## Current installed evidence

Promisory **3.6.0** is deployed in development, with the existing Jira/Confluence installation Up-to-date on major 3 on `decionis-promisory.atlassian.net`. The test executor is in verified ENFORCEMENT. These observations belong to that development installation; they do not establish a judge or Marketplace installation.

| Observed behavior                                                                         | Evidence and limit                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Real Jira hierarchy, explicit dependencies and restricted-user filtering                  | [Test-site observations](../evidence/2026-11-10-live-test-site/README.md); this tenant has no configured level above epic                                                                                  |
| Rovo shared tools and actual Teamwork Graph query                                         | [Test-site observations](../evidence/2026-11-10-live-test-site/README.md); broader pagination, partial-access and model cases remain open; no Graph payload belongs in a public artifact                   |
| Requirement drift, retained readiness review and designated outcome acceptance/revocation | [Implementation evidence matrix](../implementation-report.md); additional lifecycle cases remain open                                                                                                      |
| Authenticated installed Forge invocation and matching native user                         | [Hosted invocation evidence](../evidence/2026-11-11-hosted-invocation/README.md)                                                                                                                           |
| Independently reviewed KAN-2 change, 12 → 18 November 2026                                | [Normal live governed action](../evidence/2026-11-11-governed-write/README.md): one acknowledged native write, matching read-back, claimed grant and recorded finalization                                 |
| Lost-response recovery                                                                    | [Approved injected-loss test](../authority/recovery-test-plan.md): native 204, restart and exact history verified; original grant lacks its effect commitment, so authority reconciliation remains blocked |
| Local regression suite                                                                    | [139 tests across 20 files](../evidence/2026-11-11-recovery-test/effect-binding-local-validation.json); synthetic checks are not installed acceptance                                                      |

The approved normal write leaves the commitment's agreement deadline and fulfillment independent. No judge sharing link, Marketplace listing, public video or submission is available yet.

## Prepared product copy

**Name:** Promisory  
**Tagline:** Keep every commitment connected.  
**Category proposal:** Apps for Software Teams  
**Short description:** Connect explicit commitments to Jira work, accountable people and verifiable outcomes. Follow dependencies, review exact recovery proposals and keep the original promise visible.

**Long description draft:**

Promisory gives a delivery team a shared view of what it has agreed to deliver, who has accepted accountability, when the outcome is due and which evidence will establish success. It connects those agreements to Jira's actual work hierarchy and dependencies, alongside selected Confluence strategy, discovery, requirements, readiness, release and learning artifacts.

When work or requirements change, Promisory explains affected commitments through typed paths and explicit source versions. Missing access and stale evidence remain visible. Owners accept agreement changes separately from engineering schedule edits, so moving a Jira date does not silently renegotiate a promise.

The release includes Rovo read/proposal tools backed by the same domain service as the workspace, permission-filtered Teamwork Graph context, and one optional controlled action: a reviewed Jira due-date change through a configured Decionis/AgentSafe execution boundary. Enabling that action requires a separately configured remote, institutional policy and verified enforcement. A review, readiness gate, authorization, native write and fulfilled outcome remain distinct records.

**Publication condition:** The development installation has live Rovo/graph observations and a verified normal governed action, with the limits recorded above. Complete the remaining acceptance cases and fresh judge/Marketplace installations before presenting these paragraphs as claims for those release profiles. Keep fixture screenshots visibly labelled and never describe them as connected customer data.

## Release assets and listing fields

| Field                                     | Prepared artifact or required owner input                                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| App icons and SVG                         | [Brand directory](../../packages/design-system/brand/) with 256/512 px icons, SVG mark/logo and local font licenses                                          |
| Screenshots                               | [Local evidence](../evidence/2026-11-10-local-p0/README.md), visibly labelled example data; replace with permitted installed-app captures for a live listing |
| Documentation                             | [Setup](../runbooks/development-and-installation.md), [acceptance](../runbooks/live-acceptance.md), [implementation scope](../implementation-report.md)      |
| Vendor/legal identity                     | Decionis Inc (Marketplace partner)                                                                                                                           |
| Support route and URL                     | support@decionis.com and https://decionis.com/contact; no response-time guarantee is stated                                                                  |
| Public documentation URL                  | Pending approved hosting/publication                                                                                                                         |
| Privacy policy / data-processing details  | [Draft data handling](privacy-and-data-handling.md); legal controller, host regions, provider/subprocessor details and actual retention need confirmation    |
| Licensing and price                       | Licensed Marketplace profile prepared; actual billing, trial eligibility and prices not selected                                                             |
| Marketplace app/version                   | App 261938314, version 4.3.0; technical review passed, listing in review                                                                                     |
| Marketplace listing or review-ticket link | ECOHELP-188076 (earlier: ECOHELP-186301)                                                                                                                     |
| Judge app and sharing link                | Registered; link saved in Devpost and the ignored `release/judge-install-url.txt`                                                                            |
| Repository URL/visibility for submission  | Confirm the intended reviewable repository and owner-approved visibility                                                                                     |
| Public video / Devpost link               | https://devpost.com/software/promisory; video https://www.youtube.com/watch?v=KiBMvIdfnn0                                                                    |
| Runs on Atlassian                         | Not claimed for the external authority architecture                                                                                                          |

## Reviewer procedure

Use the fresh judge installation and the owner's fictional pilot data on its test site. Follow the bounded workflow in [live acceptance](../runbooks/live-acceptance.md): accepted commitment → real work and PRD mapping → blocking defect → source-backed Rovo explanation → independent review → held/authorized exact due-date action → read-back and receipt → readiness applicability → designated outcome acceptance. Verify that a restricted user sees only permitted data. Keep the customer deadline unchanged when testing the engineering due date.

If the executor is unconfigured or shadow-only, describe the action as unavailable/assessment-only and retain the hold. Do not enable a weaker judge policy just to obtain a green result. Judge and Marketplace code must pass the source/equivalence check; they may differ only in app identity, licensing and remote origin/binding.

## Prepared demonstration outline

Target duration: approximately 4 minutes 30 seconds. No video was recorded or uploaded.

| Time      | Screen and evidence                                                          | Narration intent                                                                          |
| --------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 0:00–0:25 | Goal, initiative, selected PRD and accepted commitment                       | State the promised outcome, owner, beneficiary, original deadline and evidence conditions |
| 0:25–1:00 | Native hierarchy and explicit bug→task dependency                            | Show story/task/bug peers and the real affected commitment path                           |
| 1:00–1:40 | Source change, requirement mapping and role views                            | Explain why the finding changed and what remains unknown                                  |
| 1:40–2:20 | Installed Rovo answer and real graph source reference                        | Show tool evidence and an internal proposal, not a scripted sample reply                  |
| 2:20–3:25 | Exact recovery comparison, independent review, held case and successful case | Show authority, one native effect, read-back and recorded finalization separately         |
| 3:25–4:00 | Gate source drift and outcome acceptance                                     | Preserve the old gate review and original deadline; distinguish delivery from adoption    |
| 4:00–4:30 | Actual installation and submission links                                     | State only verified release availability and measured observations                        |

Use a permitted test issue and two real test users. Crop/redact customer information and never reveal tokens, API keys, signing material or admin secrets. Local example screenshots may illustrate UI work but cannot substitute for the required live integration story. If a pilot measure is unavailable, describe the observation and proposed measure without inventing ROI.

## Release notes draft

The first candidate adds structured commitments and owner acceptance, lifecycle artifacts and requirement mapping, deterministic work-impact paths, role views, versioned reviews, due-date execution/reconciliation adapters, condition-based fulfillment, Rovo tools, a Confluence macro and a quiet in-app inbox. It preserves the supplied blue identity and local fonts, with keyboard, narrow-screen and error-state handling.

Known boundaries: one commercial-cloud site, a bounded pilot project set, one external mutation type, no broad traffic interception, no inferred organization chart or productivity ranking, no external messaging, no MCP bonus claim, and no automatic document-tree publication. The normal development write is verified; complete authority recovery for the injected-loss test, broader installed interoperability, performance, final retention/export/uninstall guarantees and distribution acceptance remain pending.
