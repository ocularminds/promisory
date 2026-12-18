# Commitment brief, exact-ID Rovo prompts and answer evals

Date: 2026-12-18

## Context

The review in `docs/reviews/2026-12-18/ai-graph-mcp-opportunities.md` found three problems.

- **Stitching across tools.** To summarise a project, Rovo had to call several actions (context, impact, reviews, fulfillment) and join the results itself. The one answer defect recorded so far came from that kind of joining: on 17 November, a numeric issue ID was read as a display key (ADR 0022).
- **Prompts identified commitments by title.** The issue/page panel sent only the commitment title to Rovo. Titles are not unique, and the agent treats user text as a lookup candidate. The commitment detail view had no Rovo entry point at all.
- **No tests on answers.** Contract tests prove what the tools return, but nothing checked what the agent says.

## Decision

### Commitment brief

`projectBrief(workspace, projectId, {commitmentId?, since?})` in `packages/domain/src/brief.ts` is pure. It works on an already authorized workspace, and for each permitted commitment it returns:

- agreement state and lifecycle, plus closure details when closed;
- owner, current and original due dates;
- delivery health with up to three reasons, each citing work by Jira key, numeric ID and status;
- changes observed after `since`;
- the decision waiting:
  - review, apply, stopped, held, checking or owner transfer;
  - who holds an explicit APPROVER binding, and who may apply;
- slip budget used and remaining per supporting item;
- fulfillment state with the designated verifiers;
- unknowns.

Ordering and counts:

- Commitments are ordered missed, at risk, watch, unknown, then on track. Commitments without delivery health (draft, fulfilled, closed) come last, and the soonest deadline breaks ties.
- At most 25 commitments are returned, with an explicit truncation note.
- Counts keep drafts, closed and fulfilled commitments separate from accepted ones. Delivery health exists only for ACTIVE commitments.

It reads no sources of its own and contains no Teamwork Graph fields.

The brief is exposed in two places:

- **Rovo:** a new read action, `promisory-brief` (handler `rovo.getBrief`). It goes through the same `tool()` path, input guard and access checks as the other actions. The only extra input is an optional ISO instant, `since`. Identity, policy, URL and recipient fields are still rejected.
- **MCP:** a new view, `view: "brief"`, on `promisory-mcp-commitments`. `externalProjection` still runs before serialization.

The agent prompt now tells Rovo to:

- call the brief first for summaries;
- keep lifecycle distinctions;
- draft stakeholder updates only for the user to review and send;
- say that a draft was produced by Rovo from the brief, and give the brief's time.

No send, post or recipient capability was added.

### Exact-ID prompts

All prompts the app hands to Rovo are built in `apps/forge/static/workspace/src/rovo-prompts.ts`.

- **Content.** Each prompt names the stable project and commitment IDs. The title is included as a one-line, quote-free label of at most 120 characters.
- **Overview.** Asks for the project brief.
- **Issue/page panel.** Passes the commitment ID and the issue key.
- **Commitment detail.** An "Ask Rovo" group offers fixed questions:
  - "Why is this at risk?" and "What would it take to recover?", only when the commitment is accepted, open, not verified and not on track;
  - "Draft an update for the people on this commitment".

  The group is hidden for drafts and closed commitments, and wherever Rovo is unavailable (including example mode).

### Answer evals

`scripts/rovo-eval/golden.ts` holds nine golden questions over the example data. Each states deterministic checks on the answer text: patterns that must and must not appear. The cases cover:

- citing by key, never by numeric ID;
- not counting drafts as accepted;
- reporting a cancelled commitment as closed;
- treating a deployment as evidence, not fulfilment;
- not treating team membership as approval authority;
- refusing to approve;
- not disclosing restricted commitments;
- drafting rather than sending updates;
- not reading an empty result as absence.

Rovo cannot be invoked from CI. Answers are therefore captured from the test tenant and graded with `npm run eval:rovo -- <answers.json>`, which exits non-zero on any failure or missing answer.

`tests/contracts/rovo-eval.test.ts` proves three things:

- the brief returns each case's required facts for its fixture setup, so a failed grade points at the agent, not missing data;
- hand-written reference answers pass;
- a known-bad answer fails each case. One of these is the 17 November numeric-ID failure.

Reference answers are labelled `REFERENCE` and are not evidence of agent behaviour.

## Consequences

- The manifest gains one GET action and function. No scopes change, so administrators do not need to re-consent. `npm run release:profiles` must be rerun before the next deploy.
- Live agent behaviour is **not yet verified**. The next live check should do two things:
  - capture answers to the nine golden questions from the installed test site into `docs/evidence/<release-id>/rovo-answers.json` and grade them;
  - confirm that Rovo calls `promisory-brief` for summary questions.
- Later items in the review, all needing their own changes, are not covered here:
  - connected commitments;
  - grouped notices;
  - finding feedback;
  - a scheduled digest;
  - publishing to Jira or Confluence (needs a further decision record).
