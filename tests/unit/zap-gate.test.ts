import assert from "node:assert/strict";
import { test } from "vitest";
import { highAlerts } from "../../tools/zap-gate.mjs";

const report = (...alerts: unknown[]) => ({ site: [{ alerts }] });

test("only High alerts gate the run", () => {
  assert.deepEqual(
    highAlerts(
      report(
        { riskcode: "2", name: "Medium" },
        { riskcode: "1", name: "Low" },
        { riskcode: "0", name: "Info" },
      ),
    ),
    [],
  );
  assert.deepEqual(
    highAlerts(
      report(
        { riskcode: "3", name: "B" },
        { riskcode: "3", name: "A" },
        { riskcode: "3", name: "A" },
      ),
    ),
    ["A", "B"],
  );
});

test("a report with no sites or alerts is clean; a malformed one fails closed", () => {
  assert.deepEqual(highAlerts({ site: [] }), []);
  assert.deepEqual(highAlerts({ site: [{}] }), []);
  assert.throws(() => highAlerts({}), /Not a ZAP JSON report/);
  assert.throws(() => highAlerts(null), /Not a ZAP JSON report/);
});
