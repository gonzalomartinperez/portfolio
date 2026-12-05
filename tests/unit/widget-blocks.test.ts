import assert from "node:assert/strict";
import { test } from "vitest";
import {
  allBlocks,
  blockFixtures,
  blockHostnames,
  blockTypes,
  firstPartyCitation,
  unknownBlock,
  unknownIconCitation,
  webCitation,
  webVersusFirstPartyBlocks,
  withUnknownBlock,
} from "../helpers/sse-blocks.ts";
import { planScenario, streamBody } from "../helpers/sse-scenarios.ts";

const types = (blocks: readonly object[]) =>
  blocks.map((block) => (block as { type: string }).type);

test("fixtures cover every block type of the closed union, once each, in server order", () => {
  assert.equal(blockTypes.length, 9);
  assert.deepEqual(types(allBlocks()), [...blockTypes]);
  const ids = allBlocks().map((block) => (block as { id: string }).id);
  assert.equal(new Set(ids).size, ids.length);
});

test("known blocks carry no HTML and only https urls", () => {
  for (const block of allBlocks()) {
    assert.ok(!/[<>]/.test(JSON.stringify(block)), JSON.stringify(block));
    const url = (block as { url?: string }).url;
    if (url) assert.equal(new URL(url).protocol, "https:");
  }
});

test("the unknown block is outside the union and carries raw HTML bait", () => {
  assert.ok(!(blockTypes as readonly string[]).includes(unknownBlock.type));
  assert.match(unknownBlock.html, /onerror=/);
  assert.ok(types(withUnknownBlock()).includes("hologram"));
});

test("web and first-party citations differ by origin and host", () => {
  assert.equal(firstPartyCitation.origin, "first_party");
  assert.equal(webCitation.origin, "web");
  assert.deepEqual(blockHostnames(webVersusFirstPartyBlocks()), ["github.com", "nextjs.org"]);
  assert.equal(unknownIconCitation.origin, "web");
  assert.ok(!["github", "web"].includes(unknownIconCitation.icon_id));
});

test("project cards use closed stack icon ids and the price-free portfolio shape", () => {
  const card = blockFixtures.project_card as { stack_icon_ids: string[] };
  assert.ok(card.stack_icon_ids.length > 0);
  assert.ok(!("price" in card));
});

test("blocks travel on message.completed only, after the delta", () => {
  const body = planScenario("normal", { content: "x", citations: [], blocks: allBlocks() }).body;
  assert.ok(body.indexOf("message.delta") < body.indexOf('"blocks"'));
  assert.equal(body.split('"blocks"').length - 1, 1);
  assert.ok(!streamBody({ content: "x", citations: [] }, true).includes('"blocks"'));
});
