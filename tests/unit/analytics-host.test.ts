// @vitest-environment jsdom
import { createElement } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { mount } from "../helpers/dom.ts";

const calls = vi.hoisted(() => ({
  pathname: "/",
  transports: [] as string[],
  commits: [] as string[],
  stops: [] as string[],
  recorded: [] as unknown[],
  budgetAllows: true,
  transportPorts: undefined as
    | { fetch: (...args: unknown[]) => unknown; id: () => string; signal: () => AbortSignal }
    | undefined,
  exposurePorts: undefined as
    | {
        schedule: (callback: () => void, delay: number) => number;
        cancel: (timer: number) => void;
        record: (intent: unknown) => void;
      }
    | undefined,
}));

vi.mock("next/navigation", () => ({ usePathname: () => calls.pathname }));
vi.mock("../../src/features/analytics/adapters/http.ts", () => ({
  createAnalyticsTransport: (endpoint: string, ports: typeof calls.transportPorts) => {
    calls.transports.push(endpoint);
    calls.transportPorts = ports;
    return { record: (intent: unknown) => calls.recorded.push(intent) };
  },
}));
vi.mock("../../src/features/analytics/application/measurement-budget.ts", () => ({
  createMeasurementBudget: () => ({ take: () => calls.budgetAllows }),
}));
vi.mock("../../src/features/analytics/application/exposure-session.ts", () => ({
  createExposureSession: (ports: NonNullable<typeof calls.exposurePorts>) => {
    calls.exposurePorts = ports;
    return { commit: (path: string) => calls.commits.push(`exposure:${path}`) };
  },
}));
vi.mock("../../src/features/analytics/application/page-visits.ts", () => ({
  createPageVisits: () => ({ commit: (path: string) => calls.commits.push(`visit:${path}`) }),
}));
vi.mock("../../src/features/analytics/adapters/interactions.ts", () => ({
  listenForInteractions: (_: Document, path: () => string | null) => {
    calls.commits.push(`interactions:${path()}`);
    return () => calls.stops.push("interactions");
  },
}));
vi.mock("../../src/features/analytics/adapters/public-clicks.ts", () => ({
  listenForPublicClicks: (_: Document, path: () => string | null) => {
    calls.commits.push(`clicks:${path()}`);
    return () => calls.stops.push("clicks");
  },
}));
vi.mock("../../src/features/analytics/adapters/exposure.ts", () => ({
  listenForExposures: (_: Document, path: () => string | null) => {
    calls.commits.push(`exposures:${path()}`);
    return () => calls.stops.push("exposures");
  },
}));

// The runtime cache is per document and per module instance, so every test loads a fresh module.
const loadHost = async () =>
  (await import("../../src/features/analytics/adapters/analytics-host.tsx")).AnalyticsHost;

describe("AnalyticsHost", () => {
  beforeEach(() => {
    vi.resetModules();
    calls.pathname = "/";
    calls.transports.length = 0;
    calls.commits.length = 0;
    calls.stops.length = 0;
    calls.recorded.length = 0;
    calls.budgetAllows = true;
  });

  test("starts the runtime, listens on the current path and stops on unmount", async () => {
    const AnalyticsHost = await loadHost();
    const view = mount(createElement(AnalyticsHost, { endpoint: "https://ingest.test/events" }));
    expect(view.container.innerHTML).toBe("");
    expect(calls.transports).toEqual(["https://ingest.test/events"]);
    expect(calls.commits).toEqual([
      "exposure:/",
      "visit:/",
      "interactions:/",
      "clicks:/",
      "exposures:/",
    ]);
    view.unmount();
    expect(calls.stops).toEqual(["exposures", "clicks", "interactions"]);
  });

  test("reuses one runtime per document and follows route changes", async () => {
    const AnalyticsHost = await loadHost();
    const endpoint = "https://ingest.test/events";
    const first = mount(createElement(AnalyticsHost, { endpoint }));
    calls.pathname = "/cv";
    first.rerender(createElement(AnalyticsHost, { endpoint }));
    expect(calls.transports).toHaveLength(1);
    expect(calls.commits).toContain("visit:/cv");
    expect(calls.commits).toContain("interactions:/cv");
    first.unmount();
  });

  test("wires the browser ports and respects the measurement budget", async () => {
    const AnalyticsHost = await loadHost();
    const fetchSpy = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchSpy);
    const view = mount(createElement(AnalyticsHost, { endpoint: "https://ingest.test/events" }));

    const transport = calls.transportPorts;
    await transport?.fetch("https://ingest.test/events", { method: "POST" });
    expect(fetchSpy).toHaveBeenCalledWith("https://ingest.test/events", { method: "POST" });
    expect(transport?.id()).toMatch(/^[0-9a-f-]{36}$/);
    expect(transport?.signal()).toBeInstanceOf(AbortSignal);

    const exposure = calls.exposurePorts;
    const timer = exposure?.schedule(() => undefined, 10_000);
    expect(timer).toBeDefined();
    exposure?.cancel(timer as number);
    exposure?.record({ event_name: "exposure" });
    expect(calls.recorded).toEqual([{ event_name: "exposure" }]);
    calls.budgetAllows = false;
    exposure?.record({ event_name: "dropped" });
    expect(calls.recorded).toHaveLength(1);
    view.unmount();
    vi.unstubAllGlobals();
  });
});
