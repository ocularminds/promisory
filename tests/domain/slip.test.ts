import { describe, expect, it } from "vitest";
import type {
  CommitmentDraft,
  CommitmentRecord,
  RecoveryProposal,
} from "@promisory/contracts";
import {
  activeVersion,
  assessSlip,
  slipBaselineFor,
  type Stored,
} from "@promisory/domain";
import { createExample } from "@promisory/test-fixtures";

const agreement = {
  agreedDueAt: "2026-11-20T16:00:00.000Z", // 17:00 Europe/Stockholm
  timeZone: "Europe/Stockholm",
};

describe("slip budget assessment", () => {
  it("is within budget only when a budget exists, the delay fits and the promise date still holds", () => {
    expect(
      assessSlip(
        { ...agreement, slipBudgetDays: 3 },
        "2026-11-15",
        "2026-11-18",
      ),
    ).toEqual({
      delayDays: 3,
      budgetDays: 3,
      baselineDueDate: "2026-11-15",
      baselineSource: "CURRENT",
      consumedDays: 0,
      totalSlipDays: 3,
      remainingDays: 0,
      withinBudget: true,
      exceedsCommitmentDeadline: false,
    });
    expect(
      assessSlip(
        { ...agreement, slipBudgetDays: 2 },
        "2026-11-15",
        "2026-11-18",
      ).withinBudget,
    ).toBe(false);
    expect(assessSlip(agreement, "2026-11-15", "2026-11-16").withinBudget).toBe(
      false,
    );
    expect(
      assessSlip(
        { ...agreement, slipBudgetDays: 30 },
        "2026-11-19",
        "2026-11-21",
      ),
    ).toMatchObject({ withinBudget: false, exceedsCommitmentDeadline: true });
    expect(
      assessSlip({ ...agreement, slipBudgetDays: 5 }, null, "2026-11-18")
        .withinBudget,
    ).toBe(false);
    expect(
      assessSlip(
        { ...agreement, slipBudgetDays: 0 },
        "2026-11-18",
        "2026-11-16",
      ),
    ).toMatchObject({ delayDays: -2, withinBudget: true });
  });
  it("uses the agreed time zone for the promise date, not UTC", () => {
    // 23:30 UTC on 20 Nov is 00:30 on 21 Nov in Stockholm.
    expect(
      assessSlip(
        {
          agreedDueAt: "2026-11-20T23:30:00.000Z",
          timeZone: "Europe/Stockholm",
          slipBudgetDays: 5,
        },
        "2026-11-19",
        "2026-11-21",
      ).exceedsCommitmentDeadline,
    ).toBe(false);
  });
  it("hashes the slip assessment into the prepared proposal and keeps review applicability", async () => {
    const f = await createExample();
    const prepared = (await f.service.run("proposal.prepare", {
      commitmentId: "PM-101",
      expectedRevision: 1,
      issueId: "121",
      desiredDueDate: "2026-11-23",
      alternative: "REPAIR",
    })) as Stored<CommitmentRecord>;
    const proposal = prepared.value.proposals[0]!;
    expect(proposal.slip).toEqual({
      delayDays: 4,
      withinBudget: false,
      exceedsCommitmentDeadline: true,
    });
    expect(prepared.value.history.at(-1)!.summary).toContain(
      "past the commitment deadline",
    );
    await expect(
      f.as("jon").run("review.record", {
        commitmentId: "PM-101",
        expectedRevision: prepared.revision,
        proposalId: proposal.id,
        intentHash: proposal.intentHash,
        disposition: "APPROVE",
        note: "Reviewed with the slip assessment.",
      }),
    ).resolves.toBeDefined();
  });
});

/** PM-101 re-agreed with a later deadline and a budget, accepted by Maya. */
async function budgeted(budget: number) {
  const f = await createExample();
  const current = (await f.repo.get(
    "commitment",
    "PM-101",
    (await import("@promisory/contracts")).commitmentRecordSchema,
  ))!;
  const c = activeVersion(current.value)!;
  const draft: CommitmentDraft = {
    title: c.title,
    outcome: c.outcome,
    beneficiary: c.beneficiary,
    projectIds: c.projectIds,
    accountableOwnerAccountId: c.accountableOwnerAccountId,
    agreedDueAt: "2026-11-30T16:00:00Z",
    timeZone: c.timeZone,
    acceptance: c.acceptance,
    supportingWorkIds: c.supportingWorkIds,
    planningNodeIds: c.planningNodeIds,
    requirementIds: c.requirementIds,
    requiredGateIds: c.requiredGateIds,
    phase: c.phase,
    slipBudgetDays: budget,
  };
  const proposed = (await f.service.run("commitment.proposeRevision", {
    commitmentId: "PM-101",
    expectedRevision: current.revision,
    draft,
  })) as Stored<CommitmentRecord>;
  const accepted = (await f.service.run("commitment.confirm", {
    commitmentId: "PM-101",
    expectedRevision: proposed.revision,
  })) as Stored<CommitmentRecord>;
  return { f, accepted, draft };
}
const mx121 = (f: Awaited<ReturnType<typeof createExample>>) =>
  f.sources.workItems.find((w) => w.externalId === "121")!;

describe("cumulative slip budget", () => {
  it("records each supporting item's Jira date as the baseline when the owner accepts", async () => {
    const { accepted } = await budgeted(3);
    const v = activeVersion(accepted.value)!;
    expect(v.slipBaselines).toContainEqual({
      workId: expect.stringMatching(/121$/),
      dueDate: "2026-11-19",
    });
  });
  it("counts earlier moves, including edits made directly in Jira, against the same budget", async () => {
    const { f, accepted } = await budgeted(3);
    const first = (await f.service.run("proposal.prepare", {
      commitmentId: "PM-101",
      expectedRevision: accepted.revision,
      issueId: "121",
      desiredDueDate: "2026-11-21",
      alternative: "REPAIR",
    })) as Stored<CommitmentRecord>;
    expect(first.value.proposals.at(-1)!.slip).toMatchObject({
      delayDays: 2,
      consumedDays: 0,
      totalSlipDays: 2,
      remainingDays: 1,
      baselineSource: "AGREEMENT",
      withinBudget: true,
    });
    expect(first.value.history.at(-1)!.summary).toContain("1 day left");
    // Someone moves the date in Jira by hand; the next move starts from there.
    mx121(f).targetDate = "2026-11-21";
    const second = (await f.service.run("proposal.prepare", {
      commitmentId: "PM-101",
      expectedRevision: first.revision,
      issueId: "121",
      desiredDueDate: "2026-11-23",
      alternative: "REPAIR",
    })) as Stored<CommitmentRecord>;
    expect(second.value.proposals.at(-1)!.slip).toMatchObject({
      delayDays: 2,
      consumedDays: 2,
      totalSlipDays: 4,
      remainingDays: -1,
      withinBudget: false,
    });
    // Moving back towards the baseline frees budget again.
    const third = (await f.service.run("proposal.prepare", {
      commitmentId: "PM-101",
      expectedRevision: second.revision,
      issueId: "121",
      desiredDueDate: "2026-11-20",
      alternative: "REPAIR",
    })) as Stored<CommitmentRecord>;
    expect(third.value.proposals.at(-1)!.slip).toMatchObject({
      delayDays: -1,
      totalSlipDays: 1,
      remainingDays: 2,
      withinBudget: true,
    });
  });
  it("keeps the earlier baseline when a revised agreement is accepted", async () => {
    const { f, accepted, draft } = await budgeted(3);
    mx121(f).targetDate = "2026-11-21";
    const proposed = (await f.service.run("commitment.proposeRevision", {
      commitmentId: "PM-101",
      expectedRevision: accepted.revision,
      draft: { ...draft, title: `${draft.title} (renegotiated)` },
    })) as Stored<CommitmentRecord>;
    const again = (await f.service.run("commitment.confirm", {
      commitmentId: "PM-101",
      expectedRevision: proposed.revision,
    })) as Stored<CommitmentRecord>;
    expect(
      activeVersion(again.value)!.slipBaselines?.find((b) =>
        b.workId.endsWith("121"),
      )?.dueDate,
    ).toBe("2026-11-19");
  });
  it("falls back to the date before the first applied change for agreements without a recorded baseline", () => {
    const proposal = {
      id: "proposal-1",
      commitmentVersion: 1,
      createdAt: "2026-11-18T08:00:00.000Z",
      effect: { issueId: "121", expectedDueDate: "2026-11-17" },
    } as RecoveryProposal;
    const record = {
      proposals: [proposal],
      operations: [{ proposalId: "proposal-1", stage: "SUCCEEDED" }],
    } as unknown as CommitmentRecord;
    const work = { id: "work-121", externalId: "121" };
    expect(slipBaselineFor(record, { version: 1 }, work, "2026-11-19")).toEqual(
      { dueDate: "2026-11-17", source: "APPLIED_HISTORY" },
    );
    expect(slipBaselineFor(record, { version: 2 }, work, "2026-11-19")).toEqual(
      { dueDate: "2026-11-19", source: "CURRENT" },
    );
  });
});
