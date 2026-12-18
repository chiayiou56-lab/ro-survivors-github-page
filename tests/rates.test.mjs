import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {RATES, siteRate} from "../ro-survivors-frontend-2026-12-02/extensions/rates.js";

test("rates apply to solo and private plaza runs", () => {
  for (const kind of ["exp", "gear", "card", "quality"]) {
    assert.ok(Number.isFinite(RATES[kind]) && RATES[kind] > 0);
    assert.equal(siteRate({}, kind), RATES[kind]);
    assert.equal(siteRate({standaloneParty: {fromPlaza: true}}, kind), RATES[kind]);
  }
});

test("official parties, PVP and the world boss keep the original rates", () => {
  for (const game of [{standaloneParty: {fromPlaza: false}}, {standaloneParty: {}}, {pvp: {}}, {wbRun: {}}])
    for (const kind of ["exp", "gear", "card", "quality"]) assert.equal(siteRate(game, kind), 1);
});

test("the battle code still uses every rate", async () => {
  const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
  for (const [kind, uses] of [["exp", 1], ["gear", 2], ["card", 1], ["quality", 2]])
    assert.equal(main.match(new RegExp(`this\\.siteRate\\?\\.\\("${kind}"\\)`, "g"))?.length, uses, kind);
});

test("the quality rate favours Epic and above but never adds a tier the stage lacks", async () => {
  const main = await readFile(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
  const from = main.indexOf("rollGearQuality(minimum){"), to = main.indexOf("\ndropJewel(", from);
  assert.ok(from >= 0 && to > from);
  let random = 0;
  const rolls = vm.runInContext(`({${main.slice(from, to).replace("}\r\nrollT3", "},\r\nrollT3").replace("}\nrollT3", "},\nrollT3")}})`, vm.createContext({ge: () => random}));
  const spread = (roll, rate, easy, enemy) => {
    const game = {stageId: "pyramid", difficulty: {easy}, t3n: 0, stats: {discovery: 0}, siteRate: () => rate};
    const counts = [0, 0, 0, 0, 0, 0], n = 20000;
    for (let i = 0; i < n; i++) { random = (i + .5) / n; counts[rolls[roll].call(game, enemy)]++; }
    return counts.map(count => count / n);
  };
  for (const roll of ["rollGearQuality", "rollT3GearQuality"]) for (const easy of [0, 1]) for (const enemy of [0, 1, 2]) {
    const before = spread(roll, 1, easy, enemy), after = spread(roll, 10, easy, enemy);
    const weights = before.map((chance, tier) => chance * (tier >= 3 ? 10 : 1)), total = weights.reduce((a, b) => a + b);
    after.forEach((chance, tier) => assert.ok(Math.abs(chance - weights[tier] / total) < .002, `${roll} ${easy} ${enemy} ${tier}`));
    if (process.env.SHOW) console.log(roll, easy ? "easy" : "normal", ["mob", "mini", "mvp"][enemy], before.map(x => (x * 100).toFixed(1)).join("/"), "=>", after.map(x => (x * 100).toFixed(1)).join("/"));
  }
});
