import { activeVersion, type Workspace } from "@promisory/domain";
import {
  Badge,
  DateDisplay,
  Empty,
  ErrorSummary,
  StateIcon,
  formatCalendarDate,
  formatRelative,
} from "./components";
import type { Client } from "./client";
import { rovoPrompt } from "./rovo-prompts";

export function EmbeddedView({
  client,
  workspace,
  onExpand,
  onOpen,
  onError,
  onRefresh,
  onProject,
  error,
  loading,
}: {
  client: Client;
  workspace: Workspace;
  onExpand: () => void;
  /** Open the full workspace on one commitment. */
  onOpen: (commitmentId: string) => void;
  onError: (message: string) => void;
  onRefresh: () => void;
  onProject: (id: string) => void;
  error: string;
  loading: boolean;
}) {
  const surface = client.surface!;
  const work = workspace.work.work.find(
    (w) => w.externalId === surface.issueId,
  );
  const artifacts =
    workspace.projectState?.value.artifacts.filter(
      (a) => a.pageId === surface.pageId,
    ) ?? [];
  const requirements =
    workspace.projectState?.value.requirements.filter((r) =>
      artifacts.some((a) => a.id === r.artifactId),
    ) ?? [];
  const gates =
    workspace.projectState?.value.gates.filter((g) =>
      g.requiredArtifactIds.some((id) => artifacts.some((a) => a.id === id)),
    ) ?? [];
  const assessments = workspace.assessments.filter((a) =>
    surface.kind === "ISSUE"
      ? a.paths.some((p) => p.nodeIds.includes(work?.id ?? ""))
      : workspace.commitments.some((record) => {
          const c = activeVersion(record.value);
          return (
            c?.id === a.commitmentId &&
            (c.requirementIds.some((id) =>
              requirements.some((r) => r.id === id),
            ) ||
              c.requiredGateIds.some((id) => gates.some((g) => g.id === id)))
          );
        }),
  );
  const edges = [
    ...workspace.work.edges,
    ...(workspace.projectState?.value.edges ?? []),
  ];
  /** Each hop says what the link means, read in path order: "A blocks B", "A is part of B". */
  const edgeLabel = (edgeId: string | undefined, fromId: string) => {
    const edge = edges.find((e) => e.id === edgeId);
    if (!edge) return "supports";
    const forward = edge.fromId === fromId;
    const labels: Record<string, [string, string]> = {
      PARENT_OF: ["is the parent of", "is part of"],
      CONTAINS: ["contains", "is part of"],
      BLOCKS: ["blocks", "is blocked by"],
      SUPPORTS: ["supports", "is supported by"],
      IMPLEMENTS: ["implements", "is implemented by"],
      DEFINES: ["defines", "is defined by"],
      VERIFIES: ["verifies", "is verified by"],
    };
    const pair = labels[edge.kind];
    const plain = edge.kind.toLowerCase().replaceAll("_", " ");
    return pair ? pair[forward ? 0 : 1] : forward ? plain : `(${plain})`;
  };
  const keyFor = (id: string, commitmentId: string) =>
    workspace.work.work.find((w) => w.id === id)?.displayKey ??
    (id === commitmentId ? "this commitment" : undefined);
  const dueDate = (instant: string, timeZone: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(instant));
  return (
    <main className="embedded-view" aria-busy={loading}>
      <div className="section-heading embedded-header">
        <img src="./promisory-logo.svg" alt="Promisory" width="140" />
        <div className="button-row">
          <button onClick={onRefresh} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh evidence"}
          </button>
          <button onClick={onExpand}>Open workspace</button>
        </div>
      </div>
      {client.mode === "EXAMPLE" && (
        <p className="callout">
          <b>Example data</b> · This is a local preview of the embedded view.
        </p>
      )}
      {error && <ErrorSummary message={error} />}
      <h1>
        {surface.kind === "ISSUE"
          ? "Commitment impact"
          : "Commitments & lifecycle"}
      </h1>
      {/* The issue already fixes its project; only page views may span projects. */}
      {surface.kind === "PAGE" && workspace.projects.length > 1 && (
        <div className="button-row">
          <label>
            Jira project{" "}
            <select
              value={workspace.project?.id ?? ""}
              onChange={(e) => onProject(e.target.value)}
            >
              {workspace.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {surface.kind === "ISSUE" ? (
        <p>
          {work
            ? `${work.displayKey} · ${work.nativeTypeName} · ${work.title}`
            : "This issue is unavailable or outside the configured scope."}
        </p>
      ) : (
        <p>
          {artifacts.length
            ? artifacts
                .map((a) => `${a.title} · revision ${a.source.sourceRevision}`)
                .join(", ")
            : "This page has no permitted artifact mapping in the selected project."}
        </p>
      )}
      {assessments.length ? (
        assessments.map((a) => {
          const record = workspace.commitments.find(
              (c) => c.value.id === a.commitmentId,
            )!,
            c = activeVersion(record.value)!;
          const owner =
            workspace.people.find(
              (p) => p.accountId === c.accountableOwnerAccountId,
            )?.displayName ?? "Owner unavailable with your access";
          // On an issue: does this item block the promise, or only sit on its path?
          const blocks =
            surface.kind === "ISSUE" &&
            !!work &&
            a.reasons.some(
              (r) =>
                r.code === "BLOCKING_DEFECT" &&
                a.paths.some(
                  (p) => r.pathIds.includes(p.id) && p.nodeIds[0] === work.id,
                ),
            );
          const lateTarget =
            surface.kind === "ISSUE" &&
            work?.targetDate &&
            !work.resolved &&
            work.targetDate > dueDate(c.agreedDueAt, c.timeZone);
          return (
            <article className="card embedded-commitment" key={c.id}>
              {surface.kind === "ISSUE" && work && (
                <p className="embedded-lead">
                  <b>
                    {work.displayKey}{" "}
                    {blocks ? "blocks" : "is on the delivery path of"} this
                    promise
                  </b>{" "}
                  · due {formatCalendarDate(dueDate(c.agreedDueAt, c.timeZone))}{" "}
                  ({formatRelative(c.agreedDueAt, workspace.now)})
                </p>
              )}
              <div className="section-heading">
                <h2>{c.title}</h2>
                <Badge state={a.health} />
              </div>
              {lateTarget && (
                <p className="date-conflict">
                  <StateIcon icon="alert" />
                  This item’s Jira target (
                  {formatCalendarDate(work!.targetDate)}) is after the promise
                  date.
                </p>
              )}
              <p className="muted">
                Owner {owner} ·{" "}
                <DateDisplay instant={c.agreedDueAt} zone={c.timeZone} />
              </p>
              {a.reasons.map((r) => (
                <p key={r.code}>{r.explanation}</p>
              ))}
              {a.paths
                .filter(
                  (p) =>
                    surface.kind !== "ISSUE" ||
                    p.nodeIds.includes(work?.id ?? ""),
                )
                .slice(0, 3)
                .map((p) => (
                  <p key={p.id} className="path">
                    {p.nodeIds.map((id, i) => {
                      const key = keyFor(id, a.commitmentId);
                      if (!key) return null;
                      return (
                        <span key={id}>
                          {i > 0 && (
                            <span className="edge">
                              {" "}
                              {edgeLabel(
                                p.edgeIds[i - 1],
                                p.nodeIds[i - 1]!,
                              )}{" "}
                            </span>
                          )}
                          {key}
                        </span>
                      );
                    })}
                  </p>
                ))}
              <p className="muted">
                Coverage {a.coverage.toLowerCase()} · checked from records you
                can access
              </p>
              <div className="button-row">
                <button
                  className="primary"
                  onClick={() => onOpen(a.commitmentId)}
                >
                  Open this commitment
                </button>
                {client.askRovo && (
                  <button
                    onClick={() =>
                      void client.askRovo!(
                        rovoPrompt("IMPACT_HERE", {
                          projectId: workspace.project?.id ?? c.projectIds[0]!,
                          commitmentId: a.commitmentId,
                          title: c.title,
                          issueKey: work?.displayKey,
                        }),
                      ).catch((e) => onError(String(e)))
                    }
                  >
                    Ask about this commitment
                  </button>
                )}
              </div>
            </article>
          );
        })
      ) : (
        <Empty title="No visible linked commitments">
          Only current permitted mappings appear here. Map sources or review the
          selected project in the workspace.
        </Empty>
      )}
      {requirements.map((r) => (
        <article className="card" key={r.id}>
          <div className="section-heading">
            <h2>{r.id}</h2>
            <Badge
              state={
                r.mappingState === "CONFIRMED" ? "CURRENT" : r.mappingState
              }
            />
          </div>
          <p>{r.description}</p>
          <p>
            Section {r.sectionReference} · mapping v{r.version} · source v
            {r.sourceRevision}
          </p>
        </article>
      ))}
      {gates.map((g) => {
        const assessment = workspace.gates.find((a) => a.gateId === g.id);
        return (
          <article className="card" key={g.id}>
            <h2>{g.title}</h2>
            <Badge state={assessment?.readiness ?? "UNKNOWN"} />
            <p>
              Readiness is separate from execution authority and outcome
              verification.
            </p>
          </article>
        );
      })}
    </main>
  );
}
