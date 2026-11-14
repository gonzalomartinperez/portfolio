import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "vitest";
import {
  compare,
  evaluateRun,
  type GpuRatchet,
  main,
  markdownSummary,
  percentile,
  summarize,
} from "../../tools/gpu-proxy.ts";

const tolerance = { frameRatio: 1.25, frameSlackMs: 2, loafExtra: 1 };
const base = { frames: 100, frameP95Ms: 20, loafOver100: 0 };

test("percentile and summarize use nearest rank and keep an unsupported LoAF as null", () => {
  assert.equal(percentile([], 0.95), 0);
  assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.95), 10);
  assert.deepEqual(summarize([16.7, 16.7, 40], [50, 150]), {
    frames: 3,
    frameP95Ms: 40,
    loafOver100: 1,
  });
  assert.equal(summarize([16], null).loafOver100, null);
});

test("compare allows noise inside the tolerance and fails beyond it", () => {
  assert.deepEqual(compare("k", { ...base, frameP95Ms: 25, loafOver100: 1 }, base, tolerance), {
    failures: [],
    notes: [],
  });
  const worse = compare("k", { ...base, frameP95Ms: 25.1, loafOver100: 2 }, base, tolerance);
  assert.equal(worse.failures.length, 2);
  assert.match(worse.failures[0] ?? "", /frame p95 25.1 ms regressed from 20 ms/);
  const slack = compare("k", { ...base, frameP95Ms: 10 }, { ...base, frameP95Ms: 8 }, tolerance);
  assert.deepEqual(slack.failures, []);
  assert.equal(
    compare("k", { ...base, frameP95Ms: 10.1 }, { ...base, frameP95Ms: 8 }, tolerance).failures
      .length,
    1,
  );
});

test("an empty baseline is a note, an unsupported LoAF is skipped, no measurements fail", () => {
  assert.deepEqual(compare("k", base, undefined, tolerance).failures, []);
  assert.match(compare("k", base, undefined, tolerance).notes[0] ?? "", /no baseline/);
  assert.deepEqual(
    compare("k", { ...base, loafOver100: null }, { ...base, loafOver100: 0 }, tolerance).failures,
    [],
  );
  const ratchet: GpuRatchet = { version: 1, tolerance, baseline: { release: null, measured: {} } };
  assert.deepEqual(evaluateRun([], ratchet).failures, ["no gpu-proxy measurements were produced"]);
  const recorded: GpuRatchet = {
    ...ratchet,
    baseline: { release: "v1", measured: { gone: base } },
  };
  assert.match(
    evaluateRun([{ key: "k", measured: base }], recorded).failures[0] ?? "",
    /gone: baseline exists/,
  );
  assert.match(
    markdownSummary([{ key: "k", measured: { ...base, loafOver100: null } }], []),
    /\| k \| 100 \| 20 \| n\/a \|/,
  );
});

function lane(dir: string, key: string, frameP95Ms: number) {
  writeFileSync(
    path.join(dir, `${key.replace("/", "-")}.json`),
    JSON.stringify({ key, measured: { frames: 50, frameP95Ms, loafOver100: 0 } }),
  );
}

test("main records a baseline and then fails a regression against it", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "gpu-proxy-"));
  const dir = path.join(root, "results");
  mkdirSync(dir);
  const ratchetPath = path.join(root, "gpu-proxy.json");
  writeFileSync(
    ratchetPath,
    JSON.stringify({ version: 1, tolerance, baseline: { release: null, measured: {} } }),
  );
  lane(dir, "gpu-proxy-chromium/auto", 30);
  assert.equal(
    main(["check", dir, ratchetPath], {}, () => {}),
    0,
  );
  assert.equal(
    main(["record", dir, ratchetPath, "v1.0.0"], {}, () => {}),
    0,
  );
  assert.equal(JSON.parse(readFileSync(ratchetPath, "utf8")).baseline.release, "v1.0.0");
  assert.equal(
    main(["check", dir, ratchetPath], {}, () => {}),
    0,
  );
  lane(dir, "gpu-proxy-chromium/auto", 40);
  const summary = path.join(root, "summary.md");
  assert.equal(
    main(["check", dir, ratchetPath], { GITHUB_STEP_SUMMARY: summary }, () => {}),
    1,
  );
  assert.match(readFileSync(summary, "utf8"), /FAIL gpu-proxy-chromium\/auto: frame p95 40 ms/);
  assert.equal(
    main(["record", dir, ratchetPath], {}, () => {}),
    1,
  );
  assert.equal(
    main(["bogus"], {}, () => {}),
    1,
  );
});
