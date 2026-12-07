import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";
import { parseState } from "../../tools/smoke-incident.ts";
import fixture from "../fixtures/smoke-incident-lifecycle.json" with { type: "json" };
import { FakeIssue, reportProbe } from "../helpers/fake-issue-tracker.ts";

const runUrl = "https://github.com/example/portfolio/actions/runs/1";
const at = (i: number) => new Date(Date.UTC(2026, 11, 7, 0, i * 30)).toISOString();

for (const scenario of fixture.scenarios) {
  test(`incident lifecycle: ${scenario.name}`, () => {
    const issue = new FakeIssue();
    scenario.probes.forEach((probe, i) => {
      reportProbe(issue, probe as "pass" | "fail", at(i), runUrl);
      const expected = scenario.expect[i];
      assert.deepEqual(
        { issue: issue.state(), comments: issue.comments.length, reopens: issue.reopens },
        expected,
        `after probe ${i + 1} (${probe})`,
      );
    });
  });
}

test("the incident is announced exactly once however long the outage lasts", () => {
  const issue = new FakeIssue();
  for (let i = 0; i < 20; i++) reportProbe(issue, "fail", at(i), runUrl);
  assert.equal(issue.comments.length, 1);
  assert.equal(parseState(issue.body()).streak, 20);
  assert.equal(parseState(issue.body()).incident, "open");
});

test("a manually closed issue stays closed during the outage and recovery does not comment", () => {
  const issue = new FakeIssue();
  for (let i = 0; i < 3; i++) reportProbe(issue, "fail", at(i), runUrl);
  issue.close("closed by the owner");
  reportProbe(issue, "fail", at(3), runUrl);
  assert.equal(issue.state(), "closed");
  assert.equal(issue.reopens, 1);
  const before = issue.comments.length;
  reportProbe(issue, "pass", at(4), runUrl);
  assert.equal(issue.comments.length, before);
  assert.equal(parseState(issue.body()).incident, "none");
});

test("a failed post leaves the stored state untouched so the next run retries", () => {
  const issue = new FakeIssue();
  reportProbe(issue, "fail", at(0), runUrl);
  reportProbe(issue, "fail", at(1), runUrl);
  issue.failNextComment = true;
  assert.throws(() => reportProbe(issue, "fail", at(2), runUrl), /unavailable/);
  assert.equal(parseState(issue.body()).incident, "none");
  assert.equal(parseState(issue.body()).streak, 2);
  assert.equal(reportProbe(issue, "fail", at(3), runUrl), "open");
  assert.equal(issue.comments.length, 1);
  assert.equal(issue.state(), "open");
});

test("the workflow performs the same steps the lifecycle model assumes", () => {
  const workflow = readFileSync(
    new URL("../../.github/workflows/synthetic-smoke.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, /node tools\/smoke-incident\.ts "\$PROBE_RESULT"/);
  assert.match(workflow, /open\)\s+if \[ "\$state" = CLOSED \]; then gh issue reopen/);
  assert.match(workflow, /gh issue comment "\$number"/);
  assert.match(workflow, /close\)\s+if \[ "\$state" = OPEN \]; then\s+gh issue close/);
  assert.match(workflow, /gh issue edit "\$number" --body-file/);
  assert.match(workflow, /--label synthetic-smoke/);
});
