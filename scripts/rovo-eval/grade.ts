import { readFile } from "node:fs/promises";
import { z } from "zod";
import { gradeAll } from "./golden";

/**
 * Grade answers captured from the Promisory Rovo agent against the golden set.
 * Usage: npm run eval:rovo -- path/to/answers.json
 * The file holds { answers: [{ caseId, answer, sourceMode, capturedAt }] }.
 * Exits non-zero when any case fails or has no answer.
 */
const path = process.argv[2];
if (!path) {
  console.error("Usage: npm run eval:rovo -- <answers.json>");
  process.exit(2);
}
const file = z
  .strictObject({
    note: z.string().optional(),
    answers: z.array(
      z.strictObject({
        caseId: z.string(),
        answer: z.string(),
        sourceMode: z.string(),
        capturedAt: z.string(),
      }),
    ),
  })
  .parse(JSON.parse(await readFile(path, "utf8")));
const report = gradeAll(file.answers);
for (const g of report.grades)
  console.log(
    `${g.pass ? "PASS" : "FAIL"}  ${g.caseId}${g.pass ? "" : `  ${g.failures.join("; ")}`}`,
  );
console.log(
  `${report.passed}/${report.total} passed (${report.goldenVersion})`,
);
if (report.passed !== report.total) process.exitCode = 1;
