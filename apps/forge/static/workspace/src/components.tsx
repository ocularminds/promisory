import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  phaseLabels,
  type DeliveryHealth,
  type LifecycleGate,
} from "@promisory/contracts";

export function personLabel(
  person: { accountId: string; displayName: string },
  principal: string,
) {
  return `${person.displayName}${person.accountId === principal ? " (you)" : ""}`;
}

const statusLabels: Record<string, string> = {
  ON_TRACK: "On track",
  WATCH: "Watch",
  AT_RISK: "At risk",
  BREACHED: "Deadline missed",
  UNKNOWN: "Context incomplete",
  VERIFIED: "Outcome verified",
  PENDING: "Not yet verified",
  REGRESSED: "Regression review",
  HELD: "Held",
  BLOCKED: "Blocked",
  RECONCILING: "Checking result",
  SUCCEEDED: "Change verified",
  EXECUTING: "Checking authority",
  FAILED: "Failed",
  READY_FOR_REVIEW: "Ready for review",
  AWAITING_REVIEW: "Awaiting review",
  REVIEW_RECORDED: "Review recorded",
  EXPIRED: "Expired",
  ACCEPTED: "Gate accepted",
  SUPERSEDED: "Source changed",
  COMMITMENT_CANCELLED: "Cancelled",
  COMMITMENT_SUPERSEDED: "Superseded",
  NOT_READY: "Not ready",
  NOT_APPLICABLE: "Not applicable",
  CURRENT: "Current",
  STALE: "Source changed",
  COMPLETE: "Coverage complete",
  SOURCE_READ: "Source read",
  INCOMPLETE: "Context incomplete",
  UNAVAILABLE: "Unavailable",
  UNVERIFIED: "Not verified",
  AVAILABLE: "Available",
  ASSESSMENT_ONLY: "Assessment only",
  EXAMPLE: "Example · not live",
};
type Tone = "success" | "danger" | "warning" | "unknown" | "info";
type Icon =
  | "check"
  | "verified"
  | "clock"
  | "alert"
  | "alertFilled"
  | "pause"
  | "progress"
  | "partial"
  | "changed"
  | "gate"
  | "review"
  | "read"
  | "closed"
  | "empty"
  | "overview"
  | "lifecycle"
  | "workmap"
  | "mine"
  | "reviews"
  | "evidence"
  | "inbox"
  | "connections"
  | "menu";
/** Each state's tone and icon follow the brand state table, so states never share a look by accident. */
const stateLook: Record<string, [Tone, Icon]> = {
  ON_TRACK: ["success", "check"],
  WATCH: ["warning", "clock"],
  AT_RISK: ["danger", "alert"],
  BREACHED: ["danger", "alertFilled"],
  UNKNOWN: ["unknown", "partial"],
  VERIFIED: ["success", "verified"],
  PENDING: ["unknown", "partial"],
  REGRESSED: ["danger", "alert"],
  HELD: ["warning", "pause"],
  BLOCKED: ["danger", "alert"],
  RECONCILING: ["unknown", "progress"],
  SUCCEEDED: ["success", "verified"],
  EXECUTING: ["unknown", "progress"],
  FAILED: ["danger", "alert"],
  READY_FOR_REVIEW: ["info", "gate"],
  NOT_READY: ["danger", "gate"],
  ACCEPTED: ["success", "gate"],
  AWAITING_REVIEW: ["info", "review"],
  REVIEW_RECORDED: ["info", "review"],
  EXPIRED: ["warning", "clock"],
  SUPERSEDED: ["warning", "changed"],
  STALE: ["warning", "changed"],
  COMMITMENT_CANCELLED: ["unknown", "closed"],
  COMMITMENT_SUPERSEDED: ["unknown", "changed"],
  NOT_APPLICABLE: ["unknown", "partial"],
  CURRENT: ["success", "check"],
  COMPLETE: ["success", "check"],
  SOURCE_READ: ["unknown", "read"],
  INCOMPLETE: ["unknown", "partial"],
  UNAVAILABLE: ["unknown", "partial"],
  UNVERIFIED: ["unknown", "partial"],
  AVAILABLE: ["success", "check"],
  ASSESSMENT_ONLY: ["warning", "partial"],
  EXAMPLE: ["unknown", "partial"],
};
const iconPaths: Record<Icon, ReactNode> = {
  check: (
    <>
      <circle cx="8" cy="8" r="6.25" />
      <path d="m5.25 8.25 1.9 1.9 3.6-3.9" />
    </>
  ),
  verified: (
    <>
      <circle cx="8" cy="8" r="6.75" fill="currentColor" stroke="none" />
      <path d="m5.25 8.25 1.9 1.9 3.6-3.9" stroke="#fff" />
    </>
  ),
  clock: (
    <>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 4.75V8l2.25 1.5" />
    </>
  ),
  alert: (
    <>
      <path d="M8 1.9 14.6 13.6H1.4Z" />
      <path d="M8 6.4v3.2M8 11.6v.1" />
    </>
  ),
  alertFilled: (
    <>
      <path d="M8 1.6 14.9 13.9H1.1Z" fill="currentColor" />
      <path d="M8 6.4v3.2M8 11.6v.1" stroke="#fff" />
    </>
  ),
  pause: (
    <>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M6.5 5.5v5M9.5 5.5v5" />
    </>
  ),
  progress: (
    <>
      <path d="M13.5 8A5.5 5.5 0 1 1 8 2.5" />
      <path d="M8 2.5h2.75M8 2.5 10 .75" />
    </>
  ),
  partial: (
    <>
      <circle cx="8" cy="8" r="6.25" strokeDasharray="3 2.2" />
      <path d="M6.4 6.3a1.7 1.7 0 1 1 2.2 1.6c-.4.2-.6.5-.6.9v.4M8 11.3v.1" />
    </>
  ),
  changed: (
    <>
      <path d="M13 6.5A5.25 5.25 0 0 0 3.4 5M3 9.5a5.25 5.25 0 0 0 9.6 1.5" />
      <path d="M3.25 2.5V5h2.5M12.75 13.5V11h-2.5" />
    </>
  ),
  gate: (
    <>
      <path d="M3.5 14.25V2" />
      <path d="M3.5 2.5h8.5l-1.75 2.75L12 8H3.5" />
    </>
  ),
  review: (
    <>
      <rect x="3" y="2.5" width="10" height="11.5" rx="1.5" />
      <path d="M5.75 6h4.5M5.75 8.75h4.5M5.75 11.5h2.5" />
    </>
  ),
  read: (
    <>
      <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z" />
      <circle cx="8" cy="8" r="2" />
    </>
  ),
  closed: (
    <>
      <circle cx="8" cy="8" r="6.25" />
      <path d="m5.75 5.75 4.5 4.5M10.25 5.75l-4.5 4.5" />
    </>
  ),
  empty: (
    <>
      <circle cx="8" cy="8" r="6.25" strokeDasharray="2.5 2" />
      <circle cx="8" cy="8" r="1.5" />
    </>
  ),
  overview: (
    <>
      <rect x="2" y="2" width="5" height="5" rx="1" />
      <rect x="9" y="2" width="5" height="5" rx="1" />
      <rect x="2" y="9" width="5" height="5" rx="1" />
      <rect x="9" y="9" width="5" height="5" rx="1" />
    </>
  ),
  lifecycle: (
    <>
      <path d="M13.5 8a5.5 5.5 0 0 1-9.4 3.9M2.5 8a5.5 5.5 0 0 1 9.4-3.9" />
      <path d="M12 1.75v2.5H9.5M4 14.25v-2.5h2.5" />
    </>
  ),
  workmap: (
    <>
      <rect x="2" y="2" width="5" height="3.5" rx="1" />
      <rect x="9" y="6.25" width="5" height="3.5" rx="1" />
      <rect x="9" y="10.5" width="5" height="3.5" rx="1" />
      <path d="M4.5 5.5V12.25H9M4.5 8H9" />
    </>
  ),
  mine: (
    <>
      <circle cx="8" cy="5.25" r="2.75" />
      <path d="M2.75 14a5.25 5.25 0 0 1 10.5 0" />
    </>
  ),
  reviews: (
    <>
      <rect x="3" y="2.5" width="10" height="11.5" rx="1.5" />
      <path d="m5.75 8.25 1.6 1.6 3-3.2" />
    </>
  ),
  evidence: (
    <>
      <path d="M9.5 1.75H4a1.25 1.25 0 0 0-1.25 1.25v10A1.25 1.25 0 0 0 4 14.25h8a1.25 1.25 0 0 0 1.25-1.25V5.5Z" />
      <path d="M9.5 1.75V5.5h3.75M5.5 9h5M5.5 11.5h3" />
    </>
  ),
  inbox: (
    <>
      <path d="M2 9.25 4 3h8l2 6.25V13a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z" />
      <path d="M2 9.25h3.5l1 1.75h3l1-1.75H14" />
    </>
  ),
  connections: (
    <>
      <path d="M6.25 9.75 9.75 6.25" />
      <path d="M7 4.5 8.5 3a2.5 2.5 0 0 1 3.5 3.5L10.5 8M9 11.5 7.5 13A2.5 2.5 0 0 1 4 9.5L5.5 8" />
    </>
  ),
  menu: <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />,
};
export function StateIcon({ icon, size = 14 }: { icon: Icon; size?: number }) {
  return (
    <svg
      className="state-icon"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {iconPaths[icon]}
    </svg>
  );
}
export const stateLabel = (state: string) =>
  statusLabels[state] ?? state.replaceAll("_", " ").toLowerCase();
export function Badge({ state, label }: { state: string; label?: string }) {
  const [tone, icon] = stateLook[state] ?? ["unknown", "partial"];
  return (
    <span className={`badge ${tone}`} data-state={state}>
      <StateIcon icon={icon} />
      <span>{label ?? stateLabel(state)}</span>
    </span>
  );
}
export function GateHistory({
  versions,
  person,
}: {
  versions: LifecycleGate[];
  person: (accountId: string) => string;
}) {
  return (
    <details>
      <summary>
        Gate versions & reviews · {versions.length}{" "}
        {versions.length === 1 ? "version" : "versions"}
      </summary>
      <p className="muted">
        These records preserve the reviewed versions. Current applicability is
        shown above; a historical acceptance does not apply to changed evidence.
      </p>
      {[...versions]
        .sort((a, b) => b.version - a.version)
        .map((gate) => (
          <section key={`${gate.id}:${gate.version}`}>
            <h4>Gate version {gate.version}</h4>
            {gate.reviews.length ? (
              gate.reviews.map((review) => (
                <p key={review.id}>
                  {review.disposition === "ACCEPT"
                    ? "Accepted"
                    : review.disposition === "HOLD"
                      ? "Held"
                      : stateLabel(review.disposition)}{" "}
                  by {person(review.reviewerAccountId)}
                  {" · "}
                  <time dateTime={review.at}>
                    {formatInstant(
                      review.at,
                      Intl.DateTimeFormat().resolvedOptions().timeZone,
                      true,
                    )}
                  </time>
                  <br />
                  {review.note}
                </p>
              ))
            ) : (
              <p>No review recorded for this version.</p>
            )}
            <details>
              <summary>Exact source versions and review references</summary>
              <pre>
                {JSON.stringify(
                  {
                    basis: gate.basis,
                    reviews: gate.reviews.map(({ id, basisHash }) => ({
                      id,
                      basisHash,
                    })),
                  },
                  null,
                  2,
                )}
              </pre>
            </details>
          </section>
        ))}
    </details>
  );
}
export function FormField({
  label,
  name,
  children,
  hint,
  required,
  error,
}: {
  label: string;
  name: string;
  children: ReactNode;
  hint?: string;
  /** Visual marker only; the control itself carries `required`. */
  required?: boolean;
  /** Field-level message shown beside the control and announced with it. */
  error?: string;
}) {
  const describedBy =
    [hint && `${name}-hint`, error && `${name}-error`]
      .filter(Boolean)
      .join(" ") || undefined;
  let wired = false;
  const controls = Children.map(children, (child) => {
    if (
      wired ||
      !isValidElement(child) ||
      !["input", "select", "textarea"].includes(child.type as string)
    )
      return child;
    wired = true;
    return cloneElement(child as ReactElement<Record<string, unknown>>, {
      "aria-describedby": describedBy,
      "aria-invalid": error ? true : undefined,
    });
  });
  return (
    <div className={error ? "field has-error" : "field"}>
      {required ? (
        <div className="label-row">
          <label htmlFor={name}>{label}</label>
          <span className="required-mark" aria-hidden="true">
            *
          </span>
        </div>
      ) : (
        <label htmlFor={name}>{label}</label>
      )}
      {hint && <small id={`${name}-hint`}>{hint}</small>}
      {error && (
        <p className="field-error" id={`${name}-error`}>
          <StateIcon icon="alert" />
          {error}
        </p>
      )}
      {controls}
    </div>
  );
}
const DismissContext = createContext<() => void>(() => {});
/** A cancel control that asks before discarding entered values. */
export function DismissButton({
  children = "Cancel",
}: {
  children?: ReactNode;
}) {
  const dismiss = useContext(DismissContext);
  return (
    <button type="button" onClick={dismiss}>
      {children}
    </button>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    dirty = useRef(false),
    keepEditing = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    const focused = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    return () => {
      ref.current?.close();
      focused?.focus();
    };
  }, []);
  useEffect(() => {
    if (confirming) keepEditing.current?.focus();
  }, [confirming]);
  // Closing with Escape, × or Cancel must not silently discard a draft.
  const requestClose = () => (dirty.current ? setConfirming(true) : onClose());
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby="dialog-title"
      onInput={() => {
        dirty.current = true;
      }}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])',
          ),
        ].filter((element) => element.getClientRects().length > 0);
        const first = controls[0],
          last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (confirming) setConfirming(false);
        else requestClose();
      }}
    >
      <div className="modal-heading">
        <h2 id="dialog-title">{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={requestClose}
        >
          ×
        </button>
      </div>
      {confirming && (
        <div className="discard-confirm" role="alert">
          <p>
            <b>Discard your changes?</b> What you entered in this form will be
            lost.
          </p>
          <div className="button-row">
            <button
              ref={keepEditing}
              type="button"
              onClick={() => setConfirming(false)}
            >
              Keep editing
            </button>
            <button type="button" className="quiet-danger" onClick={onClose}>
              Discard changes
            </button>
          </div>
        </div>
      )}
      <DismissContext.Provider value={requestClose}>
        {children}
      </DismissContext.Provider>
    </dialog>
  );
}
export function ErrorSummary({
  message,
  items = [],
  autoFocus = false,
}: {
  message: string;
  /** Field problems; each links to its control. */
  items?: Array<{ field: string; message: string }>;
  /** Take focus only inside a dialog; page errors announce without moving focus. */
  autoFocus?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [message, autoFocus]);
  return (
    <div ref={ref} className="error-summary" tabIndex={-1} role="alert">
      <strong>Check this before continuing</strong>
      {message && <p>{message}</p>}
      {items.length > 0 && (
        <ul>
          {items.map((item) => (
            <li key={item.field}>
              <a
                href={`#${item.field}`}
                onClick={(event) => {
                  event.preventDefault();
                  document.getElementById(item.field)?.focus();
                }}
              >
                {item.message}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
export function Empty({
  title,
  children,
  level = 3,
}: {
  title: string;
  children?: ReactNode;
  /** Keep heading order: use 2 when the empty state sits directly under the page title. */
  level?: 2 | 3;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <div className="empty-state">
      <span className="empty-symbol">
        <StateIcon icon="empty" size={32} />
      </span>
      <Heading>{title}</Heading>
      {children && <p>{children}</p>}
    </div>
  );
}
/** One date format everywhere: "Fri 20 Nov 2026, 17:00". */
export function formatInstant(
  instant: string,
  timeZone: string,
  withZoneName = false,
) {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
    ...(withZoneName ? { timeZoneName: "short" as const } : {}),
  }).format(new Date(instant));
}
/** Jira calendar dates carry no time zone: "Thu 19 Nov 2026". */
export function formatCalendarDate(date: string | null | undefined) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return "Not set";
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}
/** "in 28 min", "in 2 days", "3 h ago" relative to the workspace clock. */
export function formatRelative(instant: string, now: string) {
  const minutes = Math.round((Date.parse(instant) - Date.parse(now)) / 60_000);
  const size = Math.abs(minutes);
  const text =
    size < 1
      ? "now"
      : size < 60
        ? `${size} min`
        : size < 48 * 60
          ? `${Math.round(size / 60)} h`
          : `${Math.round(size / 1440)} days`;
  return size < 1 ? text : minutes > 0 ? `in ${text}` : `${text} ago`;
}
export function DateDisplay({
  instant,
  zone,
  hideZone,
}: {
  instant: string;
  zone: string;
  /** Hide the zone line when a surrounding header already states it. */
  hideZone?: boolean;
}) {
  return (
    <time dateTime={instant} title={`${instant} · ${zone}`}>
      {formatInstant(instant, zone)}
      {!hideZone && <small>{zone}</small>}
    </time>
  );
}
export function formValues(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}
export const textValue = (data: FormData, key: string) =>
  String(data.get(key) ?? "").trim();
