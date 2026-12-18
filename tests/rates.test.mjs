import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {RATES, siteRate} from "../ro-survivors-frontend-2026-12-02/extensions/rates.js";

test("rates apply to solo and private plaza runs", () => {
  for (const kind of ["exp", "gear", "card"]) {
    assert.ok(Number.isFinite(RATES[kind]) && RATES[kind] > 0);
    assert.equal(siteRate({}, kind), RATES[kind]);
    assert.equal(siteRate({standaloneParty: {fromPlaza: true}}, kind), RATES[kind]);
  }
});

test("official parties, PVP and the world boss keep the original rates", () => {
  for (const game of [{standaloneParty: {fromPlaza: false}}, {standaloneParty: {}}, {pvp: {}}, {wbRun: {}}])
    for (const kind of ["exp", "gear", "card"]) assert.equal(siteRate(game, kind), 1);
});

test("the battle code still uses every rate", async () => {
  const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
  for (const [kind, uses] of [["exp", 1], ["gear", 2], ["card", 1]])
    assert.equal(main.match(new RegExp(`this\\.siteRate\\?\\.\\("${kind}"\\)`, "g"))?.length, uses, kind);
});
