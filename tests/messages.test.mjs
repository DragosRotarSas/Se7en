import assert from "node:assert/strict";
import test from "node:test";
import { createTranslator } from "next-intl";
import en from "../messages/en.json" with { type: "json" };
import ro from "../messages/ro.json" with { type: "json" };

const romanian = createTranslator({ locale: "ro", messages: ro });
const english = createTranslator({ locale: "en", messages: en });

test("Event points use the plural rules of each language", () => {
  for (const [count, expected] of [
    [0, "0 puncte"], [1, "1 punct"], [2, "2 puncte"], [19, "19 puncte"],
    [20, "20 de puncte"], [100, "100 de puncte"], [101, "101 puncte"],
  ]) {
    assert.equal(romanian("points", { count }), expected);
    assert.equal(english("points", { count }), count === 1 ? "1 point" : count + " points");
  }
});

test("Seat labels agree with the displayed count, independently of capacity", () => {
  const single = { count: 1, total: 30 };
  assert.equal(romanian("spotsLeft", single), "1 loc liber din 30");
  assert.equal(romanian("spotsTaken", single), "1 loc ocupat din 30");
  assert.equal(english("spotsLeft", single), "1 spot left out of 30");
  assert.equal(english("spotsTaken", single), "1 spot taken out of 30");
  assert.equal(romanian("spotsTaken", { count: 20, total: 30 }), "20 de locuri ocupate din 30");
});
