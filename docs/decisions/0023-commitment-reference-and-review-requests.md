# Derived commitment references and in-app review requests

Date: 2026-12-18

## Commitment references

Generated commitment IDs are `PM-<uuid>`. The workspace previously showed only
example IDs (`PM-101`) and printed "Commitment" for live records, so people
could not cite a live commitment in conversation.

`commitmentReference(id)` derives a short display reference from the stable ID:
short IDs are kept as they are, and generated IDs become `PM-` plus the first
six hex digits of their UUID (for example `PM-3F9A2C`). The reference is a pure
function of the stable ID, so it never changes, needs no stored counter, and
needs no migration or Forge SQL write. It is a display value only. Lookups,
links, exports, and writes keep using the full stable ID with its cloud scope,
in the same way Jira issue keys are display values. A collision between two
references would affect display only; the detail view shows the full context.

A per-project sequence (`PM-7`) was rejected for now: it needs an atomically
allocated counter, and the current Forge SQL capability does not provide the
multi-statement transaction that would make it safe.

## Review requests

A prepared proposal waited for an approver who had no way to learn of it. The
inbox now includes a `REVIEW_REQUEST` notice for a principal who holds a
current `APPROVER` binding for the commitment or project, when the proposal is
unexpired, has no recorded attempt, was not prepared by that principal, and has
no review from them for the same intent hash. It is computed when the inbox is
read under the reader's own access, like every other notice.

The inbox stays the only delivery channel; `externalSending` remains false. The
workspace therefore says the request "appears in Jon Bell's Promisory inbox"
and that no email is sent, rather than claiming a notification was delivered.

Finding notices also carry `observedAt`, the time of the assessment that last
confirmed them, so the inbox can date each finding.
