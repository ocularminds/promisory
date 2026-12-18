# Cumulative slip budgets measured from the agreement baseline

Date: 2026-12-18

## Context

An owner can accept an agreement with `slipBudgetDays`: linked Jira work may
move later by up to that many calendar days without leaving the agreement,
provided the promise date holds. `assessSlip` compared each proposed date with
the item's _current_ Jira date. Three separate +3-day moves therefore each
passed a 3-day budget, and a date changed directly in Jira reset the budget.
Neither the consumed nor the remaining budget was visible.

## Decision

The budget is cumulative per supporting item and is measured from a baseline.

- When the owner accepts an agreement that has a slip budget,
  `commitment.confirm` records each supporting item's Jira due date as
  `slipBaselines` on the new version. An owner transfer copies the version
  and keeps them.
- A later accepted revision keeps the earlier baseline for items that were
  already linked under a budget. Re-accepting an agreement cannot reset slip
  that was already used. Newly linked items start from their date at
  acceptance.
- `slipBaselineFor` resolves the baseline in this order:
  1. the recorded agreement baseline;
  2. for versions accepted before this change, the expected date of the first
     change Promisory applied to that item under the same version;
  3. the current date.
- `assessSlip` reports the move itself (`delayDays`), the slip already used
  (`consumedDays`), the total after the move (`totalSlipDays`) and what is
  left (`remainingDays`). A change is within budget only when
  `totalSlipDays <= slipBudgetDays` and the promise date still holds. When
  the item had no Jira date at acceptance, the budget cannot be measured and
  the change is outside it.
- Moving a date back towards the baseline frees budget.
- Edits made directly in Jira consume the budget, because they move the
  current date away from the baseline.

These fields are hashed into the proposal intent with the rest of the slip
assessment. The remote envelope is unchanged: it still carries only
`withinBudget` and `budgetDays`, so no new executor image is needed. The
executor still computes the per-move `delayDays` itself for the policy's
14-day institutional cap.

## Authority stays with Decionis

Promisory computes `withinSlipBudget` on the server and never accepts it
from the browser or the model. It is an input signal, not a permission.
Whether a change inside or outside the budget may proceed is decided by the
published Decionis policy. `docs/authority/promisory-dci-policy.slip-budget-v1.draft.json`
remains a draft. It needs the owner's approval and publication before any
customer-facing claim that changes inside the budget proceed without
escalation.

Independent review is still required for every change, inside or outside
the budget.
