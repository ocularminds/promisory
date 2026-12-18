import { useEffect, useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { Temporal } from "@js-temporal/polyfill";
import {
  deadlineFromLocal,
  agreementSchema,
  phaseLabels,
  phases,
  type CommitmentDraft,
  type CommitmentRecord,
  type CommandName,
} from "@promisory/contracts";
import { activeVersion, type Stored, type Workspace } from "@promisory/domain";
import {
  Modal,
  FormField,
  ErrorSummary,
  DismissButton,
  formValues,
  textValue,
  personLabel,
} from "./components";

/** Visible labels, so the error summary matches what people see. */
const fieldLabels: Record<string, string> = {
  title: "Commitment title",
  outcome: "What must be true?",
  beneficiary: "Beneficiary",
  date: "Deadline date",
  cutoff: "Local cutoff time",
  zone: "Time zone",
  acceptance: "Acceptance condition",
  acceptanceRelease: "Exact Jira release version ID",
  expectedValue: "Exact expected value",
  valueAmount: "Value at stake",
  valueBasis: "Value basis",
  slipBudget: "Slip budget in days",
};
const requiredMessages: Record<string, string> = {
  title: "Enter a commitment title.",
  outcome: "Describe what must be true when this commitment is fulfilled.",
  beneficiary: "Name who benefits from this commitment.",
  date: "Choose a deadline date.",
  cutoff: "Choose a local cutoff time.",
  zone: "Choose a time zone.",
  acceptance: "Add evidence someone can check.",
};
/** Map an agreement-schema path to the form control that sets it. */
function fieldForPath(path: PropertyKey[]): string {
  const [head, , leaf] = path.map(String);
  if (head === "beneficiary") return "beneficiary";
  if (head === "agreedDueAt") return "date";
  if (head === "timeZone") return "zone";
  if (head === "valueAtStake")
    return path[1] === "basis" ? "valueBasis" : "valueAmount";
  if (head === "slipBudgetDays") return "slipBudget";
  if (head === "acceptance")
    return leaf === "sourceIds"
      ? "acceptanceRelease"
      : leaf === "expectedState"
        ? "expectedValue"
        : "acceptance";
  return head && head in fieldLabels ? head : "title";
}
function plainIssue(issue: z.core.$ZodIssue): string {
  if (issue.code === "too_small")
    return issue.minimum === 1 ? "is required." : "is too short or too small.";
  if (issue.code === "too_big") return "is too long or too large.";
  if (issue.code === "custom" && issue.message) return issue.message;
  return "needs a valid value.";
}

export function CommitmentForm({
  workspace,
  record,
  onSave,
  onClose,
}: {
  workspace: Workspace;
  record?: Stored<CommitmentRecord>;
  onSave: (draft: CommitmentDraft) => Promise<void>;
  onClose: () => void;
}) {
  const existing = record
    ? (record.value.draft ?? activeVersion(record.value))
    : undefined;
  const [error, setError] = useState(""),
    [fieldErrors, setFieldErrors] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false);
  // After a failed save, move focus to the first field that needs attention.
  const focusFirst = useRef(false);
  useEffect(() => {
    if (!focusFirst.current) return;
    focusFirst.current = false;
    const first = Object.keys(fieldErrors)[0];
    if (first) document.getElementById(first)?.focus();
  }, [fieldErrors]);
  const fieldError = (name: string) => fieldErrors[name];
  const [predicate, setPredicate] = useState(
    existing?.acceptance?.[0]?.predicate ?? "DESIGNATED_HUMAN_ACCEPTANCE",
  );
  const localDeadline = existing?.agreedDueAt
    ? Temporal.Instant.from(existing.agreedDueAt).toZonedDateTimeISO(
        existing.timeZone ?? "UTC",
      )
    : undefined;
  async function submit(event: FormEvent<HTMLFormElement>) {
    const data = formValues(event);
    setError("");
    setFieldErrors({});
    setBusy(true);
    const fail = (errors: Record<string, string>) => {
      focusFirst.current = true;
      setFieldErrors(errors);
    };
    try {
      const title = textValue(data, "title"),
        owner = textValue(data, "owner");
      const missing = [
        "title",
        "outcome",
        "beneficiary",
        "date",
        "cutoff",
        "zone",
        "acceptance",
      ].filter((key) => !textValue(data, key));
      if (missing.length) {
        fail(
          Object.fromEntries(
            missing.map((key) => [key, requiredMessages[key]!]),
          ),
        );
        return;
      }
      if (textValue(data, "valueAmount") && !textValue(data, "valueBasis")) {
        fail({
          valueBasis: "Value basis: choose what the stated value represents.",
        });
        return;
      }
      const due = deadlineFromLocal(
        textValue(data, "date"),
        textValue(data, "cutoff"),
        textValue(data, "zone"),
      );
      const human = [
        "DESIGNATED_HUMAN_ACCEPTANCE",
        "EXPLICIT_EVIDENCE",
      ].includes(predicate);
      const condition = {
        id: existing?.acceptance?.[0]?.id ?? "accepted-outcome",
        version: (existing?.acceptance?.[0]?.version ?? 0) + 1,
        description: textValue(data, "acceptance"),
        predicate,
        required: true,
        sourceIds:
          predicate === "QUALIFYING_RELEASE"
            ? [textValue(data, "acceptanceRelease")]
            : human
              ? []
              : data.getAll("acceptanceWork").map(String),
        ...(human
          ? {
              designatedVerifierAccountId: textValue(data, "verifier") || owner,
            }
          : {}),
        ...(predicate === "EXACT_SOURCE_STATE"
          ? {
              expectedState: {
                field: textValue(data, "expectedField"),
                value: textValue(data, "expectedValue"),
              },
            }
          : {}),
      };
      const draft = agreementSchema.parse({
        title,
        outcome: textValue(data, "outcome"),
        beneficiary: {
          kind: textValue(data, "beneficiaryKind"),
          reference: textValue(data, "beneficiary"),
        },
        accountableOwnerAccountId: owner,
        agreedDueAt: due,
        timeZone: textValue(data, "zone"),
        projectIds: [workspace.project!.id],
        acceptance: [condition, ...(existing?.acceptance?.slice(1) ?? [])],
        supportingWorkIds: data.getAll("work").map(String),
        planningNodeIds: data.getAll("planning").map(String),
        requirementIds: data.getAll("requirement").map(String),
        requiredGateIds: data.getAll("gate").map(String),
        phase: textValue(data, "phase"),
        ...(textValue(data, "valueAmount")
          ? {
              valueAtStake: {
                amount: Number(textValue(data, "valueAmount")),
                currency: textValue(data, "valueCurrency").toUpperCase(),
                basis: textValue(data, "valueBasis"),
              },
            }
          : {}),
        ...(textValue(data, "slipBudget")
          ? { slipBudgetDays: Number(textValue(data, "slipBudget")) }
          : {}),
      });
      await onSave(draft);
      onClose();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const errors: Record<string, string> = {};
        for (const issue of error.issues) {
          const field = fieldForPath(issue.path);
          errors[field] ??= `${fieldLabels[field]} ${plainIssue(issue)}`;
        }
        fail(errors);
      } else if (error instanceof RangeError)
        fail({
          date: "Choose a valid, unambiguous local date, cutoff time, and IANA time zone. Daylight-saving gaps and overlaps need another explicit time.",
        });
      else
        setError(
          error instanceof Error ? error.message : "Check the required fields.",
        );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={record ? "Propose an agreement revision" : "Create a commitment"}
      onClose={onClose}
    >
      <p className="muted">
        Describe a verifiable outcome. The nominated owner must accept the exact
        agreement before it becomes active.
      </p>
      <form noValidate onSubmit={submit}>
        {(error || Object.keys(fieldErrors).length > 0) && (
          <ErrorSummary
            message={error}
            autoFocus={!!error}
            items={Object.entries(fieldErrors).map(([field, message]) => ({
              field,
              message,
            }))}
          />
        )}
        <p className="required-legend">
          <span aria-hidden="true">*</span> Required
        </p>
        <h3 className="form-section">Outcome</h3>
        <FormField
          name="title"
          error={fieldError("title")}
          label="Commitment title"
          required
        >
          <input
            id="title"
            name="title"
            maxLength={240}
            defaultValue={existing?.title}
            required
            autoFocus
          />
        </FormField>
        <FormField
          name="outcome"
          error={fieldError("outcome")}
          label="What must be true?"
          hint="Describe the outcome someone can verify."
          required
        >
          <textarea
            id="outcome"
            name="outcome"
            maxLength={4000}
            defaultValue={existing?.outcome}
            required
          />
        </FormField>
        <h3 className="form-section">Owner, beneficiary and deadline</h3>
        <div className="form-grid">
          <FormField name="owner" label="Accountable owner" required>
            <select
              id="owner"
              name="owner"
              defaultValue={
                existing?.accountableOwnerAccountId ?? workspace.principal
              }
            >
              {workspace.people.map((p) => (
                <option key={p.accountId} value={p.accountId}>
                  {personLabel(p, workspace.principal)}
                </option>
              ))}
            </select>
          </FormField>
          <FormField name="phase" label="Lifecycle phase">
            <select
              id="phase"
              name="phase"
              defaultValue={existing?.phase ?? "DELIVERY"}
            >
              {phases.map((phase) => (
                <option key={phase} value={phase}>
                  {phaseLabels[phase]}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <div className="form-grid">
          <FormField name="beneficiaryKind" label="Beneficiary type">
            <select
              id="beneficiaryKind"
              name="beneficiaryKind"
              defaultValue={existing?.beneficiary?.kind ?? "INTERNAL_TEAM"}
            >
              <option value="INTERNAL_TEAM">Internal team</option>
              <option value="CUSTOMER">Customer</option>
            </select>
          </FormField>
          <FormField
            name="beneficiary"
            error={fieldError("beneficiary")}
            label="Beneficiary"
            required
          >
            <input
              id="beneficiary"
              name="beneficiary"
              defaultValue={existing?.beneficiary?.reference}
              maxLength={240}
              required
            />
          </FormField>
        </div>
        <div className="form-grid three">
          <FormField
            name="date"
            error={fieldError("date")}
            label="Deadline date"
            required
          >
            <input
              type="date"
              id="date"
              name="date"
              defaultValue={localDeadline?.toPlainDate().toString()}
              required
            />
          </FormField>
          <FormField
            name="cutoff"
            error={fieldError("cutoff")}
            label="Local cutoff time"
            required
          >
            <input
              type="time"
              id="cutoff"
              name="cutoff"
              defaultValue={localDeadline?.toPlainTime().toString().slice(0, 5)}
              required
            />
          </FormField>
          <FormField
            name="zone"
            error={fieldError("zone")}
            label="Time zone"
            required
          >
            <input
              id="zone"
              name="zone"
              defaultValue={existing?.timeZone ?? "Europe/Stockholm"}
              list="timezones"
              required
            />
            <datalist id="timezones">
              <option value="Europe/Stockholm" />
              <option value="Europe/London" />
              <option value="America/New_York" />
              <option value="UTC" />
            </datalist>
          </FormField>
        </div>
        <h3 className="form-section">How delivery is proven</h3>
        <FormField
          required
          name="acceptance"
          error={fieldError("acceptance")}
          label="Acceptance condition"
          hint="Name the exact qualifying evidence. Closing an unrelated issue does not fulfill a promise."
        >
          <textarea
            id="acceptance"
            name="acceptance"
            defaultValue={existing?.acceptance?.[0]?.description}
            maxLength={4000}
            required
          />
        </FormField>
        <FormField name="predicate" label="How is this condition verified?">
          <select
            id="predicate"
            name="predicate"
            value={predicate}
            onChange={(e) => setPredicate(e.target.value as typeof predicate)}
          >
            <option value="DESIGNATED_HUMAN_ACCEPTANCE">
              Designated person accepts
            </option>
            <option value="EXPLICIT_EVIDENCE">
              Designated person verifies evidence
            </option>
            <option value="QUALIFYING_RELEASE">
              Exact Jira version is released
            </option>
            <option value="EXACT_SOURCE_STATE">
              Exact Jira work state matches
            </option>
          </select>
        </FormField>
        {["DESIGNATED_HUMAN_ACCEPTANCE", "EXPLICIT_EVIDENCE"].includes(
          predicate,
        ) && (
          <FormField name="verifier" label="Designated verifier">
            <select
              id="verifier"
              name="verifier"
              defaultValue={
                existing?.acceptance?.[0]?.designatedVerifierAccountId ?? ""
              }
            >
              <option value="">Use the selected accountable owner</option>
              {workspace.people.map((p) => (
                <option value={p.accountId} key={p.accountId}>
                  {personLabel(p, workspace.principal)}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {predicate === "QUALIFYING_RELEASE" && (
          <FormField
            name="acceptanceRelease"
            error={fieldError("acceptanceRelease")}
            label="Exact Jira release version ID"
          >
            <input
              id="acceptanceRelease"
              name="acceptanceRelease"
              inputMode="numeric"
              defaultValue={existing?.acceptance?.[0]?.sourceIds[0]}
              required
            />
          </FormField>
        )}
        {predicate === "EXACT_SOURCE_STATE" && (
          <fieldset>
            <legend>Exact acceptance source</legend>
            {workspace.work.work.map((w) => (
              <label className="check-line" key={w.id}>
                <input
                  type="checkbox"
                  name="acceptanceWork"
                  value={w.id}
                  defaultChecked={existing?.acceptance?.[0]?.sourceIds.includes(
                    w.id,
                  )}
                />
                {w.displayKey} · {w.title}
              </label>
            ))}
            <div className="form-grid">
              <FormField name="expectedField" label="Agreed source field">
                <select
                  id="expectedField"
                  name="expectedField"
                  defaultValue={
                    existing?.acceptance?.[0]?.expectedState?.field ??
                    "statusId"
                  }
                >
                  <option value="statusId">Status ID</option>
                  <option value="targetDate">Target calendar date</option>
                </select>
              </FormField>
              <FormField
                name="expectedValue"
                error={fieldError("expectedValue")}
                label="Exact expected value"
              >
                <input
                  id="expectedValue"
                  name="expectedValue"
                  defaultValue={existing?.acceptance?.[0]?.expectedState?.value}
                  required
                />
              </FormField>
            </div>
          </fieldset>
        )}
        {(existing?.acceptance?.length ?? 0) > 1 && (
          <p className="callout">
            The other {existing!.acceptance!.length - 1} agreed conditions are
            preserved in this revision.
          </p>
        )}
        <h3 className="form-section">Business context (optional)</h3>
        <div className="form-grid three">
          <FormField
            name="valueAmount"
            error={fieldError("valueAmount")}
            label="Value at stake (optional)"
            hint="Only a value someone has actually stated. Leave empty if unknown."
          >
            <input
              id="valueAmount"
              name="valueAmount"
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              defaultValue={existing?.valueAtStake?.amount}
            />
          </FormField>
          <FormField name="valueCurrency" label="Currency">
            <select
              id="valueCurrency"
              name="valueCurrency"
              defaultValue={existing?.valueAtStake?.currency ?? "EUR"}
            >
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </FormField>
          <FormField
            name="valueBasis"
            error={fieldError("valueBasis")}
            label="Value basis"
          >
            <select
              id="valueBasis"
              name="valueBasis"
              defaultValue={existing?.valueAtStake?.basis ?? ""}
            >
              <option value="">Choose what the value represents</option>
              <option value="ARR">Annual recurring revenue</option>
              <option value="CONTRACT_PENALTY">Contract penalty</option>
              <option value="LAUNCH_REVENUE">Launch revenue</option>
              <option value="INTERNAL_COST">Internal cost</option>
              <option value="OTHER">Other stated value</option>
            </select>
          </FormField>
        </div>
        <FormField
          name="slipBudget"
          error={fieldError("slipBudget")}
          label="Slip budget in days (optional)"
          hint="Supporting Jira dates may move later by up to this many days, without passing the promise date, before a change needs escalation."
        >
          <input
            id="slipBudget"
            name="slipBudget"
            type="number"
            min="0"
            max="30"
            step="1"
            defaultValue={existing?.slipBudgetDays}
          />
        </FormField>
        <h3 className="form-section">Links</h3>
        <fieldset>
          <legend>Supporting work</legend>
          <div className="choice-list">
            {workspace.work.work.map((w) => (
              <label key={w.id}>
                <input
                  type="checkbox"
                  name="work"
                  value={w.id}
                  defaultChecked={existing?.supportingWorkIds?.includes(w.id)}
                />
                <span>
                  <b>{w.displayKey}</b> {w.title}
                  <small>
                    {w.nativeTypeName} · {w.statusName}
                  </small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {!!workspace.projectState?.value.planning.length && (
          <fieldset>
            <legend>Planning context</legend>
            {workspace.projectState.value.planning.map((p) => (
              <label className="check-line" key={p.id}>
                <input
                  type="checkbox"
                  name="planning"
                  value={p.id}
                  defaultChecked={existing?.planningNodeIds?.includes(p.id)}
                />
                {p.title}
              </label>
            ))}
          </fieldset>
        )}
        {!!workspace.projectState?.value.requirements.length && (
          <fieldset>
            <legend>Requirements</legend>
            {workspace.projectState.value.requirements.map((r) => (
              <label className="check-line" key={r.id}>
                <input
                  type="checkbox"
                  name="requirement"
                  value={r.id}
                  defaultChecked={existing?.requirementIds?.includes(r.id)}
                />
                {r.id} · {r.description}
              </label>
            ))}
          </fieldset>
        )}
        {!!workspace.projectState?.value.gates.length && (
          <fieldset>
            <legend>Readiness gates</legend>
            {workspace.projectState.value.gates.map((g) => (
              <label className="check-line" key={g.id}>
                <input
                  type="checkbox"
                  name="gate"
                  value={g.id}
                  defaultChecked={existing?.requiredGateIds?.includes(g.id)}
                />
                {g.title}
              </label>
            ))}
          </fieldset>
        )}
        <div className="form-actions">
          <DismissButton />
          <button className="primary" disabled={busy}>
            {busy ? "Saving draft…" : "Save draft for owner acceptance"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
export function CommandForm({
  title,
  children,
  onSubmit,
  onClose,
  button = "Save",
  blockedReason,
}: {
  title: string;
  children: React.ReactNode;
  onSubmit: (data: FormData) => Promise<void>;
  onClose: () => void;
  button?: string;
  /** Why the form cannot be submitted yet; shown beside the disabled button. */
  blockedReason?: string;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Modal title={title} onClose={onClose}>
      <form
        onSubmit={async (event) => {
          const data = formValues(event);
          setBusy(true);
          setError("");
          try {
            await onSubmit(data);
            onClose();
          } catch (error) {
            setError(
              error instanceof Error
                ? error.message
                : "The action could not be completed.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        {error && <ErrorSummary message={error} autoFocus />}
        <div className="form-body">{children}</div>
        <div className="form-actions">
          {blockedReason && (
            <p className="form-blocked" id="form-blocked-reason">
              {blockedReason}
            </p>
          )}
          <DismissButton />
          <button
            className="primary"
            disabled={busy || !!blockedReason}
            aria-describedby={blockedReason ? "form-blocked-reason" : undefined}
          >
            {busy ? "Saving…" : button}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const currencies = [
  "EUR",
  "USD",
  "GBP",
  "SEK",
  "NOK",
  "DKK",
  "CHF",
  "CAD",
  "AUD",
  "JPY",
  "INR",
];
