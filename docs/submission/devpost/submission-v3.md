# Promisory · Devpost submission v3

Updated 18 December 2026 for the submitted Codegeist 2026 entry (<https://devpost.com/software/promisory>). **Nothing here has been entered into Devpost.** The entry can be edited until **22 December 2026 at noon Pacific** (21:00 Stockholm). Editing it is an owner action.

[`devpost-story-applied.md`](../devpost-story-applied.md) records the story that is live today. v3 changes the pitch and the structure, not the evidence: every claim below comes from the live story, from recorded evidence, or from the build with PRs #14, #16, #20 and #22.

## 0. Everything judges see matches today's build

v3 is written for the build that includes these PRs:
- #14: workspace critique fixes;
- #16: cumulative slip budgets;
- #20: second workspace polish;
- #22: the commitment brief and Ask Rovo.

That build:
- renames headings and filters ("Overview", "All commitments / Mine and my team’s / …");
- shows proposal status and review requests in the approver's inbox, under "Waiting for you";
- explains held changes, and asks for confirmation before applying;
- shows slip-budget usage;
- gives Rovo and MCP one cited **commitment brief** to answer from;
- adds an **Ask Rovo** group to each commitment ("Why is this at risk?", "What would it take to recover?", "Draft an update for the people on this commitment").

The brief and Ask Rovo are not yet verified on the test site. The story below describes them as capabilities, without measured results. Add an "On our test site" line only after the live check in §6.

A new demo video is being recorded against this build (§5). Judges should see the same build in four places: the story, the gallery, the video and the judge installation. Paste v3 after the judge build is updated and its version is confirmed. Then replace the gallery (§3) and the video link (§6).

## 1. Tagline

> See which customer promises a Jira change puts at risk, act within limits an agent can't bypass, and prove delivery.

(116 characters.) The live pitch is 150 characters and is likely cut on the project card. The new one follows the three pillars used by the video title and the Marketplace banner: *see the risk, act within limits, prove delivery*.

## 2. Story (paste into "About the project")

### Inspiration

Every software team makes promises: a launch date to a customer, an integration to a partner, a fix to the support team. The plan that is supposed to keep each promise lives somewhere else, spread across epics, stories, bugs and a PRD that keeps changing.

So the promise breaks quietly. A bug is reopened on a Tuesday, a requirement is edited on Wednesday, and the account owner finds out on Friday, from the customer. Jira can show a release that is 92% done while the one blocker that matters sits on the path to the only outcome anyone outside engineering cares about.

Roadmaps track work. Promisory tracks the promise the work is for. And because an AI agent now helps run that work, we decided early that **the boundary between AI and authority has to live in the architecture, not in the prompt.**

### What it does

**1. See the risk.** A commitment records an outcome, a beneficiary, one accountable owner, a deadline in an explicit time zone, and the conditions that prove it was delivered. Promisory links it to the real Jira hierarchy, explicit dependencies and versioned PRD requirements. When a bug on the path is reopened, a Blocks link is added or the relevant PRD section changes, the affected commitments, their owners and any stated value at stake appear in each person's inbox, filtered to what that person may see.

The Overview opens on the one promise that needs a decision: what blocks it, who owns it, and when it is due, in the promise's own time zone. The commitment list can be sorted by deadline or delivery health and shows how many findings each one has and when they were last checked. From the Jira issue panel or the Confluence macro, one click opens the commitment it affects.

The Promisory Rovo agent turns a PRD into candidate commitments, each cited to the exact section and revision, and then stops. A person names the owner, deadline and acceptance conditions.

Rovo answers from the same facts the workspace shows. Each answer starts from one cited **commitment brief**, covering:
- which decisions are waiting, and who can make them;
- which promises are at risk, citing the blocking Jira item by its key;
- what changed recently;
- how much slip budget is left;
- whether the outcome has been verified.

**Ask Rovo** on any open commitment offers three questions: "Why is this at risk?", "What would it take to recover?" and "Draft an update for the people on this commitment". Rovo writes the update as a draft, marked as drafted by Rovo, for the owner to review and send. It has no way to send, post or choose recipients.

*On our test site:* a reopened bug produced an affected-commitment notice in 12.6 seconds. Rovo proposed five cited candidates from a real Confluence PRD and created a draft only after explicit confirmation.

**2. Act within limits.** When work slips, Promisory lays out the choices: repair the blocker, reduce scope, or renegotiate the promise. Moving a Jira date never silently moves the commitment. Every date change needs an independent reviewer. Then a separate authority service must approve that exact change before the single permitted Jira write runs, and Promisory reads the result back. The agent can draft a change, but it has no way to approve or apply one.

Each step of the approval handoff is visible:
- The commitment shows who must approve and when the request expires.
- The approver receives a review request in their Promisory inbox. Nothing is sent outside the app.
- Apply stays disabled, with the reason, until the approval is recorded.
- If a change is held, Promisory says so plainly ("Held. Nothing changed in Jira."), names what is missing and who can fix it, and leaves the attempt on record.

An owner can agree a slip budget in advance. Promisory measures it from the dates the owner agreed to, so several small moves or a manual Jira edit cannot add up past it unnoticed. Before anything is prepared, the recovery preview shows how many days of the budget a change would use and how many would be left.

*On our test site:* a reviewed Jira date change completed end to end with read-back. A second attempt against an issue with an unresolved earlier claim was blocked before dispatch, with nothing written.

**3. Prove delivery.** A closed ticket is not a kept promise. A commitment is fulfilled only when the designated person verifies its agreed conditions. Later regressions stay visible, and the earlier verification is preserved. A project ledger shows the stated value currently exposed, how many promises were kept by their *original* date, and how many days of warning a beneficiary had before a deadline moved. It reports project numbers only and never ranks people. A short glossary, "How Promisory decides", keeps delivery health, review, execution authority, fulfilment and readiness apart in plain words.

*On our test site:* the verifier accepted the agreed evidence separately from the Jira status and from the execution record.

### How we built it

Promisory is a Forge app: Jira global, project and issue-panel surfaces, an admin page, a Confluence macro, Forge SQL with compare-and-set aggregates, product-event triggers and scheduled jobs. The Rovo agent and a `rovo:mcp` server call the **same domain services** as the UI, so an answer in Rovo, an IDE or the workspace comes from one set of permission checks. Summaries come from one pure function, the commitment brief. It assembles cited facts from records the reader may already see, and the model's job is only to phrase them. Every prompt the app hands to Rovo names the exact project and commitment IDs; a title is never used to look up a commitment.

Teamwork Graph context stays inside Atlassian. MCP responses, exports and the external execution request are built without it. Our live external MCP check returned permitted Jira and Confluence references and reported explicitly that Graph context was excluded.

The one external action, a Jira due-date change, is authorized by Decionis and enforced by AgentSafe. A grant bound to the exact effect is claimed before the write. An uncertain result is reconciled before any retry. Neither the browser nor the model can change the target, the identity, the policy or the allowlist.

### Challenges we ran into

- **An uncertain write.** We cut the acknowledgement on a real Jira write and restarted the executor. Jira's history proved the change had landed, but the authority record could not be reconciled: the original grant had not committed to the expected effect before dispatch. We changed the adapter to bind that commitment before every grant.
- **Live platform behaviour.** Forge SQL rejects a bound `LIMIT`, and real Rovo invocations carry metadata our fixtures did not. Both were found on the test site, fixed and covered by contract tests.
- **Testing answers, not just tools.** In one recording, Rovo read a numeric Jira issue ID as an issue key. The tool output was correct; the answer was not. We now bind every cited item to its current key on the server, and summaries come from a single cited brief instead of four separate tool calls. We also keep nine golden questions with automatic pass/fail checks for captured answers. They cover citing by key, not counting drafts, never approving, keeping restricted promises hidden, and drafting rather than sending.
- **Saying "unknown" without saying "fine".** Empty Graph results, missing permissions and stale sources had to stay visible instead of averaging into a reassuring green.
- **An approval nobody saw.** A design review after the video found that a prepared change waited for an approver who had no way to learn of it, so it could expire unseen. Review requests now reach the approver's inbox, and the requester can see whose decision is pending.
- **A budget that never ran out.** Slip budgets were first checked one move at a time, so three small moves could each pass. We now measure every move from the date the owner agreed to, including edits made directly in Jira.

### Accomplishments that we're proud of

- A reviewed Jira date change completed end to end on the test site under the reusable policy. The grant was claimed, Jira acknowledged the write and the value was read back, and finalization was recorded.
- Three read-only MCP tools were discovered by an external client. The commitments tool returned five permitted commitments, with no Teamwork Graph context.
- 272 automated domain, contract and permission tests, plus 31 browser checks with WCAG 2.2 AA scans.
- Since the 3 December video, after a heuristic design review of the workspace:
  - state badges pair an icon with a plain label, so state is never shown by colour alone;
  - forms move focus to the first field that needs attention;
  - a dialog asks before discarding unsaved input;
  - every error appears next to the action that failed;
  - on a phone, the commitment detail opens full screen and scrolls to its actions.

### What we learned

Most delivery tools compress six different facts into one colour: is the work on track, is the release ready, did anyone approve the change, was the change allowed, did it happen, and did the customer get what was promised. Keeping those facts separate lets a team act on partial information without being misled by it.

The most useful thing to record is the **original** promise. Teams renegotiate deadlines all the time, and that is healthy, but only if the earlier miss and the notice the customer received stay on record. That is why reliability in Promisory is measured against the first date.

### What's next for Promisory

Next in the product: showing which promises share a blocker, so one recovery does not break another; one notice per shared blocker instead of one per promise; and a weekly in-app digest built from the brief.

Pilots with three design-partner teams (engineering delivery, product operations and customer success), measuring time to the first useful finding, notice lead time and promises kept against each team's own baseline. We are not claiming customer results yet.

Before governed changes reach customer sites, three pieces of launch work remain: per-customer executor provisioning, the slip-budget authorization policy, and live verification of deletion after uninstall. Marketplace version 4.3.0 has passed Atlassian’s technical review, and its listing is in review. Publication is controlled manually.

## 3. Gallery

Recapture these from the updated build on the test site, using test personas. Crop to the Promisory frame and hide the "Dev" badge and other vendors' apps. Keep the file names so the order stays the same.

| Image | Capture | Caption |
|---|---|---|
| `overview-live.png` | Overview with the decision card, ledger and sortable list | "The promise that needs a decision, who owns it and what it is worth, with the ledger of promises kept by their original date." |
| `inbox-live.png` | Approver's inbox with a review request and a finding | "A reopened bug and a pending date change reach the right people in their Promisory inbox. Nothing is sent outside the app." |
| `rovo-brief-live.png` | A commitment's **Ask Rovo** answer to "Why is this at risk?" beside the commitment detail | "Ask Rovo from a commitment: the answer cites the blocking Jira item by its key and names who decides. Rovo drafts; it cannot approve, apply or send." Use only if the capture shows exactly this |
| `governed-recovery-live.png` | Review card with the slip check, then the applied result with read-back | "On our test site, an independently reviewed Jira date change is checked against its slip budget, applied and read back from Jira." |
| `outcome-live.png` | Verification by the designated verifier | Keep: "The designated verifier accepts the agreed evidence. Jira status and the original commitment deadline remain separate." |
| `requirements-readiness-live.png` | PRD revision, mapping and readiness gate | Keep the live caption only if the recapture shows the same versions ("PRD revision 2, requirement mapping version 2 and readiness gate version 3"); otherwise update the numbers |
| `lifecycle-live.png` | Product lifecycle with the planning context | Keep the live caption |

## 4. Testing instructions (judges)

1. Install the judge build from the link, on a Jira site with Confluence.
2. In **Promisory → Connections**, select one project and connect Confluence.
3. Create a commitment and link an epic or task. Open it and, under **Ask Rovo**, choose "Why is this at risk?" or "Draft an update for the people on this commitment". You can also use **Ask Promisory in Rovo** on the Overview for a project brief.
4. To see a governed Jira change complete, sign in to our test site with the judge accounts in the private field. On your own site, Apply is held by design: execution is bound to our authority tenant, and the app says so.
5. Example mode (`?mode=example` in local development) uses clearly labelled fictional data and never performs an external action.

Keep judge credentials **only** in Devpost's private testing field.

## 5. Demo video for today's build

The target is about 3½ minutes; Devpost allows up to 5. Record the installed judge or development build on the test site, using test accounts and labelled test records. Use the button and badge text exactly as it appears in today's build. The quoted labels below are copied from the code.

| Time | Show | Narration intent |
|---|---|---|
| 0:00–0:20 | The launch epic drops from 100% to 92% when a blocking bug is reopened in Jira | The problem: a release looks nearly done while the promise behind it is about to break |
| 0:20–0:45 | Confluence PRD → the Promisory agent in Rovo proposes a cited candidate; the owner accepts it | The agent drafts with citations; a person sets owner, deadline and acceptance |
| 0:45–1:05 | **Overview**: the decision card (badge **At risk**, "Customer promise · …", owner and due date with time zone). Then the Jira issue panel → "Open this commitment" | The one decision that matters, reached from the engineer's bug in one click |
| 1:05–1:20 | In the commitment detail, **Ask Rovo** → "Why is this at risk?". The answer cites the blocker by its Jira key and says who decides | Rovo answers from the same cited brief, with the same permission checks |
| 1:20–1:50 | "Compare recovery options" → pick a date → the slip check shows days used and days left → "Prepare exact proposal". The Overview card then reads "Recovery in progress" and names who must review | Recovery choices, the agreed slip budget, and a visible approval handoff |
| 1:50–2:10 | Switch to the reviewer account: **Inbox** shows the request under "Waiting for you" → "Open review" → "Approve review" (Hold and Reject ask for a reason) | Independent review; nothing is sent outside the app |
| 2:10–2:30 | Back as the requester: "Apply reviewed change" → "Confirm and apply" → **Change verified**, with the Jira date read back. The commitment's agreed deadline is unchanged | Authority, one Jira write, read-back. The promise is not moved |
| 2:30–2:45 | A held attempt: "Held. Nothing changed in Jira.", with what is missing and who can fix it | Saying no is part of the product |
| 2:45–3:00 | **Ask Rovo** → "Draft an update for the people on this commitment". The draft is marked as drafted by Rovo; the owner copies it to send | The weekly update without the busywork; people still send it |
| 3:00–3:20 | "Verify acceptance evidence" → "Record verification" → **Outcome verified**. Then the promise ledger (kept by the original date) and "How Promisory decides" | Proof, not status |
| 3:20–3:30 | Wordmark, "Keep every commitment connected.", install link and repository | — |

Recording rules:
- Record at 1080p and publish an English caption file (SRT).
- Enlarge the cursor and turn off notifications.
- Never show the "Dev" badge, other vendors' apps or real names.
- If you use two test accounts operated by one person, say so in the description, as the 3 December video did.
- State measured numbers only as "measured on our test site".

## 6. Checklist before 22 December

- [ ] Confirm the judge build includes PRs #14, #16, #20 and #22 (Forge shows the new version on the test site). Rerun `npm run release:profiles` first
- [ ] On the test site, ask the nine golden questions, save the answers as `docs/evidence/<release-id>/rovo-answers.json` and run `npm run eval:rovo -- <file>`. Fix any failure before recording Rovo in the video
- [ ] Paste the tagline and story
- [ ] Recapture the whole gallery (§3) from today's build
- [ ] Re-read the pitch in the live preview; the card truncates at about 140 characters on some layouts
- [ ] Record the video for today's build (§5), publish it with captions, and replace the Codegeist demo field and the judges' testing instructions link (currently <https://www.youtube.com/watch?v=KiBMvIdfnn0>)
- [ ] Watch the published video once in a signed-out browser, and check that its labels match the judge build
