import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const evidence = resolve(
  process.env.PROMISORY_EVIDENCE_DIRECTORY ??
    "docs/evidence/2026-11-10-local-p0",
);
async function captureTop(page: Page, name: string) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: resolve(evidence, name), fullPage: true });
}
test.beforeAll(async () => {
  await mkdir(evidence, { recursive: true });
});
test("example mode is explicit and role and search filters keep empty states truthful", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Keep every commitment connected." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Explore example data" }).click();
  await expect(
    page.getByText("Example data", { exact: false }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Launch merchant onboarding",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Customer promises", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Publish reconciliation export",
      exact: true,
    }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Touching my work", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "No commitments in this view" }),
  ).toBeVisible();
  await page.getByLabel("Example actor").selectOption("owen");
  await expect(
    page.getByRole("button", {
      name: "Launch merchant onboarding",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByLabel("Search commitments").fill("unmatched search text");
  await expect(
    page.getByRole("heading", { name: "No matching commitments" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("invalid input preserves the draft, focuses the first invalid field, and only owner acceptance activates it", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await page
    .getByRole("button", { name: "+ New commitment", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Commitment title").fill("Verify the pilot outcome");
  await dialog
    .getByRole("button", { name: "Save draft for owner acceptance" })
    .click();
  // The summary links each problem; focus moves to the first invalid field.
  await expect(dialog.getByRole("alert")).toContainText(
    "Describe what must be true",
  );
  await expect(dialog.getByLabel("What must be true?")).toBeFocused();
  await expect(dialog.getByLabel("What must be true?")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(dialog.getByLabel("Commitment title")).toHaveValue(
    "Verify the pilot outcome",
  );
  await dialog
    .getByLabel("What must be true?")
    .fill("The pilot operator can validate the agreed release.");
  await dialog.getByLabel("Beneficiary", { exact: true }).fill("Pilot team");
  await dialog.getByLabel("Deadline date").fill("2026-11-30");
  await dialog.getByLabel("Local cutoff time").fill("17:00");
  await dialog
    .getByLabel("Acceptance condition", { exact: true })
    .fill("The operator reviews the acceptance evidence and signs off.");
  await dialog
    .getByRole("button", { name: "Save draft for owner acceptance" })
    .click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByText("Draft agreement", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Accept as accountable owner" })
    .click();
  await expect(page.getByText("Draft agreement", { exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("heading", {
      name: "Verify the pilot outcome",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "+ New commitment", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "+ New commitment", exact: true }),
  ).toBeFocused();
});
test("review is independent and example execution stays held without an external request", async ({
  page,
}) => {
  const external: string[] = [];
  page.on("request", (request) => {
    if (!new URL(request.url()).hostname.match(/^(127\.0\.0\.1|localhost)$/))
      external.push(request.url());
  });
  await page.goto("/?mode=example");
  await page
    .getByRole("button", { name: "Launch merchant onboarding", exact: true })
    .click();
  await page
    .locator(".detail")
    .getByRole("button", { name: "Compare recovery options", exact: true })
    .click();
  await page.getByLabel("Proposed Jira due date").fill("2026-11-23");
  await page.getByRole("button", { name: "Prepare exact proposal" }).click();
  // The preparer stays on the commitment and sees who must review.
  await expect(page.locator(".proposal-status")).toContainText(
    "Waiting for Jon Bell",
  );
  await page.getByRole("button", { name: "View in Reviews" }).click();
  await expect(
    page.getByRole("button", { name: "Approve review" }),
  ).toBeDisabled();
  // Apply is not offered as the next step before an independent approval.
  await expect(
    page.getByRole("button", { name: "Apply reviewed change" }),
  ).toBeDisabled();
  await expect(
    page.getByText("Waiting for approval from Jon Bell", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Example actor").selectOption("jon");
  await page.getByRole("button", { name: "Approve review" }).click();
  // The approver sees their own decision, not the button row, and who applies.
  await expect(page.getByText("You approved this change")).toBeVisible();
  await expect(
    page.getByText(
      "Maya Chen, the accountable owner, or a site administrator applies it.",
      { exact: false },
    ),
  ).toBeVisible();
  await page.getByLabel("Example actor").selectOption("maya");
  await page.getByRole("button", { name: "Apply reviewed change" }).click();
  // Applying writes to Jira, so the exact change is confirmed first.
  await expect(
    page.getByText(
      "Change MX-121 in Jira from Thu, 19 Nov 2026 to Mon, 23 Nov 2026?",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Confirm and apply" }).click();
  await expect(
    page.getByText("Authorization unavailable.", { exact: false }),
  ).toBeVisible();
  // Held names what is missing and who can fix it, and offers no blind retry.
  const held = page.locator(".held-panel");
  await expect(held).toContainText("Nothing changed in Jira");
  await expect(held).toContainText("Who can fix it");
  await expect(
    held.getByRole("button", { name: "Open Connections" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Apply reviewed change" }),
  ).toHaveCount(0);
  await expect(page.getByText("Change verified", { exact: true })).toHaveCount(
    0,
  );
  await captureTop(page, "held-review.png");
  expect(external).toEqual([]);
});
test("PRD drift invalidates the accepted gate while retaining the recorded review", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await page
    .getByRole("button", { name: "Product lifecycle", exact: true })
    .click();
  await page.getByLabel("Example actor").selectOption("jon");
  await page.getByRole("button", { name: "Accept gate review" }).click();
  await expect(page.getByText("Gate accepted", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Simulate PRD revision" }).click();
  await expect(
    page.getByText("Gate version 1 · sources changed since this was prepared", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Accept gate review" }),
  ).toBeDisabled();
  await expect(page.getByText("Gate accepted", { exact: true })).toHaveCount(0);
  await page
    .getByText("Gate versions & reviews · 1 version", { exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Gate version 1", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/^Accepted by Jon Bell ·/)).toBeVisible();
  await captureTop(page, "requirement-drift.png");
});
test("native story, task and bug remain peers and a bug traces its explicit blocking path", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await page.getByRole("button", { name: "Work map", exact: true }).click();
  for (const key of ["MX-110", "MX-121", "MX-137"]) {
    const row = page.getByRole("row").filter({
      has: page.getByRole("button", { name: new RegExp(`^${key} ·`) }),
    });
    await expect(row.getByRole("cell").nth(1)).toHaveText("MX-100");
  }
  await page
    .getByRole("button", {
      name: "MX-137 · Duplicate onboarding events",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Launch merchant onboarding",
      exact: true,
    }),
  ).toBeVisible();
  await captureTop(page, "work-map.png");
});
test("issue panel and Confluence macro render only the selected source context", async ({
  page,
}) => {
  await page.goto("/?mode=example&surface=issue");
  await expect(
    page.getByRole("heading", { name: "Commitment impact", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Launch merchant onboarding",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Publish reconciliation export",
      exact: true,
    }),
  ).toHaveCount(0);
  await page.goto("/?mode=example&surface=page");
  await expect(
    page.getByRole("heading", { name: "Commitments & lifecycle", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "REQ-07", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Merchant launch readiness",
      exact: true,
    }),
  ).toBeVisible();
  await captureTop(page, "confluence-macro-example.png");
});
test("desktop and narrow layouts have no serious accessibility failures or page overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/?mode=example");
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({
    path: resolve(evidence, "desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(
    await page
      .locator(".commitments .table-scroll")
      .evaluate((element) => element.scrollWidth <= element.clientWidth),
  ).toBe(true);
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({
    path: resolve(evidence, "mobile.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "+ New commitment", exact: true })
    .click();
  const modal = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(modal.violations).toEqual([]);
  await page.screenshot({ path: resolve(evidence, "mobile-form.png") });
  const save = page
    .getByRole("dialog")
    .getByRole("button", { name: "Save draft for owner acceptance" });
  await save.scrollIntoViewIfNeeded();
  await expect(save).toBeInViewport();
  await page.screenshot({ path: resolve(evidence, "mobile-form-bottom.png") });
  await save.focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Close dialog" }),
  ).toBeFocused();
});
test("200 percent equivalent viewport keeps the form and its submit control reachable", async ({
  browser,
}) => {
  // 1440×1000 physical pixels at 2× scale gives the 720×500 CSS viewport
  // used by browser zoom. This is a reflow emulation, not a native zoom test.
  const context = await browser.newContext({
    viewport: { width: 720, height: 500 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:4173/?mode=example");
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole("button", { name: "+ New commitment", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "+ New commitment", exact: true })
    .click();
  const save = page.getByRole("button", {
    name: "Save draft for owner acceptance",
  });
  await save.scrollIntoViewIfNeeded();
  await expect(save).toBeInViewport();
  await page.screenshot({ path: resolve(evidence, "zoom-200-form.png") });
  await context.close();
});
const axe = (page: Page) =>
  new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
test("promise ledger states counts truthfully and Graph relations are labelled as candidate evidence", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  const ledger = page.getByRole("region", { name: "Promise ledger" });
  await expect(ledger).toBeVisible();
  await expect(ledger.getByText("Kept by the original date")).toBeVisible();
  // Fewer than five due commitments: counts, never a percentage.
  await expect(ledger.getByText(/%/)).toHaveCount(0);
  await expect(
    ledger.getByText("No value is stated for the commitment at risk.", {
      exact: false,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Launch merchant onboarding", exact: true })
    .click();
  await page.getByText("Teamwork Graph relations").click();
  await expect(page.getByText("Example onboarding service")).toBeVisible();
  await expect(
    page.getByText("Deployments are candidate evidence", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByText("planning context, not a parent", { exact: false }),
  ).toBeVisible();
  expect((await axe(page)).violations).toEqual([]);
  await captureTop(page, "ledger-and-graph-relations.png");
});
test("an owner cancels a commitment with a reason; history and the original deadline remain", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await page
    .getByRole("button", { name: "Launch merchant onboarding", exact: true })
    .click();
  await page.getByText("More actions", { exact: true }).click();
  await page
    .getByRole("button", { name: "Cancel or supersede", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Replaced by")).toHaveValue("");
  expect((await axe(page)).violations).toEqual([]);
  await dialog
    .getByLabel("Reason")
    .fill("Northstar withdrew the launch request.");
  await dialog.getByRole("button", { name: "Record closure" }).click();
  await expect(
    page.locator('.callout[role="status"]').getByText("Cancelled", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Northstar withdrew the launch request.").first(),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Compare recovery options" }),
  ).toHaveCount(0);
  await expect(
    page.getByText("original deadline and any earlier breach remain", {
      exact: false,
    }),
  ).toBeVisible();
  await captureTop(page, "commitment-cancelled.png");
});
test("the commitment form offers an optional stated value and slip budget with accessible labels", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await page
    .getByRole("button", { name: "+ New commitment", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Value at stake (optional)")).toBeVisible();
  await expect(
    dialog.getByLabel("Slip budget in days (optional)"),
  ).toHaveAttribute("max", "30");
  expect((await axe(page)).violations).toEqual([]);
});

test("the overview leads with the decision and the recovery dialog previews the slip before preparing", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  const decision = page.getByRole("region", {
    name: "Launch merchant onboarding is at risk",
  });
  await expect(decision).toBeVisible();
  await expect(
    decision.getByText(
      "MX-137 · Duplicate onboarding events (reopened) blocks the delivery path.",
    ),
  ).toBeVisible();
  await decision
    .getByRole("button", { name: "Compare recovery options" })
    .click();
  const dialog = page.getByRole("dialog");
  const approach = dialog.getByRole("group", { name: "Recovery approach" });
  await expect(
    approach.getByRole("radio", { name: /Repair the blocker/ }),
  ).toBeChecked();
  await approach.getByRole("radio", { name: /Renegotiate/ }).check();
  await expect(
    approach.getByRole("radio", { name: /Renegotiate/ }),
  ).toBeChecked();
  await expect(
    dialog.getByText("Pick a date to check it", { exact: false }),
  ).toBeVisible();
  await dialog.getByLabel("Proposed Jira due date").fill("2026-11-23");
  await expect(
    dialog.getByText("No slip budget agreed", { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByText("+4 days later than MX-121's current date."),
  ).toBeVisible();
  await expect(
    dialog.getByText(
      "Decionis asks for an approved exception before Jira changes.",
    ),
  ).toBeVisible();
  await expect(dialog.getByText(/Moves past the promise date/)).toBeVisible();
  expect((await axe(page)).violations).toEqual([]);
  await captureTop(page, "recovery-slip-preview.png");
});
test("coverage that is complete reads as good news, not missing data", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("button", { name: "Work map" })
    .click();
  const badge = page
    .locator(".badge", { hasText: "Coverage complete" })
    .first();
  await expect(badge).toHaveClass(/success/);
  await expect(page.getByText("native level", { exact: false })).toHaveCount(0);
});
test("on a narrow screen the commitment opens full screen with focus, and Escape returns focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=example");
  const row = page.getByRole("button", {
    name: "Launch merchant onboarding",
    exact: true,
  });
  await row.focus();
  await page.keyboard.press("Enter");
  const heading = page.locator("#detail-title");
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  const box = await page.locator(".overview-grid > .detail").boundingBox();
  expect(box?.width).toBeGreaterThanOrEqual(389);
  expect((await axe(page)).violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.locator(".overview-grid > .detail")).toHaveCount(0);
  await expect(row).toBeFocused();
});
test("embedded views keep the refresh action compact", async ({ page }) => {
  for (const surface of ["issue", "page"]) {
    await page.goto(`/?mode=example&surface=${surface}`);
    const refresh = page.getByRole("button", { name: "Refresh evidence" });
    await expect(refresh).toBeVisible();
    expect((await refresh.boundingBox())!.width).toBeLessThan(260);
  }
});
test("inbox groups findings per commitment with one action, and settings sit below", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("button", { name: "Inbox" })
    .click();
  const items = page.locator(".inbox-item");
  await expect(items).toHaveCount(1);
  await expect(items.first().locator(".inbox-reasons li")).toHaveCount(3);
  await expect(
    items.first().getByRole("button", { name: "Mark 3 read" }),
  ).toBeVisible();
  const settings = page.locator("details.notification-settings");
  await expect(settings.getByLabel("Quiet hours start")).toBeHidden();
  await settings.getByText("Notification settings").click();
  await expect(settings.getByLabel("Quiet hours start")).toHaveValue("18");
  await items.first().getByRole("button", { name: "Mark 3 read" }).click();
  await expect(
    items.first().getByRole("button", { name: "Read" }),
  ).toBeDisabled();
  expect((await axe(page)).violations).toEqual([]);
});
test("the work map is an indented hierarchy that opens on the at-risk blocker", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("button", { name: "Work map" })
    .click();
  await expect(
    page.getByRole("heading", { name: "MX-137 · Commitment impact" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Trace impact" })).toHaveCount(
    0,
  );
  const subtask = page.getByRole("row").filter({
    has: page.getByRole("button", { name: /^MX-122 ·/ }),
  });
  await expect(subtask.locator(".tree-connector")).toHaveCount(1);
  await expect(
    page
      .getByRole("row")
      .filter({ has: page.getByRole("button", { name: /^MX-137 ·/ }) })
      .getByText("Feeds 1 at-risk promise"),
  ).toBeVisible();
  // The bug's own Jira target misses the promise, and the row says so.
  await expect(
    page
      .getByRole("row")
      .filter({ has: page.getByRole("button", { name: /^MX-137 ·/ }) })
      .getByText("After the Fri, 20 Nov 2026 promise"),
  ).toBeVisible();
  expect((await axe(page)).violations).toEqual([]);
  await captureTop(page, "work-map-tree.png");
});
test("perspectives change the decision emphasis and incomplete context gives a reason", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await expect(
    page.getByText("No supporting work linked").first(),
  ).toBeVisible();
  await expect(page.locator("th .th-note")).toHaveText("Europe/Stockholm");
  await page
    .getByRole("button", { name: "Customer promises", exact: true })
    .click();
  await expect(
    page.getByText("Customer promise · Northstar Retail"),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "All commitments", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Launch merchant onboarding", exact: true })
    .click();
  await expect(page.locator(".candidate-evidence")).toContainText(
    "1 linked deployment",
  );
  await expect(
    page.getByRole("button", { name: "Cancel or supersede" }),
  ).toBeHidden();
  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("button", { name: "Evidence" })
    .click();
  // An unverified source read is neutral, never a reassuring green state.
  const read = page.locator(".badge", { hasText: "Source read" }).first();
  await expect(read).toBeVisible();
  await expect(read).not.toHaveClass(/success/);
  await expect(page.getByText("Not verified", { exact: true })).toHaveCount(0);
});
test("narrow screens use a menu instead of a clipped tab strip", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=example");
  const menu = page.getByRole("button", { name: /Menu · Overview/ });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(
    page.getByRole("navigation", { name: "Workspace" }),
  ).toBeHidden();
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("button", { name: "Inbox" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Inbox", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Menu · Inbox/ }),
  ).toHaveAttribute("aria-expanded", "false");
  expect((await axe(page)).violations).toEqual([]);
});
test("the commitment form groups sections, marks required fields and asks for a value basis", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await page
    .getByRole("button", { name: "+ New commitment", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "How delivery is proven" }),
  ).toBeVisible();
  await expect(dialog.getByLabel("Value basis")).toHaveValue("");
  await expect(dialog.getByLabel("Currency")).toHaveValue("EUR");
  await dialog.getByLabel("Commitment title").fill("Ship the partner API");
  await dialog
    .getByLabel("What must be true?")
    .fill("Partners can call the API in production.");
  await dialog.getByLabel("Beneficiary", { exact: true }).fill("Partner team");
  await dialog.getByLabel("Deadline date").fill("2026-12-10");
  await dialog.getByLabel("Local cutoff time").fill("17:00");
  await dialog
    .getByLabel("Acceptance condition", { exact: true })
    .fill("Partner confirms a production call.");
  await dialog.getByLabel("Value at stake (optional)").fill("50000");
  await dialog
    .getByRole("button", { name: "Save draft for owner acceptance" })
    .click();
  await expect(
    dialog.getByText(/choose what the stated value represents/).first(),
  ).toBeVisible();
  await expect(dialog.getByLabel("Value basis")).toBeFocused();
  expect((await axe(page)).violations).toEqual([]);
});

test("closing a dialog with entered values asks before discarding them", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await page
    .getByRole("button", { name: "+ New commitment", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Commitment title").fill("A long draft");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Keep editing" }),
  ).toBeFocused();
  expect((await axe(page)).violations).toEqual([]);
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(dialog.getByLabel("Commitment title")).toHaveValue(
    "A long draft",
  );
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await dialog.getByRole("button", { name: "Discard changes" }).click();
  await expect(dialog).toHaveCount(0);
});
test("on a narrow screen the full-screen commitment scrolls to its actions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?mode=example");
  await page
    .getByRole("button", { name: "Launch merchant onboarding", exact: true })
    .click();
  const detail = page.locator(".overview-grid > .detail");
  expect((await detail.boundingBox())!.height).toBeLessThanOrEqual(844);
  await detail
    .getByRole("button", { name: "Compare recovery options" })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("a prepared proposal reaches the approver's inbox and the nav counts it", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await page
    .getByRole("button", { name: "Launch merchant onboarding", exact: true })
    .click();
  await page
    .locator(".detail")
    .getByRole("button", { name: "Compare recovery options" })
    .click();
  await page.getByLabel("Proposed Jira due date").fill("2026-11-23");
  await page.getByRole("button", { name: "Prepare exact proposal" }).click();
  await expect(page.locator(".proposal-status")).toContainText(
    "no email is sent",
  );
  await page.getByLabel("Example actor").selectOption("jon");
  const nav = page.getByRole("navigation", { name: "Workspace" });
  await expect(
    nav.getByRole("button", { name: /^Inbox\s+\d+ unread$/ }),
  ).toBeVisible();
  await nav.getByRole("button", { name: /^Inbox/ }).click();
  await expect(
    page
      .locator(".waiting-for-you")
      .getByText("Review a Jira date change for Launch merchant onboarding"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open review" }).first().click();
  await expect(
    page.getByRole("button", { name: "Approve review" }),
  ).toBeEnabled();
  expect((await axe(page)).violations).toEqual([]);
});
test("commitments sort by column and the view is linkable", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await page.getByRole("button", { name: /^Agreed deadline/ }).click();
  const titles = page.locator(".commitments tbody tr .title-link");
  await expect(titles.first()).toHaveText("Verify settlement status page");
  await expect(
    page.locator("th", {
      has: page.getByRole("button", { name: /^Agreed deadline/ }),
    }),
  ).toHaveAttribute("aria-sort", "ascending");
  await page.getByLabel("Search commitments").fill("support");
  await expect(page).toHaveURL(/q=support/);
  await page.goto("/?mode=example&commitment=PM-102");
  await expect(
    page.getByRole("heading", {
      name: "Publish reconciliation export",
      exact: true,
    }),
  ).toBeVisible();
  await page.keyboard.press("/");
  await expect(page.getByLabel("Search commitments")).toBeFocused();
});

test("a slip budget is used cumulatively from the date the owner accepted", async ({
  page,
}) => {
  await page.goto("/?mode=example&commitment=PM-101");
  const detail = page.locator(".detail");
  await detail.getByText("More actions").click();
  await detail.getByRole("button", { name: "Propose revision" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("Deadline date").fill("2026-11-30");
  await form.getByLabel("Slip budget in days (optional)").fill("3");
  await form
    .getByRole("button", { name: "Save draft for owner acceptance" })
    .click();
  await detail
    .getByRole("button", { name: "Accept as accountable owner" })
    .click();
  await expect(detail.getByText("Slip budget", { exact: true })).toBeVisible();
  await expect(detail.getByText("none used · 3 days left")).toBeVisible();
  await detail
    .getByRole("button", { name: "Compare recovery options" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Proposed Jira due date").fill("2026-11-21");
  await expect(dialog.getByText("Inside the agreed slip budget")).toBeVisible();
  await expect(
    dialog.getByText(
      "MX-121 would be 2 days later than its date when the agreement was accepted (Thu, 19 Nov 2026), against a 3-day budget: 1 day left after this change.",
    ),
  ).toBeVisible();
  await dialog.getByLabel("Proposed Jira due date").fill("2026-11-23");
  await expect(
    dialog.getByText("Outside the agreed slip budget"),
  ).toBeVisible();
  await expect(
    dialog.getByText(
      "MX-121 would be 4 days later than its date when the agreement was accepted (Thu, 19 Nov 2026), against a 3-day budget: over by 1 day.",
    ),
  ).toBeVisible();
  expect((await axe(page)).violations).toEqual([]);
});

test("a search never turns an at-risk project into a calm summary", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  const decision = page.locator(".decision");
  await page.getByLabel("Search commitments").fill("zzzz");
  await expect(decision).toContainText("Launch merchant onboarding is at risk");
  await expect(page.getByText("No known risk", { exact: false })).toHaveCount(
    0,
  );
  const note = page.locator(".filter-note");
  await expect(note).toContainText(
    "1 at-risk commitment is hidden by your search or filter.",
  );
  await note.getByRole("button", { name: "Clear search and filter" }).click();
  await expect(page.getByLabel("Search commitments")).toHaveValue("");
  await expect(note).toHaveCount(0);
});

test("the summary and the row follow a proposal through review", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  const decision = page.locator(".decision");
  await decision
    .getByRole("button", { name: "Compare recovery options" })
    .click();
  const dialog = page.getByRole("dialog");
  // The same date is caught while choosing, before anything is submitted.
  await dialog.getByLabel("Proposed Jira due date").fill("2026-11-19");
  await expect(
    dialog.getByText(
      "Choose a date different from MX-121's current Jira date (Thu, 19 Nov 2026).",
    ),
  ).toBeVisible();
  await expect(dialog.getByLabel("Proposed Jira due date")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(
    dialog.getByRole("button", { name: "Prepare exact proposal" }),
  ).toBeDisabled();
  await dialog.getByLabel("Proposed Jira due date").fill("2026-11-21");
  await dialog.getByRole("button", { name: "Prepare exact proposal" }).click();
  await expect(dialog).toHaveCount(0);
  await page.locator(".detail").getByLabel("Close commitment detail").click();
  await expect(decision).toContainText("Recovery in progress");
  await expect(decision).toContainText("is waiting for Jon Bell to review");
  await expect(
    decision.getByRole("button", { name: "View in Reviews" }),
  ).toBeVisible();
  await expect(page.locator(".flight-note")).toHaveText(
    "Change waiting for review",
  );
  // The approver is addressed directly, and the request is a task, not a notice.
  await page.getByLabel("Example actor").selectOption("jon");
  await expect(decision).toContainText("Your review is needed");
  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("button", { name: "Inbox" })
    .click();
  const waiting = page.locator(".waiting-for-you");
  await expect(waiting).toContainText(
    "Review a Jira date change for Launch merchant onboarding",
  );
  await waiting.getByRole("button", { name: "Open review" }).click();
  await expect(page.getByRole("heading", { name: "Reviews" })).toBeVisible();
  expect((await axe(page)).violations).toEqual([]);
});

test("holding a change needs a reason the preparer can read", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  await page
    .locator(".decision")
    .getByRole("button", { name: "Compare recovery options" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Proposed Jira due date").fill("2026-11-21");
  await dialog.getByRole("button", { name: "Prepare exact proposal" }).click();
  await page.getByLabel("Example actor").selectOption("jon");
  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("button", { name: "Reviews" })
    .click();
  await page.getByRole("button", { name: "Hold", exact: true }).click();
  const reason = page.getByLabel("Why are you holding this change?");
  await expect(reason).toBeFocused();
  await page.getByRole("button", { name: "Record hold" }).click();
  // Nothing is recorded without a reason.
  await expect(page.getByText("You held this change")).toHaveCount(0);
  await reason.fill("MX-137 needs a fix date before MX-121 moves.");
  await page.getByRole("button", { name: "Record hold" }).click();
  await expect(page.getByText("You held this change")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Change decision" }),
  ).toBeVisible();
  await page.getByLabel("Example actor").selectOption("maya");
  const card = page.locator(".review-card");
  await expect(card.getByText("Held by reviewer")).toBeVisible();
  await expect(card).toContainText(
    "“MX-137 needs a fix date before MX-121 moves.”",
  );
  await expect(
    page.getByRole("button", { name: "Apply reviewed change" }),
  ).toBeDisabled();
  expect((await axe(page)).violations).toEqual([]);
});

test("a verified commitment is read-only, with no recovery offered", async ({
  page,
}) => {
  await page.goto("/?mode=example&commitment=PM-104");
  const detail = page.locator(".detail");
  await expect(detail.getByText("Delivered on time")).toBeVisible();
  await expect(detail.locator(".badge", { hasText: "On track" })).toHaveCount(
    0,
  );
  await expect(
    detail.getByRole("button", { name: "Compare recovery options" }),
  ).toHaveCount(0);
  await expect(
    detail.getByRole("button", { name: "Review verification" }),
  ).toBeVisible();
});

test("a guessable page name opens that page", async ({ page }) => {
  await page.goto("/?mode=example&page=workmap");
  await expect(
    page.getByRole("heading", { name: "Work map", exact: true }),
  ).toBeVisible();
});

test("an approver jumps to the review waiting for them and moves between reviews with J and K", async ({
  page,
}) => {
  await page.goto("/?mode=example");
  for (const date of ["2026-11-21", "2026-11-22"]) {
    await page
      .locator(".decision, .detail")
      .getByRole("button", { name: "Compare recovery options" })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Proposed Jira due date").fill(date);
    await dialog
      .getByRole("button", { name: "Prepare exact proposal" })
      .click();
    await expect(dialog).toHaveCount(0);
  }
  await page.getByLabel("Example actor").selectOption("jon");
  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("button", { name: "Reviews" })
    .click();
  const cards = page.locator(".review-card");
  await expect(page.locator(".review-shortcuts")).toContainText(
    "waiting for your review",
  );
  await page
    .getByRole("button", { name: "Go to the one expiring first" })
    .click();
  await expect(cards.first()).toBeFocused();
  await page.keyboard.press("j");
  await expect(cards.nth(1)).toBeFocused();
  await page.keyboard.press("k");
  await expect(cards.first()).toBeFocused();
});
