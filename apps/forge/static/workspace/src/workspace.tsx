import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  capabilitySchema,
  phases,
  phaseLabels,
  type CommandName,
  type CommitmentRecord,
  type CommitmentDraft,
  type RecoveryProposal,
  type WorkNode,
  type Capability,
} from "@promisory/contracts";
import {
  activeVersion,
  assessSlip,
  slipBaselineFor,
  slipUsage,
  type SlipAssessment,
  commitmentReference,
  commitmentLifecycle,
  describeChange,
  type GraphRelations,
  type PromiseLedger,
  type Stored,
  type Workspace,
} from "@promisory/domain";
import {
  Badge,
  DateDisplay,
  Empty,
  ErrorSummary,
  FormField,
  GateHistory,
  StateIcon,
  formatCalendarDate,
  formatInstant,
  formatRelative,
  textValue,
  personLabel,
} from "./components";
import { CommandForm, CommitmentForm } from "./forms";
import {
  exampleClient,
  forgeClient,
  readWorkspace,
  type Client,
} from "./client";
import { EmbeddedView } from "./embedded";
import {
  rovoPrompt,
  rovoQuestionLabels,
  type RovoQuestion,
} from "./rovo-prompts";

const provenanceLabels: Record<string, string> = {
  EXPLICIT_ADMIN: "Set by an administrator",
  OWNER_ACCEPTANCE: "Accepted by the owner",
  CONFIRMED_TEAM_MAPPING: "Confirmed team mapping",
};
const roleLabels: Record<string, string> = {
  ACCOUNTABLE_OWNER: "Accountable owner",
  DELIVERY_OWNER: "Delivery owner",
  CONTRIBUTOR: "Contributor",
  APPROVER: "Approver",
  OBSERVER: "Observer",
  SCRUM_FACILITATOR: "Scrum facilitator",
  PRODUCT_OWNER: "Product owner",
  RELEASE_OWNER: "Release owner",
  VERIFIER: "Verifier",
};
const navigation = [
  ["overview", "Overview", "overview"],
  ["lifecycle", "Product lifecycle", "lifecycle"],
  ["work", "Work map", "workmap"],
  ["mine", "My work", "mine"],
  ["reviews", "Reviews", "reviews"],
  ["evidence", "Evidence", "evidence"],
  ["inbox", "Inbox", "inbox"],
  ["connections", "Connections", "connections"],
] as const;
type Page = (typeof navigation)[number][0];
type Form =
  | "commitment"
  | "recovery"
  | "transfer"
  | "verify"
  | "artifact"
  | "requirement"
  | "planning"
  | "role"
  | "gate"
  | "close"
  | null;
/** Standalone views keep page, filters and the open commitment in the URL. */
const linkable = () =>
  typeof window !== "undefined" && window.parent === window;
const urlParam = (key: string) =>
  linkable() ? new URLSearchParams(location.search).get(key) : null;
const dayCount = (n: number) => `${n} ${Math.abs(n) === 1 ? "day" : "days"}`;
/**
 * One sentence on the slip budget. The budget is cumulative per Jira item,
 * measured from that item's date when the owner accepted the agreement.
 */
function slipBudgetText(slip: SlipAssessment, key: string): string {
  if (slip.budgetDays === undefined)
    return "No slip budget is agreed for this commitment.";
  if (slip.totalSlipDays === undefined || slip.remainingDays === undefined)
    return `The ${slip.budgetDays}-day slip budget can’t be measured for ${key}: it had no Jira date when the agreement was accepted.`;
  const from =
    slip.baselineDueDate && slip.baselineSource === "AGREEMENT"
      ? `its date when the agreement was accepted (${formatCalendarDate(slip.baselineDueDate)})`
      : slip.baselineDueDate && slip.baselineSource === "APPLIED_HISTORY"
        ? `its date before the first applied change (${formatCalendarDate(slip.baselineDueDate)})`
        : "its current date";
  const used = `${key} would be ${dayCount(slip.totalSlipDays)} later than ${from}, against a ${slip.budgetDays}-day budget`;
  return slip.remainingDays >= 0
    ? `${used}: ${dayCount(slip.remainingDays)} left after this change.`
    : `${used}: over by ${dayCount(-slip.remainingDays)}.`;
}

/**
 * One slip check, shared by the recovery preview and the review card.
 * Without an agreed budget the change is not "over" anything: Decionis asks
 * for an approved exception, and the callout says so in a neutral tone.
 */
function SlipCheck({
  slip,
  target,
  measuredFrom,
  promise,
  noDate,
  preview,
}: {
  slip: SlipAssessment;
  target: string;
  measuredFrom: string;
  promise?: string;
  noDate?: boolean;
  preview?: boolean;
}) {
  const budgeted = slip.budgetDays !== undefined;
  const days = Math.abs(slip.delayDays);
  const atPromise = promise ? ` (${promise})` : "";
  return (
    <div
      className={`callout slip-check ${slip.withinBudget ? "ok" : budgeted ? "attention" : "neutral"}`}
      aria-live={preview ? "polite" : undefined}
    >
      <b>
        {slip.withinBudget
          ? "Inside the agreed slip budget"
          : budgeted
            ? "Outside the agreed slip budget"
            : "No slip budget agreed"}
      </b>
      <ul>
        <li>
          {noDate
            ? `${target} has no Jira date yet.`
            : slip.delayDays === 0
              ? `Same as ${target}'s current date.`
              : `${slip.delayDays > 0 ? "+" : "−"}${dayCount(days)} ${slip.delayDays > 0 ? "later" : "earlier"} than ${target}'s ${measuredFrom}.`}
        </li>
        {budgeted && <li>{slipBudgetText(slip, target)}</li>}
        <li>
          {slip.exceedsCommitmentDeadline
            ? `Moves past the promise date${atPromise}. Renegotiating the promise is a separate agreement revision.`
            : `Still before the promise date${atPromise}.`}
        </li>
        {!slip.withinBudget && (
          <li>Decionis asks for an approved exception before Jira changes.</li>
        )}
      </ul>
      {preview && (
        <small>
          This is a preview. Review, institutional authorization and current
          Jira values are checked again before anything changes.
        </small>
      )}
    </div>
  );
}
const approachLabels: Record<RecoveryProposal["alternative"], string> = {
  REPAIR: "Repair the blocker",
  REDUCE_SCOPE: "Reduce scope",
  RENEGOTIATE: "Renegotiate the promise",
};
/** The calendar date of an instant in a zone, as YYYY-MM-DD. */
const zoneDate = (instant: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(instant));
const finalizationLabels: Record<string, string> = {
  NOT_REQUIRED: "Not required",
  RECORDED: "Recorded",
  PENDING: "Waiting for confirmation",
};
const pageIds = navigation.map(([id]) => id) as readonly string[];
/** Touch-first devices get no keyboard hints they cannot use. */
const coarsePointer =
  typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
/** Older or guessable page names still land on the right page. */
const pageAliases: Record<string, string> = {
  workmap: "work",
  "work-map": "work",
  "my-work": "mine",
  review: "reviews",
};
const healthRank: Record<string, number> = {
  BREACHED: 0,
  AT_RISK: 1,
  WATCH: 2,
  UNKNOWN: 3,
  ON_TRACK: 4,
};
type SortKey = "title" | "deadline" | "health";
export function App() {
  const [client, setClient] = useState<Client>(),
    [workspace, setWorkspace] = useState<Workspace>(),
    [page, setPage] = useState<Page>(() => {
      const raw = urlParam("page"),
        fromUrl = raw ? (pageAliases[raw] ?? raw) : raw;
      return fromUrl && pageIds.includes(fromUrl)
        ? (fromUrl as Page)
        : "overview";
    }),
    [projectId, setProjectId] = useState<string>(),
    [loading, setLoading] = useState(false),
    [errorState, setErrorState] = useState<{
      message: string;
      /** Where the error is shown: next to the control that caused it, or page level. */
      scope?: string;
    }>({ message: "" }),
    [notice, setNotice] = useState("");
  const error = errorState.message;
  const setError = (message: string, scope?: string) =>
    setErrorState({ message, scope });
  const scopedError = (scope: string) =>
    error && errorState.scope === scope ? (
      <p className="inline-error" role="alert">
        <StateIcon icon="alert" />
        {error}
      </p>
    ) : null;
  const [role, setRole] = useState(() =>
      ["Manager", "Team", "Engineer", "Account"].includes(
        urlParam("view") ?? "",
      )
        ? urlParam("view")!
        : "Manager",
    ),
    [search, setSearch] = useState(() => urlParam("q") ?? ""),
    [health, setHealth] = useState(() => urlParam("health") ?? "ALL"),
    [sort, setSort] = useState<{ key: SortKey; descending: boolean }>(),
    [phase, setPhase] = useState<(typeof phases)[number]>("DEFINITION");
  const [selected, setSelected] = useState<string | undefined>(
      () => urlParam("commitment") ?? undefined,
    ),
    [selectedWork, setSelectedWork] = useState<string>(),
    [form, setForm] = useState<Form>(null),
    [revisionMode, setRevisionMode] = useState(false),
    [inbox, setInbox] = useState<
      Array<{
        id: string;
        kind?: "CHANGE" | "FINDING" | "REVIEW_REQUEST";
        commitmentId: string;
        reason: string;
        severity: string;
        changedAt?: string;
        observedAt?: string;
        expiresAt?: string;
        proposedDueDate?: string;
        seen: boolean;
      }>
    >([]);
  const [relations, setRelations] = useState<{
    commitmentId: string;
    state: "LOADING" | "READY" | "UNAVAILABLE";
    value?: GraphRelations;
  }>();
  const [ledger, setLedger] = useState<PromiseLedger>();
  const [navOpen, setNavOpen] = useState(false);
  const detailHeading = useRef<HTMLHeadingElement>(null),
    detailTrigger = useRef<HTMLElement | null>(null);
  const [recoveryIssue, setRecoveryIssue] = useState<string>();
  const [recoveryDate, setRecoveryDate] = useState("");
  const [recoveryApproach, setRecoveryApproach] =
    useState<RecoveryProposal["alternative"]>("REPAIR");
  /** A hold or rejection being written: both need a reason the preparer can read. */
  const [reviewDraft, setReviewDraft] = useState<{
    proposalId: string;
    disposition: "HOLD" | "REJECT";
  }>();
  const [changingReview, setChangingReview] = useState<string>();
  const [confirmApply, setConfirmApply] = useState<string>();
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const initial = useRef(false),
    loadSequence = useRef(0),
    connectionCheckSequence = useRef(0);
  const [connectionChecks, setConnectionChecks] = useState<{
    checkedAt: string;
    capabilities: Capability[];
  }>();
  const [checkingConnections, setCheckingConnections] = useState(false);
  const [inboxMeta, setInboxMeta] = useState<{
    preferences: { quietStart: number; quietEnd: number; timeZone: string };
    digest: {
      state: string;
      unreadCount: number;
      nextAvailableAt: string;
      timeZone: string;
    };
  }>();
  const [inboxStatus, setInboxStatus] = useState<
    "LOADING" | "READY" | "UNAVAILABLE"
  >("LOADING");
  const [expanded, setExpanded] = useState(false);
  const [retentionConfirm, setRetentionConfirm] = useState<number>();
  async function load(using = client, project = projectId) {
    if (!using) return;
    connectionCheckSequence.current++;
    setConnectionChecks(undefined);
    setCheckingConnections(false);
    const sequence = ++loadSequence.current;
    setLoading(true);
    setError("");
    try {
      const w = await readWorkspace(using, project);
      if (sequence !== loadSequence.current) return;
      setWorkspace(w);
      setProjectId(w.project?.id);
    } catch (e) {
      if (sequence !== loadSequence.current) return;
      setWorkspace(undefined);
      setError(
        e instanceof Error ? e.message : "The workspace is unavailable.",
      );
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }
  async function checkConnections() {
    if (!client) return;
    const sequence = ++connectionCheckSequence.current;
    setCheckingConnections(true);
    setConnectionChecks(undefined);
    setError("");
    try {
      const capabilities = capabilitySchema
        .array()
        .parse(await client.run("connections.check", {}));
      if (sequence !== connectionCheckSequence.current) return;
      setConnectionChecks({
        checkedAt: new Date().toISOString(),
        capabilities,
      });
      setNotice("Connection checks finished. Review each result below.");
    } catch (e) {
      if (sequence !== connectionCheckSequence.current) return;
      setError(
        e instanceof Error ? e.message : "The connection check is unavailable.",
      );
    } finally {
      if (sequence === connectionCheckSequence.current)
        setCheckingConnections(false);
    }
  }
  async function begin(mode: "LIVE" | "EXAMPLE") {
    setLoading(true);
    setError("");
    try {
      const next =
        mode === "EXAMPLE" ? await exampleClient() : await forgeClient();
      if (mode === "EXAMPLE") {
        const surface = new URLSearchParams(location.search).get("surface");
        if (surface === "issue")
          next.surface = { kind: "ISSUE", issueId: "137" };
        if (surface === "page") next.surface = { kind: "PAGE", pageId: "203" };
      }
      setClient(next);
      if (next.startInSettings) setPage("connections");
      await load(next, next.projectId);
    } catch (e) {
      setLoading(false);
      setError(
        e instanceof Error ? e.message : "The connection is unavailable.",
      );
    }
  }
  useEffect(() => {
    if (initial.current) return;
    initial.current = true;
    if (window.parent !== window) void begin("LIVE");
    else if (new URLSearchParams(location.search).get("mode") === "example")
      void begin("EXAMPLE");
  }, []);
  useEffect(() => {
    if (client?.mode !== "LIVE" || !projectId) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && !loading)
        void load(client, projectId);
    }, 60_000);
    return () => clearInterval(timer);
  }, [client, projectId, loading]);
  useEffect(() => {
    setInbox([]);
    setInboxMeta(undefined);
    setInboxStatus("LOADING");
    if (page !== "inbox" || !client || !projectId) return;
    let active = true;
    client
      .run<{
        notices: typeof inbox;
        preferences: NonNullable<typeof inboxMeta>["preferences"];
        digest: NonNullable<typeof inboxMeta>["digest"];
      }>("inbox.read", { projectId })
      .then((r) => {
        if (active) {
          setInbox(r.notices);
          setInboxMeta(r);
          setInboxStatus("READY");
        }
      })
      .catch((e) => {
        if (active) {
          setInboxStatus("UNAVAILABLE");
          setError(String(e));
        }
      });
    return () => {
      active = false;
    };
  }, [page, client, projectId, workspace]);
  useEffect(() => {
    if (!client || !projectId || !workspace) return;
    let active = true;
    client
      .run<PromiseLedger>("metrics.read", { projectId })
      .then((value) => active && setLedger(value))
      .catch(() => active && setLedger(undefined));
    return () => {
      active = false;
    };
  }, [client, projectId, workspace]);
  useEffect(() => {
    if (!client || !projectId || !selected) return;
    let active = true;
    setRelations({ commitmentId: selected, state: "LOADING" });
    client
      .run<GraphRelations>("graph.relations", {
        projectId,
        commitmentId: selected,
      })
      .then((value) => {
        if (active)
          setRelations({ commitmentId: selected, state: "READY", value });
      })
      .catch(() => {
        if (active)
          setRelations({ commitmentId: selected, state: "UNAVAILABLE" });
      });
    return () => {
      active = false;
    };
  }, [client, projectId, selected]);
  // Open the work map on the most relevant blocker instead of an empty panel.
  useEffect(() => {
    if (!workspace || (page !== "work" && page !== "mine")) return;
    if (selectedWork && workspace.work.work.some((w) => w.id === selectedWork))
      return;
    const risky = workspace.assessments.filter((a) =>
      ["BREACHED", "AT_RISK"].includes(a.health),
    );
    const onPath = (a: (typeof risky)[number]) =>
      a.paths.flatMap((p) => p.nodeIds);
    const candidates = workspace.work.work.filter(
      (w) => page !== "mine" || w.assigneeAccountId === workspace.principal,
    );
    const pick =
      candidates.find(
        (w) =>
          w.type === "BUG" &&
          !w.resolved &&
          risky.some((a) => onPath(a).includes(w.id)),
      ) ??
      candidates.find((w) => risky.some((a) => onPath(a).includes(w.id))) ??
      candidates.find((w) =>
        workspace.assessments.some((a) => onPath(a).includes(w.id)),
      );
    if (pick) setSelectedWork(pick.id);
  }, [page, workspace]);
  // Move focus into the detail when a commitment is selected, unless a dialog owns it.
  // A deep link selects before the workspace loads, so this also runs once the detail exists.
  const detailReady = Boolean(
    selected && workspace?.commitments.some((c) => c.value.id === selected),
  );
  useEffect(() => {
    if (!selected || form || !detailReady) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && !active.closest(".detail"))
      detailTrigger.current = active;
    detailHeading.current?.focus({ preventScroll: true });
    // The detail can open below the fold; bring it into view without jumping past it.
    detailHeading.current
      ?.closest(".detail")
      ?.scrollIntoView?.({ block: "nearest" });
  }, [selected, detailReady]);
  /** Close a dialog; on a narrow screen focus returns into the open detail sheet, not behind it. */
  function closeForm() {
    setForm(null);
    requestAnimationFrame(() => {
      const sheet = document.querySelector(".overview-grid > .detail");
      if (
        sheet &&
        getComputedStyle(sheet).position === "fixed" &&
        !sheet.contains(document.activeElement)
      )
        detailHeading.current?.focus();
    });
  }
  function closeDetail() {
    setSelected(undefined);
    const trigger = detailTrigger.current;
    requestAnimationFrame(() => {
      if (trigger?.isConnected) trigger.focus();
    });
  }
  useEffect(() => {
    if (!linkable() || !client) return;
    const params = new URLSearchParams(location.search);
    const set = (key: string, value?: string, fallback?: string) =>
      value && value !== fallback ? params.set(key, value) : params.delete(key);
    set("page", page, "overview");
    set("q", search);
    set("health", health, "ALL");
    set("view", role, "Manager");
    set("commitment", page === "overview" ? selected : undefined);
    const next = `${location.pathname}?${params}`;
    if (next !== `${location.pathname}${location.search}`)
      history.replaceState(null, "", next);
  }, [client, page, search, health, role, selected]);
  // On Reviews, J and K move between review cards, unless someone is typing or a dialog is open.
  useEffect(() => {
    if (page !== "reviews") return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        (event.key !== "j" && event.key !== "k") ||
        form ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        target?.closest("input, textarea, select, [contenteditable]")
      )
        return;
      const cards = [...document.querySelectorAll<HTMLElement>(".review-card")];
      if (!cards.length) return;
      const at = cards.findIndex((c) => c.contains(document.activeElement));
      const next =
        event.key === "j"
          ? Math.min(at + 1, cards.length - 1)
          : Math.max(at - 1, 0);
      event.preventDefault();
      cards[next]!.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [page, form]);
  // "/" jumps to commitment search, unless someone is typing or a dialog is open.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        event.key !== "/" ||
        form ||
        event.metaKey ||
        event.ctrlKey ||
        target?.closest("input, textarea, select, [contenteditable]")
      )
        return;
      event.preventDefault();
      setPage("overview");
      requestAnimationFrame(() =>
        document.getElementById("commitment-search")?.focus(),
      );
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [form]);
  // Notices describe the last action; they do not follow people to other pages.
  useEffect(() => {
    setNotice("");
    setError("");
  }, [page]);
  useEffect(() => {
    if (form !== "recovery") return;
    setRecoveryIssue(undefined);
    setRecoveryDate("");
    setRecoveryApproach("REPAIR");
  }, [form]);
  // Half-finished review and apply confirmations do not survive a page change.
  useEffect(() => {
    setReviewDraft(undefined);
    setChangingReview(undefined);
    setConfirmApply(undefined);
    setConfirmDisconnect(false);
  }, [page, workspace?.principal]);
  async function command<T = unknown>(
    name: CommandName,
    input: unknown,
    message?: string,
  ): Promise<T> {
    if (!client) throw new Error("Select a workspace mode.");
    const result = await client.run<T>(name, input);
    await load(client);
    if (message) setNotice(message);
    return result;
  }
  async function action(
    name: CommandName,
    input: unknown,
    message?: string,
    scope?: string,
  ): Promise<boolean> {
    try {
      setError("");
      setNotice("");
      await command(name, input, message);
      return true;
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "The action could not be completed.",
        scope,
      );
      return false;
    }
  }
  const current = workspace?.commitments.find((c) => c.value.id === selected);
  const agreement = current
    ? (activeVersion(current.value) ?? current.value.draft)
    : undefined;
  const active = current ? activeVersion(current.value) : undefined;
  const person = (accountId?: string) =>
    workspace?.people.find((p) => p.accountId === accountId)?.displayName ??
    "Person unavailable with your access";
  const assessment = (id: string) =>
    workspace?.assessments.find((a) => a.commitmentId === id);
  const resultState = (c: CommitmentRecord) =>
    c.outcomes
      .filter((o) => o.commitmentVersion === activeVersion(c)?.version)
      .at(-1)?.status;
  /**
   * The selected perspective only. The summary at the top follows this list,
   * never the text search or health filter, so a filter cannot hide a risk.
   */
  const perspective =
    workspace?.commitments.filter((c) => {
      const a = activeVersion(c.value) ?? c.value.draft;
      if (!a) return false;
      const diagnostic = assessment(c.value.id);
      return role === "Account"
        ? a.beneficiary?.kind === "CUSTOMER"
        : role === "Engineer"
          ? a.supportingWorkIds?.some((id) =>
              workspace.work.work.some(
                (w) =>
                  w.id === id && w.assigneeAccountId === workspace.principal,
              ),
            ) ||
            diagnostic?.paths.some((p) =>
              p.nodeIds.some((id) =>
                workspace.work.work.some(
                  (w) =>
                    w.id === id && w.assigneeAccountId === workspace.principal,
                ),
              ),
            )
          : role === "Team"
            ? a.accountableOwnerAccountId === workspace.principal ||
              workspace.projectState?.value.bindings.some(
                (b) =>
                  b.accountId === workspace.principal &&
                  [workspace.project!.id, c.value.id].includes(b.scopeId),
              )
            : true;
    }) ?? [];
  const shown = perspective.filter((c) => {
    const a = (activeVersion(c.value) ?? c.value.draft)!;
    const matchSearch =
      `${a.title} ${a.outcome ?? ""} ${c.value.id} ${person(a.accountableOwnerAccountId)}`
        .toLowerCase()
        .includes(search.toLowerCase());
    return (
      matchSearch &&
      (health === "ALL" || assessment(c.value.id)?.health === health)
    );
  });
  const atRisk = (c: Stored<CommitmentRecord>) =>
    !c.value.closure &&
    ["AT_RISK", "BREACHED"].includes(assessment(c.value.id)?.health ?? "");
  /** At-risk commitments in this perspective that the search or health filter hides. */
  const hiddenAtRisk =
    perspective.filter(atRisk).length - shown.filter(atRisk).length;
  if (sort) {
    const value = (c: (typeof shown)[number]) => {
      const a = activeVersion(c.value) ?? c.value.draft;
      return sort.key === "title"
        ? (a?.title ?? "").toLowerCase()
        : sort.key === "deadline"
          ? (a?.agreedDueAt ?? "9999")
          : String(
              healthRank[assessment(c.value.id)?.health ?? "UNKNOWN"] ?? 9,
            );
    };
    shown.sort(
      (x, y) => value(x).localeCompare(value(y)) * (sort.descending ? -1 : 1),
    );
  }
  const sortHeader = (key: SortKey, label: ReactNode, note?: ReactNode) => (
    <th
      aria-sort={
        sort?.key === key
          ? sort.descending
            ? "descending"
            : "ascending"
          : undefined
      }
    >
      <button
        type="button"
        className="sort-button"
        onClick={() =>
          setSort((current) =>
            current?.key === key
              ? { key, descending: !current.descending }
              : { key, descending: false },
          )
        }
      >
        {label}
        <span aria-hidden="true">
          {sort?.key === key ? (sort.descending ? " ↓" : " ↑") : " ↕"}
        </span>
        {note}
      </button>
    </th>
  );
  const bindingsFor = (commitmentId: string) =>
    (workspace?.projectState?.value.bindings ?? []).filter(
      (b) =>
        (b.scopeType === "COMMITMENT" && b.scopeId === commitmentId) ||
        (b.scopeType === "PROJECT" && b.scopeId === workspace?.project?.id),
    );
  /** People who may approve a proposal: approvers in scope, never its preparer. */
  const approversFor = (proposal: RecoveryProposal) => [
    ...new Set(
      bindingsFor(proposal.commitmentId)
        .filter(
          (b) =>
            b.role === "APPROVER" &&
            b.accountId !== proposal.createdByAccountId,
        )
        .map((b) => person(b.accountId)),
    ),
  ];
  /** Mirrors the apply rule for display only; the service re-checks everything. */
  const approvalState = (c: CommitmentRecord, proposal: RecoveryProposal) => {
    const latest = new Map<string, CommitmentRecord["reviews"][number]>();
    for (const r of c.reviews)
      if (
        r.proposalId === proposal.id &&
        r.proposalIntentHash === proposal.intentHash &&
        r.reviewerAccountId !== proposal.createdByAccountId
      )
        latest.set(r.reviewerAccountId, r);
    const reviews = [...latest.values()];
    return reviews.some((r) => r.disposition !== "APPROVE")
      ? "STOPPED"
      : reviews.length
        ? "APPROVED"
        : "WAITING";
  };
  const executionUnavailable = workspace?.capabilities.some(
    (c) => c.key === "Governed execution" && c.state === "UNAVAILABLE",
  );
  const shortId = commitmentReference;
  const latestOutcome = (c: CommitmentRecord) =>
    c.outcomes
      .filter((o) => o.commitmentVersion === activeVersion(c)?.version)
      .at(-1);
  const proposalExpired = (proposal: RecoveryProposal) =>
    Date.parse(proposal.expiresAt) <= Date.parse(workspace?.now ?? "");
  /** Findings count and assessment freshness for one commitment row. */
  const evidenceSummary = (commitmentId: string) => {
    const a = assessment(commitmentId);
    if (!a) return "Not assessed yet";
    const findings = a.reasons.length;
    return `${findings} ${findings === 1 ? "finding" : "findings"} · checked ${formatRelative(a.assessedAt, workspace!.now)}`;
  };
  // Review requests are tasks, not news: they get their own block above the notices.
  const reviewRequests = inbox.filter((n) => n.kind === "REVIEW_REQUEST"),
    otherNotices = inbox.filter((n) => n.kind !== "REVIEW_REQUEST");
  /** Ledger and navigation counts cover every commitment you can access, whatever the filters. */
  const countsFor = (list: Stored<CommitmentRecord>[]) => ({
    atRisk: list.filter(atRisk).length,
    // Open proposals plus attempts that still need someone: held or unresolved.
    review: list.reduce(
      (n, c) =>
        n +
        c.value.proposals.filter((p) => {
          const op = c.value.operations.find((o) => o.proposalId === p.id);
          return op
            ? op.stage === "HELD" ||
                op.stage === "RECONCILING" ||
                op.finalization === "PENDING"
            : !proposalExpired(p);
        }).length,
      0,
    ),
    verified: list.filter((c) => resultState(c.value) === "VERIFIED").length,
    unknown: list.filter(
      (c) =>
        !c.value.closure && assessment(c.value.id)?.coverage !== "COMPLETE",
    ).length,
  });
  const counts = countsFor(workspace?.commitments ?? []),
    viewCounts = countsFor(perspective);
  const shownZones = new Set(
    shown.map((c) => (activeVersion(c.value) ?? c.value.draft)?.timeZone),
  );
  const sharedZone =
    shown.length > 1 && shownZones.size === 1 ? [...shownZones][0] : undefined;
  const formatDue = (instant: string, timeZone: string) =>
    formatInstant(instant, timeZone, true);
  /**
   * One zone for times that belong to no single commitment (reads, observations,
   * notices): the zone the commitments here are agreed in, else the browser's.
   */
  const displayZone = (() => {
    const tally = new Map<string, number>();
    for (const c of workspace?.commitments ?? []) {
      const zone = (activeVersion(c.value) ?? c.value.draft)?.timeZone;
      if (zone) tally.set(zone, (tally.get(zone) ?? 0) + 1);
    }
    return (
      [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ??
      Intl.DateTimeFormat().resolvedOptions().timeZone
    );
  })();
  const formatMoney = (amount: number, currency: string) =>
    new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  /** The unresolved bug on a commitment's blocking path, if evidence names one. */
  const blockerFor = (commitmentId: string) => {
    const diag = assessment(commitmentId);
    const blocking =
      diag?.reasons.find((r) => r.code === "BLOCKING_DEFECT") ??
      diag?.reasons[0];
    const onPath = new Set(
      (diag?.paths ?? [])
        .filter((p) => !blocking || blocking.pathIds.includes(p.id))
        .flatMap((p) => p.nodeIds),
    );
    return {
      blocking,
      blocker: workspace?.work.work.find(
        (w) => onPath.has(w.id) && w.type === "BUG" && !w.resolved,
      ),
    };
  };
  const isApprover = (proposal: RecoveryProposal) =>
    bindingsFor(proposal.commitmentId).some(
      (b) =>
        b.role === "APPROVER" &&
        b.accountId === workspace?.principal &&
        b.accountId !== proposal.createdByAccountId,
    );
  /**
   * The proposal a commitment is waiting on, and where it stands. Matches the
   * proposal the detail shows; finished attempts are not "in flight".
   */
  const inFlight = (c: CommitmentRecord) => {
    const proposal = c.proposals
      .filter(
        (p) =>
          !proposalExpired(p) ||
          c.operations.some((o) => o.proposalId === p.id),
      )
      .at(-1);
    if (!proposal) return undefined;
    const operation = c.operations.find((o) => o.proposalId === proposal.id);
    const stage = operation
      ? operation.stage === "HELD" || operation.stage === "BLOCKED"
        ? ("HELD" as const)
        : operation.finalization === "PENDING" ||
            ["EXECUTING", "RECONCILING"].includes(operation.stage)
          ? ("CHECKING" as const)
          : undefined
      : approvalState(c, proposal);
    return stage && { proposal, operation, stage };
  };
  const flightNote: Record<
    NonNullable<ReturnType<typeof inFlight>>["stage"],
    string
  > = {
    WAITING: "Change waiting for review",
    APPROVED: "Change approved · not applied",
    STOPPED: "Change held by a reviewer",
    HELD: "Change held · nothing changed in Jira",
    CHECKING: "Checking the change result",
  };
  /** The most consequential open commitment: missed before at risk, then stated value, then soonest deadline. */
  const decision = (() => {
    if (!workspace) return undefined;
    const rank = (h?: string) =>
      h === "BREACHED" ? 0 : h === "AT_RISK" ? 1 : 9;
    // Follows the selected perspective, never the search or health filter.
    const candidates = perspective
      .filter((c) => !c.value.closure && activeVersion(c.value))
      .map((c) => ({
        record: c,
        version: activeVersion(c.value)!,
        diagnostic: assessment(c.value.id),
      }))
      .filter((x) => x.diagnostic && rank(x.diagnostic.health) < 9)
      .sort(
        (x, y) =>
          rank(x.diagnostic!.health) - rank(y.diagnostic!.health) ||
          (y.version.valueAtStake?.amount ?? 0) -
            (x.version.valueAtStake?.amount ?? 0) ||
          x.version.agreedDueAt.localeCompare(y.version.agreedDueAt),
      );
    const top = candidates[0];
    if (!top) return undefined;
    const { blocking, blocker } = blockerFor(top.record.value.id);
    return {
      ...top,
      reason: blocking?.explanation,
      blocker,
      flight: inFlight(top.record.value),
      others: candidates.length - 1,
    };
  })();
  function selectCommitment(id: string) {
    setSelected(id);
    setPage("overview");
  }
  function newCommitment() {
    setRevisionMode(false);
    setForm("commitment");
  }
  /** Page title names the place; the project gives context, the line below explains it. */
  function heading(title: string, subtitle?: string, actions?: ReactNode) {
    return (
      <div className="page-heading">
        <div>
          {workspace?.project && (
            <p className="page-context">
              {workspace.project.name} · {workspace.project.key}
            </p>
          )}
          <h1>{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        {actions && <div className="heading-actions">{actions}</div>}
      </div>
    );
  }

  /** The terms Promisory decides with, in one place: Overview and Reviews both link here. */
  function glossary() {
    return (
      <details className="context-note" id="how-promisory-decides">
        <summary>How Promisory decides</summary>
        <dl>
          <dt>Delivery health</dt>
          <dd>
            Whether current, permitted Jira evidence threatens the agreed
            deadline: On track, Watch, At risk, or Deadline missed. Context
            incomplete means some evidence is missing or hidden from you, never
            that all is well.
          </dd>
          <dt>Slip budget</dt>
          <dd>
            How many days, in total, the owner agreed linked Jira work may move
            later than its date when the agreement was accepted, as long as the
            promise date holds. Changes outside it, or with no budget agreed,
            need an approved exception in Decionis.
          </dd>
          <dt>Review</dt>
          <dd>
            A designated approver, other than the person who prepared it,
            approves, holds, or rejects one exact change. Holding or rejecting
            needs a reason. A review changes nothing by itself.
          </dd>
          <dt>Execution authority</dt>
          <dd>
            Applying a reviewed change rechecks Jira and asks Decionis, the
            governed execution service, for authority. Without it, the change is
            held and nothing changes in Jira.
          </dd>
          <dt>Intent hash</dt>
          <dd>
            A fingerprint of the exact change. A review and an authorization
            apply only to the change with that fingerprint; any edit needs a new
            proposal.
          </dd>
          <dt>Fulfillment</dt>
          <dd>
            A commitment is fulfilled only when its designated verifier accepts
            the agreed acceptance conditions. Closing Jira work does not fulfill
            a promise; late outcomes stay late against the original date.
          </dd>
          <dt>Readiness</dt>
          <dd>
            A release gate can be ready for review or accepted. That is separate
            from delivery health and from execution authority.
          </dd>
        </dl>
      </details>
    );
  }

  if (!client || !workspace)
    return (
      <main className="welcome">
        <img src="./promisory-logo.svg" alt="Promisory" width="220" />
        <h1>Keep every commitment connected.</h1>
        <p>
          Follow a promise through the work, people, and evidence that determine
          whether it will be kept.
        </p>
        {error && <ErrorSummary message={error} />}
        <div className="welcome-actions">
          <button
            className="primary"
            disabled={loading}
            onClick={() => void begin("EXAMPLE")}
          >
            {loading ? "Opening workspace…" : "Explore example data"}
          </button>
          {window.parent !== window && (
            <button disabled={loading} onClick={() => void begin("LIVE")}>
              Connect installed Forge app
            </button>
          )}
        </div>
        <div className="welcome-note">
          <b>Example mode is explicit.</b> Fictional Northstar Retail data runs
          in memory. It makes no Atlassian requests and cannot execute an
          external action.
        </div>
        <p className="muted">
          Live mode runs inside an installed Jira or Confluence app.
        </p>
      </main>
    );

  if (client.surface && !expanded)
    return (
      <EmbeddedView
        client={client}
        workspace={workspace}
        onExpand={() => setExpanded(true)}
        onError={(message) => setError(message)}
        onOpen={(id) => {
          setExpanded(true);
          setPage("overview");
          setSelected(id);
        }}
        onRefresh={() => void load()}
        onProject={(id) => void load(client, id)}
        error={error}
        loading={loading}
      />
    );
  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to workspace
      </a>
      <aside className="sidebar">
        <img className="brand" src="./promisory-logo.svg" alt="Promisory" />
        <button
          className="nav-toggle"
          aria-expanded={navOpen}
          aria-controls="workspace-nav"
          onClick={() => setNavOpen((open) => !open)}
        >
          <StateIcon icon="menu" size={18} />
          <span>
            Menu · {navigation.find(([id]) => id === page)?.[1] ?? "Overview"}
          </span>
        </button>
        <nav
          aria-label="Workspace"
          id="workspace-nav"
          className={navOpen ? "open" : undefined}
        >
          {navigation.map(([id, label, icon]) => (
            <button
              key={id}
              className={page === id ? "nav-item active" : "nav-item"}
              aria-current={page === id ? "page" : undefined}
              onClick={() => {
                setPage(id);
                setNavOpen(false);
              }}
            >
              <StateIcon icon={icon} size={18} />
              {label}
              {(() => {
                const count =
                  id === "reviews"
                    ? counts.review
                    : id === "inbox"
                      ? (workspace.inboxUnread ?? 0)
                      : 0;
                return count > 0 ? (
                  <span className="nav-count">
                    {count}
                    <span className="visually-hidden">
                      {id === "reviews" ? " need attention" : " unread"}
                    </span>
                  </span>
                ) : null;
              })()}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <b>
            {client.mode === "EXAMPLE"
              ? "Example data"
              : `Live · ${workspace.project?.name ?? "no project"}`}
          </b>
          <p>
            {client.mode === "EXAMPLE"
              ? "In memory. No Atlassian requests or external actions."
              : executionUnavailable
                ? "Governed execution is not set up; changes are held."
                : "Changes are applied only after review and authority checks."}
          </p>
        </div>
      </aside>
      <div className="workspace-main">
        <header className="topbar">
          <div className="project-picker">
            <label htmlFor="project-select">Project</label>
            <select
              id="project-select"
              value={projectId ?? ""}
              onChange={(e) => {
                setProjectId(e.target.value);
                setSelected(undefined);
                void load(client, e.target.value);
              }}
            >
              {!workspace.project && (
                <option value="">Select a configured project</option>
              )}
              {workspace.projects.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="topbar-actions">
            <span className="read-at" aria-live="polite">
              {loading
                ? "Reading sources…"
                : `Evidence read ${new Intl.DateTimeFormat("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: displayZone,
                    timeZoneName: "short",
                  }).format(new Date(workspace.now))}`}
            </span>
            <button disabled={loading} onClick={() => void load()}>
              {loading ? "Refreshing…" : "↻ Refresh evidence"}
            </button>
            <div className="current-user">
              <span className="avatar">
                {person(workspace.principal)
                  .split(" ")
                  .map((s) => s[0])
                  .slice(0, 2)
                  .join("")}
              </span>
              <span>{person(workspace.principal)}</span>
            </div>
          </div>
        </header>
        {client.mode === "EXAMPLE" && (
          <section className="example-banner" aria-label="Example data">
            <span>
              <b>Example data</b> · Fictional records, held external actions ·
              Clock: 18 Nov 2026, 09:00 Stockholm
            </span>
            <label>
              Example actor
              <select
                aria-label="Example actor"
                value={workspace.principal}
                onChange={(e) => {
                  client.actor?.(e.target.value);
                  void load();
                }}
              >
                {workspace.people.map((p) => (
                  <option key={p.accountId} value={p.accountId}>
                    {personLabel(p, workspace.principal)}
                  </option>
                ))}
              </select>
            </label>
          </section>
        )}
        <main id="main" className="content" tabIndex={-1} aria-busy={loading}>
          {error && !errorState.scope && <ErrorSummary message={error} />}
          <div className="status-message" role="status" aria-live="polite">
            {notice}
          </div>
          {!workspace.project && page !== "connections" ? (
            <>
              <h1>Connect a project</h1>
              <Empty title="Your workspace is ready for a project" level={2}>
                An administrator can choose the Jira project and optional
                Confluence connection.
              </Empty>
              <button
                className="primary"
                onClick={() => setPage("connections")}
              >
                Open connections
              </button>
            </>
          ) : (
            <>
              {page === "overview" && (
                <>
                  {heading(
                    "Overview",
                    "See what needs attention, who can act, and which outcomes have evidence.",
                    <>
                      {client.askRovo && workspace.project ? (
                        <button
                          onClick={async () => {
                            try {
                              await client.askRovo!(
                                rovoPrompt("PROJECT_BRIEF", {
                                  projectId: workspace.project!.id,
                                }),
                              );
                            } catch (e) {
                              setError(String(e));
                            }
                          }}
                        >
                          Ask Promisory in Rovo
                        </button>
                      ) : (
                        <span className="heading-note">
                          Rovo answers are available in the installed app.
                        </span>
                      )}
                      <button className="primary" onClick={newCommitment}>
                        + New commitment
                      </button>
                    </>,
                  )}
                  <div className="perspective">
                    <span id="perspective-label">Show</span>
                    <div
                      className="role-tabs"
                      role="group"
                      aria-labelledby="perspective-label"
                    >
                      {(
                        [
                          ["Manager", "All commitments"],
                          ["Team", "Mine and my team’s"],
                          ["Engineer", "Touching my work"],
                          ["Account", "Customer promises"],
                        ] as const
                      ).map(([r, label]) => (
                        <button
                          key={r}
                          aria-pressed={role === r}
                          className={role === r ? "selected" : ""}
                          onClick={() => setRole(r)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {decision
                    ? (() => {
                        const f = decision.flight;
                        const target = f
                          ? (workspace.work.work.find(
                              (w) => w.externalId === f.proposal.effect.issueId,
                            )?.displayKey ?? "Linked work")
                          : "";
                        const change = f
                          ? `${target} → ${formatCalendarDate(f.proposal.effect.desiredDueDate)}`
                          : "";
                        const mine = f ? isApprover(f.proposal) : false;
                        const waitingOn = f ? approversFor(f.proposal) : [];
                        const moving = f && f.stage !== "STOPPED";
                        const detailOpenHere =
                          current?.value.id === decision.record.value.id;
                        const owner =
                          decision.version.accountableOwnerAccountId;
                        return (
                          <section
                            className={`card decision${detailOpenHere ? " compact" : ""}`}
                            aria-labelledby="decision-title"
                          >
                            <div className="decision-main">
                              <p className="decision-meta">
                                <Badge state={decision.diagnostic!.health} />
                                <span>
                                  {role === "Engineer"
                                    ? "Your work affects this promise"
                                    : role === "Account"
                                      ? `Customer promise · ${decision.version.beneficiary.reference}`
                                      : moving
                                        ? "Recovery in progress"
                                        : role === "Team"
                                          ? "Your team’s promise needs a decision"
                                          : "Needs a decision"}
                                </span>
                              </p>
                              <h2 id="decision-title">
                                {decision.version.title}{" "}
                                {decision.diagnostic!.health === "BREACHED"
                                  ? "missed its deadline"
                                  : "is at risk"}
                              </h2>
                              <p>
                                {decision.blocker
                                  ? `${decision.blocker.displayKey} · ${decision.blocker.title} (${decision.blocker.statusName.toLowerCase()}) blocks the delivery path.`
                                  : decision.reason}
                              </p>
                              {f && (
                                <p className="decision-flight">
                                  <Badge
                                    state={
                                      f.stage === "WAITING"
                                        ? "AWAITING_REVIEW"
                                        : f.stage === "APPROVED"
                                          ? "REVIEW_RECORDED"
                                          : f.stage === "STOPPED"
                                            ? "HELD"
                                            : f.stage === "HELD"
                                              ? f.operation!.stage
                                              : "RECONCILING"
                                    }
                                    label={
                                      f.stage === "APPROVED"
                                        ? "Approved"
                                        : f.stage === "STOPPED"
                                          ? "Held by reviewer"
                                          : undefined
                                    }
                                  />
                                  <span>
                                    {f.stage === "WAITING"
                                      ? mine
                                        ? `Your review is needed: ${change} · expires ${formatRelative(f.proposal.expiresAt, workspace.now)}.`
                                        : `${change} is waiting for ${waitingOn.length ? waitingOn.join(" or ") : "a designated approver"} to review · expires ${formatRelative(f.proposal.expiresAt, workspace.now)}.`
                                      : f.stage === "APPROVED"
                                        ? `${change} is approved and ready to apply from Reviews. Nothing has changed in Jira yet.`
                                        : f.stage === "STOPPED"
                                          ? `A reviewer held or rejected ${change}. Nothing changed in Jira.`
                                          : f.stage === "HELD"
                                            ? `${change} was held. Nothing changed in Jira.${executionUnavailable ? " Governed execution is not set up for this installation." : ""}`
                                            : `Checking the result of ${change}.`}
                                  </span>
                                </p>
                              )}
                              <p className="muted">
                                {owner === workspace.principal
                                  ? "You own this"
                                  : `Owner ${person(owner)}`}{" "}
                                · due{" "}
                                {formatDue(
                                  decision.version.agreedDueAt,
                                  decision.version.timeZone,
                                )}{" "}
                                (
                                {formatRelative(
                                  decision.version.agreedDueAt,
                                  workspace.now,
                                )}
                                )
                                {decision.version.valueAtStake &&
                                  ` · ${formatMoney(decision.version.valueAtStake.amount, decision.version.valueAtStake.currency)} stated at stake`}
                                {decision.others > 0 &&
                                  ` · ${decision.others} more ${decision.others === 1 ? "needs" : "need"} attention`}
                              </p>
                            </div>
                            {/* With the detail open, its actions are right there; the summary does not repeat them. */}
                            {!detailOpenHere && (
                              <div className="decision-actions">
                                {moving ? (
                                  <button
                                    className="primary"
                                    onClick={() => setPage("reviews")}
                                  >
                                    {mine && f.stage === "WAITING"
                                      ? "Open review"
                                      : "View in Reviews"}
                                  </button>
                                ) : (
                                  <button
                                    className="primary"
                                    onClick={() => {
                                      setSelected(decision.record.value.id);
                                      setForm("recovery");
                                    }}
                                  >
                                    Compare recovery options
                                  </button>
                                )}
                                {f?.stage === "STOPPED" ? (
                                  <button onClick={() => setPage("reviews")}>
                                    View in Reviews
                                  </button>
                                ) : (
                                  <button
                                    onClick={() =>
                                      selectCommitment(decision.record.value.id)
                                    }
                                  >
                                    Open commitment
                                  </button>
                                )}
                              </div>
                            )}
                          </section>
                        );
                      })()
                    : workspace.commitments.length > 0 && (
                        <section
                          className="card decision calm"
                          aria-labelledby="decision-title"
                        >
                          <div className="decision-main">
                            <p className="decision-meta">
                              <Badge
                                state="ON_TRACK"
                                label="No decision waiting"
                              />
                            </p>
                            <h2 id="decision-title">
                              No known risk in the commitments in this view.
                            </h2>
                            {viewCounts.unknown > 0 && (
                              <p className="muted">
                                {viewCounts.unknown} still{" "}
                                {viewCounts.unknown === 1 ? "has" : "have"}{" "}
                                incomplete context, so this is not a guarantee.
                              </p>
                            )}
                          </div>
                        </section>
                      )}
                  <section
                    className="card ledger"
                    aria-labelledby="ledger-title"
                  >
                    <div className="section-heading">
                      <h2 id="ledger-title">Promise ledger</h2>
                      <span className="count-text">
                        Whole project · {workspace.commitments.length}{" "}
                        {workspace.commitments.length === 1
                          ? "commitment"
                          : "commitments"}
                      </span>
                    </div>
                    <div className="ledger-grid">
                      <LedgerCell
                        label="Kept by the original date"
                        value={
                          !ledger || ledger.reliability.denominator === 0
                            ? undefined
                            : ledger.reliability.value === null
                              ? `${ledger.reliability.numerator} of ${ledger.reliability.denominator}`
                              : `${Math.round(ledger.reliability.value * 100)}%`
                        }
                        empty={ledger ? "Nothing due yet" : "Checking…"}
                        note={
                          ledger
                            ? `${ledger.counts.fulfilledLate} late · ${ledger.counts.cancelled} cancelled · ${ledger.counts.superseded} superseded`
                            : ""
                        }
                      />
                      {ledger?.exposure.length ? (
                        <LedgerCell
                          label="Value at risk"
                          tone="danger"
                          value={ledger.exposure
                            .map((e) => formatMoney(e.amount, e.currency))
                            .join(" + ")}
                          empty=""
                          note={`${counts.atRisk} ${counts.atRisk === 1 ? "needs" : "need"} attention${ledger.exposureValueNotStated ? ` · ${ledger.exposureValueNotStated} without a stated value` : ""}`}
                        />
                      ) : (
                        <LedgerCell
                          label="At risk or missed"
                          tone="danger"
                          value={
                            counts.atRisk ? String(counts.atRisk) : undefined
                          }
                          empty="None"
                          note="Open commitments that need attention"
                        />
                      )}
                      <LedgerCell
                        label="Context incomplete"
                        value={
                          counts.unknown ? String(counts.unknown) : undefined
                        }
                        empty="None"
                        note="Missing access or sources stay visible"
                      />
                      <LedgerCell
                        label="Outcomes verified"
                        tone="success"
                        value={
                          counts.verified ? String(counts.verified) : undefined
                        }
                        empty="None yet"
                        note="Against the agreed acceptance conditions"
                      />
                    </div>
                    <p className="footnote">
                      Counts every commitment you can access in this project,
                      whatever the filters below.
                      {ledger &&
                        !ledger.exposure.length &&
                        counts.atRisk > 0 &&
                        ` No value is stated for the ${counts.atRisk === 1 ? "commitment" : `${counts.atRisk} commitments`} at risk.`}
                    </p>
                    <div className="ledger-disclosures">
                      <details className="ledger-method">
                        <summary>More measures</summary>
                        <div className="ledger-grid">
                          <LedgerCell
                            label="Notice before a slip"
                            value={
                              ledger?.noticeLeadTimeDays.median != null
                                ? `${ledger.noticeLeadTimeDays.median} days`
                                : undefined
                            }
                            empty={ledger ? "No renegotiations" : "Checking…"}
                            note="Median days a new date was agreed before the original"
                          />
                          <LedgerCell
                            label="Owned and available"
                            value={
                              ledger && ledger.ownedRate.denominator > 0
                                ? `${ledger.ownedRate.numerator} of ${ledger.ownedRate.denominator}`
                                : undefined
                            }
                            empty={ledger ? "No open commitments" : "Checking…"}
                            note="Open commitments with an available owner"
                          />
                        </div>
                      </details>
                      {ledger && (
                        <details className="ledger-method">
                          <summary>How this is calculated</summary>
                          <ul>
                            {ledger.notes.map((n) => (
                              <li key={n}>{n}</li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                  </section>
                  {workspace.changeImpacts.length > 0 && (
                    <section className="card" aria-labelledby="changes-title">
                      <h2 id="changes-title">What changed</h2>
                      <p className="muted">
                        Recent Jira and Confluence changes on paths to open
                        commitments you can access. Values are re-read from the
                        source; nothing here is copied from the change event.
                      </p>
                      <ul className="change-list">
                        {workspace.changeImpacts.slice(0, 5).map((impact) => (
                          <li
                            key={`${impact.commitmentId}-${impact.signal.id}`}
                          >
                            <button
                              className="text-button title-link"
                              onClick={() =>
                                selectCommitment(impact.commitmentId)
                              }
                            >
                              {activeVersion(
                                workspace.commitments.find(
                                  (c) => c.value.id === impact.commitmentId,
                                )!.value,
                              )?.title ?? "Commitment"}
                            </button>
                            <p>{describeChange(impact, workspace)}</p>
                            <small>
                              Observed{" "}
                              <DateDisplay
                                instant={impact.signal.observedAt}
                                zone={displayZone}
                              />
                            </small>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  <div
                    className={`overview-grid ${current ? "with-detail" : ""}`}
                  >
                    <section className="card commitments">
                      <div className="section-heading">
                        <div>
                          <h2>Commitments</h2>
                          <p>Accepted owners. Explicit deadlines.</p>
                        </div>
                        <span className="count-text">
                          {shown.length} visible
                        </span>
                      </div>
                      <div className="filters">
                        <label className="search">
                          <span aria-hidden="true">⌕</span>
                          <input
                            id="commitment-search"
                            aria-label="Search commitments"
                            aria-keyshortcuts="/"
                            placeholder={
                              coarsePointer
                                ? "Search commitments or owners"
                                : "Search commitments or owners  ( / )"
                            }
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                          />
                          {search && (
                            <button
                              aria-label="Clear search"
                              onClick={() => setSearch("")}
                            >
                              ×
                            </button>
                          )}
                        </label>
                        <select
                          aria-label="Filter delivery health"
                          value={health}
                          onChange={(e) => setHealth(e.target.value)}
                        >
                          <option value="ALL">All health states</option>
                          <option value="AT_RISK">At risk</option>
                          <option value="BREACHED">Deadline missed</option>
                          <option value="WATCH">Watch</option>
                          <option value="UNKNOWN">Context incomplete</option>
                          <option value="ON_TRACK">On track</option>
                        </select>
                      </div>
                      {hiddenAtRisk > 0 && (
                        <p className="filter-note" role="status">
                          <StateIcon icon="alert" />
                          <span>
                            {hiddenAtRisk} at-risk{" "}
                            {hiddenAtRisk === 1
                              ? "commitment is"
                              : "commitments are"}{" "}
                            hidden by your search or filter.
                          </span>
                          <button
                            className="text-button"
                            onClick={() => {
                              setSearch("");
                              setHealth("ALL");
                            }}
                          >
                            Clear search and filter
                          </button>
                        </p>
                      )}
                      {shown.length ? (
                        <div
                          className="table-scroll"
                          tabIndex={0}
                          role="region"
                          aria-label="Commitments"
                        >
                          <table>
                            <thead>
                              <tr>
                                {sortHeader("title", "Commitment")}
                                <th>Owner</th>
                                {sortHeader(
                                  "deadline",
                                  "Agreed deadline",
                                  sharedZone && (
                                    <small className="th-note">
                                      {sharedZone}
                                    </small>
                                  ),
                                )}
                                <th>Evidence</th>
                                {sortHeader("health", "Delivery health")}
                              </tr>
                            </thead>
                            <tbody>
                              {shown.map((c) => {
                                const a =
                                  activeVersion(c.value) ?? c.value.draft!;
                                return (
                                  <tr
                                    key={c.value.id}
                                    className={
                                      selected === c.value.id
                                        ? "selected-row"
                                        : ""
                                    }
                                  >
                                    <td>
                                      <button
                                        className="text-button title-link"
                                        onClick={() => setSelected(c.value.id)}
                                      >
                                        {a.title}
                                      </button>
                                      <small>
                                        <span className="ref">
                                          {shortId(c.value.id)}
                                        </span>{" "}
                                        ·{" "}
                                        {activeVersion(c.value)
                                          ? `Version ${activeVersion(c.value)!.version}`
                                          : "Draft · needs owner acceptance"}
                                        {c.value.closure &&
                                          ` · ${c.value.closure.kind === "CANCELLED" ? "Cancelled" : "Superseded"}`}
                                      </small>
                                      <div className="mobile-commitment-meta">
                                        <span>
                                          {person(a.accountableOwnerAccountId)}
                                        </span>
                                        {a.agreedDueAt ? (
                                          <DateDisplay
                                            instant={a.agreedDueAt}
                                            zone={a.timeZone ?? "UTC"}
                                            hideZone={Boolean(sharedZone)}
                                          />
                                        ) : (
                                          <span>Deadline unresolved</span>
                                        )}
                                        {c.value.pendingOwner && (
                                          <span>Transfer pending</span>
                                        )}
                                        {!c.value.closure && (
                                          <span>
                                            {evidenceSummary(c.value.id)}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td>
                                      {person(a.accountableOwnerAccountId)}
                                      {c.value.pendingOwner && (
                                        <small>Transfer pending</small>
                                      )}
                                    </td>
                                    <td>
                                      {a.agreedDueAt ? (
                                        <DateDisplay
                                          instant={a.agreedDueAt}
                                          zone={a.timeZone ?? "UTC"}
                                          hideZone={Boolean(sharedZone)}
                                        />
                                      ) : (
                                        <span>Deadline unresolved</span>
                                      )}
                                    </td>
                                    <td>
                                      {c.value.closure ? (
                                        <span className="muted">Closed</span>
                                      ) : (
                                        <>{evidenceSummary(c.value.id)}</>
                                      )}
                                    </td>
                                    <td>
                                      {c.value.closure ? (
                                        <Badge
                                          state={`COMMITMENT_${commitmentLifecycle(c.value)}`}
                                        />
                                      ) : resultState(c.value) ===
                                        "VERIFIED" ? (
                                        <>
                                          <Badge state="VERIFIED" />
                                          <small>
                                            {latestOutcome(c.value)
                                              ?.timeliness === "LATE"
                                              ? "Late against the original promise"
                                              : "On time"}
                                          </small>
                                        </>
                                      ) : (
                                        <>
                                          <Badge
                                            state={
                                              assessment(c.value.id)?.health ??
                                              "UNKNOWN"
                                            }
                                          />
                                          {assessment(c.value.id)?.coverage !==
                                            "COMPLETE" && (
                                            <small>
                                              {coverageReason(
                                                assessment(c.value.id),
                                                activeVersion(c.value)
                                                  ?.supportingWorkIds.length ??
                                                  0,
                                              )}
                                            </small>
                                          )}
                                          {(() => {
                                            const f = inFlight(c.value);
                                            return f ? (
                                              <small className="flight-note">
                                                {flightNote[f.stage]}
                                              </small>
                                            ) : null;
                                          })()}
                                        </>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <Empty
                          title={
                            search
                              ? "No matching commitments"
                              : "No commitments in this view"
                          }
                        >
                          {search
                            ? "Try a different title, owner, or health filter."
                            : "Create a draft, or choose another perspective."}
                        </Empty>
                      )}
                    </section>
                    {current && agreement && (
                      <aside
                        className="card detail"
                        aria-labelledby="detail-title"
                        onKeyDown={(e) => {
                          if (e.key === "Escape" && !form) closeDetail();
                        }}
                      >
                        <div className="section-heading">
                          <p className="page-context">
                            Commitment ·{" "}
                            <span className="ref">
                              {shortId(current.value.id)}
                            </span>
                            {client.mode === "EXAMPLE" && (
                              <span className="sheet-example">
                                {" "}
                                · Example data
                              </span>
                            )}
                          </p>
                          <button
                            className="icon-button"
                            aria-label="Close commitment detail"
                            onClick={closeDetail}
                          >
                            ×
                          </button>
                        </div>
                        <h2 id="detail-title" ref={detailHeading} tabIndex={-1}>
                          {agreement.title}
                        </h2>
                        <p>
                          {agreement.outcome ?? "Outcome needs confirmation."}
                        </p>
                        <div className="detail-badges">
                          {(current.value.closure ||
                            resultState(current.value) !== "VERIFIED") && (
                            <Badge
                              state={
                                current.value.closure
                                  ? `COMMITMENT_${current.value.closure.kind}`
                                  : (assessment(current.value.id)?.health ??
                                    "UNKNOWN")
                              }
                            />
                          )}
                          <Badge
                            state={resultState(current.value) ?? "PENDING"}
                          />
                        </div>
                        {!current.value.closure &&
                          resultState(current.value) === "VERIFIED" &&
                          (() => {
                            const o = latestOutcome(current.value)!;
                            return (
                              <p className="fulfilled-note">
                                <b>
                                  {o.timeliness === "LATE"
                                    ? "Delivered late against the original promise"
                                    : "Delivered on time"}
                                </b>{" "}
                                · verified{" "}
                                {formatDue(
                                  o.verifiedAt,
                                  agreement.timeZone ?? "UTC",
                                )}{" "}
                                by {person(o.verifierAccountId)}. No recovery is
                                needed.
                              </p>
                            );
                          })()}
                        {current.value.history.length > 0 && (
                          <p className="last-change">
                            <b>Last change:</b>{" "}
                            {current.value.history.at(-1)!.summary} ·{" "}
                            {person(
                              current.value.history.at(-1)!.actorAccountId,
                            )}{" "}
                            ·{" "}
                            {formatInstant(
                              current.value.history.at(-1)!.at,
                              agreement.timeZone ?? "UTC",
                            )}
                          </p>
                        )}
                        <dl>
                          <dt>Accountable owner</dt>
                          <dd>{person(agreement.accountableOwnerAccountId)}</dd>
                          {bindingsFor(current.value.id).filter(
                            (b) => b.role !== "ACCOUNTABLE_OWNER",
                          ).length > 0 && (
                            <>
                              <dt>People with a role here</dt>
                              <dd>
                                <ul className="stakeholders">
                                  {bindingsFor(current.value.id)
                                    .filter(
                                      (b) => b.role !== "ACCOUNTABLE_OWNER",
                                    )
                                    .map((b) => (
                                      <li
                                        key={b.id}
                                        title={
                                          provenanceLabels[b.provenance] ??
                                          undefined
                                        }
                                      >
                                        {person(b.accountId)}{" "}
                                        <small>
                                          {roleLabels[b.role] ?? b.role} ·{" "}
                                          {b.scopeType === "COMMITMENT"
                                            ? "this commitment"
                                            : "whole project"}
                                        </small>
                                      </li>
                                    ))}
                                </ul>
                              </dd>
                            </>
                          )}
                          <dt>Beneficiary</dt>
                          <dd>
                            {agreement.beneficiary?.reference ??
                              "Needs confirmation"}
                          </dd>
                          <dt>Agreed deadline</dt>
                          <dd>
                            {agreement.agreedDueAt ? (
                              <DateDisplay
                                instant={agreement.agreedDueAt}
                                zone={agreement.timeZone ?? "UTC"}
                              />
                            ) : (
                              "Unresolved"
                            )}
                          </dd>
                          {active &&
                            active.originalDueAt !== active.agreedDueAt && (
                              <>
                                <dt>Original promise</dt>
                                <dd>
                                  <DateDisplay
                                    instant={active.originalDueAt}
                                    zone={active.timeZone}
                                  />
                                  <small>
                                    Original deadline remains part of
                                    timeliness.
                                  </small>
                                </dd>
                              </>
                            )}
                          {active?.slipBudgetDays !== undefined && (
                            <>
                              <dt>Slip budget</dt>
                              <dd>
                                Each linked item may move up to{" "}
                                {dayCount(active.slipBudgetDays)} later than its
                                Jira date when the owner accepted, as long as
                                the promise date holds.
                                <ul className="plain-list">
                                  {workspace.work.work
                                    .filter((w) =>
                                      active.supportingWorkIds.includes(w.id),
                                    )
                                    .map((w) => {
                                      const used = slipUsage(
                                        current.value,
                                        active,
                                        w,
                                      );
                                      return (
                                        <li key={w.id}>
                                          <span className="ref">
                                            {w.displayKey}
                                          </span>{" "}
                                          {used === undefined
                                            ? "can’t be measured: no Jira date when accepted"
                                            : used <= 0
                                              ? `none used · ${dayCount(active.slipBudgetDays!)} left`
                                              : used > active.slipBudgetDays!
                                                ? `${dayCount(used)} used · over by ${dayCount(used - active.slipBudgetDays!)}`
                                                : `${dayCount(used)} used · ${dayCount(active.slipBudgetDays! - used)} left`}
                                        </li>
                                      );
                                    })}
                                </ul>
                              </dd>
                            </>
                          )}
                        </dl>
                        <h3>What the evidence says</h3>
                        {current.value.closure ? (
                          <p className="muted">
                            This commitment is closed, so it no longer receives
                            a delivery-health assessment.
                          </p>
                        ) : assessment(current.value.id)?.reasons.length ? (
                          <>
                            <ul className="reason-list">
                              {assessment(current.value.id)!.reasons.map(
                                (r) => {
                                  const a = assessment(current.value.id)!;
                                  const cited = [
                                    ...new Set(
                                      a.paths
                                        .filter((path) =>
                                          r.pathIds.includes(path.id),
                                        )
                                        .flatMap((path) => path.nodeIds),
                                    ),
                                  ]
                                    .map((id) =>
                                      workspace.work.work.find(
                                        (w) => w.id === id,
                                      ),
                                    )
                                    .filter((w) => w !== undefined);
                                  return (
                                    <li key={r.code}>
                                      {r.explanation}
                                      {cited.length > 0 && (
                                        <span className="cited">
                                          {cited.map((w) =>
                                            client.openIssue ? (
                                              <button
                                                key={w.id}
                                                className="text-button"
                                                onClick={() =>
                                                  void client.openIssue!(
                                                    w.displayKey,
                                                  ).catch((e) =>
                                                    setError(String(e)),
                                                  )
                                                }
                                              >
                                                {w.displayKey}
                                              </button>
                                            ) : (
                                              <span key={w.id} title={w.title}>
                                                {w.displayKey}
                                              </span>
                                            ),
                                          )}
                                        </span>
                                      )}
                                    </li>
                                  );
                                },
                              )}
                            </ul>
                            <small>
                              Checked{" "}
                              {formatRelative(
                                assessment(current.value.id)!.assessedAt,
                                workspace.now,
                              )}{" "}
                              from Jira records you can access.
                            </small>
                          </>
                        ) : (
                          <p className="muted">
                            No active rule was found in current, permitted
                            evidence.
                          </p>
                        )}
                        <h3>Acceptance conditions</h3>
                        <ul className="reason-list">
                          {agreement.acceptance?.map((a) => (
                            <li key={a.id}>
                              {a.description}
                              <small>
                                Verifier:{" "}
                                {person(a.designatedVerifierAccountId)}
                              </small>
                            </li>
                          )) ?? <li>Acceptance is unresolved.</li>}
                        </ul>
                        {relations?.commitmentId === current.value.id &&
                          relations.value &&
                          relations.value.deployments.length > 0 && (
                            <p className="candidate-evidence">
                              <b>Candidate evidence:</b>{" "}
                              {relations.value.deployments.length} linked{" "}
                              {relations.value.deployments.length === 1
                                ? "deployment"
                                : "deployments"}{" "}
                              from Teamwork Graph (
                              {relations.value.deployments
                                .slice(0, 2)
                                .map(
                                  (d) =>
                                    `${workspace.work.work.find((w) => w.id === d.workId)?.displayKey ?? "work"}${d.environment ? ` · ${d.environment}` : ""}${d.state ? ` · ${d.state}` : ""}`,
                                )
                                .join("; ")}
                              ). The designated verifier still decides.
                            </p>
                          )}
                        {current.value.draft && (
                          <div className="callout">
                            <b>
                              {active ? "Proposed revision" : "Draft agreement"}
                            </b>
                            <p>
                              Owner acceptance creates a new immutable agreement
                              version.
                            </p>
                            {current.value.candidateSource && (
                              <p>
                                <small>
                                  Proposed
                                  {current.value.candidateSource.proposedBy ===
                                  "ROVO"
                                    ? " by Rovo"
                                    : ""}{" "}
                                  from the PRD section “
                                  {current.value.candidateSource.heading}” at
                                  page revision{" "}
                                  {current.value.candidateSource.sourceRevision}
                                  . The page text is a citation; it sets no
                                  owner, deadline or acceptance.
                                </small>
                              </p>
                            )}
                            <button
                              className="primary"
                              onClick={() =>
                                void action(
                                  "commitment.confirm",
                                  {
                                    commitmentId: current.value.id,
                                    expectedRevision: current.revision,
                                  },
                                  "The owner accepted this agreement.",
                                  "detail",
                                )
                              }
                            >
                              Accept as accountable owner
                            </button>
                            <button
                              onClick={() => {
                                setRevisionMode(true);
                                setForm("commitment");
                              }}
                            >
                              Complete candidate
                            </button>
                          </div>
                        )}
                        {current.value.closure && (
                          <div className="callout" role="status">
                            <Badge
                              state={`COMMITMENT_${current.value.closure.kind}`}
                            />
                            <p>
                              {current.value.closure.kind === "SUPERSEDED"
                                ? `Superseded by ${current.value.closure.successorCommitmentId}. `
                                : "Cancelled. "}
                              {current.value.closure.reason}
                            </p>
                            <small>
                              Agreement versions, the original deadline and any
                              earlier breach remain on record. Recorded by{" "}
                              {person(current.value.closure.closedByAccountId)}:
                            </small>
                            <DateDisplay
                              instant={current.value.closure.closedAt}
                              zone={active?.timeZone ?? "UTC"}
                            />
                          </div>
                        )}
                        {active &&
                          !current.value.closure &&
                          current.value.proposals
                            .filter(
                              (p) =>
                                !proposalExpired(p) ||
                                current.value.operations.some(
                                  (o) => o.proposalId === p.id,
                                ),
                            )
                            .slice(-1)
                            .map((p) => {
                              const operation = current.value.operations.find(
                                (o) => o.proposalId === p.id,
                              );
                              const approval = approvalState(current.value, p);
                              const approvers = approversFor(p);
                              return (
                                <div
                                  className="callout proposal-status"
                                  key={p.id}
                                >
                                  <Badge
                                    state={
                                      operation
                                        ? operation.stage
                                        : approval === "APPROVED"
                                          ? "REVIEW_RECORDED"
                                          : approval === "STOPPED"
                                            ? "HELD"
                                            : "AWAITING_REVIEW"
                                    }
                                    label={
                                      operation
                                        ? undefined
                                        : approval === "APPROVED"
                                          ? "Approved"
                                          : approval === "STOPPED"
                                            ? "Held by reviewer"
                                            : undefined
                                    }
                                  />
                                  <p>
                                    <b>Proposed Jira date change:</b>{" "}
                                    {workspace.work.work.find(
                                      (w) => w.externalId === p.effect.issueId,
                                    )?.displayKey ?? "Linked work"}{" "}
                                    →{" "}
                                    {formatCalendarDate(
                                      p.effect.desiredDueDate,
                                    )}
                                  </p>
                                  <small>
                                    {operation
                                      ? operation.stage === "HELD"
                                        ? "Held before anything changed in Jira. Delivery health is unchanged; Reviews shows what is missing."
                                        : "An attempt is recorded. Read its result in Reviews."
                                      : approval === "APPROVED"
                                        ? "Approved. It can now be applied from Reviews."
                                        : approval === "STOPPED"
                                          ? "A reviewer held or rejected this change. Reviews shows their reason; nothing changed in Jira."
                                          : isApprover(p)
                                            ? `Your review is needed · expires ${formatRelative(p.expiresAt, workspace.now)}. Approving records your decision; it does not change Jira.`
                                            : `Waiting for ${approvers.length ? approvers.join(" or ") : "a designated approver"} · expires ${formatRelative(p.expiresAt, workspace.now)}${approvers.length ? ` · shown in ${approvers.length === 1 ? "their" : "each approver’s"} Promisory inbox; no email is sent` : " · no approver is assigned yet; add one in Connections"}`}
                                  </small>
                                  <button
                                    className="text-button"
                                    onClick={() => setPage("reviews")}
                                  >
                                    View in Reviews
                                  </button>
                                </div>
                              );
                            })}
                        {active &&
                          !current.value.closure &&
                          resultState(current.value) === "VERIFIED" && (
                            <div className="button-stack">
                              <button onClick={() => setForm("verify")}>
                                Review verification
                              </button>
                              <button onClick={() => setForm("close")}>
                                Close commitment
                              </button>
                            </div>
                          )}
                        {active &&
                          !current.value.closure &&
                          resultState(current.value) !== "VERIFIED" && (
                            <div className="button-stack">
                              <button
                                className="primary"
                                onClick={() => setForm("recovery")}
                              >
                                Compare recovery options
                              </button>
                              <button onClick={() => setForm("verify")}>
                                Verify acceptance evidence
                              </button>
                              <details className="more-actions">
                                <summary>More actions</summary>
                                <div className="more-actions-list">
                                  <button
                                    onClick={() => {
                                      setRevisionMode(true);
                                      setForm("commitment");
                                    }}
                                  >
                                    Propose revision
                                  </button>
                                  <button onClick={() => setForm("transfer")}>
                                    Transfer owner
                                  </button>
                                  <button
                                    className="quiet-danger"
                                    onClick={() => setForm("close")}
                                  >
                                    Cancel or supersede
                                  </button>
                                </div>
                              </details>
                            </div>
                          )}
                        {current.value.pendingOwner && (
                          <div className="callout">
                            <p>
                              Transfer to{" "}
                              {person(current.value.pendingOwner.accountId)} is
                              pending.
                            </p>
                            <button
                              onClick={() =>
                                void action(
                                  "commitment.acceptOwner",
                                  {
                                    commitmentId: current.value.id,
                                    expectedRevision: current.revision,
                                  },
                                  "Incoming owner accepted the transfer.",
                                  "detail",
                                )
                              }
                            >
                              Accept incoming ownership
                            </button>
                          </div>
                        )}
                        {scopedError("detail")}
                        {client.askRovo &&
                          activeVersion(current.value) &&
                          !current.value.closure &&
                          (() => {
                            const health = assessment(current.value.id)?.health;
                            const questions: RovoQuestion[] = [
                              ...(resultState(current.value) !== "VERIFIED" &&
                              health &&
                              health !== "ON_TRACK"
                                ? (["WHY_AT_RISK", "RECOVERY_OPTIONS"] as const)
                                : []),
                              "STAKEHOLDER_UPDATE",
                            ];
                            return (
                              <div
                                className="ask-rovo"
                                role="group"
                                aria-labelledby="ask-rovo-title"
                              >
                                <h3 id="ask-rovo-title">Ask Rovo</h3>
                                <div className="button-row">
                                  {questions.map((q) => (
                                    <button
                                      key={q}
                                      onClick={() =>
                                        void client.askRovo!(
                                          rovoPrompt(q, {
                                            projectId:
                                              workspace.project?.id ??
                                              agreement.projectIds[0]!,
                                            commitmentId: current.value.id,
                                            title: agreement.title,
                                          }),
                                        ).catch((e) => setError(String(e)))
                                      }
                                    >
                                      {
                                        rovoQuestionLabels[
                                          q as keyof typeof rovoQuestionLabels
                                        ]
                                      }
                                    </button>
                                  ))}
                                </div>
                                <p className="footnote">
                                  Rovo reads the same cited brief you see here.
                                  It drafts; it cannot approve, apply or send.
                                </p>
                              </div>
                            );
                          })()}
                        <details>
                          <summary>
                            Teamwork Graph relations
                            {relations?.commitmentId === current.value.id &&
                              relations.value &&
                              ` · ${relations.value.deployments.length} ${relations.value.deployments.length === 1 ? "deployment" : "deployments"} · ${relations.value.goals.length} ${relations.value.goals.length === 1 ? "goal" : "goals"}`}
                          </summary>
                          {relations?.commitmentId !== current.value.id ||
                          relations.state === "LOADING" ? (
                            <p role="status">
                              Reading permitted graph context…
                            </p>
                          ) : relations.state === "UNAVAILABLE" ||
                            !relations.value ? (
                            <p>
                              Teamwork Graph is unavailable with your current
                              access. Missing context is not evidence of no
                              relations.
                            </p>
                          ) : (
                            <div className="graph-relations">
                              <h3>Linked deployments</h3>
                              {relations.value.deployments.length ? (
                                <ul>
                                  {relations.value.deployments.map((d) => (
                                    <li key={`${d.workId}-${d.id}`}>
                                      {workspace.work.work.find(
                                        (w) => w.id === d.workId,
                                      )?.displayKey ?? "Supporting work"}
                                      : {d.name ?? "Deployment"}
                                      {d.environment && ` · ${d.environment}`}
                                      {d.state && ` · ${d.state}`}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="muted">None returned.</p>
                              )}
                              <h3>Linked goals</h3>
                              {relations.value.goals.length ? (
                                <ul>
                                  {relations.value.goals.map((g) => (
                                    <li key={`${g.workId}-${g.id}`}>
                                      {g.name ?? "Goal"}{" "}
                                      <small>
                                        planning context, not a parent
                                      </small>
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="muted">None returned.</p>
                              )}
                              <h3>Teams linked to this project</h3>
                              {relations.value.teams.length ? (
                                <ul>
                                  {relations.value.teams.map((t) => (
                                    <li key={t.id}>
                                      {t.name ?? "Team"} ·{" "}
                                      {t.memberAccountIds.length} members
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="muted">None returned.</p>
                              )}
                              <p className="footnote">
                                Deployments are candidate evidence; the agreed
                                verifier still decides fulfillment. Team
                                membership grants no role.{" "}
                                {relations.value.unknowns.join(" ")}
                              </p>
                            </div>
                          )}
                        </details>
                        <details>
                          <summary>
                            Agreement history · {current.value.history.length}{" "}
                            {current.value.history.length === 1
                              ? "event"
                              : "events"}
                          </summary>
                          <ol className="timeline">
                            {current.value.history
                              .slice()
                              .reverse()
                              .map((h) => (
                                <li key={h.id}>
                                  <b>{h.summary}</b>
                                  <small>
                                    {person(h.actorAccountId)} ·{" "}
                                    {new Date(h.at).toLocaleDateString("en-GB")}
                                  </small>
                                </li>
                              ))}
                          </ol>
                        </details>
                      </aside>
                    )}
                  </div>
                  {glossary()}
                </>
              )}
              {page === "lifecycle" && (
                <>
                  {heading(
                    "Product lifecycle",
                    "Phases can overlap and repeat. Planning context and native Jira ancestry stay distinct.",
                    <>
                      <button onClick={() => setForm("planning")}>
                        + Planning context
                      </button>
                      <button
                        className="primary"
                        onClick={() => setForm("artifact")}
                      >
                        Map an existing page
                      </button>
                    </>,
                  )}
                  <h2 className="section-label">Planning context</h2>
                  <div className="planning-grid">
                    {workspace.projectState?.value.planning.map((p) => (
                      <article className="planning-card" key={p.id}>
                        <p className="planning-kind">
                          {p.kind.charAt(0)}
                          {p.kind.slice(1).toLowerCase()}
                        </p>
                        <h3>{p.title}</h3>
                        <p>{person(p.ownerAccountId)}</p>
                        <span className="relationship">
                          {p.nativeWorkNodeId
                            ? "Linked to a configured Jira level"
                            : "Planning link · not a Jira parent"}
                        </span>
                      </article>
                    ))}
                  </div>
                  {(() => {
                    const phaseCount = (p: (typeof phases)[number]) =>
                      (workspace.projectState?.value.artifacts.filter(
                        (a) => a.phase === p,
                      ).length ?? 0) +
                      workspace.commitments.filter(
                        (c) =>
                          !c.value.closure &&
                          (activeVersion(c.value) ?? c.value.draft)?.phase ===
                            p,
                      ).length;
                    // Phases holding an at-risk commitment are marked, so the rail says where to look.
                    const phaseAtRisk = (p: (typeof phases)[number]) =>
                      workspace.commitments.some(
                        (c) =>
                          atRisk(c) &&
                          (activeVersion(c.value) ?? c.value.draft)?.phase ===
                            p,
                      );
                    return (
                      <>
                        <div className="phase-picker">
                          <label htmlFor="phase-select">Lifecycle phase</label>
                          <select
                            id="phase-select"
                            value={phase}
                            onChange={(e) =>
                              setPhase(e.target.value as typeof phase)
                            }
                          >
                            {phases.map((p) => (
                              <option key={p} value={p}>
                                {phaseLabels[p]}
                                {phaseCount(p) ? ` · ${phaseCount(p)}` : ""}
                                {phaseAtRisk(p) ? " · at risk" : ""}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div
                          className="phase-rail"
                          role="tablist"
                          aria-label="Lifecycle phases"
                          onKeyDown={(e) => {
                            const index = phases.indexOf(phase);
                            const next =
                              e.key === "ArrowRight" || e.key === "ArrowDown"
                                ? (index + 1) % phases.length
                                : e.key === "ArrowLeft" || e.key === "ArrowUp"
                                  ? (index - 1 + phases.length) % phases.length
                                  : e.key === "Home"
                                    ? 0
                                    : e.key === "End"
                                      ? phases.length - 1
                                      : -1;
                            if (next < 0) return;
                            e.preventDefault();
                            setPhase(phases[next]!);
                            document
                              .getElementById(`phase-tab-${phases[next]}`)
                              ?.focus();
                          }}
                        >
                          {phases.map((p) => (
                            <button
                              key={p}
                              id={`phase-tab-${p}`}
                              role="tab"
                              aria-selected={p === phase}
                              aria-controls="phase-panel"
                              tabIndex={p === phase ? 0 : -1}
                              className={p === phase ? "selected" : ""}
                              onClick={() => setPhase(p)}
                            >
                              <span className="phase-name">
                                {phaseLabels[p]}
                              </span>
                              <span className="phase-meta">
                                {phaseCount(p) > 0 && (
                                  <span
                                    className="phase-count"
                                    aria-label={`${phaseCount(p)} linked`}
                                  >
                                    {phaseCount(p)}
                                  </span>
                                )}
                                {phaseAtRisk(p) && (
                                  <span className="phase-risk">
                                    <StateIcon icon="alert" />
                                    <span className="visually-hidden">
                                      {" "}
                                      at risk
                                    </span>
                                  </span>
                                )}
                              </span>
                            </button>
                          ))}
                        </div>
                      </>
                    );
                  })()}
                  <section
                    className="card"
                    id="phase-panel"
                    role="tabpanel"
                    aria-labelledby={`phase-tab-${phase}`}
                  >
                    <div className="section-heading">
                      <h2>{phaseLabels[phase]}</h2>
                    </div>
                    <div className="artifact-grid">
                      {workspace.projectState?.value.artifacts
                        .filter((a) => a.phase === phase)
                        .map((a) => (
                          <article className="artifact" key={a.id}>
                            <div className="source-icon" aria-hidden="true">
                              C
                            </div>
                            <div>
                              <small>
                                {a.artifactRole.replaceAll("_", " ")} ·
                                Confluence
                              </small>
                              <h3>{a.title}</h3>
                              {client.openPage && (
                                <button
                                  onClick={() =>
                                    void client.openPage!(a.pageId).catch((e) =>
                                      setError(String(e)),
                                    )
                                  }
                                >
                                  Open source page
                                </button>
                              )}
                              <p>
                                {person(a.ownerAccountId)} · page version{" "}
                                {a.source.sourceRevision}
                              </p>
                              <p className="muted">
                                The page tree organizes documents; it does not
                                create Jira parents.
                              </p>
                            </div>
                          </article>
                        ))}
                    </div>
                    {!workspace.projectState?.value.artifacts.some(
                      (a) => a.phase === phase,
                    ) && (
                      <Empty title="No source mapped to this phase">
                        Map a permitted existing Confluence page. Onboarding
                        does not create or move pages.
                      </Empty>
                    )}
                  </section>
                  <div className="two-columns">
                    <section className="card">
                      <div className="section-heading">
                        <h2>Requirements & work</h2>
                        <button onClick={() => setForm("requirement")}>
                          Map requirement
                        </button>
                      </div>
                      {workspace.projectState?.value.requirements.map((r) => (
                        <article className="requirement" key={r.id}>
                          <div className="section-heading">
                            <strong>{r.id}</strong>
                            <Badge
                              state={
                                r.mappingState === "CONFIRMED"
                                  ? "CURRENT"
                                  : r.mappingState
                              }
                            />
                          </div>
                          <h3>{r.description}</h3>
                          <p>
                            PRD revision {r.sourceRevision} · Mapping version{" "}
                            {r.version}
                          </p>
                          <p className="muted">Section: {r.sectionReference}</p>
                          <div className="work-chips">
                            {r.confirmedWorkIds.map((id) => {
                              const work = workspace.work.work.find(
                                (w) => w.id === id,
                              );
                              return work ? (
                                <button
                                  key={id}
                                  onClick={() => {
                                    setSelectedWork(id);
                                    setPage("work");
                                  }}
                                >
                                  {work.displayKey}{" "}
                                  <span>{work.nativeTypeName}</span>
                                </button>
                              ) : null;
                            })}
                          </div>
                          <small>
                            A changed source requires a fresh confirmed mapping.
                          </small>
                          <details>
                            <summary>Previous requirement mappings</summary>
                            {r.version === 1 && (
                              <p>This is the first confirmed mapping.</p>
                            )}
                            {workspace
                              .projectState!.value.requirementHistory.filter(
                                (previous) => previous.id === r.id,
                              )
                              .map((previous) => (
                                <p key={`${previous.id}:${previous.version}`}>
                                  Mapping version {previous.version} · PRD
                                  revision {previous.sourceRevision}
                                  {" · "}Section {previous.sectionReference}
                                </p>
                              ))}
                          </details>
                        </article>
                      ))}
                    </section>
                    <section className="card">
                      <div className="section-heading">
                        <h2>Release readiness</h2>
                        <button onClick={() => setForm("gate")}>
                          Prepare gate
                        </button>
                      </div>
                      {workspace.gates.map((g) => {
                        const gateVersion =
                          workspace.projectState?.value.gates.find(
                            (x) => x.id === g.gateId,
                          );
                        const reviewerBindings = (
                          workspace.projectState?.value.bindings ?? []
                        ).filter(
                          (b) =>
                            gateVersion?.reviewerBindingIds.includes(b.id) &&
                            ["APPROVER", "RELEASE_OWNER"].includes(b.role),
                        );
                        const reviewers = [
                          ...new Set(
                            reviewerBindings.map((b) => person(b.accountId)),
                          ),
                        ];
                        const canReviewGate = reviewerBindings.some(
                          (b) => b.accountId === workspace.principal,
                        );
                        const gateReason =
                          g.applicability !== "CURRENT"
                            ? "Sources changed or cannot all be checked, so this gate needs to be prepared again before review."
                            : !canReviewGate
                              ? reviewers.length
                                ? `Only the designated gate reviewer (${reviewers.join(" or ")}) can accept or hold this gate.`
                                : "No gate reviewer is assigned. An administrator can add one when preparing the gate."
                              : undefined;
                        return (
                          <article className="gate" key={g.gateId}>
                            <h3>
                              {
                                workspace.projectState?.value.gates.find(
                                  (x) => x.id === g.gateId,
                                )?.title
                              }
                            </h3>
                            <Badge state={g.readiness} />
                            <p>
                              Gate version{" "}
                              {
                                workspace.projectState!.value.gates.find(
                                  (version) => version.id === g.gateId,
                                )?.version
                              }
                              {" · "}
                              {g.applicability === "CURRENT"
                                ? "applies to the current sources"
                                : g.applicability === "STALE"
                                  ? "sources changed since this was prepared"
                                  : "sources cannot all be checked"}
                            </p>
                            <p className="muted">
                              Reviewer:{" "}
                              {reviewers.length
                                ? reviewers.join(", ")
                                : "none assigned"}
                            </p>
                            {g.conditions.map((c) => (
                              <p
                                key={c.conditionId}
                                className={`condition-row ${c.result.toLowerCase()}`}
                              >
                                <b>
                                  <StateIcon
                                    icon={
                                      c.result === "PASS"
                                        ? "check"
                                        : c.result === "FAIL"
                                          ? "alert"
                                          : "partial"
                                    }
                                  />
                                  {c.result === "PASS"
                                    ? "Passed"
                                    : c.result === "FAIL"
                                      ? "Failed"
                                      : "Not yet known"}
                                </b>{" "}
                                {c.explanation}
                              </p>
                            ))}
                            {g.reasons.map((reason, i) => (
                              <p className="text-danger" key={i}>
                                {reason}
                              </p>
                            ))}
                            {gateReason && (
                              <p
                                className="muted"
                                id={`gate-unavailable-${g.gateId}`}
                              >
                                {gateReason}
                              </p>
                            )}
                            <div className="button-row">
                              <button
                                disabled={!!gateReason}
                                aria-describedby={
                                  gateReason
                                    ? `gate-unavailable-${g.gateId}`
                                    : undefined
                                }
                                onClick={() =>
                                  void action(
                                    "lifecycle.reviewGate",
                                    {
                                      projectId,
                                      expectedRevision:
                                        workspace.projectState!.revision,
                                      gateId: g.gateId,
                                      basisHash: g.basisHash,
                                      disposition: "ACCEPT",
                                      note: "Reviewed the exact current evidence and source versions.",
                                    },
                                    "Gate review recorded. It does not grant execution authority.",
                                    `gate-${g.gateId}`,
                                  )
                                }
                              >
                                Accept gate review
                              </button>
                              <button
                                disabled={!!gateReason}
                                aria-describedby={
                                  gateReason
                                    ? `gate-unavailable-${g.gateId}`
                                    : undefined
                                }
                                onClick={() =>
                                  void action(
                                    "lifecycle.reviewGate",
                                    {
                                      projectId,
                                      expectedRevision:
                                        workspace.projectState!.revision,
                                      gateId: g.gateId,
                                      basisHash: g.basisHash,
                                      disposition: "HOLD",
                                      note: "Required designated review remains on hold.",
                                    },
                                    "Gate held.",
                                    `gate-${g.gateId}`,
                                  )
                                }
                              >
                                Hold gate
                              </button>
                            </div>
                            {scopedError(`gate-${g.gateId}`)}
                            <GateHistory
                              versions={[
                                ...workspace.projectState!.value.gateHistory,
                                ...workspace.projectState!.value.gates,
                              ].filter((version) => version.id === g.gateId)}
                              person={person}
                            />
                          </article>
                        );
                      })}
                      <p className="footnote">
                        A ready or accepted gate is separate from execution
                        authority (checked by Decionis) and from verifying the
                        business outcome.
                      </p>
                    </section>
                  </div>
                  {client.example && (
                    <div className="example-controls">
                      <b>Example scenario</b>
                      <button
                        onClick={() => {
                          client.example!.sources.changeRequirement();
                          void load();
                          setNotice(
                            "Example PRD revision changed. Requirement applicability and the gate now need reassessment.",
                          );
                        }}
                      >
                        Simulate PRD revision
                      </button>
                    </div>
                  )}
                </>
              )}
              {(page === "work" || page === "mine") && (
                <>
                  {heading(
                    page === "mine" ? "My work" : "Work map",
                    page === "mine"
                      ? "Your work, in context: the commitments you own, the reviews and verifications waiting for you, and the Jira work assigned to you."
                      : "Follow the real delivery path. Stories, tasks, and bugs are peers. Blocking and implementation links carry their own meaning.",
                  )}
                  {page === "mine" &&
                    (() => {
                      const owned = workspace.commitments.filter((c) => {
                        const a = activeVersion(c.value) ?? c.value.draft;
                        return (
                          !c.value.closure &&
                          a?.accountableOwnerAccountId === workspace.principal
                        );
                      });
                      const reviewsForMe = workspace.commitments.flatMap((c) =>
                        c.value.proposals
                          .filter(
                            (p) =>
                              !proposalExpired(p) &&
                              p.createdByAccountId !== workspace.principal &&
                              !c.value.operations.some(
                                (o) => o.proposalId === p.id,
                              ) &&
                              approvalState(c.value, p) === "WAITING" &&
                              bindingsFor(c.value.id).some(
                                (b) =>
                                  b.role === "APPROVER" &&
                                  b.accountId === workspace.principal,
                              ),
                          )
                          .map((p) => ({ c, p })),
                      );
                      const toVerify = workspace.commitments.flatMap((c) => {
                        const a = activeVersion(c.value);
                        if (
                          !a ||
                          c.value.closure ||
                          resultState(c.value) === "VERIFIED"
                        )
                          return [];
                        return a.acceptance
                          .filter(
                            (x) =>
                              x.designatedVerifierAccountId ===
                              workspace.principal,
                          )
                          .map((x) => ({ c, x }));
                      });
                      return (
                        <div className="two-columns">
                          <section className="card">
                            <h2>Commitments you own</h2>
                            {owned.length ? (
                              <ul className="plain-list">
                                {owned.map((c) => (
                                  <li key={c.value.id}>
                                    <button
                                      className="text-button title-link"
                                      onClick={() =>
                                        selectCommitment(c.value.id)
                                      }
                                    >
                                      {
                                        (activeVersion(c.value) ??
                                          c.value.draft)!.title
                                      }
                                    </button>
                                    <Badge
                                      state={
                                        activeVersion(c.value)
                                          ? (assessment(c.value.id)?.health ??
                                            "UNKNOWN")
                                          : "AWAITING_REVIEW"
                                      }
                                      label={
                                        activeVersion(c.value)
                                          ? undefined
                                          : "Needs your acceptance"
                                      }
                                    />
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="muted">
                                You are not the accountable owner of an open
                                commitment in this project.
                              </p>
                            )}
                          </section>
                          <section className="card">
                            <h2>Waiting for you</h2>
                            {reviewsForMe.length + toVerify.length ? (
                              <ul className="plain-list">
                                {reviewsForMe.map(({ c, p }) => (
                                  <li key={p.id}>
                                    <span>
                                      Review a Jira date change for{" "}
                                      <b>{activeVersion(c.value)?.title}</b>
                                      <small>
                                        Expires{" "}
                                        {formatRelative(
                                          p.expiresAt,
                                          workspace.now,
                                        )}
                                      </small>
                                    </span>
                                    <button onClick={() => setPage("reviews")}>
                                      Open review
                                    </button>
                                  </li>
                                ))}
                                {toVerify.map(({ c, x }) => (
                                  <li key={`${c.value.id}-${x.id}`}>
                                    <span>
                                      Verify an acceptance condition for{" "}
                                      <b>{activeVersion(c.value)?.title}</b>
                                      <small>{x.description}</small>
                                    </span>
                                    <button
                                      onClick={() =>
                                        selectCommitment(c.value.id)
                                      }
                                    >
                                      Open commitment
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="muted">
                                No reviews or verifications are waiting for you.
                              </p>
                            )}
                          </section>
                        </div>
                      );
                    })()}
                  <section className="card">
                    <div className="section-heading">
                      <h2>
                        {page === "mine"
                          ? "Work assigned to you"
                          : "Native hierarchy & typed relationships"}
                      </h2>
                      <Badge state={workspace.work.coverage} />
                    </div>
                    <div
                      className="table-scroll"
                      tabIndex={0}
                      role="region"
                      aria-label={
                        page === "mine" ? "Work assigned to you" : "Work map"
                      }
                    >
                      <table className="stack-on-narrow">
                        <thead>
                          <tr>
                            <th>Work item</th>
                            <th>Jira parent</th>
                            <th>Assignee</th>
                            <th>Current state</th>
                            <th>Affects</th>
                          </tr>
                        </thead>
                        <tbody>
                          {treeOrder(workspace.work.work)
                            .filter(
                              ({ node: w }) =>
                                page !== "mine" ||
                                w.assigneeAccountId === workspace.principal,
                            )
                            .map(({ node: w, depth }) => {
                              const affected = workspace.assessments.filter(
                                (a) =>
                                  a.paths.some((p) => p.nodeIds.includes(w.id)),
                              );
                              const atRiskFed = affected.filter((a) =>
                                ["AT_RISK", "BREACHED"].includes(a.health),
                              ).length;
                              // The earliest promise this item feeds whose date its Jira target misses.
                              const lateFor = w.targetDate
                                ? affected
                                    .map(
                                      (a) =>
                                        workspace.commitments.find(
                                          (c) => c.value.id === a.commitmentId,
                                        )?.value,
                                    )
                                    .map((c) => c && activeVersion(c))
                                    .filter(
                                      (v) =>
                                        v &&
                                        !w.resolved &&
                                        w.targetDate! >
                                          zoneDate(v.agreedDueAt, v.timeZone),
                                    )
                                    .sort((x, y) =>
                                      x!.agreedDueAt.localeCompare(
                                        y!.agreedDueAt,
                                      ),
                                    )[0]
                                : undefined;
                              return (
                                <tr
                                  key={w.id}
                                  className={`selectable-row ${
                                    selectedWork === w.id ? "selected-row" : ""
                                  }`}
                                  style={
                                    page === "mine"
                                      ? undefined
                                      : ({
                                          "--depth": depth,
                                        } as CSSProperties)
                                  }
                                  onClick={() => setSelectedWork(w.id)}
                                >
                                  <td>
                                    <div
                                      className="tree-cell"
                                      style={{
                                        paddingLeft:
                                          page === "mine" ? 0 : depth * 22,
                                      }}
                                    >
                                      {depth > 0 && page !== "mine" && (
                                        <span
                                          className="tree-connector"
                                          aria-hidden="true"
                                        >
                                          └
                                        </span>
                                      )}
                                      <div>
                                        <button
                                          className="text-button title-link"
                                          aria-pressed={selectedWork === w.id}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setSelectedWork(w.id);
                                          }}
                                        >
                                          {w.displayKey} · {w.title}
                                        </button>
                                        <small>{w.nativeTypeName}</small>
                                      </div>
                                    </div>
                                  </td>
                                  <td data-label="Jira parent">
                                    {workspace.work.work.find(
                                      (x) => x.id === w.parentId,
                                    )?.displayKey ??
                                      (w.parentId
                                        ? "Outside visible scope"
                                        : "Top level")}
                                  </td>
                                  <td data-label="Assignee">
                                    {w.assigneeAccountId
                                      ? person(w.assigneeAccountId)
                                      : "Unassigned"}
                                  </td>
                                  <td data-label="Current state">
                                    {w.statusName}
                                    <small>
                                      Target: {formatCalendarDate(w.targetDate)}
                                    </small>
                                    {lateFor && (
                                      <small className="date-conflict">
                                        <StateIcon icon="alert" />
                                        After the{" "}
                                        {formatCalendarDate(
                                          zoneDate(
                                            lateFor.agreedDueAt,
                                            lateFor.timeZone,
                                          ),
                                        )}{" "}
                                        promise
                                      </small>
                                    )}
                                  </td>
                                  <td data-label="Affects">
                                    {affected.length ? (
                                      <span
                                        className={`affects${atRiskFed ? " text-danger" : ""}`}
                                      >
                                        Feeds{" "}
                                        {atRiskFed
                                          ? `${atRiskFed} at-risk ${atRiskFed === 1 ? "promise" : "promises"}`
                                          : `${affected.length} ${affected.length === 1 ? "promise" : "promises"}`}
                                        {atRiskFed > 0 &&
                                          affected.length > atRiskFed &&
                                          ` of ${affected.length}`}
                                      </span>
                                    ) : (
                                      <span className="muted">None traced</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  </section>
                  <div className={page === "mine" ? "" : "two-columns"}>
                    {page !== "mine" && (
                      <section className="card">
                        <h2>Confirmed relationships</h2>
                        <ul className="edge-list">
                          {[
                            ...workspace.work.edges,
                            ...(workspace.projectState?.value.edges ?? []),
                          ]
                            .filter((e) => e.kind !== "PARENT_OF")
                            .map((e) => (
                              <li key={e.id}>
                                <strong>
                                  {workspace.work.work.find(
                                    (w) => w.id === e.fromId,
                                  )?.displayKey ??
                                    workspace.projectState?.value.planning.find(
                                      (p) => p.id === e.fromId,
                                    )?.title ??
                                    e.fromId}
                                </strong>
                                <span className="relationship">
                                  {e.kind.toLowerCase().replaceAll("_", " ")} →
                                </span>
                                <strong>
                                  {workspace.work.work.find(
                                    (w) => w.id === e.toId,
                                  )?.displayKey ?? e.toId}
                                </strong>
                                <small>
                                  {e.state.toLowerCase()} ·{" "}
                                  {e.provenance.source === "JIRA"
                                    ? "Jira link"
                                    : "Explicit planning link"}
                                </small>
                              </li>
                            ))}
                        </ul>
                        <p className="footnote">
                          Project is a container. Planning links, page nesting,
                          releases, and sprints are not native parents.
                        </p>
                      </section>
                    )}
                    <section className="card">
                      <h2>
                        {selectedWork
                          ? workspace.work.work.find(
                              (w) => w.id === selectedWork,
                            )?.displayKey + " · Commitment impact"
                          : "Select work to trace its impact"}
                      </h2>
                      {selectedWork ? (
                        workspace.assessments
                          .filter((a) =>
                            a.paths.some((p) =>
                              p.nodeIds.includes(selectedWork),
                            ),
                          )
                          .map((a) => (
                            <article
                              className="impact-card"
                              key={a.commitmentId}
                            >
                              <button
                                className="text-button title-link"
                                onClick={() => selectCommitment(a.commitmentId)}
                              >
                                {
                                  activeVersion(
                                    workspace.commitments.find(
                                      (c) => c.value.id === a.commitmentId,
                                    )!.value,
                                  )?.title
                                }
                              </button>
                              <Badge state={a.health} />
                              {a.paths
                                .filter((p) => p.nodeIds[0] === selectedWork)
                                .map((p) => (
                                  <p key={p.id} className="path">
                                    {p.nodeIds
                                      .map(
                                        (id) =>
                                          workspace.work.work.find(
                                            (w) => w.id === id,
                                          )?.displayKey ??
                                          (id === a.commitmentId
                                            ? "Commitment"
                                            : id),
                                      )
                                      .join(" → ")}
                                  </p>
                                ))}
                              {a.reasons.map((r) => (
                                <p key={r.code}>{r.explanation}</p>
                              ))}
                              <small title={`Rule ${a.ruleVersion}`}>
                                Coverage {a.coverage.toLowerCase()}
                              </small>
                            </article>
                          ))
                      ) : (
                        <p className="muted">
                          Select a work item to inspect its typed paths and
                          current evidence.
                        </p>
                      )}
                      {selectedWork &&
                        !workspace.assessments.some((a) =>
                          a.paths.some((p) => p.nodeIds.includes(selectedWork)),
                        ) && (
                          <Empty title="No confirmed commitment path returned">
                            This is a bounded trace of visible records, not
                            proof that dependencies are absent.
                          </Empty>
                        )}
                    </section>
                  </div>
                </>
              )}
              {page === "reviews" && (
                <>
                  {heading(
                    "Reviews",
                    "Review the exact change. A review records a person’s decision; applying the change is a separate step that rechecks Jira and execution authority.",
                  )}
                  {(() => {
                    const waiting = workspace.commitments
                      .flatMap((c) => c.value.proposals.map((p) => ({ c, p })))
                      .filter(
                        ({ c, p }) =>
                          isApprover(p) &&
                          !proposalExpired(p) &&
                          !c.value.operations.some(
                            (o) => o.proposalId === p.id,
                          ) &&
                          !c.value.reviews.some(
                            (r) =>
                              r.proposalId === p.id &&
                              r.reviewerAccountId === workspace.principal,
                          ),
                      )
                      .sort((a, b) =>
                        a.p.expiresAt.localeCompare(b.p.expiresAt),
                      );
                    return waiting.length || !coarsePointer ? (
                      <p className="review-shortcuts">
                        {waiting.length > 0 && (
                          <>
                            <b>{waiting.length} waiting for your review.</b>{" "}
                            <button
                              className="text-button"
                              onClick={() =>
                                document
                                  .getElementById(`review-${waiting[0]!.p.id}`)
                                  ?.focus()
                              }
                            >
                              Go to the one expiring first
                            </button>
                          </>
                        )}
                        {!coarsePointer && (
                          <span className="muted">
                            Press J and K to move between reviews.
                          </span>
                        )}
                      </p>
                    ) : null;
                  })()}
                  {workspace.commitments.flatMap((c) =>
                    c.value.proposals.map((p) => ({ c, p })),
                  ).length === 0 && (
                    <Empty title="No recovery proposals yet" level={2}>
                      Open a commitment and compare recovery options to prepare
                      an exact change.
                    </Empty>
                  )}
                  {workspace.commitments
                    .flatMap((c) => c.value.proposals.map((p) => ({ c, p })))
                    .sort((a, b) => b.p.createdAt.localeCompare(a.p.createdAt))
                    .map(({ c, p }) => {
                      const operation = c.value.operations.find(
                          (o) => o.proposalId === p.id,
                        ),
                        createdByMe =
                          p.createdByAccountId === workspace.principal,
                        expired = proposalExpired(p),
                        approval = approvalState(c.value, p),
                        approvers = approversFor(p),
                        approverHere = isApprover(p),
                        agreed = c.value.versions.find(
                          (v) => v.version === p.commitmentVersion,
                        ),
                        owner = activeVersion(
                          c.value,
                        )?.accountableOwnerAccountId,
                        targetWork = workspace.work.work.find(
                          (w) => w.externalId === p.effect.issueId,
                        ),
                        target =
                          targetWork?.displayKey ?? "the linked Jira work";
                      // Latest decision per reviewer on this exact change; mine is summarised separately.
                      const latestReviews = [
                        ...new Map(
                          c.value.reviews
                            .filter(
                              (r) =>
                                r.proposalId === p.id &&
                                r.proposalIntentHash === p.intentHash,
                            )
                            .map((r) => [r.reviewerAccountId, r] as const),
                        ).values(),
                      ];
                      const myReview = latestReviews.find(
                        (r) => r.reviewerAccountId === workspace.principal,
                      );
                      const otherReviews = latestReviews.filter(
                        (r) => r.reviewerAccountId !== workspace.principal,
                      );
                      const dispositionText = (
                        r: (typeof latestReviews)[number],
                      ) =>
                        r.disposition === "APPROVE"
                          ? "approved"
                          : r.disposition === "HOLD"
                            ? "held"
                            : "rejected";
                      const reviewUnavailableReason = operation
                        ? "This proposal already has an attempt recorded. Its result is shown under step 2."
                        : expired
                          ? "This proposal expired. Prepare a new proposal before review."
                          : createdByMe
                            ? "You prepared this proposal. A different designated approver must review it."
                            : undefined;
                      const canApplyHere =
                        workspace.principal === owner || workspace.canAdmin;
                      const applyUnavailableReason = operation
                        ? undefined
                        : expired
                          ? "This proposal expired before it was applied. Prepare a new proposal."
                          : p.effectOrigin !== "USER_AUTHORED"
                            ? undefined
                            : approval === "STOPPED"
                              ? "A reviewer held or rejected this exact change, so it cannot be applied."
                              : approval === "WAITING"
                                ? approverHere
                                  ? "Your review is needed in step 1 first. Approving records your decision; it does not change Jira."
                                  : approvers.length
                                    ? `Waiting for approval from ${approvers.join(" or ")}. The request is in their Promisory inbox; no email is sent. Applying needs an independent review first.`
                                    : "No approver is assigned for this commitment, so it cannot be reviewed yet. An administrator can add an Approver role in Connections."
                                : !canApplyHere
                                  ? `Approved. ${owner ? person(owner) : "The accountable owner"}, the accountable owner, or a site administrator applies it.`
                                  : undefined;
                      const resultCheckUnavailableReason =
                        operation &&
                        operation.context.principalAccountId !==
                          workspace.principal
                          ? "The account that applied this change must check its result. Switch to that Jira account to continue."
                          : undefined;
                      const minutesLeft = Math.round(
                        (Date.parse(p.expiresAt) - Date.parse(workspace.now)) /
                          60_000,
                      );
                      const { blocker, blocking } = blockerFor(c.value.id);
                      const showReviewButtons =
                        !myReview || changingReview === p.id;
                      const drafting =
                        reviewDraft?.proposalId === p.id
                          ? reviewDraft.disposition
                          : undefined;
                      const record = (
                        disposition: "APPROVE" | "HOLD" | "REJECT",
                        note: string,
                      ) =>
                        void action(
                          "review.record",
                          {
                            commitmentId: c.value.id,
                            expectedRevision: c.revision,
                            proposalId: p.id,
                            intentHash: p.intentHash,
                            disposition,
                            note,
                          },
                          "Review recorded. Nothing has changed in Jira yet.",
                          `review-${p.id}`,
                        ).then((ok) => {
                          if (!ok) return;
                          setReviewDraft(undefined);
                          setChangingReview(undefined);
                        });
                      return (
                        <section
                          className="card review-card"
                          key={p.id}
                          id={`review-${p.id}`}
                          tabIndex={-1}
                          aria-labelledby={`review-title-${p.id}`}
                        >
                          <div className="section-heading">
                            <div>
                              <p className="page-context">
                                Jira date change · agreement version{" "}
                                {p.commitmentVersion}
                              </p>
                              <h2 id={`review-title-${p.id}`}>
                                {activeVersion(c.value)?.title}
                              </h2>
                            </div>
                            {operation ? (
                              <Badge state={operation.stage} />
                            ) : expired ? (
                              <Badge state="EXPIRED" />
                            ) : approval === "APPROVED" ? (
                              <Badge state="REVIEW_RECORDED" label="Approved" />
                            ) : approval === "STOPPED" ? (
                              <Badge
                                state="HELD"
                                label={
                                  otherReviews.some(
                                    (r) => r.disposition === "REJECT",
                                  )
                                    ? "Rejected"
                                    : "Held by reviewer"
                                }
                              />
                            ) : (
                              <Badge state="AWAITING_REVIEW" />
                            )}
                          </div>
                          <div className="change-diff">
                            <div>
                              <small>Jira date when prepared</small>
                              <strong>
                                {p.effect.expectedDueDate
                                  ? formatCalendarDate(p.effect.expectedDueDate)
                                  : "No date"}
                              </strong>
                            </div>
                            <span aria-hidden="true">→</span>
                            <div>
                              <small>Proposed Jira date</small>
                              <strong>
                                {formatCalendarDate(p.effect.desiredDueDate)}
                              </strong>
                            </div>
                          </div>
                          <p>
                            Target: {target}. The commitment’s agreed deadline
                            {agreed &&
                              ` (${formatDue(agreed.agreedDueAt, agreed.timeZone)})`}{" "}
                            stays unchanged.
                          </p>
                          <p className="why-change">
                            <b>Why this change:</b>{" "}
                            {createdByMe ? "You" : person(p.createdByAccountId)}{" "}
                            chose “{approachLabels[p.alternative]}”.{" "}
                            {blocker
                              ? `${blocker.displayKey} · ${blocker.title} (${blocker.statusName.toLowerCase()}) blocks the delivery path.`
                              : (blocking?.explanation ??
                                "No blocking rule is active in current evidence.")}
                          </p>
                          {/* A held attempt shows one reason, in the held panel below. */}
                          {p.slip &&
                            operation?.stage !== "HELD" &&
                            operation?.stage !== "BLOCKED" && (
                              <SlipCheck
                                slip={p.slip}
                                target={target}
                                measuredFrom="date when prepared"
                              />
                            )}
                          <p className="muted review-meta">
                            <span>
                              Prepared by{" "}
                              {createdByMe
                                ? "you"
                                : person(p.createdByAccountId)}
                            </span>
                            {operation ? null : expired ? (
                              <span className="expiry">Expired</span>
                            ) : (
                              <span
                                className={`expiry${minutesLeft <= 10 ? " soon" : ""}`}
                              >
                                <StateIcon icon="clock" />
                                Expires{" "}
                                {formatDue(
                                  p.expiresAt,
                                  agreed?.timeZone ?? "UTC",
                                )}{" "}
                                · {formatRelative(p.expiresAt, workspace.now)}
                              </span>
                            )}
                            {!operation && !expired && (
                              <span>
                                If it expires,{" "}
                                {createdByMe
                                  ? "you prepare"
                                  : `${person(p.createdByAccountId)} prepares`}{" "}
                                a new one.
                              </span>
                            )}
                          </p>
                          <div className="review-actions">
                            <div>
                              <h3>1. Independent review</h3>
                              {myReview && !showReviewButtons ? (
                                <div className="decision-summary">
                                  <p>
                                    <StateIcon
                                      icon={
                                        myReview.disposition === "APPROVE"
                                          ? "check"
                                          : "pause"
                                      }
                                    />
                                    <b>
                                      You {dispositionText(myReview)} this
                                      change
                                    </b>{" "}
                                    ·{" "}
                                    {formatDue(
                                      myReview.recordedAt,
                                      agreed?.timeZone ?? "UTC",
                                    )}
                                  </p>
                                  {myReview.disposition !== "APPROVE" &&
                                    myReview.note && (
                                      <p className="review-note">
                                        “{myReview.note}”
                                      </p>
                                    )}
                                  {!operation && !expired && (
                                    <button
                                      className="text-button"
                                      onClick={() => setChangingReview(p.id)}
                                    >
                                      Change decision
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <>
                                  {reviewUnavailableReason ? (
                                    <p id={`review-unavailable-${p.id}`}>
                                      {reviewUnavailableReason}
                                    </p>
                                  ) : (
                                    <p>
                                      Approve this exact change, or hold or
                                      reject it with a reason{" "}
                                      {createdByMe
                                        ? "you"
                                        : person(p.createdByAccountId)}{" "}
                                      will see.
                                    </p>
                                  )}
                                  {drafting ? (
                                    <form
                                      className="review-reason"
                                      onSubmit={(event) => {
                                        event.preventDefault();
                                        const note = textValue(
                                          new FormData(event.currentTarget),
                                          "reviewReason",
                                        );
                                        if (note) record(drafting, note);
                                      }}
                                    >
                                      <FormField
                                        name="reviewReason"
                                        label={
                                          drafting === "HOLD"
                                            ? "Why are you holding this change?"
                                            : "Why are you rejecting this change?"
                                        }
                                        hint="Name what is missing or wrong. The person who prepared it sees this."
                                      >
                                        <textarea
                                          id="reviewReason"
                                          name="reviewReason"
                                          required
                                          maxLength={2000}
                                          autoFocus
                                        />
                                      </FormField>
                                      <div className="button-row">
                                        <button className="primary">
                                          {drafting === "HOLD"
                                            ? "Record hold"
                                            : "Record rejection"}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setReviewDraft(undefined)
                                          }
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    </form>
                                  ) : operation || expired ? null : (
                                    <div className="button-row">
                                      <button
                                        disabled={
                                          createdByMe || !!operation || expired
                                        }
                                        aria-describedby={
                                          reviewUnavailableReason
                                            ? `review-unavailable-${p.id}`
                                            : undefined
                                        }
                                        onClick={() =>
                                          record(
                                            "APPROVE",
                                            "Approved the displayed exact change.",
                                          )
                                        }
                                      >
                                        Approve review
                                      </button>
                                      {(["HOLD", "REJECT"] as const).map(
                                        (disposition) => (
                                          <button
                                            key={disposition}
                                            disabled={
                                              createdByMe ||
                                              !!operation ||
                                              expired
                                            }
                                            aria-describedby={
                                              reviewUnavailableReason
                                                ? `review-unavailable-${p.id}`
                                                : undefined
                                            }
                                            onClick={() =>
                                              setReviewDraft({
                                                proposalId: p.id,
                                                disposition,
                                              })
                                            }
                                          >
                                            {disposition === "HOLD"
                                              ? "Hold"
                                              : "Reject"}
                                          </button>
                                        ),
                                      )}
                                      {changingReview === p.id && (
                                        <button
                                          className="text-button"
                                          onClick={() =>
                                            setChangingReview(undefined)
                                          }
                                        >
                                          Keep my decision
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </>
                              )}
                              {otherReviews.map((r) => (
                                <div className="review-record" key={r.id}>
                                  <p>
                                    {r.disposition === "APPROVE"
                                      ? "Approved"
                                      : r.disposition === "HOLD"
                                        ? "Held"
                                        : "Rejected"}{" "}
                                    by {person(r.reviewerAccountId)} ·{" "}
                                    {formatDue(
                                      r.recordedAt,
                                      agreed?.timeZone ?? "UTC",
                                    )}
                                  </p>
                                  {r.disposition !== "APPROVE" && r.note && (
                                    <p className="review-note">“{r.note}”</p>
                                  )}
                                </div>
                              ))}
                              {scopedError(`review-${p.id}`)}
                            </div>
                            <div>
                              <h3>2. Apply the change</h3>
                              {p.effectOrigin === "ATLASSIAN_ONLY" && (
                                <p>
                                  This Rovo proposal stays inside Atlassian.
                                  Prepare a separate date intent in the
                                  commitment’s recovery form before external
                                  execution.
                                </p>
                              )}
                              {operation?.stage === "HELD" ? (
                                <div className="held-panel" role="status">
                                  <p className="held-title">
                                    <StateIcon icon="pause" />
                                    <b>Held. Nothing changed in Jira.</b>
                                  </p>
                                  <p>{operation.message}</p>
                                  <dl>
                                    {executionUnavailable ? (
                                      <>
                                        <dt>What is missing</dt>
                                        <dd>
                                          Governed execution is not set up for
                                          this installation, so no change can be
                                          authorized.
                                        </dd>
                                        <dt>Who can fix it</dt>
                                        <dd>
                                          A site administrator, in Connections ›
                                          Connection diagnostics.
                                        </dd>
                                      </>
                                    ) : p.slip && !p.slip.withinBudget ? (
                                      <>
                                        <dt>Why it was held</dt>
                                        <dd>
                                          {p.slip.budgetDays === undefined
                                            ? "No slip budget is agreed for this commitment. "
                                            : p.slip.exceedsCommitmentDeadline
                                              ? "The new date is after the promise date, so the change is outside the agreed slip budget. "
                                              : ""}
                                          {p.slip.budgetDays !== undefined &&
                                            `${slipBudgetText(p.slip, target)} `}
                                          Changes outside the budget need an
                                          exception from the person who approves
                                          them in Decionis.
                                        </dd>
                                        <dt>Other options</dt>
                                        <dd>
                                          Repair the blocker, reduce scope, or
                                          renegotiate the promise with its
                                          owner.
                                        </dd>
                                      </>
                                    ) : (
                                      <>
                                        <dt>What is missing</dt>
                                        <dd>
                                          The requirement named above. The
                                          execution policy held this exact
                                          change.
                                        </dd>
                                      </>
                                    )}
                                    <dt>The commitment</dt>
                                    <dd>
                                      <Badge
                                        state={
                                          assessment(c.value.id)?.health ??
                                          "UNKNOWN"
                                        }
                                      />{" "}
                                      Delivery health is unchanged by this
                                      attempt.
                                    </dd>
                                  </dl>
                                  <p className="muted">
                                    After setup, prepare a fresh proposal. This
                                    attempt stays on record and is not retried
                                    automatically.
                                  </p>
                                  {executionUnavailable && (
                                    <button
                                      onClick={() => setPage("connections")}
                                    >
                                      Open Connections
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <p>
                                  {operation?.message ??
                                    `Before anything changes, Promisory rechecks the current Jira value, the Jira permission of the person applying, the independent approval, and execution authority. ${owner ? person(owner) : "The accountable owner"}, the accountable owner, or a site administrator applies it.`}
                                </p>
                              )}
                              {operation &&
                              (operation.stage === "RECONCILING" ||
                                operation.stage === "EXECUTING" ||
                                operation.finalization === "PENDING") ? (
                                <>
                                  {resultCheckUnavailableReason && (
                                    <p id={`result-check-unavailable-${p.id}`}>
                                      {resultCheckUnavailableReason}
                                    </p>
                                  )}
                                  <button
                                    disabled={!!resultCheckUnavailableReason}
                                    aria-describedby={
                                      resultCheckUnavailableReason
                                        ? `result-check-unavailable-${p.id}`
                                        : undefined
                                    }
                                    onClick={() =>
                                      void action(
                                        "action.reconcile",
                                        {
                                          commitmentId: c.value.id,
                                          operationId: operation.id,
                                        },
                                        "Result check finished. Read the operation status below.",
                                        `apply-${p.id}`,
                                      )
                                    }
                                  >
                                    Check operation result
                                  </button>
                                </>
                              ) : operation ? (
                                operation.stage !== "HELD" && (
                                  <p className="muted">
                                    Attempt recorded{" "}
                                    {formatDue(
                                      operation.updatedAt,
                                      agreed?.timeZone ?? "UTC",
                                    )}
                                    .
                                  </p>
                                )
                              ) : confirmApply === p.id &&
                                !applyUnavailableReason ? (
                                <div
                                  className="apply-confirm"
                                  role="group"
                                  aria-labelledby={`apply-confirm-${p.id}`}
                                >
                                  <p id={`apply-confirm-${p.id}`}>
                                    <b>
                                      Change {target} in Jira from{" "}
                                      {p.effect.expectedDueDate
                                        ? formatCalendarDate(
                                            p.effect.expectedDueDate,
                                          )
                                        : "no date"}{" "}
                                      to{" "}
                                      {formatCalendarDate(
                                        p.effect.desiredDueDate,
                                      )}
                                      ?
                                    </b>
                                  </p>
                                  <p>
                                    If the Jira value, your permission, the
                                    approval or execution authority no longer
                                    match, nothing changes and the attempt is
                                    recorded.
                                  </p>
                                  <div className="button-row">
                                    <button
                                      className="primary"
                                      autoFocus
                                      onClick={() =>
                                        void action(
                                          "action.apply",
                                          {
                                            commitmentId: c.value.id,
                                            expectedRevision: c.revision,
                                            proposalId: p.id,
                                            idempotencyKey: `apply-${p.id}`,
                                          },
                                          "The result is recorded below.",
                                          `apply-${p.id}`,
                                        ).then(
                                          (ok) =>
                                            ok && setConfirmApply(undefined),
                                        )
                                      }
                                    >
                                      Confirm and apply
                                    </button>
                                    <button
                                      onClick={() => setConfirmApply(undefined)}
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  {applyUnavailableReason && (
                                    <p id={`apply-unavailable-${p.id}`}>
                                      {applyUnavailableReason}
                                    </p>
                                  )}
                                  <button
                                    className={
                                      applyUnavailableReason ? "" : "primary"
                                    }
                                    disabled={
                                      !!applyUnavailableReason ||
                                      p.effectOrigin !== "USER_AUTHORED"
                                    }
                                    aria-describedby={
                                      applyUnavailableReason
                                        ? `apply-unavailable-${p.id}`
                                        : undefined
                                    }
                                    onClick={() => setConfirmApply(p.id)}
                                  >
                                    Apply reviewed change
                                  </button>
                                </>
                              )}
                              {scopedError(`apply-${p.id}`)}
                              {operation?.finalization === "PENDING" && (
                                <small>
                                  The authority record still needs confirmation.
                                  Check the operation result to continue.
                                </small>
                              )}
                              {operation?.finalization === "RECORDED" && (
                                <small>
                                  {operation.stage === "RECONCILING"
                                    ? "An uncertain result was recorded. Completion is still awaiting verification."
                                    : operation.stage === "SUCCEEDED"
                                      ? "Jira change verified and authority record saved. Commitment health and outcome acceptance are assessed separately."
                                      : "The authority record for this attempt is saved. Read the operation status above."}
                                </small>
                              )}
                            </div>
                          </div>
                          <details>
                            <summary>View exact evidence and intent</summary>
                            <dl>
                              <dt>Intent hash</dt>
                              <dd className="mono">{p.intentHash}</dd>
                              <dt>Jira item updated at</dt>
                              <dd>
                                {Number.isNaN(
                                  Date.parse(p.effect.expectedUpdatedAt),
                                )
                                  ? p.effect.expectedUpdatedAt
                                  : formatDue(
                                      p.effect.expectedUpdatedAt,
                                      agreed?.timeZone ?? displayZone,
                                    )}
                              </dd>
                              <dt>Sources the proposal was checked against</dt>
                              <dd>
                                {p.basis.length}{" "}
                                {p.basis.length === 1
                                  ? "versioned source"
                                  : "versioned sources"}
                              </dd>
                              {operation && (
                                <>
                                  <dt>Authority record</dt>
                                  <dd>
                                    {finalizationLabels[
                                      operation.finalization
                                    ] ?? operation.finalization}
                                  </dd>
                                </>
                              )}
                            </dl>
                          </details>
                        </section>
                      );
                    })}
                  {glossary()}
                </>
              )}
              {page === "evidence" && (
                <>
                  {heading(
                    "Evidence",
                    "Where each fact comes from and when it was last read. Sources, observations and acceptance can each be inspected on their own.",
                  )}
                  <div className="two-columns">
                    <section className="card">
                      <h2>Jira source freshness</h2>
                      {workspace.work.work.map((w) => (
                        <article className="evidence-row" key={w.id}>
                          <div>
                            <b>
                              {w.displayKey} · {w.title}
                            </b>
                            <small>
                              {Number.isNaN(Date.parse(w.source.sourceRevision))
                                ? `Jira version ${w.source.sourceRevision}`
                                : `Updated in Jira ${formatDue(w.source.sourceRevision, displayZone)}`}
                            </small>
                            {client.openIssue && (
                              <button
                                onClick={() =>
                                  void client.openIssue!(w.displayKey).catch(
                                    (e) => setError(String(e)),
                                  )
                                }
                              >
                                Open Jira source
                              </button>
                            )}
                            <small>
                              Read by Promisory{" "}
                              {formatDue(w.source.checkedAt, displayZone)}
                            </small>
                          </div>
                          <Badge
                            state={
                              w.source.verification === "UNVERIFIED"
                                ? "SOURCE_READ"
                                : w.source.verification
                            }
                          />
                        </article>
                      ))}
                    </section>
                    <section className="card">
                      <h2>Teamwork Graph context</h2>
                      <Badge
                        state={
                          client.mode === "EXAMPLE"
                            ? "EXAMPLE"
                            : workspace.graph.coverage
                        }
                      />
                      <p className="muted">
                        Work assigned to you, read from Teamwork Graph. Graph
                        context stays inside Atlassian.
                        {client.mode === "EXAMPLE" &&
                          " These records are illustrative; no Graph request was made."}
                      </p>
                      {workspace.graph.items.map((item) => (
                        <article className="evidence-row" key={item.id}>
                          <div>
                            <b>{item.title}</b>
                            <small>{item.status}</small>
                            <details className="evidence-id">
                              <summary>View evidence</summary>
                              <span className="mono muted">{item.id}</span>
                            </details>
                          </div>
                        </article>
                      ))}
                      {(() => {
                        // In example mode the chip and sentence above already say "illustrative".
                        const notes = workspace.graph.unknowns.filter(
                          (u) =>
                            client.mode !== "EXAMPLE" ||
                            !u.startsWith("Illustrative"),
                        );
                        return notes.length > 0 ? (
                          <ul className="graph-unknowns">
                            {notes.map((u, i) => (
                              <li key={i}>{u}</li>
                            ))}
                          </ul>
                        ) : null;
                      })()}
                    </section>
                  </div>
                  <section className="card">
                    <h2>Outcome verification</h2>
                    {workspace.commitments.map((c) => (
                      <div className="evidence-row" key={c.value.id}>
                        <button
                          className="text-button title-link"
                          onClick={() => selectCommitment(c.value.id)}
                        >
                          {(activeVersion(c.value) ?? c.value.draft)?.title}
                        </button>
                        <Badge state={resultState(c.value) ?? "PENDING"} />
                        <small>
                          {(() => {
                            const o = c.value.outcomes.at(-1);
                            if (!o) return "No qualifying verification yet";
                            const when = formatDue(
                              o.verifiedAt,
                              (activeVersion(c.value) ?? c.value.draft)
                                ?.timeZone ?? "UTC",
                            );
                            return o.timeliness === "LATE"
                              ? `Verified ${when} · late against the original promise`
                              : `Verified ${when} · on time`;
                          })()}
                        </small>
                      </div>
                    ))}
                  </section>
                </>
              )}
              {page === "inbox" && (
                <>
                  {heading(
                    "Inbox",
                    "Findings are grouped by commitment and filtered through your current access.",
                  )}
                  {inboxMeta && (
                    <p className="digest-status" role="status">
                      {inboxMeta.digest.state === "QUIET_HOURS"
                        ? `Quiet hours: digest notifications resume ${new Date(inboxMeta.digest.nextAvailableAt).toLocaleString("en-GB", { timeZone: inboxMeta.digest.timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} (${inboxMeta.digest.timeZone}). The inbox is always available here.`
                        : (() => {
                            const groups = groupNotices(otherNotices).filter(
                              (g) => g.notices.some((n) => !n.seen),
                            ).length;
                            const unread = inboxMeta.digest.unreadCount;
                            return unread === 0
                              ? "Everything here is read."
                              : `${unread} unread ${unread === 1 ? "notice" : "notices"} across ${groups} ${groups === 1 ? "commitment" : "commitments"}. Nothing is sent outside Promisory.`;
                          })()}
                    </p>
                  )}
                  {inboxStatus === "READY" && reviewRequests.length > 0 && (
                    <section
                      className="card waiting-for-you"
                      aria-labelledby="waiting-title"
                    >
                      <h2 id="waiting-title">Waiting for you</h2>
                      <ul className="plain-list">
                        {reviewRequests.map((n) => (
                          <li key={n.id}>
                            <span>
                              <b>
                                Review a Jira date change for{" "}
                                {workspace.commitments
                                  .find((c) => c.value.id === n.commitmentId)
                                  ?.value.versions.at(-1)?.title ??
                                  "a commitment"}
                              </b>
                              <small>
                                {n.proposedDueDate &&
                                  `Proposed date ${formatCalendarDate(n.proposedDueDate)}`}
                                {n.proposedDueDate && n.expiresAt && " · "}
                                {n.expiresAt &&
                                  `expires ${formatRelative(n.expiresAt, workspace.now)}`}
                              </small>
                            </span>
                            <button
                              className="primary"
                              onClick={async () => {
                                if (!n.seen)
                                  await client!
                                    .run("inbox.markRead", {
                                      notificationId: n.id,
                                    })
                                    .catch(() => undefined);
                                setPage("reviews");
                              }}
                            >
                              Open review
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  <section className="card">
                    {inboxStatus === "LOADING" ? (
                      <div role="status">
                        <Empty title="Checking current notices…">
                          Rechecking your source access and saved read markers.
                        </Empty>
                      </div>
                    ) : inboxStatus === "UNAVAILABLE" ? (
                      <Empty title="Inbox unavailable">
                        Refresh evidence to try the current access check again.
                      </Empty>
                    ) : otherNotices.length ? (
                      groupNotices(otherNotices).map((group) => {
                        const unread = group.notices.filter((n) => !n.seen);
                        return (
                          <article
                            className="inbox-item"
                            key={group.commitmentId}
                          >
                            <span className="inbox-state">
                              <Badge state={group.severity} />
                            </span>
                            <div>
                              <button
                                className="text-button title-link"
                                onClick={() =>
                                  selectCommitment(group.commitmentId)
                                }
                              >
                                {workspace.commitments
                                  .find(
                                    (c) => c.value.id === group.commitmentId,
                                  )
                                  ?.value.versions.at(-1)?.title ??
                                  "Commitment unavailable"}
                              </button>
                              <ul className="inbox-reasons">
                                {group.notices.map((n) => (
                                  <li
                                    key={n.id}
                                    className={n.seen ? "seen" : undefined}
                                  >
                                    {n.reason}
                                    {n.kind === "REVIEW_REQUEST" && (
                                      <small>
                                        {" "}
                                        {n.proposedDueDate &&
                                          `Proposed date ${formatCalendarDate(n.proposedDueDate)} · `}
                                        {n.expiresAt &&
                                          `expires ${formatRelative(n.expiresAt, workspace.now)} · `}
                                        <button
                                          className="text-button"
                                          onClick={() => setPage("reviews")}
                                        >
                                          Open review
                                        </button>
                                      </small>
                                    )}
                                    {n.kind === "FINDING" && n.observedAt && (
                                      <small>
                                        {" "}
                                        · confirmed{" "}
                                        {formatDue(n.observedAt, displayZone)}
                                      </small>
                                    )}
                                    {n.kind === "CHANGE" && n.changedAt && (
                                      <small>
                                        {" "}
                                        · observed{" "}
                                        {formatDue(n.changedAt, displayZone)}
                                      </small>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <button
                              disabled={unread.length === 0}
                              onClick={async () => {
                                try {
                                  setError("");
                                  for (const n of unread)
                                    await client!.run("inbox.markRead", {
                                      notificationId: n.id,
                                    });
                                  await load(client);
                                } catch (e) {
                                  setError(
                                    e instanceof Error
                                      ? e.message
                                      : "The notices could not be marked read.",
                                  );
                                }
                              }}
                            >
                              {unread.length === 0
                                ? "Read"
                                : unread.length === 1
                                  ? "Mark read"
                                  : `Mark ${unread.length} read`}
                            </button>
                          </article>
                        );
                      })
                    ) : (
                      <Empty title="No current notices">
                        Refresh evidence to inspect the latest visible findings.
                      </Empty>
                    )}
                  </section>
                  {inboxMeta && (
                    <details className="card notification-settings">
                      <summary>Notification settings</summary>
                      <form
                        onSubmit={async (event) => {
                          event.preventDefault();
                          const data = new FormData(event.currentTarget);
                          await action(
                            "inbox.preferences",
                            {
                              quietStart: Number(data.get("quietStart")),
                              quietEnd: Number(data.get("quietEnd")),
                              timeZone: textValue(data, "quietZone"),
                            },
                            "Quiet hours saved.",
                          );
                        }}
                      >
                        <div className="form-grid three">
                          <FormField
                            name="quietStart"
                            label="Quiet hours start"
                          >
                            <select
                              id="quietStart"
                              name="quietStart"
                              defaultValue={inboxMeta.preferences.quietStart}
                            >
                              {hours.map((h) => (
                                <option key={h} value={h}>
                                  {String(h).padStart(2, "0")}:00
                                </option>
                              ))}
                            </select>
                          </FormField>
                          <FormField name="quietEnd" label="Quiet hours end">
                            <select
                              id="quietEnd"
                              name="quietEnd"
                              defaultValue={inboxMeta.preferences.quietEnd}
                            >
                              {hours.map((h) => (
                                <option key={h} value={h}>
                                  {String(h).padStart(2, "0")}:00
                                </option>
                              ))}
                            </select>
                          </FormField>
                          <FormField
                            name="quietZone"
                            label="Time zone"
                            hint="Start typing a city, for example Europe/Stockholm."
                          >
                            <input
                              id="quietZone"
                              name="quietZone"
                              list="quiet-zones"
                              defaultValue={inboxMeta.preferences.timeZone}
                            />
                            <datalist id="quiet-zones">
                              {timeZoneOptions().map((z) => (
                                <option key={z} value={z} />
                              ))}
                            </datalist>
                          </FormField>
                        </div>
                        <button>Save quiet hours</button>
                      </form>
                    </details>
                  )}
                  <p className="footnote">
                    External sending is not enabled. These notices contain only
                    current authorized findings.
                  </p>
                </>
              )}
              {page === "connections" && (
                <>
                  {heading(
                    "Connections",
                    "Source access is checked for the current user. Unavailable integrations never turn into example data.",
                  )}
                  <div className="two-columns">
                    <section className="card">
                      <h2>Project scope</h2>
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          const data = new FormData(event.currentTarget);
                          const nextDays = Number(
                            textValue(data, "retentionDays"),
                          );
                          const currentDays =
                            workspace.config?.value.retentionDays ?? 180;
                          if (
                            nextDays < currentDays &&
                            retentionConfirm !== nextDays
                          ) {
                            setRetentionConfirm(nextDays);
                            return;
                          }
                          setRetentionConfirm(undefined);
                          void action(
                            "settings.configure",
                            {
                              expectedRevision: workspace.config?.revision ?? 0,
                              projectIds: [
                                textValue(data, "configuredProject"),
                              ],
                              confluenceConnected:
                                data.get("confluence") === "on",
                              retentionDays: Number(
                                textValue(data, "retentionDays"),
                              ),
                            },
                            "Project scope saved.",
                            "scope",
                          );
                        }}
                      >
                        <FormField
                          name="configuredProject"
                          label="Jira project in scope"
                          hint="This saved setting decides which project the app may read. The project picker at the top only switches your view."
                        >
                          <select
                            id="configuredProject"
                            name="configuredProject"
                            defaultValue={projectId}
                          >
                            {workspace.configurationProjects.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.key} · {p.name}
                              </option>
                            ))}
                          </select>
                        </FormField>
                        <label className="check-line">
                          <input
                            name="confluence"
                            type="checkbox"
                            defaultChecked={
                              workspace.config?.value.confluenceConnected
                            }
                          />
                          Connect existing Confluence artifacts
                        </label>
                        <p className="muted">
                          Pages are mapped explicitly. This setting does not
                          publish or move documents.
                        </p>
                        <FormField
                          name="retentionDays"
                          label="Keep closed and fulfilled commitments (days)"
                          hint="Closed, cancelled, superseded and verified commitments are deleted after this period. Active commitments and unresolved governed changes are always kept."
                        >
                          <input
                            id="retentionDays"
                            name="retentionDays"
                            type="number"
                            min="30"
                            max="365"
                            defaultValue={
                              workspace.config?.value.retentionDays ?? 180
                            }
                            onChange={() => setRetentionConfirm(undefined)}
                          />
                        </FormField>
                        {retentionConfirm !== undefined &&
                          (() => {
                            const cutoff =
                              Date.parse(workspace.now) -
                              retentionConfirm * 86_400_000;
                            const affected = workspace.commitments.filter(
                              (c) => {
                                const ended =
                                  c.value.closure?.closedAt ??
                                  (resultState(c.value) === "VERIFIED"
                                    ? latestOutcome(c.value)?.verifiedAt
                                    : undefined);
                                return ended && Date.parse(ended) < cutoff;
                              },
                            ).length;
                            return (
                              <div className="callout attention" role="alert">
                                <b>
                                  Shorten retention to {retentionConfirm} days?
                                </b>
                                <p>
                                  {affected === 0
                                    ? "No visible closed or verified commitment is older than that today."
                                    : `${affected} visible closed or verified ${affected === 1 ? "commitment is" : "commitments are"} older than that and will be deleted at the next cleanup.`}{" "}
                                  Deleted records cannot be restored.
                                </p>
                                <p className="muted">
                                  Select Save project scope again to confirm.
                                </p>
                              </div>
                            );
                          })()}
                        <div className="action-row">
                          <button
                            className="primary"
                            disabled={!workspace.canConfigure}
                          >
                            Save project scope
                          </button>
                          {workspace.canAdmin && projectId && (
                            <button
                              type="button"
                              onClick={async () => {
                                const exported = await client!.run(
                                  "data.export",
                                  { projectId },
                                );
                                const url = URL.createObjectURL(
                                  new Blob(
                                    [JSON.stringify(exported, null, 2)],
                                    {
                                      type: "application/json",
                                    },
                                  ),
                                );
                                const link = document.createElement("a");
                                link.href = url;
                                link.download = `promisory-export-${projectId}.json`;
                                link.click();
                                URL.revokeObjectURL(url);
                                setNotice(
                                  "Export prepared from records you can currently access.",
                                );
                              }}
                            >
                              Export project records (JSON)
                            </button>
                          )}
                        </div>
                        {scopedError("scope")}
                        {!workspace.canAdmin && (
                          <p>
                            A current site administrator must choose the project
                            scope.
                          </p>
                        )}
                      </form>
                    </section>
                    <section className="card">
                      <div className="section-heading">
                        <h2>Connection diagnostics</h2>
                        <button
                          disabled={loading || checkingConnections}
                          onClick={() => void checkConnections()}
                        >
                          {checkingConnections
                            ? "Checking connections…"
                            : "Check connections"}
                        </button>
                      </div>
                      <p className="muted">
                        Checks access for your current account. This does not
                        authorize or apply a Jira change.
                      </p>
                      {connectionChecks && (
                        <p className="muted" role="status">
                          Last checked{" "}
                          {new Date(
                            connectionChecks.checkedAt,
                          ).toLocaleTimeString()}
                          . Results reset when the workspace refreshes.
                        </p>
                      )}
                      {(
                        connectionChecks?.capabilities ?? workspace.capabilities
                      ).map((c, i) => (
                        <div className="capability" key={`${c.key}-${i}`}>
                          <div>
                            <b>{c.key}</b>
                            <p>{c.detail}</p>
                          </div>
                          <Badge state={c.state} />
                        </div>
                      ))}
                    </section>
                  </div>
                  {workspace.project && (
                    <section className="card">
                      <div className="section-heading">
                        <h2>Explicit roles</h2>
                        <button onClick={() => setForm("role")}>
                          Add a role
                        </button>
                      </div>
                      <div
                        className="table-scroll"
                        tabIndex={0}
                        role="region"
                        aria-label="Explicit roles"
                      >
                        <table>
                          <thead>
                            <tr>
                              <th>Person</th>
                              <th>Role</th>
                              <th>Scope</th>
                              <th>Provenance</th>
                            </tr>
                          </thead>
                          <tbody>
                            {workspace.projectState?.value.bindings.map((b) => (
                              <tr key={b.id}>
                                <td>{person(b.accountId)}</td>
                                <td>{roleLabels[b.role] ?? b.role}</td>
                                <td>
                                  {b.scopeType === "PROJECT" &&
                                  b.scopeId === workspace.project?.id
                                    ? `Project · ${workspace.project.name}`
                                    : b.scopeType === "COMMITMENT"
                                      ? `Commitment · ${(() => {
                                          const c = workspace.commitments.find(
                                            (x) => x.value.id === b.scopeId,
                                          )?.value;
                                          return c
                                            ? ((activeVersion(c) ?? c.draft)
                                                ?.title ?? shortId(b.scopeId))
                                            : shortId(b.scopeId);
                                        })()}`
                                      : `${b.scopeType.charAt(0)}${b.scopeType.slice(1).toLowerCase()} · ${shortId(b.scopeId)}`}
                                </td>
                                <td>
                                  {provenanceLabels[b.provenance] ??
                                    b.provenance
                                      .toLowerCase()
                                      .replaceAll("_", " ")}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="footnote">
                        Roles are not inferred from titles, authorship, or
                        activity. Each active agreement has one accepted
                        accountable owner.
                      </p>
                    </section>
                  )}
                  <section className="card">
                    <h2>Discovered work types</h2>
                    <ul className="type-list">
                      {workspace.work.workTypes.map((type, i) => (
                        <li key={`${type.id}-${i}`}>
                          <b>{type.name}</b>{" "}
                          <small>
                            {type.hierarchyLevel < 0
                              ? "Subtask level"
                              : type.hierarchyLevel === 0
                                ? "Standard level · a peer of the other standard types"
                                : type.hierarchyLevel === 1
                                  ? "Epic level"
                                  : `Above epics (configured level ${type.hierarchyLevel})`}
                          </small>
                        </li>
                      ))}
                    </ul>
                    <p className="muted">
                      Higher work levels appear only when Jira reports them.
                      This app never edits your site-wide hierarchy.
                    </p>
                  </section>
                  {workspace.installationBinding && (
                    <details className="card">
                      <summary>Execution setup identifiers</summary>
                      <p>
                        These read-only identifiers come from this authenticated
                        installation. Use them to bind its execution service.
                        They do not grant authority or change source access.
                      </p>
                      <dl className="installation-binding">
                        {Object.entries(workspace.installationBinding).map(
                          ([key, value]) => (
                            <div key={key}>
                              <dt>{key}</dt>
                              <dd>
                                <code>{value}</code>
                              </dd>
                            </div>
                          ),
                        )}
                      </dl>
                    </details>
                  )}
                  <details className="card">
                    <summary>Installation and data lifecycle</summary>
                    <p>
                      Source content is fetched under the current user.
                      Retention and remote cleanup need installed-tenant release
                      verification before production distribution.
                    </p>
                    {workspace.config?.value.enabled &&
                      (confirmDisconnect ? (
                        <div className="callout attention" role="alert">
                          <b>Disconnect the configured scope?</b>
                          <p>
                            Promisory stops reading Jira and Confluence and
                            disables every action until an administrator chooses
                            a project again. Disconnecting does not delete saved
                            commitments or their history.
                          </p>
                          <div className="button-row">
                            <button
                              className="quiet-danger"
                              onClick={() =>
                                void action(
                                  "settings.disconnect",
                                  {
                                    expectedRevision:
                                      workspace.config!.revision,
                                  },
                                  "Disconnected. App reads and actions are disabled until a project is reconnected.",
                                ).then(() => setConfirmDisconnect(false))
                              }
                            >
                              Disconnect
                            </button>
                            <button
                              autoFocus
                              onClick={() => setConfirmDisconnect(false)}
                            >
                              Keep connected
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button onClick={() => setConfirmDisconnect(true)}>
                          Disconnect configured scope
                        </button>
                      ))}
                  </details>
                </>
              )}
            </>
          )}
          {!!workspace.unknowns.filter((u) => !u.startsWith("Illustrative"))
            .length && (
            <details className="coverage-note">
              <summary>Context and coverage notes</summary>
              <ul>
                {workspace.unknowns
                  .filter((u) => !u.startsWith("Illustrative"))
                  .map((u, i) => (
                    <li key={i}>{u}</li>
                  ))}
              </ul>
            </details>
          )}
        </main>
        <footer className="workspace-footer">
          <span>
            {workspace.project
              ? `${workspace.project.name} · ${workspace.project.key}`
              : "No project selected"}{" "}
            · times shown in {displayZone}
          </span>
          <span>
            {client.mode === "EXAMPLE"
              ? "Example mode · No external actions"
              : "Current-user Forge workspace"}
          </span>
        </footer>
      </div>
      {form === "commitment" && (
        <CommitmentForm
          workspace={workspace}
          record={revisionMode ? current : undefined}
          onClose={closeForm}
          onSave={async (draft) => {
            if (revisionMode && current)
              await command(
                "commitment.proposeRevision",
                {
                  commitmentId: current.value.id,
                  expectedRevision: current.revision,
                  draft,
                },
                "Revision saved for owner acceptance.",
              );
            else {
              const record = await command<Stored<CommitmentRecord>>(
                "commitment.createDraft",
                draft,
                "Draft saved. Owner acceptance is still required.",
              );
              setSelected(record.value.id);
            }
          }}
        />
      )}
      {form === "recovery" &&
        current &&
        active &&
        (() => {
          const { blocking, blocker } = blockerFor(current.value.id);
          const diag = assessment(current.value.id);
          const blockerKey = blocker?.displayKey ?? "the blocker";
          const linked = workspace.work.work.filter((w) =>
            active.supportingWorkIds.includes(w.id),
          );
          const target =
            linked.find((w) => w.externalId === recoveryIssue) ?? linked[0];
          const promise = formatDue(active.agreedDueAt, active.timeZone);
          const validDate = /^\d{4}-\d{2}-\d{2}$/.test(recoveryDate);
          // Caught while choosing, not after submitting: the same date changes nothing.
          const sameDate =
            validDate && !!target && target.targetDate === recoveryDate;
          const dateError = sameDate
            ? `Choose a date different from ${target!.displayKey}'s current Jira date (${formatCalendarDate(target!.targetDate)}).`
            : undefined;
          let slip: SlipAssessment | undefined;
          if (target && validDate && !sameDate)
            try {
              slip = assessSlip(
                active,
                target.targetDate ?? null,
                recoveryDate,
                slipBaselineFor(
                  current.value,
                  active,
                  target,
                  target.targetDate ?? null,
                ),
              );
            } catch {
              slip = undefined;
            }
          const revise = () => {
            setRevisionMode(true);
            setForm("commitment");
          };
          return (
            <CommandForm
              title="Compare recovery options"
              button="Prepare exact proposal"
              blockedReason={
                sameDate ? "Choose a different date to continue." : undefined
              }
              onClose={closeForm}
              onSubmit={async (data) => {
                await command(
                  "proposal.prepare",
                  {
                    commitmentId: current.value.id,
                    expectedRevision: current.revision,
                    issueId: textValue(data, "issue"),
                    desiredDueDate: textValue(data, "newdate"),
                    alternative: textValue(data, "alternative"),
                  },
                  "Proposal prepared. It is waiting for an independent review; the overview and Reviews show where it stands.",
                );
              }}
            >
              <div className="recovery-context">
                <Badge state={diag?.health ?? "UNKNOWN"} />
                <p>
                  <b>{active.title}</b> · promise {promise}
                </p>
                <p>
                  {blocker
                    ? `${blocker.displayKey} · ${blocker.title} (${blocker.statusName.toLowerCase()}) blocks the delivery path.`
                    : (blocking?.explanation ??
                      "No blocking rule is active in current evidence.")}
                </p>
              </div>
              <fieldset className="option-cards">
                <legend>Recovery approach</legend>
                <p className="muted">
                  Your choice is recorded with the proposal, so the reviewer
                  sees your reasoning. Each one prepares the Jira date change
                  below; a smaller outcome or a new promise date is a separate
                  agreement revision the owner accepts.
                </p>
                {(
                  [
                    [
                      "REPAIR",
                      "Repair the blocker",
                      `Fix ${blockerKey}, then move a linked work date to match. The promise stays as agreed.`,
                    ],
                    [
                      "REDUCE_SCOPE",
                      "Reduce scope",
                      "Move a linked work date now and agree a smaller outcome with the owner.",
                    ],
                    [
                      "RENEGOTIATE",
                      "Renegotiate",
                      "Agree a new promise date with the owner. The original deadline and any breach stay on record.",
                    ],
                  ] as const
                ).map(([value, title, text]) => (
                  <label key={value} className="option-card">
                    <input
                      type="radio"
                      name="alternative"
                      value={value}
                      checked={recoveryApproach === value}
                      onChange={() => setRecoveryApproach(value)}
                    />
                    <b>{title}</b>
                    <span>{text}</span>
                  </label>
                ))}
                {recoveryApproach !== "REPAIR" && (
                  <p className="approach-next">
                    {recoveryApproach === "RENEGOTIATE"
                      ? "Ready to agree the new promise date now?"
                      : "Ready to describe the smaller outcome now?"}{" "}
                    <button
                      type="button"
                      className="text-button"
                      onClick={revise}
                    >
                      Propose revision instead
                    </button>
                  </p>
                )}
              </fieldset>
              <FormField
                name="issue"
                label="Linked work to change"
                hint={
                  blocker && !active.supportingWorkIds.includes(blocker.id)
                    ? `Only work linked to this commitment can be changed here. ${blocker.displayKey} is on the path but not linked; add it with Propose revision to include it.`
                    : "Only work linked to this commitment can be changed here."
                }
              >
                <select
                  id="issue"
                  name="issue"
                  onChange={(e) => setRecoveryIssue(e.target.value)}
                >
                  {linked.map((w) => (
                    <option key={w.id} value={w.externalId}>
                      {w.displayKey} · {w.title} · current{" "}
                      {formatCalendarDate(w.targetDate)}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField
                name="newdate"
                label="Proposed Jira due date"
                error={dateError}
              >
                <input
                  id="newdate"
                  name="newdate"
                  type="date"
                  required
                  value={recoveryDate}
                  onChange={(e) => setRecoveryDate(e.target.value)}
                />
              </FormField>
              {slip && target ? (
                <SlipCheck
                  slip={slip}
                  target={target.displayKey}
                  measuredFrom="current date"
                  promise={promise}
                  noDate={target.targetDate === null}
                  preview
                />
              ) : (
                !sameDate && (
                  <p className="callout" aria-live="polite">
                    Pick a date to check it against the promise ({promise}) and
                    any agreed slip budget. Only the Jira date changes; the
                    commitment deadline stays as agreed.
                  </p>
                )
              )}
            </CommandForm>
          );
        })()}
      {form === "close" && current && active && (
        <CommandForm
          title="Close this commitment"
          button="Record closure"
          onClose={closeForm}
          onSubmit={(data) => {
            const successor = textValue(data, "successor");
            return command(
              successor ? "commitment.supersede" : "commitment.cancel",
              {
                commitmentId: current.value.id,
                expectedRevision: current.revision,
                reason: textValue(data, "reason"),
                ...(successor ? { successorCommitmentId: successor } : {}),
              },
              successor
                ? "Commitment superseded. Its history is retained."
                : "Commitment cancelled. Its history is retained.",
            ).then(() => {});
          }}
        >
          <FormField
            name="successor"
            label="Replaced by"
            hint="Choose a successor to record a supersession, or leave empty to cancel."
          >
            <select name="successor" id="successor" defaultValue="">
              <option value="">No successor: cancel this commitment</option>
              {workspace.commitments
                .filter(
                  (c) =>
                    c.value.id !== current.value.id &&
                    !c.value.closure &&
                    activeVersion(c.value),
                )
                .map((c) => (
                  <option key={c.value.id} value={c.value.id}>
                    {activeVersion(c.value)!.title}
                  </option>
                ))}
            </select>
          </FormField>
          <FormField
            name="reason"
            label="Reason"
            hint="Explain why the promise no longer applies. Beneficiaries may see this reason."
          >
            <textarea name="reason" id="reason" required maxLength={4000} />
          </FormField>
          <p>
            Closing keeps every agreement version, the original deadline and any
            breach already recorded. It does not change Jira work.
          </p>
        </CommandForm>
      )}
      {form === "transfer" && current && (
        <CommandForm
          title="Propose an owner transfer"
          onClose={closeForm}
          button="Request incoming acceptance"
          onSubmit={(data) =>
            command(
              "commitment.transferOwner",
              {
                commitmentId: current.value.id,
                expectedRevision: current.revision,
                incomingOwnerAccountId: textValue(data, "incoming"),
              },
              "Transfer proposed. The current owner remains accountable.",
            ).then(() => {})
          }
        >
          <FormField name="incoming" label="Incoming accountable owner">
            <select name="incoming" id="incoming">
              {workspace.people
                .filter(
                  (p) => p.accountId !== agreement?.accountableOwnerAccountId,
                )
                .map((p) => (
                  <option key={p.accountId} value={p.accountId}>
                    {personLabel(p, workspace.principal)}
                  </option>
                ))}
            </select>
          </FormField>
          <p>
            The transfer takes effect only when the incoming owner accepts it.
          </p>
        </CommandForm>
      )}
      {form === "verify" && current && active && (
        <CommandForm
          title="Verify the agreed outcome"
          button="Record verification"
          onClose={closeForm}
          onSubmit={(data) =>
            command(
              "outcome.verify",
              {
                commitmentId: current.value.id,
                expectedRevision: current.revision,
                attestedConditionIds: data.getAll("attested").map(String),
                revokedConditionIds: data.getAll("revoked").map(String),
                evidenceNote: textValue(data, "evidenceNote"),
              },
              "Acceptance evidence checked. Read the recorded outcome and timeliness.",
            ).then(() => {})
          }
        >
          <p>
            Accept only the conditions you can verify. Automated conditions are
            refetched from their exact agreed sources.
          </p>
          {active.acceptance.map((c) => (
            <label className="check-line" key={c.id}>
              <input
                type="checkbox"
                name="attested"
                value={c.id}
                disabled={c.designatedVerifierAccountId !== workspace.principal}
              />
              <span>
                {c.description}
                <small>
                  Designated verifier: {person(c.designatedVerifierAccountId)}
                </small>
              </span>
            </label>
          ))}
          {active.acceptance
            .filter(
              (c) => c.designatedVerifierAccountId === workspace.principal,
            )
            .map((c) => (
              <label className="check-line" key={`revoke-${c.id}`}>
                <input type="checkbox" name="revoked" value={c.id} />
                <span>Revoke earlier acceptance: {c.description}</span>
              </label>
            ))}
          <FormField name="evidenceNote" label="Evidence for your acceptance">
            <textarea
              id="evidenceNote"
              name="evidenceNote"
              maxLength={4000}
              placeholder="Describe the qualifying evidence you checked."
            />
          </FormField>
          <p className="footnote">
            A release does not by itself establish adoption. Late outcomes
            remain late against the original promise.
          </p>
        </CommandForm>
      )}
      {(form === "planning" ||
        form === "artifact" ||
        form === "requirement" ||
        form === "role" ||
        form === "gate") &&
        workspace.projectState && (
          <MappingForm
            type={form}
            workspace={workspace}
            onClose={() => setForm(null)}
            command={command}
          />
        )}
    </div>
  );
}

function MappingForm({
  type,
  workspace,
  onClose,
  command,
}: {
  type: "planning" | "artifact" | "requirement" | "role" | "gate";
  workspace: Workspace;
  onClose: () => void;
  command: (
    name: CommandName,
    input: unknown,
    message?: string,
  ) => Promise<unknown>;
}) {
  const state = workspace.projectState!,
    projectId = workspace.project!.id;
  const titles = {
    planning: "Add planning context",
    artifact: "Map an existing Confluence page",
    requirement: "Confirm a requirement mapping",
    role: "Confirm a scoped role",
    gate: "Prepare release readiness",
  };
  const owner = (
    <FormField name="mappingOwner" label="Accountable person">
      <select
        id="mappingOwner"
        name="mappingOwner"
        defaultValue={workspace.principal}
      >
        {workspace.people.map((p) => (
          <option key={p.accountId} value={p.accountId}>
            {personLabel(p, workspace.principal)}
          </option>
        ))}
      </select>
    </FormField>
  );
  return (
    <CommandForm
      title={titles[type]}
      onClose={onClose}
      button="Confirm mapping"
      onSubmit={async (data) => {
        const base = { projectId, expectedRevision: state.revision };
        if (type === "planning")
          await command(
            "planning.create",
            {
              ...base,
              kind: textValue(data, "kind"),
              title: textValue(data, "mappingTitle"),
              ownerAccountId: textValue(data, "mappingOwner"),
            },
            "Explicit planning context added. Native hierarchy is unchanged.",
          );
        if (type === "artifact")
          await command(
            "lifecycle.mapArtifact",
            {
              ...base,
              pageId: textValue(data, "pageId"),
              expectedSourceRevision: textValue(data, "sourceRevision"),
              artifactRole: textValue(data, "artifactRole"),
              phase: textValue(data, "mappedPhase"),
              ownerAccountId: textValue(data, "mappingOwner"),
            },
            "Existing page mapped against its current source revision.",
          );
        if (type === "requirement")
          await command(
            "requirement.linkWork",
            {
              ...base,
              ...(textValue(data, "requirementId")
                ? { requirementId: textValue(data, "requirementId") }
                : {}),
              artifactId: textValue(data, "artifactId"),
              expectedSourceRevision: textValue(data, "sourceRevision"),
              sectionReference: textValue(data, "anchor"),
              description: textValue(data, "mappingTitle"),
              workIds: data.getAll("mappedWork").map(String),
              acceptanceConditionIds: [],
            },
            "Requirement mapping confirmed for the exact source revision.",
          );
        if (type === "role")
          await command(
            "roles.bind",
            {
              ...base,
              accountId: textValue(data, "mappingOwner"),
              role: textValue(data, "role"),
              scopeType: "PROJECT",
              scopeId: projectId,
            },
            "Explicit project role recorded.",
          );
        if (type === "gate")
          await command(
            "lifecycle.createGate",
            {
              ...base,
              ...(textValue(data, "existingGate")
                ? { gateId: textValue(data, "existingGate") }
                : {}),
              title: textValue(data, "mappingTitle"),
              artifactIds: data.getAll("artifact").map(String),
              requirementIds: data.getAll("requirement").map(String),
              reviewerBindingIds: data.getAll("binding").map(String),
              conditions: [
                {
                  id: "release-version",
                  version: 1,
                  description: "The agreed Jira release version is released.",
                  predicate: "QUALIFYING_RELEASE",
                  required: true,
                  sourceIds: [textValue(data, "releaseId")],
                },
              ],
            },
            "Versioned release-readiness gate prepared.",
          );
      }}
    >
      {(type === "planning" || type === "requirement" || type === "gate") && (
        <FormField
          name="mappingTitle"
          label={type === "requirement" ? "Requirement description" : "Title"}
        >
          <input
            id="mappingTitle"
            name="mappingTitle"
            maxLength={240}
            required
          />
        </FormField>
      )}
      {type === "planning" && (
        <>
          <FormField name="kind" label="Planning kind">
            <select id="kind" name="kind">
              <option value="OBJECTIVE">Product objective</option>
              <option value="INITIATIVE">Initiative</option>
              <option value="PRODUCT">Product</option>
              <option value="PROGRAM">Program planning context</option>
            </select>
          </FormField>
          {owner}
          <p className="callout">
            This creates a Promisory planning record. It does not add a native
            Jira hierarchy level.
          </p>
        </>
      )}
      {type === "artifact" && (
        <>
          <FormField name="pageId" label="Confluence page ID">
            <input
              id="pageId"
              name="pageId"
              inputMode="numeric"
              pattern="[0-9]+"
              required
            />
          </FormField>
          <FormField name="sourceRevision" label="Current page revision">
            <input
              id="sourceRevision"
              name="sourceRevision"
              inputMode="numeric"
              required
            />
          </FormField>
          <FormField name="artifactRole" label="Artifact role">
            <select id="artifactRole" name="artifactRole">
              {[
                "STRATEGY",
                "RESEARCH",
                "INITIATIVE_CHARTER",
                "PRD",
                "DESIGN_DECISION",
                "DELIVERY_PLAN",
                "READINESS",
                "LAUNCH",
                "RUNBOOK",
                "OUTCOME_REVIEW",
                "RETROSPECTIVE",
                "RETIREMENT_PLAN",
              ].map((r) => (
                <option value={r} key={r}>
                  {r.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </FormField>
          <FormField name="mappedPhase" label="Lifecycle phase">
            <select id="mappedPhase" name="mappedPhase">
              {phases.map((p) => (
                <option key={p} value={p}>
                  {phaseLabels[p]}
                </option>
              ))}
            </select>
          </FormField>
          {owner}
        </>
      )}
      {type === "requirement" && (
        <>
          <FormField
            name="requirementId"
            label="Requirement to remap (optional)"
          >
            <select id="requirementId" name="requirementId">
              <option value="">Create a new stable reference</option>
              {state.value.requirements.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.id}
                </option>
              ))}
            </select>
          </FormField>
          <FormField name="artifactId" label="Source artifact">
            <select id="artifactId" name="artifactId">
              {state.value.artifacts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </FormField>
          <FormField name="sourceRevision" label="Current source revision">
            <input id="sourceRevision" name="sourceRevision" required />
          </FormField>
          <FormField
            name="anchor"
            label="Unique section reference"
            hint="The exact anchor must occur once in the source storage representation."
          >
            <input id="anchor" name="anchor" required />
          </FormField>
          <fieldset>
            <legend>Confirmed work links</legend>
            {workspace.work.work.map((w) => (
              <label className="check-line" key={w.id}>
                <input type="checkbox" name="mappedWork" value={w.id} />
                {w.displayKey} · {w.title}
              </label>
            ))}
          </fieldset>
        </>
      )}
      {type === "role" && (
        <>
          {owner}
          <FormField name="role" label="Scoped role">
            <select id="role" name="role">
              <option value="APPROVER">Designated approver</option>
              <option value="VERIFIER">Outcome verifier</option>
              <option value="RELEASE_OWNER">Release owner</option>
              <option value="CONTRIBUTOR">Contributor</option>
              <option value="OBSERVER">Observer</option>
            </select>
          </FormField>
          <p>
            A current project administrator confirms this binding. A title does
            not confer authority.
          </p>
        </>
      )}
      {type === "gate" && (
        <>
          <FormField name="existingGate" label="Gate version">
            <select id="existingGate" name="existingGate">
              <option value="">Create a new gate</option>
              {state.value.gates.map((g) => (
                <option key={g.id} value={g.id}>
                  Revise {g.title} (currently v{g.version})
                </option>
              ))}
            </select>
          </FormField>
          <fieldset>
            <legend>Required artifacts</legend>
            {state.value.artifacts.map((a) => (
              <label className="check-line" key={a.id}>
                <input type="checkbox" name="artifact" value={a.id} />
                {a.title}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Required mappings</legend>
            {state.value.requirements.map((r) => (
              <label className="check-line" key={r.id}>
                <input type="checkbox" name="requirement" value={r.id} />
                {r.id} · {r.description}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Designated reviewer bindings</legend>
            {state.value.bindings
              .filter((b) => ["APPROVER", "RELEASE_OWNER"].includes(b.role))
              .map((b) => (
                <label className="check-line" key={b.id}>
                  <input type="checkbox" name="binding" value={b.id} />
                  {
                    workspace.people.find((p) => p.accountId === b.accountId)
                      ?.displayName
                  }{" "}
                  · {b.role}
                </label>
              ))}
          </fieldset>
          <FormField name="releaseId" label="Jira release version ID">
            <input
              name="releaseId"
              id="releaseId"
              inputMode="numeric"
              pattern="[0-9]+"
              required
            />
          </FormField>
          <p>
            Gate acceptance evaluates this release condition and exact source
            versions. It cannot grant execution authority.
          </p>
        </>
      )}
    </CommandForm>
  );
}

function LedgerCell({
  label,
  value,
  empty,
  note,
  tone,
}: {
  label: string;
  value: string | undefined;
  empty: string;
  note: string;
  tone?: "danger" | "success";
}) {
  return (
    <div>
      <small>{label}</small>
      {value ? (
        <strong className={tone ? `text-${tone}` : undefined}>{value}</strong>
      ) : (
        <strong className="empty">{empty}</strong>
      )}
      {note && <small>{note}</small>}
    </div>
  );
}

const hours = Array.from({ length: 24 }, (_, h) => h);
function timeZoneOptions(): string[] {
  const supported = (
    Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
  ).supportedValuesOf?.("timeZone");
  return supported?.length
    ? ["UTC", ...supported]
    : ["UTC", "Europe/Stockholm", "Europe/London", "America/New_York"];
}
const severityRank: Record<string, number> = {
  BREACHED: 0,
  AT_RISK: 1,
  WATCH: 2,
  AWAITING_REVIEW: 3,
  UNKNOWN: 3,
  ON_TRACK: 4,
};
/** One inbox entry per commitment; repeated findings become its reasons. */
function groupNotices<
  T extends { commitmentId: string; severity: string; seen: boolean },
>(notices: T[]) {
  const groups = new Map<string, T[]>();
  for (const n of notices)
    groups.set(n.commitmentId, [...(groups.get(n.commitmentId) ?? []), n]);
  return [...groups.entries()]
    .map(([commitmentId, items]) => ({
      commitmentId,
      notices: items,
      severity: items
        .map((n) => n.severity)
        .sort((a, b) => (severityRank[a] ?? 9) - (severityRank[b] ?? 9))[0]!,
    }))
    .sort(
      (a, b) =>
        (severityRank[a.severity] ?? 9) - (severityRank[b.severity] ?? 9),
    );
}

/** Depth-first order of the visible native hierarchy; items whose parent is not visible start a branch. */
function treeOrder(work: WorkNode[]) {
  const ids = new Set(work.map((w) => w.id));
  const children = new Map<string, WorkNode[]>();
  const roots: WorkNode[] = [];
  for (const w of work)
    if (w.parentId && ids.has(w.parentId))
      children.set(w.parentId, [...(children.get(w.parentId) ?? []), w]);
    else roots.push(w);
  const sort = (list: WorkNode[]) =>
    [...list].sort(
      (a, b) =>
        b.hierarchyLevel - a.hierarchyLevel ||
        a.displayKey.localeCompare(b.displayKey, undefined, { numeric: true }),
    );
  const out: Array<{ node: WorkNode; depth: number }> = [];
  const visit = (node: WorkNode, depth: number, seen: Set<string>) => {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    out.push({ node, depth });
    for (const child of sort(children.get(node.id) ?? []))
      visit(child, depth + 1, seen);
  };
  const seen = new Set<string>();
  for (const root of sort(roots)) visit(root, 0, seen);
  return out;
}

/** A short, specific reason for incomplete context instead of a repeated label. */
function coverageReason(
  diagnostic:
    | { reasons: Array<{ code: string }>; traversalTruncated: boolean }
    | undefined,
  supportingWork: number,
) {
  if (!diagnostic) return "Not assessed yet";
  const codes = new Set(diagnostic.reasons.map((r) => r.code));
  if (codes.has("INCOMPLETE_SCOPE")) return "Some sources could not be checked";
  if (codes.has("STALE_EVIDENCE")) return "Evidence needs a refresh";
  if (diagnostic.traversalTruncated) return "Trace limit reached";
  if (supportingWork === 0) return "No supporting work linked";
  if (codes.has("OUTCOME_UNMEASURED")) return "Outcome not yet measured";
  return "Some context is unavailable";
}
