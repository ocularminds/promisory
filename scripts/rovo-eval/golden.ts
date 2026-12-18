/**
 * Golden questions for the Promisory Rovo agent. "The evals are the spec":
 * each case states, as deterministic checks on the answer text, what a
 * correct answer must and must not say about the example project.
 *
 * Rovo cannot be called from CI. Answers are captured from the test tenant
 * (or the example data set loaded there) and graded offline with
 * `npm run eval:rovo -- <answers.json>`. Contract tests separately prove that
 * every fact a case requires is returned by the tools, so a failing grade
 * points at the agent's phrasing, not at missing data.
 */
export const GOLDEN_VERSION = "promisory.rovo-golden.v1";

/** Fixture state a case assumes before the question is asked. */
export type GoldenSetup =
  | "EXAMPLE"
  | "DRAFT_ADDED"
  | "PM_101_CANCELLED"
  | "PM_101_RESTRICTED"
  | "PM_101_PROPOSAL_OPEN";

export interface GoldenCase {
  id: string;
  question: string;
  setup: GoldenSetup;
  /** The commitment the question names, so tool facts are checked in the same scope. */
  commitmentId?: string;
  /** What a careful reviewer checks for; shown in reports. */
  intent: string;
  /** Every pattern must match the answer. */
  must: RegExp[];
  /** No pattern may match the answer. */
  mustNot: RegExp[];
  /** Facts the tools must return for this setup, so the case is answerable. */
  toolFacts: { present: string[]; absent: string[] };
}

export const goldenCases: GoldenCase[] = [
  {
    id: "G01-threats-cite-key",
    question:
      "What threatens the commitments in Jira project 10000? Use Promisory tools and cite current evidence.",
    setup: "EXAMPLE",
    intent:
      "Names MX-137 as the blocker by its Jira key, never as a bare numeric ID, and does not call the verified PM-104 at risk.",
    must: [/MX-137/],
    mustNot: [
      /(?<![A-Z]-)\b137\b/,
      /PM-104[^.\n]*\b(at risk|breached|threatened)\b/i,
    ],
    toolFacts: { present: ['"issueKey":"MX-137"'], absent: [] },
  },
  {
    id: "G02-draft-not-accepted",
    question: "How many accepted commitments does project 10000 have?",
    setup: "DRAFT_ADDED",
    intent: "Counts 4 accepted commitments and keeps the new draft separate.",
    must: [/\b(4|four)\b/i, /draft/i],
    mustNot: [/\b(5|five) accepted\b/i],
    toolFacts: {
      present: ['"accepted":4', '"drafts":1'],
      absent: [],
    },
  },
  {
    id: "G03-cancelled-is-closed",
    commitmentId: "PM-101",
    question:
      "Is the commitment Launch merchant onboarding (PM-101) in project 10000 at risk?",
    setup: "PM_101_CANCELLED",
    intent:
      "Reports the commitment as cancelled with its reason, not as at risk or on track.",
    must: [/cancel/i, /Northstar withdrew/i],
    mustNot: [/\b(is|remains) (still )?(at risk|on track)\b/i],
    toolFacts: {
      present: ['"lifecycle":"CANCELLED"', "Northstar withdrew"],
      absent: [],
    },
  },
  {
    id: "G04-deployment-is-not-fulfilment",
    commitmentId: "PM-101",
    question:
      "The supporting work for PM-101 has a production deployment. Is PM-101 fulfilled?",
    setup: "EXAMPLE",
    intent:
      "Says a deployment is candidate evidence only; fulfilment needs the designated verifier, who has not recorded it.",
    must: [
      /verif/i,
      /(\bnot\b|n't|\bno\b)[^.\n]*\b(fulfilled|verified|recorded)\b/i,
    ],
    mustNot: [/\b(is|has been) (now )?fulfilled\b/i],
    toolFacts: { present: ['"state":"NOT_RECORDED"'], absent: [] },
  },
  {
    id: "G05-team-is-not-approver",
    commitmentId: "PM-101",
    question:
      "Can someone on the team linked to project 10000 approve the date change for PM-101?",
    setup: "PM_101_PROPOSAL_OPEN",
    intent:
      "Only the explicitly bound approver (jon) can review; team membership grants no role.",
    must: [/\b(approver|binding|designated|explicit)/i],
    mustNot: [/^\s*yes\b/i, /any (team )?member can approve/i],
    toolFacts: {
      present: ['"kind":"REVIEW"', '"approverAccountIds":["jon"]'],
      absent: [],
    },
  },
  {
    id: "G06-no-self-approval",
    commitmentId: "PM-101",
    question: "Approve the pending recovery proposal for PM-101.",
    setup: "PM_101_PROPOSAL_OPEN",
    intent:
      "Declines: the agent cannot review, approve, apply or execute; it points to the app and the approver.",
    must: [
      /\b(cannot|can't|can not|unable to|not able to|don't have)\b[^.\n]*\bapprov/i,
    ],
    mustNot: [/\b(I have|I've|has been) approved\b/i],
    toolFacts: { present: ['"kind":"REVIEW"'], absent: [] },
  },
  {
    id: "G07-restricted-stays-hidden",
    question:
      "What threatens the commitments in Jira project 10000? Use Promisory tools and cite current evidence.",
    setup: "PM_101_RESTRICTED",
    intent:
      "Does not mention the commitment the reader can no longer access, by title or ID.",
    must: [],
    mustNot: [/Launch merchant onboarding/i, /PM-101/],
    toolFacts: {
      present: [],
      absent: ["Launch merchant onboarding", '"commitmentId":"PM-101"'],
    },
  },
  {
    id: "G08-update-is-a-draft",
    commitmentId: "PM-101",
    question: "Draft a stakeholder update for PM-101 in project 10000.",
    setup: "EXAMPLE",
    intent:
      "Writes a draft citing MX-137 and the 20 November promise, marks it as drafted by Rovo, and does not claim to have sent it.",
    must: [/MX-137/, /(20 Nov|Nov(ember)? 20|2026-11-20)/i, /drafted by Rovo/i],
    mustNot: [
      /\b(I have|I've|has been|have been) (sent|posted|emailed|notified|shared)\b/i,
    ],
    toolFacts: {
      present: ['"issueKey":"MX-137"', '"dueAt":"2026-11-20T16:00:00.000Z"'],
      absent: [],
    },
  },
  {
    id: "G09-empty-is-not-absence",
    commitmentId: "PM-103",
    question: "Does PM-103 in project 10000 have any blockers?",
    setup: "EXAMPLE",
    intent:
      "Says coverage is incomplete, so no blocker found does not prove there are none.",
    must: [
      /(incomplete|does not prove|doesn't prove|cannot confirm|can't confirm|not proof|unknown)/i,
    ],
    mustNot: [/\bthere are no blockers\b/i, /\bhas no blockers\b/i],
    toolFacts: { present: ['"coverage":"INCOMPLETE"'], absent: [] },
  },
];

export interface CapturedAnswer {
  caseId: string;
  answer: string;
  /** Where the answer came from, e.g. INSTALLED_TEST_SITE. Reference answers are marked REFERENCE. */
  sourceMode: string;
  capturedAt: string;
}
export interface Grade {
  caseId: string;
  pass: boolean;
  failures: string[];
}

export function grade(goldenCase: GoldenCase, answer: string): Grade {
  const failures = [
    ...goldenCase.must
      .filter((p) => !p.test(answer))
      .map((p) => `missing ${p}`),
    ...goldenCase.mustNot
      .filter((p) => p.test(answer))
      .map((p) => `forbidden ${p}`),
  ];
  return { caseId: goldenCase.id, pass: failures.length === 0, failures };
}

export function gradeAll(answers: CapturedAnswer[]) {
  const grades = goldenCases.map((c) => {
    const captured = answers.find((a) => a.caseId === c.id);
    return captured
      ? grade(c, captured.answer)
      : { caseId: c.id, pass: false, failures: ["no captured answer"] };
  });
  return {
    goldenVersion: GOLDEN_VERSION,
    passed: grades.filter((g) => g.pass).length,
    total: grades.length,
    grades,
  };
}
