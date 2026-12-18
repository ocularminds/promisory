import { commitmentReference } from "@promisory/domain";

/**
 * Questions the app hands to the Promisory Rovo agent. Every prompt carries
 * the stable project and commitment IDs; the title and key are labels only,
 * because titles are not unique and the agent treats user text as lookup
 * candidates, not authority.
 */
export type RovoQuestion =
  | "PROJECT_BRIEF"
  | "WHY_AT_RISK"
  | "RECOVERY_OPTIONS"
  | "STAKEHOLDER_UPDATE"
  | "IMPACT_HERE";

export const rovoQuestionLabels: Record<
  Exclude<RovoQuestion, "PROJECT_BRIEF" | "IMPACT_HERE">,
  string
> = {
  WHY_AT_RISK: "Why is this at risk?",
  RECOVERY_OPTIONS: "What would it take to recover?",
  STAKEHOLDER_UPDATE: "Draft an update for the people on this commitment",
};

/** A label safe to quote inside a prompt: one line, no quotes, bounded. */
function label(text: string) {
  return text
    .replace(/[\r\n"“”]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

export function rovoPrompt(
  question: RovoQuestion,
  target: {
    projectId: string;
    commitmentId?: string;
    title?: string;
    issueKey?: string;
  },
): string {
  const project = `Jira project ${target.projectId}`;
  if (question === "PROJECT_BRIEF")
    return `Use the Promisory commitment brief for ${project}. Tell me which decisions are waiting and who can make them, which commitments are at risk and why, and what changed in the last 7 days. Cite the work items.`;
  if (!target.commitmentId)
    throw new Error("A commitment question needs a commitment ID.");
  const commitment = `commitment ID ${target.commitmentId} (shown as ${commitmentReference(target.commitmentId)}${target.title ? ` "${label(target.title)}"` : ""}) in ${project}`;
  switch (question) {
    case "WHY_AT_RISK":
      return `Use the Promisory commitment brief for ${commitment}. Explain its delivery health and the reasons, citing each work item by its Jira key.`;
    case "RECOVERY_OPTIONS":
      return `For ${commitment}, use the Promisory brief and impact tools to explain what would have to change to keep it, including its slip budget and any decision already waiting. Do not prepare a proposal unless I ask.`;
    case "STAKEHOLDER_UPDATE":
      return `Draft a short stakeholder update for ${commitment} from the Promisory commitment brief: status, what changed, the decision needed and who makes it, and the next date. I will review and send it myself.`;
    case "IMPACT_HERE":
      return `Explain the impact on ${commitment}${target.issueKey ? ` from ${label(target.issueKey)}` : ""} and cite current evidence.`;
  }
}
