import type {
  CommitmentRecord,
  Coverage,
  DeliveryHealth,
  RecoveryProposal,
} from "@promisory/contracts";
import { commitmentReference, type Stored } from "./primitives";
import type { ChangeImpact } from "./changes";
import {
  activeVersion,
  commitmentLifecycle,
  describeChange,
  slipUsage,
  type Workspace,
} from "./service";

export const BRIEF_VERSION = "promisory.brief.v1";
const LIMITS = {
  commitments: 25,
  reasons: 3,
  evidence: 5,
  changes: 5,
  slipItems: 10,
} as const;

/** A cited Jira item, labelled from current authorized work, never derived from its numeric ID. */
export interface BriefEvidence {
  workId: string;
  issueId: string;
  issueKey: string;
  title: string;
  status: string;
  resolved: boolean;
}
export type BriefDecision =
  | { kind: "NONE" }
  | {
      kind: "OWNER_TRANSFER";
      incomingOwnerAccountId: string;
      proposedByAccountId: string;
    }
  | {
      /** An open proposal with no review, or only approvals so far. */
      kind: "REVIEW" | "APPLY";
      proposalId: string;
      issueKey: string | null;
      desiredDueDate: string;
      expiresAt: string;
      withinSlipBudget: boolean | null;
      /** Accounts whose current, explicit APPROVER binding covers this commitment. */
      approverAccountIds: string[];
      /** Who may apply an approved change: the accountable owner or a site admin. */
      ownerAccountId: string;
    }
  | {
      kind: "STOPPED" | "HELD" | "CHECKING";
      proposalId: string;
      issueKey: string | null;
      desiredDueDate: string;
    };
export interface CommitmentBrief {
  commitmentId: string;
  /** Display value only; lookups keep using commitmentId. */
  reference: string;
  revision: number;
  title: string;
  agreementState: "ACCEPTED" | "DRAFT";
  lifecycle: ReturnType<typeof commitmentLifecycle>;
  closure?: {
    kind: "CANCELLED" | "SUPERSEDED";
    reason: string;
    closedAt: string;
    successorCommitmentId?: string;
  };
  ownerAccountId: string | null;
  dueAt: string | null;
  originalDueAt: string | null;
  timeZone: string | null;
  dateRevised: boolean;
  /** Delivery health exists only for ACTIVE commitments. Closed, fulfilled and draft carry none. */
  health: DeliveryHealth | null;
  assessedAt: string | null;
  coverage: Coverage;
  reasons: Array<{
    code: string;
    explanation: string;
    evidence: BriefEvidence[];
  }>;
  changes: Array<{
    relation: ChangeImpact["relation"];
    observedAt: string;
    explanation: string;
  }>;
  decision: BriefDecision;
  slip: {
    budgetDays: number | null;
    items: Array<{
      workId: string;
      issueKey: string;
      usedDays: number | null;
      remainingDays: number | null;
    }>;
  };
  fulfillment: {
    state: "VERIFIED" | "PENDING" | "REGRESSED" | "NOT_RECORDED";
    verifiedAt?: string;
    timeliness?: "ON_TIME" | "LATE";
    designatedVerifierAccountIds: string[];
  };
  unknowns: string[];
}
export interface ProjectBrief {
  briefVersion: typeof BRIEF_VERSION;
  projectId: string;
  generatedAt: string;
  since: string | null;
  counts: {
    accepted: number;
    drafts: number;
    closed: number;
    fulfilled: number;
    byHealth: Record<DeliveryHealth, number>;
    awaitingDecision: number;
  };
  commitments: CommitmentBrief[];
  truncated: boolean;
  coverage: Coverage;
  unknowns: string[];
}

const healthRank: Record<DeliveryHealth, number> = {
  BREACHED: 0,
  AT_RISK: 1,
  WATCH: 2,
  UNKNOWN: 3,
  ON_TRACK: 4,
};

function latestReviews(record: CommitmentRecord, proposal: RecoveryProposal) {
  const latest = new Map<string, CommitmentRecord["reviews"][number]>();
  for (const r of record.reviews)
    if (
      r.proposalId === proposal.id &&
      r.proposalIntentHash === proposal.intentHash &&
      r.reviewerAccountId !== proposal.createdByAccountId
    )
      latest.set(r.reviewerAccountId, r);
  return [...latest.values()];
}

function decisionFor(
  record: CommitmentRecord,
  workspace: Workspace,
  projectId: string,
): BriefDecision {
  if (record.closure) return { kind: "NONE" };
  const version = activeVersion(record);
  if (!version) return { kind: "NONE" };
  if (record.pendingOwner)
    return {
      kind: "OWNER_TRANSFER",
      incomingOwnerAccountId: record.pendingOwner.accountId,
      proposedByAccountId: record.pendingOwner.proposedBy,
    };
  const now = Date.parse(workspace.now);
  const proposal = record.proposals
    .filter(
      (p) =>
        Date.parse(p.expiresAt) > now ||
        record.operations.some((o) => o.proposalId === p.id),
    )
    .at(-1);
  if (!proposal) return { kind: "NONE" };
  const issueKey =
    workspace.work.work.find((w) => w.externalId === proposal.effect.issueId)
      ?.displayKey ?? null;
  const operation = record.operations.find((o) => o.proposalId === proposal.id);
  const base = {
    proposalId: proposal.id,
    issueKey,
    desiredDueDate: proposal.effect.desiredDueDate,
  };
  if (operation) {
    if (operation.stage === "HELD" || operation.stage === "BLOCKED")
      return { kind: "HELD", ...base };
    if (
      operation.finalization === "PENDING" ||
      ["EXECUTING", "RECONCILING"].includes(operation.stage)
    )
      return { kind: "CHECKING", ...base };
    return { kind: "NONE" };
  }
  const reviews = latestReviews(record, proposal);
  if (reviews.some((r) => r.disposition !== "APPROVE"))
    return { kind: "STOPPED", ...base };
  const approverAccountIds = [
    ...new Set(
      (workspace.projectState?.value.bindings ?? [])
        .filter(
          (b) =>
            b.role === "APPROVER" &&
            [projectId, record.id].includes(b.scopeId) &&
            Date.parse(b.validFrom) <= now &&
            (!b.validUntil || Date.parse(b.validUntil) > now),
        )
        .map((b) => b.accountId),
    ),
  ];
  return {
    kind: reviews.length ? "APPLY" : "REVIEW",
    ...base,
    expiresAt: proposal.expiresAt,
    withinSlipBudget: proposal.slip ? proposal.slip.withinBudget : null,
    approverAccountIds,
    ownerAccountId: version.accountableOwnerAccountId,
  };
}

/**
 * One commitment's facts, assembled from an already authorized workspace.
 * Pure: no source reads, no graph fields, no prose beyond the domain's own
 * explanations. Rovo phrases it; the app can render it without a model.
 */
export function commitmentBrief(
  workspace: Workspace,
  stored: Stored<CommitmentRecord>,
  projectId: string,
  since?: string,
): CommitmentBrief {
  const value = stored.value;
  const version = activeVersion(value);
  const lifecycle = commitmentLifecycle(value);
  const unknowns: string[] = [];
  const assessment = version
    ? workspace.assessments.find(
        (a) =>
          a.commitmentId === value.id &&
          a.commitmentVersion === version.version,
      )
    : undefined;
  const hasHealth = lifecycle === "ACTIVE";
  if (hasHealth && !assessment)
    unknowns.push(
      "This commitment has not been assessed from current sources.",
    );
  if (
    hasHealth &&
    assessment &&
    (assessment.coverage !== "COMPLETE" || assessment.traversalTruncated)
  )
    unknowns.push(
      "Dependency coverage is incomplete. An empty result does not prove there are no blockers.",
    );
  const workById = new Map(workspace.work.work.map((w) => [w.id, w]));
  const reasons = hasHealth
    ? (assessment?.reasons ?? []).slice(0, LIMITS.reasons).map((reason) => ({
        code: reason.code,
        explanation: reason.explanation,
        evidence: reason.evidenceSourceIds
          .map((id) => workById.get(id))
          .filter((w) => w !== undefined)
          .slice(0, LIMITS.evidence)
          .map((w) => ({
            workId: w.id,
            issueId: w.externalId,
            issueKey: w.displayKey,
            title: w.title,
            status: w.statusName,
            resolved: w.resolved,
          })),
      }))
    : [];
  const changes = workspace.changeImpacts
    .filter(
      (i) =>
        i.commitmentId === value.id &&
        (!since || Date.parse(i.signal.observedAt) > Date.parse(since)),
    )
    .slice(0, LIMITS.changes)
    .map((i) => ({
      relation: i.relation,
      observedAt: i.signal.observedAt,
      explanation: describeChange(i, workspace),
    }));
  const slipItems =
    version && version.slipBudgetDays !== undefined
      ? version.supportingWorkIds
          .map((id) => workById.get(id))
          .filter((w) => w !== undefined)
          .slice(0, LIMITS.slipItems)
          .map((w) => {
            const used = slipUsage(value, version, w);
            return {
              workId: w.id,
              issueKey: w.displayKey,
              usedDays: used ?? null,
              remainingDays:
                used === undefined ? null : version.slipBudgetDays! - used,
            };
          })
      : [];
  const outcome = version
    ? value.outcomes
        .filter((o) => o.commitmentVersion === version.version)
        .at(-1)
    : undefined;
  return {
    commitmentId: value.id,
    reference: commitmentReference(value.id),
    revision: stored.revision,
    title: version?.title ?? value.draft?.title ?? "Untitled draft",
    agreementState: version ? "ACCEPTED" : "DRAFT",
    lifecycle,
    ...(value.closure
      ? {
          closure: {
            kind: value.closure.kind,
            reason: value.closure.reason,
            closedAt: value.closure.closedAt,
            ...(value.closure.successorCommitmentId
              ? { successorCommitmentId: value.closure.successorCommitmentId }
              : {}),
          },
        }
      : {}),
    ownerAccountId: version?.accountableOwnerAccountId ?? null,
    dueAt: version?.agreedDueAt ?? null,
    originalDueAt: version?.originalDueAt ?? null,
    timeZone: version?.timeZone ?? null,
    dateRevised: Boolean(
      version && version.agreedDueAt !== version.originalDueAt,
    ),
    health: hasHealth ? (assessment?.health ?? "UNKNOWN") : null,
    assessedAt: assessment?.assessedAt ?? null,
    coverage: !hasHealth
      ? "COMPLETE"
      : !assessment
        ? "UNKNOWN"
        : assessment.coverage !== "COMPLETE" || assessment.traversalTruncated
          ? "INCOMPLETE"
          : "COMPLETE",
    reasons,
    changes,
    decision: decisionFor(value, workspace, projectId),
    slip: {
      budgetDays: version?.slipBudgetDays ?? null,
      items: slipItems,
    },
    fulfillment: {
      state: outcome?.status ?? "NOT_RECORDED",
      ...(outcome
        ? { verifiedAt: outcome.verifiedAt, timeliness: outcome.timeliness }
        : {}),
      designatedVerifierAccountIds: [
        ...new Set(
          (version?.acceptance ?? [])
            .filter((c) => c.required && c.designatedVerifierAccountId)
            .map((c) => c.designatedVerifierAccountId!),
        ),
      ],
    },
    unknowns,
  };
}

/**
 * Project brief: every commitment the reader may access, most consequential
 * first. Order: missed, at risk, watch, unknown, on track, then commitments
 * without delivery health (draft, fulfilled, closed); soonest deadline breaks ties.
 */
export function projectBrief(
  workspace: Workspace,
  projectId: string,
  options: { commitmentId?: string; since?: string } = {},
): ProjectBrief {
  const selected = workspace.commitments.filter(
    (c) => !options.commitmentId || c.value.id === options.commitmentId,
  );
  const all = selected.map((c) =>
    commitmentBrief(workspace, c, projectId, options.since),
  );
  all.sort(
    (a, b) =>
      (a.health === null ? 9 : healthRank[a.health]) -
        (b.health === null ? 9 : healthRank[b.health]) ||
      (a.dueAt ?? "9999").localeCompare(b.dueAt ?? "9999"),
  );
  const byHealth: Record<DeliveryHealth, number> = {
    BREACHED: 0,
    AT_RISK: 0,
    WATCH: 0,
    UNKNOWN: 0,
    ON_TRACK: 0,
  };
  for (const b of all) if (b.health) byHealth[b.health] += 1;
  const commitments = all.slice(0, LIMITS.commitments);
  const unknowns = [...workspace.unknowns];
  if (all.length > commitments.length)
    unknowns.push(
      `The brief is limited to ${LIMITS.commitments} commitments, most consequential first. Select an exact commitment for the rest.`,
    );
  return {
    briefVersion: BRIEF_VERSION,
    projectId,
    generatedAt: workspace.now,
    since: options.since ?? null,
    counts: {
      accepted: all.filter((b) => b.agreementState === "ACCEPTED").length,
      drafts: all.filter((b) => b.agreementState === "DRAFT").length,
      closed: all.filter((b) => b.closure).length,
      fulfilled: all.filter((b) => b.lifecycle === "FULFILLED").length,
      byHealth,
      awaitingDecision: all.filter((b) => b.decision.kind !== "NONE").length,
    },
    commitments,
    truncated: all.length > commitments.length,
    coverage:
      workspace.unknowns.length || all.some((b) => b.coverage !== "COMPLETE")
        ? "INCOMPLETE"
        : "COMPLETE",
    unknowns,
  };
}
