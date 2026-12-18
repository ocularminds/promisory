import { describe, expect, it } from "vitest";
import {
  CHANGE_FEED_ID,
  changeFeedSchema,
  SCHEMA_VERSION,
  type ChangeSignal,
  type CommitmentRecord,
} from "@promisory/contracts";
import { BRIEF_VERSION, projectBrief, type Stored } from "@promisory/domain";
import { createExample } from "@promisory/test-fixtures";

const signal = (over: Partial<ChangeSignal>): ChangeSignal => ({
  id: `sig-${Math.random()}`,
  source: "JIRA_ISSUE",
  kind: "UPDATED",
  sourceId: "137",
  relatedSourceIds: [],
  fields: ["status"],
  observedAt: "2026-11-16T10:00:00.000Z",
  ...over,
});

describe("commitment brief", () => {
  it("puts the at-risk promise first and cites its blocker by Jira key, not by numeric ID", async () => {
    const f = await createExample();
    const brief = projectBrief(await f.service.workspace("10000"), "10000");
    expect(brief.briefVersion).toBe(BRIEF_VERSION);
    const first = brief.commitments[0]!;
    expect(first).toMatchObject({
      commitmentId: "PM-101",
      health: "AT_RISK",
      lifecycle: "ACTIVE",
      agreementState: "ACCEPTED",
      dateRevised: false,
    });
    const blocking = first.reasons.find((r) => r.code === "BLOCKING_DEFECT")!;
    expect(blocking.evidence[0]).toMatchObject({
      issueId: "137",
      issueKey: "MX-137",
      resolved: false,
    });
    expect(brief.counts.byHealth.AT_RISK).toBe(1);
  });

  it("gives fulfilled commitments no delivery health and reports the verified outcome", async () => {
    const f = await createExample();
    const brief = projectBrief(await f.service.workspace("10000"), "10000");
    const fulfilled = brief.commitments.find(
      (c) => c.commitmentId === "PM-104",
    )!;
    expect(fulfilled).toMatchObject({
      lifecycle: "FULFILLED",
      health: null,
      reasons: [],
      fulfillment: { state: "VERIFIED", timeliness: "ON_TIME" },
    });
    expect(brief.commitments.at(-1)!.commitmentId).toBe("PM-104");
    expect(brief.counts.fulfilled).toBe(1);
  });

  it("keeps a draft out of the accepted count and a cancelled commitment out of health", async () => {
    const f = await createExample();
    await f.service.run("commitment.createDraft", {
      title: "Candidate from a PRD",
      projectIds: ["10000"],
    });
    await f.service.run("commitment.cancel", {
      commitmentId: "PM-101",
      expectedRevision: 1,
      reason: "Northstar withdrew the launch request.",
    });
    const brief = projectBrief(await f.service.workspace("10000"), "10000");
    expect(brief.counts).toMatchObject({ accepted: 4, drafts: 1, closed: 1 });
    expect(brief.counts.byHealth.AT_RISK).toBe(0);
    const draft = brief.commitments.find((c) => c.agreementState === "DRAFT")!;
    expect(draft).toMatchObject({ health: null, lifecycle: "DRAFT" });
    const cancelled = brief.commitments.find(
      (c) => c.commitmentId === "PM-101",
    )!;
    expect(cancelled).toMatchObject({
      lifecycle: "CANCELLED",
      health: null,
      reasons: [],
      decision: { kind: "NONE" },
      closure: {
        kind: "CANCELLED",
        reason: "Northstar withdrew the launch request.",
      },
    });
  });

  it("names the waiting decision, who may review it, and who applies it once approved", async () => {
    const f = await createExample();
    const prepared = (await f.service.run("proposal.prepare", {
      commitmentId: "PM-101",
      expectedRevision: 1,
      issueId: "121",
      desiredDueDate: "2026-11-23",
      alternative: "REPAIR",
    })) as Stored<CommitmentRecord>;
    const proposal = prepared.value.proposals[0]!;
    let brief = projectBrief(await f.service.workspace("10000"), "10000");
    expect(brief.commitments[0]!.decision).toMatchObject({
      kind: "REVIEW",
      proposalId: proposal.id,
      desiredDueDate: "2026-11-23",
      approverAccountIds: ["jon"],
      ownerAccountId: "maya",
    });
    expect(brief.counts.awaitingDecision).toBe(1);
    await f.as("jon").run("review.record", {
      commitmentId: "PM-101",
      expectedRevision: prepared.revision,
      proposalId: proposal.id,
      intentHash: proposal.intentHash,
      disposition: "APPROVE",
      note: "Reviewed.",
    });
    brief = projectBrief(await f.as("maya").workspace("10000"), "10000");
    expect(brief.commitments[0]!.decision.kind).toBe("APPLY");
  });

  it("lists only changes after the given instant", async () => {
    const f = await createExample();
    await f.repo.save(
      "event",
      CHANGE_FEED_ID,
      0,
      {
        schemaVersion: SCHEMA_VERSION,
        signals: [
          signal({ sourceId: "137" }),
          signal({
            sourceId: "121",
            fields: ["duedate"],
            observedAt: "2026-11-16T12:00:00.000Z",
          }),
        ],
      },
      changeFeedSchema,
    );
    const workspace = await f.service.workspace("10000");
    const all = projectBrief(workspace, "10000", { commitmentId: "PM-101" });
    expect(all.commitments[0]!.changes).toHaveLength(2);
    const recent = projectBrief(workspace, "10000", {
      commitmentId: "PM-101",
      since: "2026-11-16T11:00:00.000Z",
    });
    expect(recent.since).toBe("2026-11-16T11:00:00.000Z");
    expect(recent.commitments[0]!.changes).toHaveLength(1);
    expect(recent.commitments[0]!.changes[0]!.explanation).toContain("duedate");
  });

  it("omits and does not count a commitment the reader can no longer access, and carries no graph data", async () => {
    const f = await createExample();
    f.sources.hiddenPages.add("203");
    const brief = projectBrief(await f.service.workspace("10000"), "10000");
    expect(brief.commitments.map((c) => c.commitmentId)).not.toContain(
      "PM-101",
    );
    expect(brief.counts.byHealth.AT_RISK).toBe(0);
    const text = JSON.stringify(brief);
    expect(text).not.toContain("TEAMWORK_GRAPH");
    expect(text).not.toMatch(/"graph/);
  });
});
