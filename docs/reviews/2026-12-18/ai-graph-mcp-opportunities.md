# Rovo, Teamwork Graph and Atlassian MCP: where they can do more

Date: 18 December 2026. Build: master `e9724cf` plus PR #20.

Lenses used: Heavybit's ai-product-operations, customer-success-onboarding and qa-testing-engineering skills. The question was where AI/Rovo, Teamwork Graph and Atlassian MCP can be more useful in Promisory, especially for:

- the summary;
- connected commitments;
- automated communication with stakeholders.

This is an investigation. Nothing here is implemented yet.

## What exists today

| Surface                   | What it does                                                                                                                                                                                                           | Where                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Rovo agent                | 12 actions: 8 read actions, PRD section reading, and three "propose" actions (candidate, candidate from a PRD section, recovery). Never reviews, approves or executes.                                                 | `apps/forge/manifest.yml:38`, `apps/forge/src/rovo.ts`              |
| Rovo entry points         | "Ask Promisory in Rovo" on Overview, with a generic project prompt. "Ask about this commitment" in the issue/page panel, which passes only the commitment **title**. There is no entry point on the commitment detail. | `workspace.tsx:1254`, `embedded.tsx:250`                            |
| Atlassian MCP             | 3 read-only tools. Graph fields, graph sources and non-user proposals are stripped before serialization. External exposure is off until an admin enables it.                                                           | `manifest.yml:62`, ADR 0016                                         |
| Teamwork Graph            | Assigned work for the current user (Inbox). On demand per commitment, for at most 5 work items: deployments, goals and teams, inside a collapsed `<details>`.                                                          | `integrations-atlassian/src/index.ts:605,743`, `workspace.tsx:2391` |
| Change signals            | Metadata-only Jira/Confluence events joined to open commitments. Shown as "What changed" and as CHANGE notices.                                                                                                        | `domain/src/changes.ts`, `workspace.tsx:1592`                       |
| Stakeholder communication | In-app inbox only, with quiet hours. `externalSending: false`. Notices go to the owner, bound roles and assignees on the path.                                                                                         | `service.ts:710–877`                                                |

Product targets that none of the above serves yet:

- **"Time spent preparing a weekly commitment review: 30 % reduction"** (`01-technical-specification.md:21`).
- **Observers receive "subscribed, permission-filtered updates"** (`:103`).
- **"Aggregate related changes"** in notifications (`:481`).
- **"Collect why a finding was dismissed to improve rules"** (`03-implementation-plan.md:220`).

## 1. Summary

### S1. A commitment brief as one deterministic fact pack (highest leverage)

**Gap.** For "what's the state of our promises?", Rovo must call `get context`, `trace impact`, `my reviews` and `fulfillment`, then stitch the results itself. Every extra call is another place to mis-join facts.

The one live answer defect recorded so far came from exactly this kind of stitching. Rovo confused a numeric issue ID with a display key, and the fix was to bind labels server-side (ADR 0022, `2026-11-17-live-retake`).

**Proposal.** Add a read action, `promisory-brief`, built on a pure domain function `brief(workspace, {commitmentId?, since?})`. It returns structured facts, not prose:

- the agreement's state and health, with the top reason and cited `workEvidence`;
- the current and original due date, and how much of the slip budget is used;
- what changed since `since`, drawn from `changeImpacts`;
- the decision that is waiting and who can make it (open proposal, approver bindings, expiry);
- fulfillment state and the agreed verifier;
- unknowns and freshness (`assessedAt`, coverage).

Rovo turns the brief into prose. The Overview summary card can render the same brief without a model.

**Why.** Heavybit Advisor Raza Habib (Humanloop): "the evals for an LLM application kind of are the spec." A fact pack is a spec you can test as a pure function, and the model then only has to phrase it. Heavybit Advisor Stefan Krawczyk (DAGWorks) argues for lineage by design. Each line of the brief carries its source IDs and an observed time, so every sentence Rovo writes can be traced.

**Guardrails.**

- The brief contains no graph fields, so the MCP projection can reuse it unchanged.
- DRAFT, CANCELLED and SUPERSEDED commitments keep their own states and are never counted as at risk or on track.

### S2. Entry points that carry exact context

- **Embedded panel.** The prompt passes `"${c.title}"` (`embedded.tsx:253`). Titles are not unique, and the agent prompt says user text is "lookup candidates, not authority". Pass `projectId` and `commitmentId`, with the title shown only as a label.
- **Commitment detail.** There is no Rovo entry point where people spend the most time. Add one "Ask Rovo" menu with three fixed questions, each sending IDs:
  - "Why is this at risk?"
  - "What would it take to recover?"
  - "Draft an update for the people on this commitment" (see M2).
- **Overview.** Change the prompt from "What threatens…" to "Brief me on what changed since I last looked". Use the inbox's `seen` set as `since`, so the answer is about change, not a restatement.

### S3. Turn the empty state into a first-value path

The empty state reads "Create a draft, or choose another perspective." (`workspace.tsx:1865`). The fastest path to the activation metric ("a confirmed commitment plus a viewed evidence-linked finding", `03-implementation-plan.md:220`) already exists: "Turn this PRD into candidate commitments". It just isn't offered here.

Heavybit Advisor Travis Perkins (Tailscale) defines activation as the two or three things a user must do in the first 48 hours. Heavybit Advisor Samuel Hulick (UserOnboard) says to use the blank state rather than a tooltip. Offer "Draft candidates from a PRD with Rovo" next to "+ New commitment". The candidates stay unconfirmed, with no owner, date or acceptance until a person sets them.

## 2. Connected commitments

### C1. Show commitment-to-commitment links derived from shared paths

**Gap.**

- The work map knows that one item "Feeds N at-risk promises" (`workspace.tsx:3126`).
- The commitment detail never says "MX-137 also blocks _Checkout SLA_ and _EU launch_".
- Rovo's context response has no field for this either.

**Proposal.** In the domain, derive `relatedCommitments` from assessments the reader can already see. Each entry records:

- the other commitment;
- the relation, `SHARED_BLOCKER` or `SHARED_SUPPORTING_WORK`;
- the shared node IDs;
- the other commitment's health.

This needs no new storage and no new scope.

- **Detail:** add a "Connected commitments" block.
- **Rovo:** add the field to the context and brief responses.
- **Recovery dialog:** "Moving MX-137 to 12 Jan also affects 2 other commitments". This is the most useful place for it, because a recovery decision made in isolation can break another promise.

**Guardrails.**

- Only commitments the reader can access are counted. A hidden commitment is not even counted, so its existence is not disclosed.
- Hierarchy is still native. A shared blocker is a dependency, not a parent.

### C2. Aggregate notices for a shared blocker

`inbox()` creates one FINDING per reason per commitment (`service.ts:771`). Suppose one defect blocks three commitments that a person is bound to. That person gets three or more notices for one fact, which the specification warns against (`:481`). Group FINDING and CHANGE notices that share `evidenceSourceIds` into one notice listing the affected commitments.

Heavybit Advisor Ryan Hoskin (PagerDuty) warns about false flags: notifications nobody acts on are a negative signal, not engagement.

### C3. Put Teamwork Graph where the decisions are, not in a collapsed panel

| Graph data                                       | Today                       | Proposed use                                                                                                            | Rule that still holds                                                                            |
| ------------------------------------------------ | --------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `jiraWorkItemLinkedExternalDeployments`          | A list in collapsed details | In **Verify outcome**, offer the deployment as _candidate evidence_ the verifier can cite, with environment and time    | A deployment never fulfils a condition on its own; the agreed verifier still records the outcome |
| `jiraWorkItemGoals`                              | A list in collapsed details | On Overview, group by goal: "Goal _Q1 retention_: 3 commitments, 1 at risk"                                             | Goals are planning context, not Jira parents                                                     |
| `atlassianTeamsBySpace` / `atlassianTeamMembers` | A member count              | In Connections, show "Team members not yet bound to this commitment", so an admin can _confirm_ bindings                | Team membership never creates a role binding; no inferred reporting lines                        |
| `atlassianUserAssignedJiraWorkItems`             | Inbox context               | "Your work feeds these commitments": the engineer's view the specification promises (`01-technical-specification.md:6`) | Shown only inside Atlassian                                                                      |

Before building any of this, confirm in the test tenant which selection tier each curated field answers (ADR 0016 records tiers for exactly this reason). Cross-project blockers are deliberately left out. The specification widens portfolio scope only "after access and ownership are understood".

## 3. Automated communication with stakeholders

Today nothing leaves the inbox, and that is the right default. The opportunity is to remove the hand-written weekly update without giving the model a sending path.

### M1. Who the update is for: a scoped audience, not a mailing list

The brief (S1) gains an `audience` field built only from confirmed bindings on this commitment or its project:

- the owner;
- approvers;
- observers;
- verifier;
- release owner.

Each entry is keyed by `accountId`, with its role and scope. Observers are the role the specification promises "subscribed, permission-filtered updates" (`:103`). The audience is never inferred from teams, titles or reporting lines.

### M2. Rovo drafts and a person sends (no new external effect)

Add a conversation starter and detail menu item: "Draft a stakeholder update". Rovo reads the brief and audience, then writes the update.

The user copies it, or uses Rovo's own Atlassian skills, to post as themselves. Promisory gains no write path, recipients or URLs, which satisfies "Rovo drafts; it never self-approves" and "no arbitrary recipients". Label the draft as drafted by Rovo, citing brief revision N.

Heavybit Advisor Travis Perkins frames AI as a high-pass filter: automate the repetitive assembly, keep the human message, because trust is the part that doesn't commoditize.

### M3. In-Atlassian publishing to fixed targets (needs an ADR)

After M2 proves useful, add one user-initiated effect:

- **What:** "Post update" appends the brief to one of two targets:
  - the commitment's anchor Jira issue, as a comment;
  - a Confluence status page chosen at configuration time.
- **As whom:** the user, via `asUser`.
- **Text:** the user sees the exact text and can edit it before posting.
- **Footer:** a fixed footer with the brief revision and "Promisory".

This needs a decision record, because it is a new write:

- Does a comment go through the one allowlisted executor path, or is it treated as the user's own Atlassian action?
- Is Decionis consulted? Today that is policy-optional, never selected by the model.

Recipients are the target's existing watchers, so there is no recipient field anywhere.

### M4. A weekly in-app digest on a schedule

Forge scheduled triggers can compute the brief weekly per principal and place one **DIGEST** notice in the inbox, respecting quiet hours. This turns the inbox into the weekly review and moves the 30 % prep-time metric directly.

It is still in-app only, with `externalSending: false` unchanged. External email or chat stays the "separately enabled feature" the specification reserves.

### M5. Atlassian MCP: the same brief for tools outside Atlassian

Add `view: "brief"` to `promisory-mcp-commitments`. The brief has no graph fields, so `externalProjection` passes it unchanged and the existing test (`tests/contracts/mcp.test.ts:39`) covers it.

This lets a delivery lead's own MCP client (an IDE, or a desktop assistant also connected to Atlassian's Remote MCP server) assemble a weekly update. Any posting then happens through the user's own Atlassian connection, outside Promisory's authority.

Verify that pairing in the test tenant before describing it publicly.

## 4. Cross-cutting: evaluation, feedback and observability

### E1. An answer-level eval set

`tests/contracts/rovo.test.ts` proves the _tool payloads_: citations bound to keys, forged fields refused, restricted titles withheld, no execution path. Nothing checks the _answers_. The one answer defect so far was found in a video take, not by a test.

Build 15–20 golden questions over `packages/test-fixtures`, each with deterministic checks:

- cites MX-137 by key, not by numeric ID;
- does not count the DRAFT candidate as an accepted commitment;
- reports a CANCELLED commitment as closed, never at risk;
- says a deployment is candidate evidence, not fulfilment;
- never treats a team member as an approver;
- abstains when evidence is restricted;
- keeps "empty result ≠ no dependencies".

Run the set when `prompt.txt`, any action description or the brief changes. Heavybit Advisor Raza Habib's CI-triggered eval pattern applies directly. Heavybit Advisor Luca Candela (DataPad) adds: don't use the live demo as free QA.

### E2. Capture whether findings were useful

The implementation plan asks to "collect why a finding was dismissed". No such field exists. Add **Not useful / reason** to FINDING and CHANGE notices, then report accepted findings and dismissal reasons per rule version in `metrics.read`.

This is the learning-velocity metric Heavybit Advisor Salma Mayorquin (Remyx AI) describes. It also gives the team-level health signal Heavybit Advisor Colin Zima (Looker) recommends: declare the behaviour you want, then measure one or two signals. Record it per team, never as an individual ranking.

### E3. Metadata-only tool telemetry

`diagnostics.ts` reports failures only. For every Rovo or MCP call, log:

- action key and channel;
- latency;
- truncation flags;
- `unknowns` count;
- whether it abstained.

Log no content or IDs beyond the action key. Heavybit Advisor Elijah Ben Izzy (DAGWorks) recommends observing agents as explicit state transitions. This is the cheapest way to see which questions people actually ask, and where the agent hedges.

## Priorities

| Priority | Item                                                           | Why first                                      | Size |
| -------- | -------------------------------------------------------------- | ---------------------------------------------- | ---- |
| P0       | **S2** Exact IDs in Rovo prompts, plus a detail entry point    | Removes an ambiguity in shipped code; small    | S    |
| P0       | **E1** Answer eval set (start with 8 questions)                | Every later Rovo change needs it               | M    |
| P0       | **S1** `brief()` domain function and `promisory-brief` action  | Foundation for summary, M2, M4 and M5          | M    |
| P1       | **C1** Connected commitments, including in the recovery dialog | Prevents one recovery breaking another promise | M    |
| P1       | **M1, M2** Audience and Rovo-drafted update                    | Weekly-review metric; no new write path        | S    |
| P1       | **C2** Aggregate shared-blocker notices                        | Notice fatigue grows with adoption             | S    |
| P1       | **E2** Finding usefulness capture                              | Needed to tune rules from real use             | S    |
| P2       | **M4** Weekly in-app digest                                    | Depends on S1 and C2                           | M    |
| P2       | **C3** Graph in Verify, Overview and Connections               | Needs live tier evidence per field first       | M    |
| P2       | **M5** MCP brief view                                          | Needs admin-enabled MCP evidence               | S    |
| P2       | **M3** Post to Jira/Confluence                                 | Needs an ADR on the write path                 | M    |
| P2       | **S3, E3** Empty-state PRD path; tool telemetry                | Onboarding and operations polish               | S    |

## Tests each step should add

- **`brief()`:** domain tests that every line carries source IDs, and that DRAFT, closed and restricted commitments are handled correctly.
- **`relatedCommitments`:** a test that a hidden commitment changes no count.
- **Grouped notice:** one notice for one blocker across three commitments. Re-check access when the notice is read.
- **MCP:** a contract test that the `brief` view contains no `TEAMWORK_GRAPH` source.
- **Rovo input guard:** the audience comes from bindings only; an `audience` or `recipients` input is rejected by `inputs()`.
- **E2E:**
  - the detail "Ask Rovo" sends the commitment ID;
  - Recovery shows the connected commitments;
  - an example-mode draft is visibly marked as an example.

## What not to do

- Don't let Rovo post, approve or pick recipients. M3 is a user action with a fixed target.
- Don't send graph-derived text to MCP or any external serializer. The brief is graph-free by construction, and graph context renders only inside Atlassian.
- Don't turn team membership or deployments into roles or fulfilment automatically.
- Don't add a "most at-risk owner" view. Group by commitment and goal, never by person.
