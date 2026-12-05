import { expect, test } from "@playwright/test";
import { answer, fixture, open } from "../helpers/assistant-fixture";

// PF-M2-W: red privacy tests (widget plan sections 6, 10 and 11, item 9). `test.fail()` ones
// fail today for the reason given on each and are flipped by PF-M5-W. Nightly desktop only.
test.describe("@widget privacy", () => {
  test.skip(({ isMobile }) => isMobile, "desktop project only");

  test("no session request and no cookie before the first message", async ({ page, context }) => {
    // Fails today: opening the panel bootstraps the session (GET then POST /api/v1/session)
    // before the visitor sends anything. PF-M5-W must defer it to the first send.
    test.fail(true, "PF-M5-W: session bootstrap still happens on open");
    await fixture(page);
    const sessionRequests: string[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.endsWith("/api/v1/session"))
        sessionRequests.push(`${request.method()} ${request.url()}`);
    });
    await open(page);
    expect(sessionRequests).toEqual([]);
    expect(await context.cookies()).toEqual([]);
  });

  test("widget analytics events carry the closed fields and never message text", async ({
    page,
  }) => {
    // Fails today: the widget emits no assistant_* product events (the port does not exist),
    // so the positive expectation below never holds. The no-text half already holds.
    test.fail(true, "PF-M5-W: assistant_* events are not emitted yet");
    const events: Record<string, unknown>[] = [];
    await page.route("**/api/v1/analytics/events", async (route) => {
      events.push(route.request().postDataJSON());
      await route.fulfill({ status: 204 });
    });
    await fixture(page);
    await open(page);
    const question = "Synthetic privacy canary: how does Gonzalo approach testing?";
    await page.locator("#question").fill(question);
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText(answer, { exact: true })).toBeVisible();
    await expect
      .poll(() => events.some((event) => event.event_name === "assistant_message_sent"), {
        timeout: 3_000,
      })
      .toBe(true);
    const sent = events.find((event) => event.event_name === "assistant_message_sent");
    expect(Object.keys(sent ?? {}).sort()).not.toContain("text");
    expect(JSON.stringify(events)).not.toContain(question);
    expect(JSON.stringify(events)).not.toContain("canary");
  });

  test.fixme("no assistant analytics request without a grant", async () => {
    // Cannot run yet: portfolio analytics is cookieless and has no consent grant to withhold.
    // PF-M5-W defines the grant (or confirms none is needed) and turns this into a real test:
    // without a grant, no POST to /api/v1/analytics/events with an assistant_* event_name.
  });
});
